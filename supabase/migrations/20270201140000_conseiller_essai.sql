-- Conseiller d'essai (F-462, ADR 0625) : un compte commercial rempli de vraies entreprises du 06 et
-- d'artisans fictifs, pour montrer l'espace. Il voit ses propres chiffres ; il ne compte pas dans
-- ceux de l'équipe et ne réserve aucune entreprise aux vrais conseillers :
-- - ses suivis sont invisibles pour les autres, et laissent la place au premier qui suit l'entreprise ;
-- - il ne reçoit pas les contacts chauds d'un secteur et n'apparaît pas au classement des autres ;
-- - son rythme compte ses artisans d'essai (codes d'essai, ADR 0392), exclus partout ailleurs.

alter table public.commercials add column compte_essai boolean not null default false;
comment on column public.commercials.compte_essai is
  'Compte de démonstration : hors des chiffres de l''équipe, ne réserve aucune entreprise (ADR 0625).';

create function app.commercial_is_trial(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.commercials c where c.id = p_id and c.compte_essai)
$$;
revoke execute on function app.commercial_is_trial(uuid) from public, anon, authenticated;

/** Retire le suivi d'un conseiller d'essai quand un vrai conseiller prend l'entreprise. */
create function app.release_trial_follow(p_prospect uuid, p_me uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.prospect_follows f
  where f.prospect_id = p_prospect and f.commercial_id <> p_me
    and app.commercial_is_trial(f.commercial_id) and not app.commercial_is_trial(p_me)
$$;
revoke execute on function app.release_trial_follow(uuid, uuid) from public, anon, authenticated;

create or replace function app.pace_validations()
returns table (commercial_id uuid, semaine date, valides bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select v.commercial_id, date_trunc('week', v.valide_le at time zone 'Europe/Paris')::date, count(*)
  from (
    select l.commercial_id, l.valide_le from app.launch_artisans() l
    union all
    -- Artisans d'essai : seulement pour le conseiller d'essai qui les a inscrits.
    select ca.commercial_id, min(r.created_at)
    from public.commercial_attributions ca
    join public.commercials c on c.id = ca.commercial_id and c.compte_essai
    join public.artisans a on a.id = ca.artisan_id and a.compte_essai
    join public.artisan_reviews r on r.artisan_id = a.id and r.decision = 'valide'
    group by ca.commercial_id, ca.artisan_id
  ) v
  where v.valide_le is not null and v.commercial_id is not null
  group by 1, 2
$$;

create or replace function public.commercial_prospects(
  p_search text default null,
  p_filter text default 'tous',
  p_limit int default 50,
  p_offset int default 0,
  p_ape text[] default null,
  p_lat double precision default null,
  p_lng double precision default null
)
returns table (
  id uuid,
  nom text,
  ape_code text,
  commune text,
  code_postal text,
  lon double precision,
  lat double precision,
  rge boolean,
  mine boolean,
  followed_by_other boolean,
  status public.prospect_status,
  next_action_at timestamptz,
  stage text,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
  v_filter text := case when p_filter in ('miens', 'relances', 'libres', 'zone') then p_filter else 'tous' end;
  -- Motifs LIKE des codes de ma zone (chiffres seulement : rien à échapper).
  v_zone text[] := array(
    select z.code || '%'
    from public.commercials c
    cross join lateral unnest(c.zone_codes_postaux) as z (code)
    where c.id = v_me
  );
  v_like text := app.admin_like(left(p_search, 100));
  v_cp text := case when btrim(coalesce(p_search, '')) ~ '^[0-9]{1,5}$' then btrim(p_search) end;
  -- Point de départ du tri « près de moi » : jamais enregistré (comme la tournée).
  v_point extensions.geography := case
    when p_lat between -90 and 90 and p_lng between -180 and 180
      then extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
  end;
  v_tomorrow timestamptz := (date_trunc('day', now() at time zone 'Europe/Paris') + interval '1 day')
    at time zone 'Europe/Paris';
  -- Sans position : autour de son secteur (ADR 0510), plus par ordre alphabétique des communes.
  v_home extensions.geography := case
    when v_point is null and v_filter not in ('miens', 'relances') then app.commercial_home_point(v_me)
  end;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  return query
  with filtered as (
    select p.id as pid, coalesce(p.enseigne, p.denomination) as pnom, p.ape_code as pape,
      p.commune as pcommune, p.code_postal as pcp, p.location as ploc, p.rge as prge, p.siren as psiren,
      f.commercial_id as fcom, f.status as fstatus, f.next_action_at as fnext
    from public.prospects p
    left join public.prospect_follows f on f.prospect_id = p.id
      -- Suivi par un conseiller d'essai : libre pour les autres (ADR 0625).
      and (f.commercial_id = v_me or not app.commercial_is_trial(f.commercial_id))
    where (
        v_like is null
        or p.denomination ilike v_like
        or p.enseigne ilike v_like
        or p.commune ilike v_like
        or p.code_postal like v_cp || '%'
      )
      -- Métiers choisis (codes APE, les deux formes) ; vide : tous.
      and (coalesce(cardinality(p_ape), 0) = 0 or p.ape_code = any (p_ape))
      and case v_filter
        when 'miens' then f.commercial_id = v_me
        when 'relances' then f.commercial_id = v_me and f.next_action_at < v_tomorrow
        when 'libres' then f.prospect_id is null
        when 'zone' then cardinality(v_zone) = 0 or p.code_postal like any (v_zone)
        else true
      end
  ),
  page as (
    select x.*,
      count(*) over () as cnt,
      row_number() over (order by
        case when v_filter in ('miens', 'relances') then x.fnext end asc nulls last,
        case when v_point is not null then extensions.st_distance(x.ploc, v_point) end asc nulls last,
        -- Par tranches d'un kilomètre : à distance égale, l'ordre des communes et des noms reste.
        case when v_home is not null then floor(extensions.st_distance(x.ploc, v_home) / 1000) end
          asc nulls last,
        case when v_filter not in ('miens', 'relances') then x.pcommune end asc nulls last,
        x.pnom, x.pid) as rn
    from filtered x
    order by rn
    limit greatest(1, least(coalesce(p_limit, 50), 500))
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select pg.pid, pg.pnom, pg.pape, pg.pcommune, pg.pcp,
    extensions.st_x(pg.ploc::extensions.geometry), extensions.st_y(pg.ploc::extensions.geometry),
    pg.prge,
    coalesce(pg.fcom = v_me, false),
    coalesce(pg.fcom <> v_me, false),
    case when pg.fcom = v_me then pg.fstatus end,
    case when pg.fcom = v_me then pg.fnext end,
    app.prospect_stage(pg.psiren),
    pg.cnt
  from page pg
  order by pg.rn;
end;
$$;

create or replace function public.commercial_prospect(p_id uuid)
returns table (
  id uuid,
  siret text,
  nom text,
  denomination text,
  enseigne text,
  ape_code text,
  nature_juridique text,
  date_creation date,
  tranche_effectif text,
  adresse text,
  code_postal text,
  commune text,
  lon double precision,
  lat double precision,
  rge boolean,
  est_siege boolean,
  mine boolean,
  followed_by_other boolean,
  status public.prospect_status,
  next_action_at timestamptz,
  phone text,
  notes text,
  stage text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  return query
  select p.id, p.siret, coalesce(p.enseigne, p.denomination), p.denomination, p.enseigne, p.ape_code,
    p.nature_juridique, p.date_creation, p.tranche_effectif, p.adresse, p.code_postal, p.commune,
    extensions.st_x(p.location::extensions.geometry), extensions.st_y(p.location::extensions.geometry),
    p.rge, p.est_siege,
    coalesce(f.commercial_id = v_me, false),
    coalesce(f.commercial_id <> v_me, false),
    case when f.commercial_id = v_me then f.status end,
    case when f.commercial_id = v_me then f.next_action_at end,
    case when f.commercial_id = v_me then f.phone end,
    case when f.commercial_id = v_me then f.notes end,
    app.prospect_stage(p.siren)
  from public.prospects p
  left join public.prospect_follows f on f.prospect_id = p.id
      -- Suivi par un conseiller d'essai : libre pour les autres (ADR 0625).
      and (f.commercial_id = v_me or not app.commercial_is_trial(f.commercial_id))
  where p.id = p_id;
end;
$$;

create or replace function public.commercial_prospect_map(
  p_filter text default 'tous',
  p_search text default null,
  p_ape text[] default null,
  p_west double precision default null,
  p_south double precision default null,
  p_east double precision default null,
  p_north double precision default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
  v_filter text := case when p_filter in ('miens', 'relances', 'libres', 'zone') then p_filter else 'tous' end;
  v_zone text[] := array(
    select z.code || '%'
    from public.commercials c
    cross join lateral unnest(c.zone_codes_postaux) as z (code)
    where c.id = v_me
  );
  v_like text := app.admin_like(left(p_search, 100));
  v_cp text := case when btrim(coalesce(p_search, '')) ~ '^[0-9]{1,5}$' then btrim(p_search) end;
  v_tomorrow timestamptz := (date_trunc('day', now() at time zone 'Europe/Paris') + interval '1 day')
    at time zone 'Europe/Paris';
  v_box extensions.geometry;
  v_west double precision;
  v_south double precision;
  v_east double precision;
  v_north double precision;
  v_cell double precision;
  v_result jsonb;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;

  if p_west between -180 and 180 and p_east between -180 and 180 and p_south between -85 and 85
     and p_north between -85 and 85 and p_west < p_east and p_south < p_north then
    v_box := extensions.st_makeenvelope(p_west, p_south, p_east, p_north, 4326);
  else
    -- Premier affichage : mes prospects suivis, sinon ma zone, sinon la Côte d'Azur.
    v_box := coalesce(
      (
        select extensions.st_expand(extensions.st_extent(p.location::extensions.geometry)::extensions.geometry, 0.02)
        from public.prospect_follows f
        join public.prospects p on p.id = f.prospect_id
        where f.commercial_id = v_me and p.location is not null
      ),
      (
        select extensions.st_expand(extensions.st_extent(p.location::extensions.geometry)::extensions.geometry, 0.02)
        from public.prospects p
        where cardinality(v_zone) > 0 and p.code_postal like any (v_zone) and p.location is not null
      ),
      extensions.st_makeenvelope(6.85, 43.5, 7.55, 43.85, 4326)
    );
  end if;
  v_west := extensions.st_xmin(v_box);
  v_south := extensions.st_ymin(v_box);
  v_east := extensions.st_xmax(v_box);
  v_north := extensions.st_ymax(v_box);
  -- Une pastille par case d'une grille de 14 colonnes environ.
  v_cell := greatest((v_east - v_west) / 14, 0.0005);

  with rows as (
    select p.id as pid, coalesce(p.enseigne, p.denomination) as pnom,
      extensions.st_x(p.location::extensions.geometry) as lon,
      extensions.st_y(p.location::extensions.geometry) as lat,
      case when f.commercial_id = v_me then 'mine' when f.commercial_id is not null then 'other' else 'free' end
        as kind
    from public.prospects p
    left join public.prospect_follows f on f.prospect_id = p.id
      -- Suivi par un conseiller d'essai : libre pour les autres (ADR 0625).
      and (f.commercial_id = v_me or not app.commercial_is_trial(f.commercial_id))
    where p.location operator(extensions.&&) v_box::extensions.geography
      and (
        v_like is null
        or p.denomination ilike v_like
        or p.enseigne ilike v_like
        or p.commune ilike v_like
        or p.code_postal like v_cp || '%'
      )
      and (coalesce(cardinality(p_ape), 0) = 0 or p.ape_code = any (p_ape))
      and case v_filter
        when 'miens' then f.commercial_id = v_me
        when 'relances' then f.commercial_id = v_me and f.next_action_at < v_tomorrow
        when 'libres' then f.prospect_id is null
        when 'zone' then cardinality(v_zone) = 0 or p.code_postal like any (v_zone)
        else true
      end
  ),
  counts as (
    select count(*) filter (where kind = 'mine') as mine,
      count(*) filter (where kind = 'free') as free,
      count(*) filter (where kind = 'other') as other
    from rows
  ),
  points as (
    -- Mes prospects : toujours un par un.
    select r.kind, jsonb_build_object('id', r.pid, 'nom', r.pnom, 'lon', r.lon, 'lat', r.lat,
      'kind', r.kind, 'n', 1) as pt
    from rows r
    where r.kind = 'mine'
    union all
    select r.kind, jsonb_build_object('id', r.pid, 'nom', r.pnom, 'lon', r.lon, 'lat', r.lat,
      'kind', r.kind, 'n', 1)
    from rows r, counts c
    where r.kind <> 'mine' and c.free + c.other <= 600
    union all
    -- Au-delà de 600 : une pastille par case (le point seul quand la case n'en a qu'un).
    select case when count(*) = 1 then (array_agg(r.kind))[1] else 'cluster' end,
      case when count(*) = 1 then jsonb_build_object('id', (array_agg(r.pid))[1],
          'nom', (array_agg(r.pnom))[1], 'lon', avg(r.lon), 'lat', avg(r.lat),
          'kind', (array_agg(r.kind))[1], 'n', 1)
        else jsonb_build_object('id', null, 'nom', null, 'lon', avg(r.lon), 'lat', avg(r.lat),
          'kind', 'cluster', 'n', count(*)) end
    from rows r, counts c
    where r.kind <> 'mine' and c.free + c.other > 600
    group by floor((r.lon - v_west) / v_cell), floor((r.lat - v_south) / v_cell)
  )
  select jsonb_build_object(
    'box', jsonb_build_array(v_west, v_south, v_east, v_north),
    'counts', (select jsonb_build_object('mine', c.mine, 'free', c.free, 'other', c.other) from counts c),
    -- Mes prospects en dernier : dessinés au-dessus.
    'points', coalesce((select jsonb_agg(x.pt order by x.kind = 'mine') from points x), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.commercial_follow_prospect(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
  v_owner uuid;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  perform 1 from public.prospects p where p.id = p_id for key share;
  if not found then
    raise exception 'Prospect introuvable.' using errcode = '22023';
  end if;
  perform app.release_trial_follow(p_id, v_me);
  insert into public.prospect_follows (prospect_id, commercial_id)
  values (p_id, v_me)
  on conflict (prospect_id) do nothing;
  select f.commercial_id into v_owner from public.prospect_follows f where f.prospect_id = p_id;
  if v_owner is distinct from v_me then
    raise exception 'Déjà suivi par un collègue.' using errcode = '22023';
  end if;
end;
$$;

create or replace function app.sector_commercials(p_postal text)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(c.id order by c.id), '{}')
  from public.commercials c
  where p_postal is not null and c.status = 'actif' and not c.compte_essai
    and exists (select 1 from unnest(c.zone_codes_postaux) z where p_postal like z || '%')
$$;

create or replace function public.commercial_pace()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_week date := date_trunc('week', v_today)::date;
  v_settings public.launch_settings;
  v_commercial public.commercials;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  select * into v_settings from public.launch_settings;
  select * into v_commercial from public.commercials where id = v_me;
  return jsonb_build_object(
    'today', v_today,
    'settings', app.pace_settings_json(v_settings),
    'me', jsonb_build_object(
      'debut', app.commercial_start(v_commercial.created_at),
      'rythme_semaine', v_commercial.rythme_semaine,
      'weeks', app.pace_weeks(v_me, v_week),
      'en_verification', (
        select count(*) from public.commercial_attributions ca
        join public.artisans a on a.id = ca.artisan_id
        where ca.commercial_id = v_me and a.status = 'en_verification'
      )
    ),
    'equipe', jsonb_build_object(
      'valides', (select count(*) from app.launch_artisans() l where l.valide_le is not null)
    ),
    'classement', case when v_settings.classement_visible then (
      select coalesce(jsonb_agg(jsonb_build_object(
          'nom', app.short_person_name(r.nom), 'moi', r.id = v_me,
          'valides', r.valides, 'semaines', r.semaines
        ) order by r.nom), '[]'::jsonb)
      from (
        select c.id, c.nom,
          count(distinct w.semaine) as semaines,
          coalesce(sum(v.valides), 0) as valides
        from public.commercials c
        cross join lateral (
          select (v_week - 7 * g)::date as semaine from generate_series(1, 4) as g
        ) w
        left join app.pace_validations() v on v.commercial_id = c.id and v.semaine = w.semaine
        where c.status = 'actif' and (c.id = v_me or not c.compte_essai)
          and w.semaine >= date_trunc('week', app.commercial_start(c.created_at))::date
        group by c.id, c.nom
      ) r
    ) end
  );
end;
$$;

create or replace function public.commercial_tour_candidates(
  p_lat double precision,
  p_lng double precision,
  p_ape text[],
  p_radius_m int default 3500
)
returns table (
  id uuid,
  nom text,
  ape_code text,
  adresse text,
  commune text,
  lat double precision,
  lng double precision,
  rge boolean,
  tranche_effectif text,
  date_creation date,
  mine boolean,
  distance_m int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
  v_zone text[] := array(
    select z.code || '%'
    from public.commercials c
    cross join lateral unnest(c.zone_codes_postaux) as z (code)
    where c.id = v_me
  );
  v_point extensions.geography;
  v_radius int := greatest(200, least(coalesce(p_radius_m, 3500), 10000));
  v_tomorrow timestamptz := (date_trunc('day', now() at time zone 'Europe/Paris') + interval '1 day')
    at time zone 'Europe/Paris';
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  if p_lat is null or p_lng is null or abs(p_lat) > 90 or abs(p_lng) > 180 then
    raise exception 'Point de départ invalide.' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_ape), 0) = 0 or cardinality(p_ape) > 40 then
    raise exception 'Choisissez au moins un métier.' using errcode = '22023';
  end if;
  v_point := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  return query
  select p.id, coalesce(p.enseigne, p.denomination), p.ape_code, p.adresse, p.commune,
    extensions.st_y(p.location::extensions.geometry), extensions.st_x(p.location::extensions.geometry),
    p.rge, p.tranche_effectif, p.date_creation,
    f.commercial_id is not null,
    round(extensions.st_distance(p.location, v_point))::int
  from public.prospects p
  left join public.prospect_follows f on f.prospect_id = p.id
    and (f.commercial_id = v_me or not app.commercial_is_trial(f.commercial_id))
  where p.location is not null
    and extensions.st_dwithin(p.location, v_point, v_radius)
    and p.ape_code = any (p_ape)
    and (
      (f.prospect_id is null
        and app.prospect_stage(p.siren) is null
        and (cardinality(v_zone) = 0 or p.code_postal like any (v_zone)))
      or (f.commercial_id = v_me and f.status = 'a_contacter'
        and (f.next_action_at is null or f.next_action_at < v_tomorrow))
    )
  order by extensions.st_distance(p.location, v_point), p.id
  limit 120;
end;
$$;

create or replace function public.commercial_start_tour(
  p_prospects uuid[],
  p_metiers text[],
  p_duree text,
  p_distance_m int
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
  v_tour uuid;
  v_previous uuid;
  v_pos int := 0;
  v_pid uuid;
  v_siren text;
  v_owner uuid;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_prospects), 0) = 0 or cardinality(p_prospects) > 30 then
    raise exception 'Une tournée compte de 1 à 30 arrêts.' using errcode = '22023';
  end if;
  if p_duree is null or p_duree not in ('court', 'matinee', 'journee') then
    raise exception 'Durée inconnue.' using errcode = '22023';
  end if;
  if cardinality(coalesce(p_metiers, '{}')) > 11 then
    raise exception 'Trop de métiers.' using errcode = '22023';
  end if;
  select t.id into v_previous from public.commercial_tours t
  where t.commercial_id = v_me and t.status = 'en_cours' for update;
  if v_previous is not null then
    perform app.end_commercial_tour(v_previous);
  end if;
  insert into public.commercial_tours (commercial_id, metiers, duree, distance_m)
  values (v_me, coalesce(p_metiers, '{}'), p_duree, greatest(0, least(coalesce(p_distance_m, 0), 200000)))
  returning id into v_tour;
  foreach v_pid in array p_prospects loop
    continue when v_pid is null
      or exists (select 1 from public.commercial_tour_stops s where s.tour_id = v_tour and s.prospect_id = v_pid);
    select p.siren into v_siren from public.prospects p where p.id = v_pid for key share;
    continue when v_siren is null;
    perform app.release_trial_follow(v_pid, v_me);
    select f.commercial_id into v_owner from public.prospect_follows f where f.prospect_id = v_pid;
    if v_owner is null then
      continue when app.prospect_stage(v_siren) is not null;
      insert into public.prospect_follows (prospect_id, commercial_id) values (v_pid, v_me)
      on conflict (prospect_id) do nothing;
      continue when not found;
      v_pos := v_pos + 1;
      insert into public.commercial_tour_stops (tour_id, position, prospect_id, suivi_cree)
      values (v_tour, v_pos, v_pid, true);
    elsif v_owner = v_me then
      v_pos := v_pos + 1;
      insert into public.commercial_tour_stops (tour_id, position, prospect_id)
      values (v_tour, v_pos, v_pid);
    end if;
  end loop;
  if v_pos = 0 then
    raise exception 'Ces prospects ne sont plus libres.' using errcode = '22023';
  end if;
  return v_tour;
end;
$$;
