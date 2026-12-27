-- F-419 (ADR 0587) : artisans visibles d'un métier, pour toutes les communes pilotes, en une lecture.
-- Le site posait la question ville par ville (210 fois par construction, plusieurs fois chacune) :
-- première charge de la base. Mêmes règles et même ordre que public_artisans_for_commune, gardée
-- pour les versions déjà en ligne. Les règles de visibilité ne sont calculées que pour les artisans
-- du métier, une seule fois chacun.

create function public.public_artisans_for_trade(p_trade_code text, p_limit integer default 12)
returns table (
  code_insee text,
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
  specialties jsonb,
  verified boolean,
  feminine boolean
)
language plpgsql
stable
security definer
set search_path to ''
as $function$
#variable_conflict use_column
declare
  v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  return query
  with candidats as materialized (
    -- Le métier d'abord : les règles suivantes, plus coûteuses, ne voient que ces artisans.
    select a.id
    from public.artisan_trades t
    join public.artisans a on a.id = t.artisan_id
    where t.trade_code = p_trade_code and a.status = 'valide' and not a.paused
  ),
  visibles as materialized (
    select c.id from candidats c
    where app.artisan_is_visible(c.id) and not app.artisan_absent(c.id, v_today)
  ),
  places as materialized (
    select
      co.code_insee,
      a.id,
      row_number() over (
        partition by co.code_insee
        order by
          a.zone_mode in ('regions', 'france'),
          (a.available_from is null or a.available_from <= v_today) desc,
          a.available_from nulls first,
          md5(p_trade_code || co.code_insee || a.id::text)
      ) as rang
    from visibles v
    join public.artisans a on a.id = v.id
    join public.communes co on co.pilote
    where (a.zone_mode = 'communes' and exists (
        select 1 from public.artisan_zones z where z.artisan_id = a.id and z.code_insee = co.code_insee
      ))
      or (a.zone_mode = 'rayon' and co.location is not null and a.base_location is not null
        and extensions.st_dwithin(a.base_location, co.location, a.radius_km * 1000))
      or app.artisan_couvre_territoire(a.id, a.zone_mode, co.code_insee)
  ),
  retenus as materialized (
    select p.code_insee, p.id, p.rang from places p
    where p.rang <= least(greatest(coalesce(p_limit, 12), 1), 50)
  ),
  fiches as materialized (
    select
      a.id,
      coalesce(pr.first_name, a.nom_commercial, a.raison_sociale) as display_name,
      pr.avatar_path,
      a.experience_years,
      a.zone_mode,
      a.radius_km,
      app.base_commune(a.base_label) as zone_city,
      app.artisan_zone_labels(a.id, a.zone_mode) as zone_communes,
      (a.available_from is null or a.available_from <= v_today) as available_now,
      a.available_from,
      (
        select coalesce(jsonb_agg(jsonb_build_object('code', w.code, 'label', w.label) order by w.sort_order), '[]')
        from public.artisan_work_types aw
        join public.work_types w on w.code = aw.work_type_code
        where aw.artisan_id = a.id and w.trade_code = p_trade_code and w.active
      ) as specialties,
      app.artisan_verified_badge(a.id) as verified,
      coalesce(a.metier_feminin, false) as feminine
    from public.artisans a
    left join public.profiles pr on pr.user_id = a.user_id
    where a.id in (select r.id from retenus r)
  )
  select
    r.code_insee, f.id, f.display_name, f.avatar_path, f.experience_years, f.zone_mode, f.radius_km,
    f.zone_city, f.zone_communes, f.available_now, f.available_from, f.specialties, f.verified, f.feminine
  from retenus r
  join fiches f on f.id = r.id
  order by r.code_insee, r.rang;
end;
$function$;

revoke all on function public.public_artisans_for_trade(text, integer) from public;
grant execute on function public.public_artisans_for_trade(text, integer) to anon, authenticated, service_role;
