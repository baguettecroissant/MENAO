-- Terrain des conseillers (F-324, ADR 0510) : la carte et la liste partent du secteur du conseiller.
-- Avant, la carte prenait les 500 premiers prospects par ordre alphabétique des communes (Aiglun,
-- Amirat, Andon, Antibes…) : un conseiller niçois ne voyait ni Nice ni ses propres prospects.
-- - app.commercial_home_point : centre de mes prospects suivis, sinon de ma zone ;
-- - commercial_prospects : sans « près de moi », tri par distance à ce point (tranches d'un km) ;
-- - commercial_prospect_map : points de la partie affichée de la carte, mes prospects toujours un
--   par un, les autres regroupés en pastilles au-delà de 600 dans le cadre.

create or replace function app.commercial_home_point(p_commercial uuid)
returns extensions.geography
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (
      select extensions.st_centroid(extensions.st_collect(p.location::extensions.geometry))::extensions.geography
      from public.prospect_follows f
      join public.prospects p on p.id = f.prospect_id
      where f.commercial_id = p_commercial and p.location is not null
    ),
    (
      select extensions.st_centroid(extensions.st_collect(p.location::extensions.geometry))::extensions.geography
      from public.commercials c
      cross join lateral unnest(c.zone_codes_postaux) as z (code)
      join public.prospects p on p.code_postal like z.code || '%'
      where c.id = p_commercial and p.location is not null
    )
  )
$$;
revoke execute on function app.commercial_home_point(uuid) from public, anon, authenticated;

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

revoke execute on function public.commercial_prospects(text, text, int, int, text[], double precision, double precision)
  from public, anon;
grant execute on function public.commercial_prospects(text, text, int, int, text[], double precision, double precision)
  to authenticated;

create function public.commercial_prospect_map(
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

revoke execute on function public.commercial_prospect_map(text, text, text[], double precision, double precision,
  double precision, double precision) from public, anon;
grant execute on function public.commercial_prospect_map(text, text, text[], double precision, double precision,
  double precision, double precision) to authenticated;
