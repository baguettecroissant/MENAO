-- Tour de contrôle des demandes (F-221, ADR 0420).
--
-- But : que chaque artisan en essai reçoive son objectif de demandes. Trois pièces :
-- 1. un compteur par artisan, que la tour de contrôle regroupe par case (un métier dans un
--    secteur, packages/core/src/control-tower.ts) : demandes dues, demandes reçues, retard ;
-- 2. les campagnes publicitaires de chaque case : code de suivi (lien /p/<code>), budget par
--    jour, dépenses saisies jour par jour, demandes attribuées par le code ;
-- 3. la priorité au moins servi dans le classement : un artisan en essai sous son objectif passe
--    devant, celui qui a le moins reçu en premier (réglage `priorite_moins_servi`).
--
-- Montants en centimes. Tout est réservé aux administrateurs (montants, ADR 0286).

-- ---------------------------------------------------------------------------
-- Réglages
-- ---------------------------------------------------------------------------
insert into public.platform_settings (key, value) values
  -- Priorité au moins servi dans le classement (page « Critères de classement »).
  ('priorite_moins_servi', 'true'),
  -- Plafond de dépense publicitaire par artisan et par mois (80 €).
  ('pub_plafond_artisan_mois', '8000'),
  -- Coût de référence d'une demande tant qu'une case n'a pas le sien (33 €).
  ('pub_cout_demande_reference', '3300');

-- ---------------------------------------------------------------------------
-- Campagnes publicitaires d'une case (métier × secteur)
-- ---------------------------------------------------------------------------
create table public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  -- Code de suivi du lien /p/<code> : définitif (annonces déjà diffusées).
  code text not null unique check (code ~ '^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$'),
  nom text not null check (char_length(nom) between 1 and 80),
  canal public.acquisition_channel not null,
  trade_code text not null references public.trades (code) on update cascade,
  -- Numéro du secteur (COMMERCIAL_SECTORS, packages/core).
  secteur smallint not null check (secteur between 1 and 20),
  -- Budget prévu par jour, en centimes.
  budget_jour integer not null default 0 check (budget_jour between 0 and 500000),
  statut text not null default 'brouillon'
    check (statut in ('brouillon', 'active', 'en_pause', 'terminee')),
  -- Adresse de la campagne chez la régie (Google Ads, Meta…).
  lien text check (lien is null or (char_length(lien) <= 500 and lien ~ '^https://')),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null
);
create index ad_campaigns_case_idx on public.ad_campaigns (trade_code, secteur);
create index ad_campaigns_created_by_idx on public.ad_campaigns (created_by);

create trigger ad_campaigns_set_updated_at before update on public.ad_campaigns
  for each row execute function app.set_updated_at();

alter table public.ad_campaigns enable row level security;
revoke all on public.ad_campaigns from anon, authenticated;
grant select on public.ad_campaigns to authenticated;
create policy "ad_campaigns : lecture par les administrateurs"
  on public.ad_campaigns for select to authenticated
  using ((select app.is_admin()));

