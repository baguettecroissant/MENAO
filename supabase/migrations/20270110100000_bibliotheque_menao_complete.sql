-- Bibliothèque d'ouvrages MENAO complète (F-378, ADR 0548).
--
-- Le catalogue passe de 35 ouvrages à plusieurs milliers, rangés par métier et par famille, avec
-- des mots du chantier pour la recherche et la référence technique quand elle est sûre. Il n'est
-- plus copié d'avance chez l'artisan : il se consulte et s'utilise tel quel, dans la bibliothèque
-- comme dans un devis, au prix calculé avec SES réglages. Un ouvrage n'est copié que pour l'adapter.
--
-- Contenu : chargé par scripts/bibliotheque/charger.mjs, jamais enregistré dans le dépôt (public).
-- Les 35 ouvrages de la première version restent ici : ils servent aux essais automatiques et
-- laissent la place au catalogue complet dès qu'il est chargé.
--
-- Lecture : seule une entreprise dont l'espace est ouvert (patron ou chef d'équipe) lit le
-- catalogue, un métier à la fois, par une fonction. La lecture directe des tables se limite aux
-- ouvrages courants et à ceux que l'entreprise a repris (versions de l'application déjà publiées).

-- ---------------------------------------------------------------------------
-- Structure
-- ---------------------------------------------------------------------------
-- Métier vide : ouvrage ou fourniture de tous les métiers (déplacement, protection, bennes…).
alter table public.menao_supplies alter column trade_code drop not null;
alter table public.menao_works
  alter column trade_code drop not null,
  drop constraint menao_works_trade_code_position_key,
  drop constraint menao_works_position_check,
  add constraint menao_works_position_check check (position between 1 and 5000),
  add column family text check (family is null or char_length(btrim(family)) between 1 and 60),
  add column keywords text[] not null default '{}' check (cardinality(keywords) <= 40),
  add column reference text check (reference is null or char_length(btrim(reference)) between 1 and 160),
  -- Ouvrage courant du métier : proposé d'abord, et seul copié par les versions déjà publiées.
  add column essential boolean not null default false;
create index menao_works_trade_idx on public.menao_works (trade_code, position) where active;

-- Métiers suivis dans la bibliothèque, choisis au premier passage ; vide : ceux de la fiche.
alter table public.artisan_pricing_settings
  add column library_trades text[] not null default '{}' check (cardinality(library_trades) <= 20);

-- ---------------------------------------------------------------------------
-- Lecture directe : réservée à l'entreprise, ouvrages courants ou repris par elle
-- ---------------------------------------------------------------------------
drop policy "menao_works : lecture par les utilisateurs connectés" on public.menao_works;
drop policy "menao_supplies : lecture par les utilisateurs connectés" on public.menao_supplies;
drop policy "menao_work_components : lecture par les utilisateurs connectés" on public.menao_work_components;
create policy "menao_works : ouvrages courants ou repris par l'entreprise"
  on public.menao_works for select to authenticated
  using ((select app.my_manager_artisan_id()) is not null and (
    (active and essential) or exists (
      select 1 from public.artisan_works a
      where a.menao_work_id = menao_works.id and a.artisan_id = (select app.my_manager_artisan_id())
    )
  ));
create policy "menao_supplies : fournitures reprises par l'entreprise"
  on public.menao_supplies for select to authenticated
  using (exists (
    select 1 from public.artisan_supplies s
    where s.menao_supply_id = menao_supplies.id and s.artisan_id = (select app.my_manager_artisan_id())
  ));
-- La composition ne se lit plus que par la fonction du catalogue.
revoke select on public.menao_work_components from authenticated;

create index artisan_works_menao_idx on public.artisan_works (menao_work_id, artisan_id)
  where menao_work_id is not null;

