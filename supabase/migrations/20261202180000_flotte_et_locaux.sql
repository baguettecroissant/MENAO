-- Flotte cible, présence par secteur et artisans locaux d'abord (F-226, ADR 0425).
--
-- 1. Secteurs complétés : chaque code postal des Alpes-Maritimes appartient à un secteur et à un
--    seul (packages/core/src/commercial-sectors.ts). Les zones des commerciaux qui reprenaient un
--    ancien secteur sont mises à jour.
-- 2. Tour de contrôle : la zone d'intervention de chaque artisan est renvoyée, pour le compter dans
--    chaque secteur qu'il couvre (packages/core/src/control-tower.ts, `sectorShares`).
-- 3. Classement : à disponibilité égale, un artisan local (installé à moins de 15 km du chantier,
--    réglage `classement_rayon_local_km`) passe devant un artisan qui vient de plus loin.

insert into public.platform_settings (key, value) values
  -- Rayon des artisans locaux dans le classement, en kilomètres (0 : règle coupée).
  ('classement_rayon_local_km', '15');

-- ---------------------------------------------------------------------------
-- Zones des commerciaux : anciens secteurs → secteurs complétés
-- ---------------------------------------------------------------------------
update public.commercials c
set zone_codes_postaux = m.nouveau
from (values
  (array['06000', '06100', '06200', '06260', '06300', '06420', '06450', '06470', '06510', '06610', '06670', '06700', '06710', '06790', '06830']::text[],
   array['06000', '06100', '06200', '06260', '06300', '06420', '06450', '06470', '06510', '06610', '06670', '06700', '06710', '06790', '06830', '06340', '06390', '06440', '06730', '06690', '06950', '06910', '06660']::text[]),
  (array['06130', '06140', '06250', '06370', '06460', '06520', '06530', '06550', '06560', '06580', '06620', '06650', '06740', '06810']::text[],
   array['06130', '06250', '06370', '06460', '06520', '06530', '06550', '06560', '06580', '06620', '06650', '06740', '06810', '06330', '06750', '06850']::text[])
) as m (ancien, nouveau)
where (select array_agg(z.code order by z.code) from unnest(c.zone_codes_postaux) as z (code)) = m.ancien;

-- ---------------------------------------------------------------------------
-- Classement : artisans locaux d'abord, à disponibilité égale
-- ---------------------------------------------------------------------------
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
  -- Rayon des artisans locaux, en kilomètres (0 : la règle est coupée).
  v_local integer := coalesce(
    (select (s.value #>> '{}')::integer from public.platform_settings s
     where s.key = 'classement_rayon_local_km'), 15);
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
      -- Artisan local (ADR 0425) : installé à moins de `classement_rayon_local_km` du chantier, ou
      -- qui a choisi ses communes une par une (pas d'adresse de départ dans ce mode).
      (v_local <= 0 or v_point is null
        or (a.base_location is not null
            and extensions.st_dwithin(a.base_location, v_point, v_local * 1000))
        or (a.zone_mode = 'communes' and a.base_location is null)) as proche,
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
  -- locaux avant ceux qui viennent de loin (ADR 0425), puis les artisans en essai sous leur objectif
  -- de demandes, le moins servi en premier (ADR 0420), puis l'ordre au mérite : Score MENAO
  -- (ADR 0155), date de disponibilité, distance et tirage propre au projet.
  merite as (
    select c.*, row_number() over (
      order by c.large, c.dispo desc, c.proche desc, (c.servi is null), c.servi, c.score desc,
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
-- Tour de contrôle : zone d'intervention de chaque artisan
-- ---------------------------------------------------------------------------
create or replace function public.admin_control_tower(p_month date default null)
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
        a.zone_mode, a.radius_km, a.base_location,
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
      'rayon_local', coalesce(
        (select (s.value #>> '{}')::integer from public.platform_settings s
         where s.key = 'classement_rayon_local_km'), 15),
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
          -- Zone d'intervention : la tour répartit l'artisan entre les secteurs couverts (ADR 0425).
          'zone', json_build_object(
            'mode', a.zone_mode,
            'rayon_km', a.radius_km,
            'lat', case when a.base_location is not null
              then round(extensions.st_y(a.base_location::extensions.geometry)::numeric, 4) end,
            'lng', case when a.base_location is not null
              then round(extensions.st_x(a.base_location::extensions.geometry)::numeric, 4) end,
            'communes', coalesce((
              select json_agg(z.code_insee order by z.code_insee)
              from public.artisan_zones z where z.artisan_id = a.id), '[]'::json),
            'departements', coalesce((
              select json_agg(tt.departement_code order by tt.departement_code)
              from public.artisan_territories tt
              where tt.artisan_id = a.id and tt.departement_code is not null), '[]'::json),
            'regions', coalesce((
              select json_agg(tt.region_code order by tt.region_code)
              from public.artisan_territories tt
              where tt.artisan_id = a.id and tt.region_code is not null), '[]'::json)
          ),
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
