-- F-226 : artisans locaux d'abord dans le classement, à disponibilité égale (ADR 0425, réglage
-- `classement_rayon_local_km`), et zone d'intervention renvoyée par la tour de contrôle.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, raw_app_meta_data, raw_user_meta_data) values
  ('f2290000-0000-4000-8000-000000000001', null, true, '{}', '{}'),
  ('f2290000-0000-4000-8000-000000000002', 'locaux.admin@example.test', false, '{"role":"admin"}', '{}');
insert into auth.users (id, email, is_anonymous, raw_app_meta_data, raw_user_meta_data)
select ('f22a0000-0000-4000-8000-00000000000' || n)::uuid, 'locaux.a' || n || '@example.test', false,
  '{"role":"artisan"}', '{}'
from generate_series(1, 3) n;

create function pg_temp.connecter(uid uuid, app_role text, niveau text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', niveau, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
create function pg_temp.artisan(n int) returns uuid language sql as $$
  select ('f22b0000-0000-4000-8000-00000000000' || n)::uuid
$$;
create function pg_temp.classement() returns text language sql as $$
  select string_agg(m.display_name, ' > ')
  from app.match_artisans_core('f22c0000-0000-4000-8000-000000000001', 5) with ordinality as m
$$;

-- Trois plombiers visibles, pour un chantier à Cannes :
-- 1. LOCAL : installé à Cannes, rayon de 30 km ;
-- 2. LOIN : installé à Nice (à plus de 15 km), couvre tout le département, très bien noté ;
-- 3. COMMUNES : a choisi Cannes dans ses communes (pas d'adresse de départ).
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, radius_km, base_location, base_label,
  connect_charges_enabled, paused) values
  (pg_temp.artisan(1), 'f22a0000-0000-4000-8000-000000000001', 'valide', 'LOCAL', 'rayon', 30,
   'SRID=4326;POINT(7.017 43.552)', 'Cannes', true, false),
  (pg_temp.artisan(2), 'f22a0000-0000-4000-8000-000000000002', 'valide', 'LOIN', 'departements', null,
   'SRID=4326;POINT(7.262 43.71)', 'Nice', true, false),
  (pg_temp.artisan(3), 'f22a0000-0000-4000-8000-000000000003', 'valide', 'COMMUNES', 'communes', null,
   null, null, true, false);
insert into public.artisan_trades (artisan_id, trade_code) select pg_temp.artisan(n), 'plombier' from generate_series(1, 3) n;
insert into public.artisan_territories (artisan_id, departement_code) values (pg_temp.artisan(2), '06');
insert into public.artisan_zones (artisan_id, code_insee, nom) values (pg_temp.artisan(3), '06029', 'Cannes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status, trial_end)
select pg_temp.artisan(n), 'base', 'cus_loc_' || n, 'sub_loc_' || n, 'trialing', now() + interval '30 days'
from generate_series(1, 3) n;
insert into public.artisan_reviews (artisan_id, decision, created_at)
select pg_temp.artisan(n), 'valide', now() - interval '10 days' from generate_series(1, 3) n;
insert into public.artisan_scores (artisan_id, review_count, quality, delays, communication, value_for_money, global_score)
values (pg_temp.artisan(2), 10, 95, 95, 95, 95, 95);

insert into public.projects (id, user_id, description, trade_code, ville_code_insee, ville_nom, ville_location) values
  ('f22c0000-0000-4000-8000-000000000001', 'f2290000-0000-4000-8000-000000000001', 'Fuite sous l''évier',
   'plombier', '06029', 'Cannes', 'SRID=4326;POINT(7.017 43.552)');

-- Isolement : les autres artisans sont mis en pause ; la priorité au moins servi est coupée.
update public.artisans set paused = true where id::text not like 'f22b0000-%';
update public.platform_settings set value = 'false' where key = 'priorite_moins_servi';

-- ---------- Classement ----------
select is((select (value #>> '{}')::int from public.platform_settings where key = 'classement_rayon_local_km'), 15,
  'rayon des artisans locaux : 15 km par défaut');
select is(pg_temp.classement(), 'LOCAL > COMMUNES > LOIN',
  'les artisans locaux passent devant celui qui vient de loin, même mieux noté');

update public.platform_settings set value = '0' where key = 'classement_rayon_local_km';
select is(pg_temp.classement(), 'LOIN > LOCAL > COMMUNES',
  'règle coupée : retour à l''ordre au mérite (score)');

update public.platform_settings set value = '40' where key = 'classement_rayon_local_km';
select is(pg_temp.classement(), 'LOIN > LOCAL > COMMUNES',
  'rayon de 40 km : Nice devient local pour Cannes, le score départage');
update public.platform_settings set value = '15' where key = 'classement_rayon_local_km';

-- Disponible plus tard : le local ne passe jamais devant un artisan disponible tout de suite.
update public.artisans set available_from = (now() at time zone 'Europe/Paris')::date + 20 where id = pg_temp.artisan(1);
select is(pg_temp.classement(), 'COMMUNES > LOIN > LOCAL',
  'la disponibilité reste devant : le local indisponible passe après');
update public.artisans set available_from = null where id = pg_temp.artisan(1);

-- ---------- Tour de contrôle : zone d'intervention ----------
set local role authenticated;
select pg_temp.connecter('f2290000-0000-4000-8000-000000000002', 'admin', 'aal2');
select results_eq(
  $$ select a ->> 'nom', a -> 'zone' ->> 'mode', (a -> 'zone' ->> 'rayon_km')::int,
       (a -> 'zone' ->> 'lat')::numeric, (a -> 'zone' ->> 'lng')::numeric,
       a -> 'zone' -> 'communes' ->> 0, a -> 'zone' -> 'departements' ->> 0,
       json_array_length(a -> 'zone' -> 'regions')
     from json_array_elements(public.admin_control_tower() -> 'artisans') a
     where a ->> 'nom' in ('LOCAL', 'LOIN', 'COMMUNES') order by a ->> 'nom' $$,
  $$ values ('COMMUNES'::text, 'communes'::text, null::int, null::numeric, null::numeric, '06029'::text, null::text, 0),
            ('LOCAL'::text, 'rayon'::text, 30, 43.552, 7.017, null::text, null::text, 0),
            ('LOIN'::text, 'departements'::text, null::int, 43.71, 7.262, null::text, '06'::text, 0) $$,
  'zone de chaque artisan : mode, rayon, adresse de départ, communes et territoires');
reset role;

select * from finish();
rollback;