-- Dépense d'une campagne, jour par jour (saisie ou import).
create table public.ad_campaign_days (
  campaign_id uuid not null references public.ad_campaigns (id) on delete cascade,
  jour date not null,
  depense integer not null check (depense between 0 and 10000000),
  clics integer check (clics is null or clics between 0 and 10000000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  primary key (campaign_id, jour)
);
create index ad_campaign_days_jour_idx on public.ad_campaign_days (jour);
create index ad_campaign_days_updated_by_idx on public.ad_campaign_days (updated_by);

alter table public.ad_campaign_days enable row level security;
revoke all on public.ad_campaign_days from anon, authenticated;
grant select on public.ad_campaign_days to authenticated;
create policy "ad_campaign_days : lecture par les administrateurs"
  on public.ad_campaign_days for select to authenticated
  using ((select app.is_admin()));

-- Projet arrivé par le lien d'une campagne (le premier code l'emporte).
create table public.ad_campaign_attributions (
  project_id uuid primary key references public.projects (id) on delete cascade,
  campaign_id uuid not null references public.ad_campaigns (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index ad_campaign_attributions_campaign_idx on public.ad_campaign_attributions (campaign_id);

alter table public.ad_campaign_attributions enable row level security;
revoke all on public.ad_campaign_attributions from anon, authenticated;
grant select on public.ad_campaign_attributions to authenticated;
create policy "ad_campaign_attributions : lecture par les administrateurs"
  on public.ad_campaign_attributions for select to authenticated
  using ((select app.is_admin()));

-- Un code de lien est unique entre partenaires, parrainages, commerciaux, codes de suivi, codes
-- d'essai et campagnes.
create or replace function app.link_code_taken(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.partners where code = p_code)
    or exists (select 1 from public.artisan_referral_codes where code = p_code)
    or exists (select 1 from public.commercials where code = p_code)
    or exists (select 1 from public.acquisition_codes where code = p_code)
    or exists (select 1 from public.test_codes where code = p_code)
    or exists (select 1 from public.ad_campaigns where code = p_code)
$$;

-- Projet créé depuis un lien /p/<code> (analyze-need, clé serveur) : partenaire d'abord, sinon
-- campagne publicitaire (hors brouillon). Jamais par le navigateur.
create or replace function public.attribute_project_partner(p_project_id uuid, p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_partner uuid := app.active_partner_id(p_code);
  v_campaign uuid;
begin
  if p_project_id is null then
    return false;
  end if;
  if v_partner is not null then
    insert into public.partner_attributions (partner_id, project_id)
    values (v_partner, p_project_id)
    on conflict (project_id) do nothing;
    return found;
  end if;
  select c.id into v_campaign
  from public.ad_campaigns c
  where c.code = lower(btrim(coalesce(p_code, ''))) and c.statut <> 'brouillon';
  if v_campaign is null then
    return false;
  end if;
  insert into public.ad_campaign_attributions (project_id, campaign_id)
  values (p_project_id, v_campaign)
  on conflict (project_id) do nothing;
  return found;
end;
$$;
revoke execute on function public.attribute_project_partner(uuid, text) from public, anon, authenticated;
grant execute on function public.attribute_project_partner(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Enregistrement d'une campagne et de ses dépenses (admins, journalisé)
-- ---------------------------------------------------------------------------
create function public.admin_save_ad_campaign(
  p_nom text,
  p_canal public.acquisition_channel,
  p_trade_code text,
  p_secteur integer,
  p_budget_jour integer,
  p_statut text,
  p_code text default null,
  p_id uuid default null,
  p_lien text default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_nom text := btrim(coalesce(p_nom, ''));
  v_lien text := nullif(btrim(coalesce(p_lien, '')), '');
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_current text;
  v_id uuid;
begin
  perform app.require_admin();
  if char_length(v_nom) not between 1 and 80 then
    raise exception 'Indiquez le nom de la campagne (80 caractères au plus).' using errcode = '22023';
  end if;
  if p_canal is null then
    raise exception 'Choisissez le canal.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.trades t where t.code = p_trade_code) then
    raise exception 'Métier introuvable.' using errcode = '22023';
  end if;
  if p_secteur is null or p_secteur not between 1 and 20 then
    raise exception 'Choisissez le secteur.' using errcode = '22023';
  end if;
  if p_budget_jour is null or p_budget_jour not between 0 and 500000 then
    raise exception 'Budget par jour : entre 0 et 5 000 €.' using errcode = '22023';
  end if;
  if p_statut is null or p_statut not in ('brouillon', 'active', 'en_pause', 'terminee') then
    raise exception 'Statut inconnu.' using errcode = '22023';
  end if;
  if v_lien is not null and (char_length(v_lien) > 500 or v_lien !~ '^https://') then
    raise exception 'Le lien de la régie doit commencer par https://.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_notes, '')) > 1000 then
    raise exception 'Notes : 1 000 caractères au plus.' using errcode = '22023';
  end if;

  if p_id is null then
    if v_code !~ '^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$' then
      raise exception 'Code invalide : 3 à 32 caractères, minuscules, chiffres et tirets.' using errcode = '22023';
    end if;
    if app.link_code_taken(v_code) then
      raise exception 'Ce code est déjà pris.' using errcode = '22023';
    end if;
    insert into public.ad_campaigns
      (code, nom, canal, trade_code, secteur, budget_jour, statut, lien, notes, created_by)
    values
      (v_code, v_nom, p_canal, p_trade_code, p_secteur::smallint, p_budget_jour, p_statut, v_lien,
       v_notes, (select auth.uid()))
    returning id into v_id;
  else
    select c.code into v_current from public.ad_campaigns c where c.id = p_id;
    if v_current is null then
      raise exception 'Campagne introuvable.' using errcode = '22023';
    end if;
    -- Annonces déjà diffusées : le code ne change jamais.
    if v_code <> '' and v_code <> v_current then
      raise exception 'Un code ne change jamais : créez une nouvelle campagne.' using errcode = '22023';
    end if;
    v_code := v_current;
    update public.ad_campaigns c set
      nom = v_nom,
      canal = p_canal,
      trade_code = p_trade_code,
      secteur = p_secteur::smallint,
      budget_jour = p_budget_jour,
      statut = p_statut,
      lien = v_lien,
      notes = v_notes
    where c.id = p_id
    returning c.id into v_id;
  end if;
  perform app.audit('pub.campagne_enregistree', 'ad_campaign', v_id, jsonb_build_object(
    'creation', p_id is null, 'code', v_code, 'canal', p_canal, 'metier', p_trade_code,
    'secteur', p_secteur, 'budget_jour', p_budget_jour, 'statut', p_statut));
  return v_id;
end;
$$;
revoke execute on function public.admin_save_ad_campaign(
  text, public.acquisition_channel, text, integer, integer, text, text, uuid, text, text
) from public, anon;
grant execute on function public.admin_save_ad_campaign(
  text, public.acquisition_channel, text, integer, integer, text, text, uuid, text, text
) to authenticated;

-- Dépense d'un jour (centimes). `p_depense` null : la saisie du jour est effacée.
create function public.admin_save_ad_spend(
  p_campaign_id uuid,
  p_jour date,
  p_depense integer,
  p_clics integer default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  perform app.require_admin();
  if not exists (select 1 from public.ad_campaigns c where c.id = p_campaign_id) then
    raise exception 'Campagne introuvable.' using errcode = '22023';
  end if;
  if p_jour is null or p_jour > v_today or p_jour < date '2026-01-01' then
    raise exception 'Indiquez un jour passé ou aujourd''hui.' using errcode = '22023';
  end if;
  if p_depense is null then
    delete from public.ad_campaign_days d where d.campaign_id = p_campaign_id and d.jour = p_jour;
  else
    if p_depense not between 0 and 10000000 then
      raise exception 'Dépense : entre 0 et 100 000 €.' using errcode = '22023';
    end if;
    if p_clics is not null and p_clics not between 0 and 10000000 then
      raise exception 'Nombre de clics invalide.' using errcode = '22023';
    end if;
    insert into public.ad_campaign_days (campaign_id, jour, depense, clics, updated_by)
    values (p_campaign_id, p_jour, p_depense, p_clics, (select auth.uid()))
    on conflict (campaign_id, jour) do update
      set depense = excluded.depense, clics = excluded.clics, updated_at = now(),
          updated_by = excluded.updated_by;
  end if;
  perform app.audit('pub.depense_saisie', 'ad_campaign', p_campaign_id, jsonb_build_object(
    'jour', p_jour, 'depense', p_depense, 'clics', p_clics));
end;
$$;
revoke execute on function public.admin_save_ad_spend(uuid, date, integer, integer) from public, anon;
grant execute on function public.admin_save_ad_spend(uuid, date, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Priorité au moins servi
-- ---------------------------------------------------------------------------
-- Demandes reçues par un artisan sur 30 jours glissants, hors demandes directes. Mêmes règles de
-- comptage que admin_lead_targets (ADR 0282).
create function app.artisan_requests_30d(p_artisan uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.requests r
  join public.projects p on p.id = r.project_id
  where r.artisan_id = p_artisan
    and r.created_at >= now() - interval '30 days'
    and r.status <> 'a_verifier'
    and not (r.status = 'annulee' and r.cancellation_reason is null and r.responded_at is null)
    and not (r.status = 'annulee' and r.responded_at is null and exists (
      select 1 from public.tickets tk
      where tk.project_id = r.project_id and tk.type = 'particulier_a_verifier'
        and tk.created_at = r.created_at
    ))
    and not coalesce(p.preferred_artisan_id = r.artisan_id, false)
$$;
revoke execute on function app.artisan_requests_30d(uuid) from public, anon, authenticated;

-- Artisan à servir en priorité : en essai, suivi (objectif > 0) et sous son objectif mensuel sur
-- 30 jours glissants. Renvoie alors le nombre de demandes reçues (le plus petit passe devant),
-- sinon null. Miroir de `priorityServed` (packages/core/src/matching.ts).
create function app.artisan_priority_served(p_artisan uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_target integer;
  v_received integer;
begin
  if not app.setting_enabled('priorite_moins_servi') then
    return null;
  end if;
  if not exists (
    select 1 from public.subscriptions s where s.artisan_id = p_artisan and s.status = 'trialing'
  ) then
    return null;
  end if;
  v_target := coalesce(
    (select lt.objectif from public.artisan_lead_targets lt where lt.artisan_id = p_artisan),
    (select (s.value #>> '{}')::integer from public.platform_settings s
     where s.key = 'objectif_demandes_mois'),
    4);
  if v_target <= 0 then
    return null;
  end if;
  v_received := app.artisan_requests_30d(p_artisan);
  if v_received >= v_target then
    return null;
  end if;
  return v_received;
end;
$$;
revoke execute on function app.artisan_priority_served(uuid) from public, anon, authenticated;

-- Classement : même fonction qu'avant (ADR 0213), avec la priorité au moins servi entre la
-- disponibilité et le Score MENAO.
create or replace function app.match_artisans_core(p_project_id uuid, p_limit int)
returns table (
  artisan_id uuid,
  display_name text,
  avatar_path text,
  experience_years smallint,
  zone_mode public.zone_mode,
  zone_radius_km smallint,
  zone_city text,
  zone_communes text[],
  available_now boolean,
  available_from date,
  distance_km numeric,
  specialties jsonb,
  verified boolean,
  menao_score smallint,
  hors_zone boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v public.projects;
  v_point extensions.geography;
  v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  select * into v from public.projects p
  where p.id = p_project_id;
  if not found then
    raise exception 'Projet introuvable' using errcode = '42501';
  end if;
  if v.trade_code is null or v.ville_code_insee is null then
    return;
  end if;
  v_point := coalesce(v.location, v.ville_location);

  return query
  with candidats as (
    select
      a.id,
      coalesce(pr.first_name, a.nom_commercial, a.raison_sociale) as nom,
      pr.avatar_path as avatar,
      a.experience_years as experience,
      a.zone_mode as mode,
      a.radius_km as rayon,
      app.base_commune(a.base_label) as commune,
      app.artisan_zone_labels(a.id, a.zone_mode) as communes,
      (a.available_from is null or a.available_from <= v_today) as dispo,
      a.available_from as dispo_le,
      case when a.zone_mode = 'rayon' and v_point is not null
        then extensions.st_distance(a.base_location, v_point) end as distance_m,
      (
        select coalesce(jsonb_agg(jsonb_build_object('code', w.code, 'label', w.label) order by w.sort_order), '[]')
        from public.artisan_work_types aw
        join public.work_types w on w.code = aw.work_type_code
        where aw.artisan_id = a.id and w.trade_code = v.trade_code and w.active
      ) as specialites,
      app.artisan_verified_badge(a.id) as verifie,
      ms.score,
      app.artisan_is_newcomer(a.id) as nouveau,
      -- Demandes reçues sur 30 jours si l'artisan est à servir en priorité, sinon null (ADR 0420).
      app.artisan_priority_served(a.id) as servi,
      md5(p_project_id::text || a.id::text) as tirage,
      (
        (a.zone_mode = 'communes' and exists (
          select 1 from public.artisan_zones z where z.artisan_id = a.id and z.code_insee = v.ville_code_insee
        ))
        or (a.zone_mode = 'rayon' and v_point is not null and a.base_location is not null
          and extensions.st_dwithin(a.base_location, v_point, a.radius_km * 1000))
        or app.artisan_couvre_territoire(a.id, a.zone_mode, v.ville_code_insee)
      ) as en_zone,
      -- Zones région et France : après les artisans de proximité (ADR 0213).
      a.zone_mode in ('regions', 'france') as large,
      case when v_point is not null and a.base_location is not null
        then extensions.st_distance(a.base_location, v_point) end as distance_base
    from public.artisans a
    left join public.profiles pr on pr.user_id = a.user_id
    cross join lateral app.artisan_menao_score(a.id) ms
    where app.artisan_is_visible(a.id)
      and not a.paused
      and not app.artisan_absent(a.id, v_today)
      -- Budget minimum de l'artisan (ADR 0164) : seulement si la demande annonce un budget.
      and (v.budget is null or a.budget_minimum is null or v.budget >= a.budget_minimum)
      and exists (select 1 from public.artisan_trades t where t.artisan_id = a.id and t.trade_code = v.trade_code)
      and (
        (a.zone_mode = 'communes' and exists (
          select 1 from public.artisan_zones z where z.artisan_id = a.id and z.code_insee = v.ville_code_insee
        ))
        or (a.zone_mode = 'rayon' and v_point is not null and a.base_location is not null
          and extensions.st_dwithin(a.base_location, v_point, a.radius_km * 1000))
        or app.artisan_couvre_territoire(a.id, a.zone_mode, v.ville_code_insee)
        -- Zone élargie (ADR 0165) : jusqu'à 20 km au-delà de sa zone (ZONE_WIDENING_KM).
        or (v_point is not null and a.base_location is not null
          and extensions.st_dwithin(a.base_location, v_point,
            ((case when a.zone_mode = 'rayon' then coalesce(a.radius_km, 0) else 0 end) + 20) * 1000))
      )
  ),
  -- Artisans de proximité d'abord (ADR 0213), disponibles tout de suite d'abord, puis les artisans
  -- en essai sous leur objectif de demandes, le moins servi en premier (ADR 0420), puis l'ordre au
  -- mérite : Score MENAO (ADR 0155), date de disponibilité, distance et tirage propre au projet.
  merite as (
    select c.*, row_number() over (
      order by c.large, c.dispo desc, (c.servi is null), c.servi, c.score desc,
        c.dispo_le nulls first, c.distance_base nulls last, c.tirage
    ) as rang
    from candidats c
    where c.en_zone
  ),
  -- Place réservée (MAX_SEARCH_RESULTS = 5, NEWCOMER.position = 3) : seulement si aucun nouveau
  -- n'est déjà parmi les 5 premiers.
  place as (
    select m.id from merite m
    where m.nouveau and m.rang > 5
      and not exists (select 1 from merite x where x.nouveau and x.rang <= 5)
    order by m.dispo desc, m.tirage
    limit 1
  ),
  -- Hors de leur zone : après tous ceux de la zone, les plus proches d'abord.
  proches as (
    select c.*, row_number() over (
      order by c.distance_base, c.dispo desc, c.score desc, c.tirage
    ) as rang
    from candidats c
    where not c.en_zone
  ),
  liste as (
    select m.id, m.nom, m.avatar, m.experience, m.mode, m.rayon, m.commune, m.communes, m.dispo,
      m.dispo_le, round((m.distance_m / 1000)::numeric, 1) as km, m.specialites, m.verifie, m.score,
      false as hz, (case when m.id = (select p.id from place p) then 2.5 else m.rang end)::numeric as ordre
    from merite m
    union all
    select x.id, x.nom, x.avatar, x.experience, x.mode, x.rayon, x.commune, x.communes, x.dispo,
      x.dispo_le, round((x.distance_base / 1000)::numeric, 1), x.specialites, x.verifie, x.score,
      true, (1000000 + x.rang)::numeric
    from proches x
  )
  select l.id, l.nom, l.avatar, l.experience, l.mode, l.rayon, l.commune, l.communes, l.dispo, l.dispo_le,
    l.km, l.specialites, l.verifie, l.score, l.hz
  from liste l
  order by l.ordre
  limit least(greatest(coalesce(p_limit, 5), 1), 20);
end;
$$;
revoke execute on function app.match_artisans_core(uuid, int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tour de contrôle : chiffres du mois (admins)
-- ---------------------------------------------------------------------------
-- Un artisan suivi est un artisan validé avant la fin du mois (comme admin_lead_targets). Les
-- demandes directes sont comptées à part. Le regroupement par case (métier × secteur) et les
-- budgets conseillés sont calculés par packages/core/src/control-tower.ts.
create function public.admin_control_tower(p_month date default null)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_month date := date_trunc('month', coalesce(p_month, v_today))::date;
  v_next date := (v_month + interval '1 month')::date;
  v_start timestamptz := v_month::timestamp at time zone 'Europe/Paris';
  v_end timestamptz := (v_month + interval '1 month')::timestamp at time zone 'Europe/Paris';
  v_recent timestamptz := now() - interval '30 days';
  v_default integer;
begin
  perform app.require_admin();
  if v_month > date_trunc('month', v_today)::date then
    raise exception 'Ce mois n''a pas encore commencé.' using errcode = '22023';
  end if;
  v_default := coalesce(
    (select (s.value #>> '{}')::integer from public.platform_settings s
     where s.key = 'objectif_demandes_mois'),
    4);

  return (
    with arts as (
      select a.id, coalesce(a.nom_commercial, a.raison_sociale) as nom, a.paused,
        a.adresse_code_postal as code_postal, coalesce(a.base_label, a.adresse_commune) as ville,
        fv.valide_le, lt.objectif as objectif_propre, sub.status as abonnement, sub.trial_end
      from public.artisans a
      join lateral (
        select min(r.created_at) as valide_le
        from public.artisan_reviews r
        where r.artisan_id = a.id and r.decision = 'valide'
      ) fv on fv.valide_le is not null
      left join public.artisan_lead_targets lt on lt.artisan_id = a.id
      left join public.subscriptions sub on sub.artisan_id = a.id
      where a.status = 'valide' and fv.valide_le < v_end
    ),
    -- Mêmes règles de comptage que admin_lead_targets (ADR 0282).
    reqs as (
      select r.artisan_id, r.project_id, r.created_at, p.trade_code, p.code_postal,
        coalesce(p.parent_project_id, p.id) as racine,
        coalesce(p.preferred_artisan_id = r.artisan_id, false) as directe
      from public.requests r
      join public.projects p on p.id = r.project_id
      where r.created_at >= least(v_start, v_recent) and r.created_at < v_end
        and r.status <> 'a_verifier'
        and not (r.status = 'annulee' and r.cancellation_reason is null and r.responded_at is null)
        and not (r.status = 'annulee' and r.responded_at is null and exists (
          select 1 from public.tickets tk
          where tk.project_id = r.project_id and tk.type = 'particulier_a_verifier'
            and tk.created_at = r.created_at
        ))
    ),
    -- Une demande : un projet envoyé à au moins un artisan dans le mois (hors demandes directes).
    demandes as (
      select r.project_id, r.trade_code, r.code_postal, r.racine,
        (min(r.created_at) at time zone 'Europe/Paris')::date as jour, count(*) as artisans
      from reqs r
      where not r.directe and r.created_at >= v_start
      group by r.project_id, r.trade_code, r.code_postal, r.racine
    ),
    groupes as (
      select d.jour, d.trade_code, d.code_postal, att.campaign_id, count(*) as n,
        sum(d.artisans) as artisans
      from demandes d
      left join public.ad_campaign_attributions att on att.project_id = d.racine
      group by d.jour, d.trade_code, d.code_postal, att.campaign_id
    )
    select json_build_object(
      'mois', v_month,
      'aujourdhui', v_today,
      'objectif_defaut', v_default,
      'plafond', coalesce(
        (select (s.value #>> '{}')::integer from public.platform_settings s
         where s.key = 'pub_plafond_artisan_mois'), 8000),
      'cout_reference', coalesce(
        (select (s.value #>> '{}')::integer from public.platform_settings s
         where s.key = 'pub_cout_demande_reference'), 3300),
      'priorite', app.setting_enabled('priorite_moins_servi'),
      'metiers', coalesce((
        select json_agg(json_build_object('code', t.code, 'label', t.label) order by t.sort_order)
        from public.trades t where t.active), '[]'::json),
      'artisans', coalesce((
        select json_agg(json_build_object(
          'id', a.id,
          'nom', a.nom,
          'code_postal', a.code_postal,
          'ville', a.ville,
          'metiers', coalesce((
            select json_agg(t.trade_code order by tr.sort_order)
            from public.artisan_trades t join public.trades tr on tr.code = t.trade_code
            where t.artisan_id = a.id), '[]'::json),
          'valide_le', (a.valide_le at time zone 'Europe/Paris')::date,
          'objectif', coalesce(a.objectif_propre, v_default),
          'essai', coalesce(a.abonnement = 'trialing', false),
          'essai_fin', (a.trial_end at time zone 'Europe/Paris')::date,
          'en_pause', a.paused,
          'absent', app.artisan_absent(a.id, v_today),
          'visible', app.artisan_is_visible(a.id),
          'recues', coalesce((
            select json_object_agg(x.trade_code, x.n)
            from (
              select r.trade_code, count(*) as n
              from reqs r
              where r.artisan_id = a.id and not r.directe and r.created_at >= v_start
                and r.trade_code is not null
              group by r.trade_code
            ) x), '{}'::json),
          'directes', (select count(*) from reqs r
                       where r.artisan_id = a.id and r.directe and r.created_at >= v_start),
          'recues_30j', (select count(*) from reqs r
                         where r.artisan_id = a.id and not r.directe and r.created_at >= v_recent),
          'derniere', (select (max(r.created_at) at time zone 'Europe/Paris')::date from reqs r
                       where r.artisan_id = a.id and not r.directe)
        ) order by a.nom)
        from arts a
      ), '[]'::json),
      'demandes', coalesce((
        select json_agg(json_build_object(
          'jour', g.jour,
          'metier', g.trade_code,
          'code_postal', g.code_postal,
          'campagne', g.campaign_id,
          'n', g.n,
          'artisans', g.artisans
        ) order by g.jour)
        from groupes g
      ), '[]'::json),
      'campagnes', coalesce((
        select json_agg(json_build_object(
          'id', c.id,
          'code', c.code,
          'nom', c.nom,
          'canal', c.canal,
          'metier', c.trade_code,
          'secteur', c.secteur,
          'budget_jour', c.budget_jour,
          'statut', c.statut,
          'lien', c.lien,
          'notes', c.notes,
          'cree_le', (c.created_at at time zone 'Europe/Paris')::date,
          'jours', coalesce((
            select json_agg(json_build_object('jour', d.jour, 'depense', d.depense, 'clics', d.clics)
                            order by d.jour)
            from public.ad_campaign_days d
            where d.campaign_id = c.id and d.jour >= v_month and d.jour < v_next), '[]'::json),
          'depense_totale', (select coalesce(sum(d.depense), 0) from public.ad_campaign_days d
                             where d.campaign_id = c.id),
          'projets', (select count(*) from public.ad_campaign_attributions att
                      where att.campaign_id = c.id
                        and att.created_at >= v_start and att.created_at < v_end)
        ) order by c.created_at)
        from public.ad_campaigns c
      ), '[]'::json)
    )
  );
end;
$$;
revoke execute on function public.admin_control_tower(date) from public, anon;
grant execute on function public.admin_control_tower(date) to authenticated;
