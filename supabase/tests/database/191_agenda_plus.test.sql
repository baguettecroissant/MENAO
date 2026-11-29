-- Agenda idéal, lot 89d (F-203, ADR 0403) : contexte de l'agenda (départ, lieux des chantiers,
-- équipe pour l'encadrement) et « En route ». Données fictives (c191…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('c1910000-0000-4000-8000-000000000001', 'agenda191.patron@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c1910000-0000-4000-8000-000000000003', 'agenda191.ouvrier@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c1910000-0000-4000-8000-000000000004', 'agenda191.ouvrier2@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c1910000-0000-4000-8000-000000000005', 'agenda191.client@example.test', false, now(), now(), '{"role":"particulier"}', '{}'),
  ('c1910000-0000-4000-8000-000000000006', 'agenda191.autre@example.test', false, now(), now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode, radius_km, base_location) values
  ('c1911000-0000-4000-8000-000000000001', 'c1910000-0000-4000-8000-000000000001', 'valide', 'PATRON 191', 'Peinture 191',
   'rayon', 30, extensions.st_setsrid(extensions.st_makepoint(7.1251, 43.5808), 4326)::extensions.geography);
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode) values
  ('c1911000-0000-4000-8000-000000000006', 'c1910000-0000-4000-8000-000000000006', 'valide', 'AUTRE 191', 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c1911000-0000-4000-8000-000000000001', 'entreprise', 'cus_c191', 'sub_c191', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c1911000-0000-4000-8000-000000000001', 'c1910000-0000-4000-8000-000000000003', 'ouvrier', 'c1910000-0000-4000-8000-000000000001'),
  ('c1911000-0000-4000-8000-000000000001', 'c1910000-0000-4000-8000-000000000004', 'ouvrier', 'c1910000-0000-4000-8000-000000000001');
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at, location) values
  ('c1912000-0000-4000-8000-000000000001', 'c1910000-0000-4000-8000-000000000005', 'criteres_valides',
   'Projet 191', 'peintre', '06004', 'Antibes', now(),
   extensions.st_setsrid(extensions.st_makepoint(7.05472, 43.57861), 4326)::extensions.geography);
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('c1913000-0000-4000-8000-000000000001', 'c1912000-0000-4000-8000-000000000001', 'c1911000-0000-4000-8000-000000000001',
   'c1910000-0000-4000-8000-000000000005', '+33600001910', 'acceptee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('c1914000-0000-4000-8000-000000000001', 'c1912000-0000-4000-8000-000000000001', 'c1913000-0000-4000-8000-000000000001',
   'c1911000-0000-4000-8000-000000000001', 'c1910000-0000-4000-8000-000000000005', 'Peinture salon');
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'planifie' where id = 'c1914000-0000-4000-8000-000000000001';
select set_config('menao.transition_chantier', '', true);
insert into public.chantier_assignments (chantier_id, user_id, assigned_by) values
  ('c1914000-0000-4000-8000-000000000001', 'c1910000-0000-4000-8000-000000000003', 'c1910000-0000-4000-8000-000000000001');

-- ---------- Contexte de l'agenda ----------
select pg_temp.connecter('c1910000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((public.artisan_agenda_context() -> 'depart' ->> 'lat')::numeric, 43.581, 'patron : point de départ arrondi');
select is(jsonb_array_length(public.artisan_agenda_context() -> 'lieux'), 1, 'patron : lieu du chantier');
select is((public.artisan_agenda_context() -> 'lieux' -> 0 ->> 'lng')::numeric, 7.055, 'lieu arrondi à 100 m');
select is(jsonb_array_length(public.artisan_agenda_context() -> 'equipe' -> 'membres'), 2, 'patron : les deux membres');
select is(jsonb_array_length(public.artisan_agenda_context() -> 'equipe' -> 'attributions'), 1, 'patron : l''attribution');
reset role;

select pg_temp.connecter('c1910000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select is(jsonb_array_length(public.artisan_agenda_context() -> 'lieux'), 1, 'ouvrier attribué : le lieu de son chantier');
select ok(public.artisan_agenda_context() -> 'equipe' = 'null'::jsonb, 'ouvrier : pas de vue équipe');
reset role;

select pg_temp.connecter('c1910000-0000-4000-8000-000000000004', 'artisan');
set local role authenticated;
select is(jsonb_array_length(public.artisan_agenda_context() -> 'lieux'), 0, 'ouvrier non attribué : aucun lieu');
select throws_ok($$ select public.artisan_on_my_way('c1914000-0000-4000-8000-000000000001', 20) $$, '42501', null,
  'ouvrier non attribué : pas d''« En route »');
reset role;

-- ---------- En route ----------
select pg_temp.connecter('c1910000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select throws_ok($$ select public.artisan_on_my_way('c1914000-0000-4000-8000-000000000001', 2) $$, '22023', null,
  'arrivée de moins de 5 minutes : refusée');
select lives_ok($$ select public.artisan_on_my_way('c1914000-0000-4000-8000-000000000001', 25) $$,
  'ouvrier attribué : client prévenu');
select throws_ok($$ select public.artisan_on_my_way('c1914000-0000-4000-8000-000000000001', 10) $$, '22023', null,
  'pas deux fois en 20 minutes');
reset role;
select is((select (data ->> 'minutes')::int from public.notifications
  where user_id = 'c1910000-0000-4000-8000-000000000005' and type = 'artisan_en_route'), 25, 'arrivée dans 25 minutes');

select pg_temp.connecter('c1910000-0000-4000-8000-000000000006', 'artisan');
set local role authenticated;
select throws_ok($$ select public.artisan_on_my_way('c1914000-0000-4000-8000-000000000001', 20) $$, '42501', null,
  'autre artisan : chantier introuvable');
reset role;

select * from finish();
rollback;
