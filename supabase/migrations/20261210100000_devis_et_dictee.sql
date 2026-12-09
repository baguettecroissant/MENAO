-- Devis et dictée (F-265, lot 4 du test de A à Z, ADR 0461).
--
-- 1. Titre du chantier d'un lot (P2-19) : dans un chantier à plusieurs métiers (ADR 0167), le
--    résumé de la demande décrit tout le chantier ; le titre d'un lot (et donc de son devis) ne
--    reprend que son métier et ses travaux (« Plaquiste : cloisons et doublages »).
-- 2. Bibliothèque (points 43 et P2-21) : une entreprise à la TVA n'a pas d'ouvrage à 0 % ; ceux
--    repris d'anciens devis prennent le taux proposé par ses réglages, sinon le taux normal.
--    Une entreprise en franchise (art. 293 B du CGI) garde ses ouvrages à 0 %.
-- 3. Coût des lignes (point 45) : une ligne reprise d'un ouvrage garde son lien avec l'ouvrage
--    même sans coût connu, pour prendre le coût ajouté ensuite à l'ouvrage.

-- ---------------------------------------------------------------------------
-- 1. Titre du chantier
-- ---------------------------------------------------------------------------

create function app.chantier_title(p_project_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select left(
    case
      when p.parent_project_id is not null
        or exists (select 1 from unnest(p.lot_trades) l(code) where l.code is distinct from p.trade_code)
      then coalesce(
        t.label || coalesce(' : ' || (
          select string_agg(lower(w.label), ', ' order by w.sort_order, w.label)
          from public.work_types w
          where w.code = any (p.work_type_codes) and w.trade_code = p.trade_code
        ), ''),
        nullif(btrim(p.summary), ''),
        'Chantier')
      else coalesce(nullif(btrim(p.summary), ''), t.label, 'Chantier')
    end, 300)
  from public.projects p
  left join public.trades t on t.code = p.trade_code
  where p.id = p_project_id
$$;
revoke execute on function app.chantier_title(uuid) from public, anon, authenticated;

-- Fixation du rendez-vous (ADR 0222) : même fonction, titre tiré de app.chantier_title.
create or replace function app.fix_request_appointment(p_request_id uuid, p_start timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.requests;
  v_chantier uuid;
begin
  select * into v from public.requests where id = p_request_id for update;
  if not found then
    raise exception 'Demande introuvable' using errcode = '42501';
  end if;
  if exists (select 1 from public.chantiers where request_id = p_request_id) then
    raise exception 'Un rendez-vous est déjà fixé pour cette demande' using errcode = '22023';
  end if;
  if not ((v.status = 'envoyee' and v.expires_at > now()) or v.status = 'acceptee') then
    raise exception 'Cette demande n''attend plus de réponse' using errcode = '22023';
  end if;
  if p_start <= now() then
    raise exception 'Choisissez une date et une heure à venir' using errcode = '22023';
  end if;

  update public.requests set status = 'acceptee', responded_at = coalesce(responded_at, now())
  where id = p_request_id;
  update public.appointment_proposals set status = 'remplacee'
  where request_id = p_request_id and status = 'proposee';
  insert into public.chantiers (project_id, request_id, artisan_id, particulier_id, title, adresse,
    ville_nom, code_postal)
  select p.id, v.id, v.artisan_id, v.particulier_id, app.chantier_title(p.id),
    left(p.adresse, 300), p.ville_nom, p.code_postal
  from public.projects p
  where p.id = v.project_id
  returning id into v_chantier;
  perform public.transition_chantier(v_chantier, 'rdv_fixe', jsonb_build_object('rendez_vous', p_start));
  insert into public.appointments (chantier_id, starts_at) values (v_chantier, p_start);
  return v_chantier;
end;
$$;
revoke execute on function app.fix_request_appointment(uuid, timestamptz) from public, anon, authenticated;

-- Lots dont le devis n'est pas encore parti : le titre tiré du résumé de tout le chantier est
-- remplacé. Un titre changé à la main reste.
update public.chantiers c
set title = app.chantier_title(c.project_id)
from public.projects p
where p.id = c.project_id
  and c.status in ('rdv_planifie', 'devis_en_revision')
  and (p.parent_project_id is not null
    or exists (select 1 from unnest(p.lot_trades) l(code) where l.code is distinct from p.trade_code))
  and c.title = left(coalesce(nullif(btrim(p.summary), ''), 'Chantier'), 300);

-- ---------------------------------------------------------------------------
-- 2. TVA des ouvrages de la bibliothèque
-- ---------------------------------------------------------------------------

-- TODO(legal) : taux retenu pour un ouvrage sans taux valable (taux proposé par les réglages de
-- l'entreprise, sinon 20 %) à faire confirmer par l'expert-comptable ; l'artisan le change au
-- besoin, et le devis applique toujours son propre taux (F-265, P2-22).
create or replace function public.artisan_seed_library()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.library_artisan();
  v_count integer := 0;
  v_vat smallint;
begin
  insert into public.artisan_pricing_settings (artisan_id) values (v_artisan)
  on conflict (artisan_id) do nothing;
  if (select seeded_at from public.artisan_pricing_settings where artisan_id = v_artisan) is not null then
    return 0;
  end if;
  -- Entreprise à la TVA : une ligne à 0 % prend le taux proposé, sinon le taux normal.
  select case when a.assujetti_tva is false then null else coalesce(s.default_vat_bp, 2000) end
  into v_vat
  from public.artisans a
  left join public.artisan_pricing_settings s on s.artisan_id = a.id
  where a.id = v_artisan;
  insert into public.artisan_works (artisan_id, designation, description, unit, line_type,
    vat_rate_bp, manual_price_cents, source)
  select v_artisan, s.designation, s.description, s.unit, s.type,
    case when s.vat_rate_bp = 0 and v_vat is not null then v_vat else s.vat_rate_bp end,
    s.unit_price_ht_cents, 'devis'
  from (
    select distinct on (lower(btrim(l.designation)), l.unit) btrim(l.designation) as designation,
      l.description, l.unit, l.type, l.vat_rate_bp, l.unit_price_ht_cents
    from public.quote_lines l
    join public.quotes q on q.id = l.quote_id
    where q.artisan_id = v_artisan and l.unit_price_ht_cents > 0
    order by lower(btrim(l.designation)), l.unit, l.updated_at desc
    limit 2000
  ) s
  on conflict do nothing;
  get diagnostics v_count = row_count;
  update public.artisan_pricing_settings set seeded_at = now() where artisan_id = v_artisan;
  return v_count;
end;
$$;
revoke execute on function public.artisan_seed_library() from public, anon;
grant execute on function public.artisan_seed_library() to authenticated;

-- Ouvrages déjà en place : 0 % n'est pas un taux possible pour une entreprise à la TVA (le site et
-- l'application ne le proposent pas) ; reliquat des anciens devis, il est corrigé.
update public.artisan_works w
set vat_rate_bp = coalesce(s.default_vat_bp, 2000)
from public.artisans a
left join public.artisan_pricing_settings s on s.artisan_id = a.id
where a.id = w.artisan_id
  and a.assujetti_tva is not false
  and w.vat_rate_bp = 0;

-- ---------------------------------------------------------------------------
-- 3. Lien des lignes avec leur ouvrage, même sans coût connu
-- ---------------------------------------------------------------------------

alter table public.quote_line_costs
  drop constraint quote_line_costs_cost_or_origin,
  add constraint quote_line_costs_cost_or_origin
    check (unit_cost_cents is not null or origin is not null or work_id is not null);

create or replace function public.artisan_save_quote_costs(p_quote_id uuid, p_costs jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.library_artisan();
begin
  if not exists (
    select 1 from public.quotes q
    where q.id = p_quote_id and q.artisan_id = v_artisan and q.status = 'brouillon'
  ) then
    raise exception 'Devis introuvable.' using errcode = '22023';
  end if;
  if p_costs is null or jsonb_typeof(p_costs) <> 'array' or jsonb_array_length(p_costs) > 200 then
    raise exception 'Coûts invalides.' using errcode = '22023';
  end if;
  delete from public.quote_line_costs where quote_id = p_quote_id;
  insert into public.quote_line_costs (quote_id, position, unit_cost_cents, work_id, origin)
  select p_quote_id, (c ->> 'position')::smallint, (c ->> 'unitCostCents')::integer,
    w.id,
    case when jsonb_typeof(c -> 'origin') = 'object' and pg_column_size(c -> 'origin') <= 4000
      then c -> 'origin' end
  from jsonb_array_elements(p_costs) c
  left join public.artisan_works w
    on w.id::text = c ->> 'workId' and w.artisan_id = v_artisan
  where c ->> 'unitCostCents' is not null
    or w.id is not null
    or (jsonb_typeof(c -> 'origin') = 'object' and pg_column_size(c -> 'origin') <= 4000)
  on conflict (quote_id, position) do nothing;
end;
$$;