-- ---------------------------------------------------------------------------
-- Catalogue d'un métier, en un seul objet
-- ---------------------------------------------------------------------------
-- Métier « commun » : ouvrages de tous les métiers. Une fourniture est désignée dans chaque
-- composition par son rang dans « supplies » : l'objet reste petit (≈ 40 Ko compressé par métier).
create function app.menao_catalogue(p_trade_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with works as (
    select w.* from public.menao_works w
    where w.active and w.trade_code is not distinct from nullif(p_trade_code, 'commun')
  ), supplies as (
    select s.id, s.code, s.designation, s.unit, s.price_min_cents, s.price_max_cents, s.price_on,
      row_number() over (order by s.code) - 1 as rank
    from public.menao_supplies s
    where s.id in (
      select c.supply_id from public.menao_work_components c join works w on w.id = c.work_id
    )
  ), parts as (
    select c.work_id,
      jsonb_agg(jsonb_build_array(s.rank, c.quantity_milli) order by c.position) as items
    from public.menao_work_components c
    join works w on w.id = c.work_id
    join supplies s on s.id = c.supply_id
    group by c.work_id
  )
  select jsonb_build_object(
    'trade', p_trade_code,
    'pricesOn', (select max(s.price_on) from supplies s),
    'supplies', coalesce((
      select jsonb_agg(jsonb_build_object('code', s.code, 'designation', s.designation, 'unit', s.unit,
        'min', s.price_min_cents, 'max', s.price_max_cents) order by s.rank)
      from supplies s
    ), '[]'::jsonb),
    'works', coalesce((
      select jsonb_agg(jsonb_build_object('code', w.code, 'designation', w.designation,
        'description', w.description, 'unit', w.unit, 'vatRateBp', w.vat_rate_bp,
        'hoursMilli', w.hours_milli, 'family', w.family, 'keywords', to_jsonb(w.keywords),
        'reference', w.reference, 'essential', w.essential,
        'parts', coalesce(p.items, '[]'::jsonb)) order by w.position, w.code)
      from works w
      left join parts p on p.work_id = w.id
    ), '[]'::jsonb)
  );
$$;
revoke execute on function app.menao_catalogue(text) from public, anon, authenticated;

create function public.artisan_menao_catalogue(p_trade_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if app.my_manager_pro_artisan_id() is null then
    raise exception 'Réservé à l''entreprise (patron ou chef d''équipe).' using errcode = '42501';
  end if;
  return app.menao_catalogue(p_trade_code);
end;
$$;
revoke execute on function public.artisan_menao_catalogue(text) from public, anon;
grant execute on function public.artisan_menao_catalogue(text) to authenticated;

-- Plusieurs métiers d'un coup, « tous métiers » compris : brouillon de devis et dictée (Edge Functions).
create function public.menao_catalogue_for(p_trade_codes text[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(app.menao_catalogue(t.code)), '[]'::jsonb)
  from (
    select distinct u.code
    from unnest(coalesce(p_trade_codes, '{}') || array['commun']) as u(code)
    where u.code is not null
    order by u.code
    limit 20
  ) t;
$$;
revoke execute on function public.menao_catalogue_for(text[]) from public, anon, authenticated;
grant execute on function public.menao_catalogue_for(text[]) to service_role;

-- Métiers du catalogue, avec leur nombre d'ouvrages ; « mine » : ceux que l'entreprise suit.
create function public.artisan_menao_trades()
returns table (code text, label text, works integer, mine boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_pro_artisan_id();
  v_picked text[];
begin
  if v_artisan is null then
    raise exception 'Réservé à l''entreprise (patron ou chef d''équipe).' using errcode = '42501';
  end if;
  select s.library_trades into v_picked
  from public.artisan_pricing_settings s where s.artisan_id = v_artisan;
  if coalesce(cardinality(v_picked), 0) = 0 then
    select coalesce(array_agg(a.trade_code), '{}') into v_picked
    from public.artisan_trades a where a.artisan_id = v_artisan;
  end if;
  return query
    select t.code, t.label, count(*)::integer, t.code = any (v_picked)
    from public.trades t
    join public.menao_works w on w.trade_code = t.code and w.active
    where t.active
    group by t.code, t.label, t.sort_order
    order by t.sort_order, t.label;
end;
$$;
revoke execute on function public.artisan_menao_trades() from public, anon;
grant execute on function public.artisan_menao_trades() to authenticated;

-- ---------------------------------------------------------------------------
-- Reprendre un ouvrage du catalogue dans sa bibliothèque, pour l'adapter
-- ---------------------------------------------------------------------------
-- Copie les ouvrages donnés et leurs fournitures (sans prix d'achat : la fourchette publique compte
-- tant que l'artisan n'a pas donné le sien). Un ouvrage déjà présent n'est pas copié deux fois.
create function app.adopt_menao_works(p_artisan uuid, p_work_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_work record;
  v_id uuid;
  v_count integer := 0;
begin
  insert into public.artisan_supplies (artisan_id, designation, unit, purchase_price_cents, menao_supply_id)
  select distinct p_artisan, s.designation, s.unit, null::integer, s.id
  from public.menao_work_components c
  join public.menao_supplies s on s.id = c.supply_id
  where c.work_id = any (p_work_ids)
    and not exists (
      select 1 from public.artisan_supplies a
      where a.artisan_id = p_artisan and a.menao_supply_id = s.id
    );

  for v_work in
    select w.* from public.menao_works w
    where w.id = any (p_work_ids)
      and not exists (
        select 1 from public.artisan_works a
        where a.artisan_id = p_artisan
          and (a.menao_work_id = w.id or (lower(a.designation) = lower(w.designation) and a.unit = w.unit))
      )
    order by w.trade_code nulls first, w.position
  loop
    insert into public.artisan_works (artisan_id, designation, description, unit, line_type, vat_rate_bp,
      detailed, manual_price_cents, source, menao_work_id)
    values (p_artisan, v_work.designation, v_work.description, v_work.unit, 'autre', v_work.vat_rate_bp,
      false, null, 'menao', v_work.id)
    -- Deux ouvrages du catalogue de même désignation, repris ensemble : un seul est gardé.
    on conflict (artisan_id, lower(designation), unit) do nothing
    returning id into v_id;
    continue when v_id is null;
    -- Le temps de pose d'abord, puis les fournitures dans l'ordre du catalogue.
    insert into public.artisan_work_components (work_id, position, kind, quantity_milli)
    values (v_id, 1, 'heures', v_work.hours_milli);
    insert into public.artisan_work_components (work_id, position, kind, supply_id, quantity_milli)
    select v_id, c.position + 1, 'fourniture', a.id, c.quantity_milli
    from public.menao_work_components c
    join public.artisan_supplies a on a.artisan_id = p_artisan and a.menao_supply_id = c.supply_id
    where c.work_id = v_work.id
    order by c.position;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke execute on function app.adopt_menao_works(uuid, uuid[]) from public, anon, authenticated;

-- Renvoie, pour chaque ouvrage demandé, l'ouvrage de l'entreprise à ouvrir (copié ou déjà là).
create function public.artisan_adopt_menao_works(p_codes text[])
returns table (code text, work_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_pro_artisan_id();
  v_ids uuid[];
begin
  if v_artisan is null then
    raise exception 'Réservé à l''entreprise (patron ou chef d''équipe).' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_codes), 0) = 0 or cardinality(p_codes) > 100 then
    raise exception 'Choisissez de 1 à 100 ouvrages.' using errcode = '22023';
  end if;
  select array_agg(w.id) into v_ids
  from public.menao_works w where w.code = any (p_codes) and w.active;
  if v_ids is null then
    raise exception 'Ouvrage introuvable.' using errcode = '22023';
  end if;
  perform app.adopt_menao_works(v_artisan, v_ids);
  return query
    select w.code, (
      select a.id from public.artisan_works a
      where a.artisan_id = v_artisan
        and (a.menao_work_id = w.id or (lower(a.designation) = lower(w.designation) and a.unit = w.unit))
      order by (a.menao_work_id = w.id) desc nulls last
      limit 1
    )
    from public.menao_works w
    where w.id = any (v_ids);
end;
$$;
revoke execute on function public.artisan_adopt_menao_works(text[]) from public, anon;
grant execute on function public.artisan_adopt_menao_works(text[]) to authenticated;

-- Prix d'achat de l'entreprise pour une fourniture du catalogue : il compte aussitôt dans tous les
-- ouvrages qui l'utilisent, sans rien copier d'autre. Vide : retour au relevé public.
create function public.artisan_set_menao_supply_price(p_code text, p_price_cents integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_pro_artisan_id();
  v_supply public.menao_supplies;
  v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  if v_artisan is null then
    raise exception 'Réservé à l''entreprise (patron ou chef d''équipe).' using errcode = '42501';
  end if;
  if p_price_cents not between 1 and 100000000 then
    raise exception 'Prix d''achat invalide.' using errcode = '22023';
  end if;
  select * into v_supply from public.menao_supplies s where s.code = p_code;
  if not found then
    raise exception 'Fourniture introuvable.' using errcode = '22023';
  end if;
  if p_price_cents is null then
    update public.artisan_supplies
    set purchase_price_cents = null, price_on = null
    where artisan_id = v_artisan and menao_supply_id = v_supply.id;
    return;
  end if;
  insert into public.artisan_supplies (artisan_id, designation, unit, purchase_price_cents, price_on, menao_supply_id)
  values (v_artisan, v_supply.designation, v_supply.unit, p_price_cents, v_today, v_supply.id)
  on conflict (artisan_id, menao_supply_id) where menao_supply_id is not null do update
    set purchase_price_cents = excluded.purchase_price_cents, price_on = excluded.price_on;
end;
$$;
revoke execute on function public.artisan_set_menao_supply_price(text, integer) from public, anon;
grant execute on function public.artisan_set_menao_supply_price(text, integer) to authenticated;

-- Premier passage : métiers suivis. Rien n'est copié, le catalogue est là en entier.
create function public.artisan_open_menao_library(p_trade_codes text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.library_artisan();
  v_trades text[];
begin
  select array_agg(t.code order by t.sort_order) into v_trades
  from public.trades t
  where t.code = any (p_trade_codes) and t.active
    and exists (select 1 from public.menao_works w where w.trade_code = t.code and w.active);
  if v_trades is null then
    raise exception 'Choisissez au moins un métier.' using errcode = '22023';
  end if;
  insert into public.artisan_pricing_settings (artisan_id, library_trades, library_onboarded_at)
  values (v_artisan, v_trades, now())
  on conflict (artisan_id) do update
    set library_trades = excluded.library_trades,
        library_onboarded_at = coalesce(public.artisan_pricing_settings.library_onboarded_at, now());
end;
$$;
revoke execute on function public.artisan_open_menao_library(text[]) from public, anon;
grant execute on function public.artisan_open_menao_library(text[]) to authenticated;

-- Versions de l'application déjà publiées : elles copient encore, mais les ouvrages courants
-- seulement (une bibliothèque de plusieurs centaines d'ouvrages copiés serait illisible).
create or replace function public.artisan_adopt_menao_library(p_trade_codes text[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.library_artisan();
  v_count integer;
begin
  if p_trade_codes is null or cardinality(p_trade_codes) = 0 then
    raise exception 'Choisissez au moins un métier.' using errcode = '22023';
  end if;
  if cardinality(p_trade_codes) > 20 or exists (
    select 1 from unnest(p_trade_codes) t(code)
    where not exists (select 1 from public.menao_works w where w.trade_code = t.code and w.active)
  ) then
    raise exception 'Métier sans ouvrage MENAO.' using errcode = '22023';
  end if;
  v_count := app.adopt_menao_works(v_artisan, array(
    select w.id from public.menao_works w
    where w.active and w.essential and w.trade_code = any (p_trade_codes)
  ));
  insert into public.artisan_pricing_settings (artisan_id, library_trades, library_onboarded_at)
  values (v_artisan, p_trade_codes, now())
  on conflict (artisan_id) do update
    set library_trades = excluded.library_trades,
        library_onboarded_at = coalesce(public.artisan_pricing_settings.library_onboarded_at, now());
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Première version du catalogue : familles et mots du chantier (essais automatiques)
-- ---------------------------------------------------------------------------
update public.menao_works w
set essential = true, family = v.family, keywords = v.keywords
from (values
  ('cloison_ba13', 'Cloisons', array['placo', 'ba13', 'cloison sèche']),
  ('cloison_ba13_h1', 'Cloisons', array['placo vert', 'hydro', 'salle de bain']),
  ('doublage_colle', 'Doublages', array['placo', 'isolation', 'polystyrène']),
  ('faux_plafond_ba13', 'Plafonds', array['placo', 'plafond suspendu', 'f530']),
  ('bandes_joints', 'Finitions', array['bandes placo', 'calicot']),
  ('coffrage_gaine', 'Finitions', array['caisson', 'habillage tuyaux']),
  ('peinture_murs', 'Peinture', array['murs', 'mat', 'deux couches']),
  ('peinture_plafonds', 'Peinture', array['plafond', 'mat']),
  ('preparation_murs', 'Préparation', array['rebouchage', 'ponçage']),
  ('enduit_lissage', 'Préparation', array['ratissage', 'enduit']),
  ('toile_verre', 'Revêtements muraux', array['toile de verre', 'fibre']),
  ('peinture_porte', 'Boiseries', array['porte', 'laque']),
  ('peinture_plinthes', 'Boiseries', array['plinthe', 'laque']),
  ('wc_suspendu', 'Sanitaires', array['toilettes', 'bâti-support', 'cuvette']),
  ('mitigeur_lavabo', 'Robinetterie', array['robinet', 'lavabo']),
  ('chauffe_eau', 'Eau chaude', array['ballon', 'cumulus', 'ecs']),
  ('alimentation_per', 'Réseaux', array['per', 'eau froide', 'eau chaude']),
  ('evacuation_pvc', 'Réseaux', array['pvc', 'évacuation']),
  ('receveur_douche', 'Sanitaires', array['bac à douche', 'douche']),
  ('mitigeur_douche', 'Robinetterie', array['robinet', 'thermostatique']),
  ('lavabo', 'Sanitaires', array['vasque', 'lavabo']),
  ('prise_16a', 'Prises', array['pc', 'prise de courant', '2p+t']),
  ('point_lumineux', 'Éclairage', array['dcl', 'interrupteur', 'plafonnier']),
  ('remplacement_prise', 'Prises', array['changer une prise', 'pc']),
  ('spot_led', 'Éclairage', array['spot', 'encastré']),
  ('tableau', 'Tableau électrique', array['tableau', 'consuel', 'norme']),
  ('disjoncteur', 'Tableau électrique', array['disjoncteur', 'protection']),
  ('detecteur_fumee', 'Sécurité', array['daaf', 'fumée']),
  ('carrelage_sol', 'Sols', array['carreaux', 'grès cérame']),
  ('faience', 'Murs', array['faïence', 'crédence']),
  ('ragreage', 'Préparation', array['autolissant', 'chape']),
  ('plinthes', 'Finitions', array['plinthe carrelage']),
  ('spec', 'Préparation', array['étanchéité douche', 'sous carrelage']),
  ('depose_carrelage', 'Déposes', array['démolition', 'ancien carrelage']),
  ('profile', 'Finitions', array['baguette', 'seuil', 'angle'])
) as v(code, family, keywords)
where w.code = v.code;
