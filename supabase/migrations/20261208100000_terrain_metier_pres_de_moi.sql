-- Terrain des conseillers (ADR 0452) : la liste des prospects se filtre par métier (codes APE,
-- comme la tournée) et se trie « près de moi » (position du téléphone, jamais enregistrée). Les
-- relances et « mes prospects » gardent leur ordre par prochaine action.
drop function public.commercial_prospects(text, text, int, int);

create function public.commercial_prospects(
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
