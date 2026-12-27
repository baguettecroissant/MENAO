-- F-419 (ADR 0587) : tous les artisans d'un métier, commune par commune, en une seule lecture.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('ec810000-0000-4000-8000-000000000001', 'par.a1@example.test', '{"role":"artisan"}', '{"first_name":"Agathe"}'),
  ('ec810000-0000-4000-8000-000000000002', 'par.a2@example.test', '{"role":"artisan"}', '{"first_name":"Bruno"}'),
  ('ec810000-0000-4000-8000-000000000003', 'par.a3@example.test', '{"role":"artisan"}', '{}'),
  ('ec810000-0000-4000-8000-000000000004', 'par.support@example.test', '{"role":"support"}', '{}');

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

-- Isolement : artisans du seed hors visibilité pendant le test.
update public.artisans set connect_charges_enabled = false;

-- A1 : peintre, 20 km autour de Nice ; A2 : peintre à Antibes ; A3 : peintre sans abonnement.
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, base_label, base_location, radius_km,
  connect_charges_enabled) values
  ('ec811000-0000-4000-8000-000000000001', 'ec810000-0000-4000-8000-000000000001', 'valide', 'AGATHE PEINTURE', 'rayon',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', 20, true),
  ('ec811000-0000-4000-8000-000000000002', 'ec810000-0000-4000-8000-000000000002', 'valide', 'BRUNO PEINTURE', 'communes',
   null, null, null, true),
  ('ec811000-0000-4000-8000-000000000003', 'ec810000-0000-4000-8000-000000000003', 'valide', 'SANS ABONNEMENT', 'communes',
   null, null, null, true);
insert into public.artisan_trades (artisan_id, trade_code) values
  ('ec811000-0000-4000-8000-000000000001', 'peintre'), ('ec811000-0000-4000-8000-000000000002', 'peintre'),
  ('ec811000-0000-4000-8000-000000000003', 'peintre');
insert into public.artisan_zones (artisan_id, code_insee, nom) values
  ('ec811000-0000-4000-8000-000000000002', '06004', 'Antibes'), ('ec811000-0000-4000-8000-000000000003', '06004', 'Antibes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status, trial_end) values
  ('ec811000-0000-4000-8000-000000000001', 'base', 'cus_par_1', 'sub_par_1', 'trialing', now() + interval '30 days'),
  ('ec811000-0000-4000-8000-000000000002', 'base', 'cus_par_2', 'sub_par_2', 'trialing', now() + interval '30 days');


-- A4 : toute la France ; A5 : les Alpes-Maritimes, en pause ; A6 : Nice et Antibes, disponible
-- plus tard, au féminin.
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('ec810000-0000-4000-8000-000000000005', 'par.a4@example.test', '{"role":"artisan"}', '{"first_name":"Carla"}'),
  ('ec810000-0000-4000-8000-000000000006', 'par.a5@example.test', '{"role":"artisan"}', '{"first_name":"David"}'),
  ('ec810000-0000-4000-8000-000000000007', 'par.a6@example.test', '{"role":"artisan"}', '{"first_name":"Elsa"}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, connect_charges_enabled, paused, available_from,
  metier_feminin) values
  ('ec811000-0000-4000-8000-000000000004', 'ec810000-0000-4000-8000-000000000005', 'valide', 'CARLA PEINTURE', 'france',
   true, false, null, false),
  ('ec811000-0000-4000-8000-000000000005', 'ec810000-0000-4000-8000-000000000006', 'valide', 'DAVID PEINTURE', 'france',
   true, true, null, false),
  ('ec811000-0000-4000-8000-000000000006', 'ec810000-0000-4000-8000-000000000007', 'valide', 'ELSA PEINTURE', 'communes',
   true, false, current_date + 20, true);
insert into public.artisan_trades (artisan_id, trade_code) values
  ('ec811000-0000-4000-8000-000000000004', 'peintre'), ('ec811000-0000-4000-8000-000000000005', 'peintre'),
  ('ec811000-0000-4000-8000-000000000006', 'peintre'), ('ec811000-0000-4000-8000-000000000006', 'plaquiste');
insert into public.artisan_zones (artisan_id, code_insee, nom) values
  ('ec811000-0000-4000-8000-000000000006', '06004', 'Antibes'), ('ec811000-0000-4000-8000-000000000006', '06088', 'Nice');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status, trial_end) values
  ('ec811000-0000-4000-8000-000000000004', 'base', 'cus_par_4', 'sub_par_4', 'trialing', now() + interval '30 days'),
  ('ec811000-0000-4000-8000-000000000005', 'base', 'cus_par_5', 'sub_par_5', 'trialing', now() + interval '30 days'),
  ('ec811000-0000-4000-8000-000000000006', 'base', 'cus_par_6', 'sub_par_6', 'trialing', now() + interval '30 days');

select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;

select results_eq(
  $$ select display_name from public.public_artisans_for_trade('peintre') where code_insee = '06004'
     order by display_name $$,
  $$ values ('Agathe'::text), ('Bruno'::text), ('Carla'::text), ('Elsa'::text) $$,
  'Antibes : rayon, communes et France entière ; ni abonnement absent, ni artisan en pause');
select results_eq(
  $$ select display_name from public.public_artisans_for_trade('peintre') where code_insee = '06069' $$,
  $$ values ('Carla'::text) $$, 'Grasse : seulement la France entière');
select results_eq(
  $$ select code_insee from public.public_artisans_for_trade('plaquiste') order by 1 $$,
  $$ values ('06004'::text), ('06088'::text) $$, 'autre métier : ses deux communes');
select is_empty($$ select * from public.public_artisans_for_trade('plombier') $$, 'métier sans artisan : aucune ligne');

-- Même liste, même ordre et mêmes valeurs que la lecture commune par commune.
select results_eq(
  $$ select co.code_insee, n.ord, n.artisan_id, n.display_name, n.zone_mode::text, n.zone_radius_km, n.zone_city, n.zone_communes,
       n.available_now, n.available_from, n.specialties, n.verified
     from public.communes co
     cross join lateral (
       select row_number() over () as ord, t.* from public.public_artisans_for_commune('peintre', co.code_insee) t
     ) n where co.pilote order by 1, 2 $$,
  $$ select t.code_insee, row_number() over (partition by t.code_insee order by t.ord), t.artisan_id, t.display_name,
       t.zone_mode::text, t.zone_radius_km, t.zone_city, t.zone_communes, t.available_now, t.available_from, t.specialties,
       t.verified
     from (select row_number() over () as ord, f.* from public.public_artisans_for_trade('peintre') f) t order by 1, 2 $$,
  'identique à la lecture commune par commune, dans le même ordre');
select results_eq(
  $$ select distinct artisan_id from public.public_artisans_for_trade('peintre') where feminine $$,
  $$ select * from public.artisans_feminine_trades(array(select distinct artisan_id from public.public_artisans_for_trade('peintre'))) $$,
  'métier au féminin : au choix de l''artisan');
select is(
  (select max(n)::int from (select count(*) as n from public.public_artisans_for_trade('peintre', 2) group by code_insee) c),
  2, 'nombre d''artisans par commune limité');

-- Absent aujourd'hui : il disparaît de toutes les communes.
reset role;
insert into public.artisan_absences (artisan_id, starts_on, ends_on)
  values ('ec811000-0000-4000-8000-000000000004', current_date - 1, current_date + 1);
set local role anon;
select is_empty(
  $$ select * from public.public_artisans_for_trade('peintre') where display_name = 'Carla' $$, 'absent : plus affiché');

reset role;
select * from finish();
rollback;
