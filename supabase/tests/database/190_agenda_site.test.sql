-- Agenda idéal, lot 89b (F-201, ADR 0401) : prévenir le client des jours de travaux, un seul
-- message pour des changements rapprochés. Données fictives (c190…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('c1900000-0000-4000-8000-000000000001', 'agenda190.patron@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c1900000-0000-4000-8000-000000000003', 'agenda190.ouvrier@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c1900000-0000-4000-8000-000000000005', 'agenda190.client@example.test', false, now(), now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c1901000-0000-4000-8000-000000000001', 'c1900000-0000-4000-8000-000000000001', 'valide', 'PATRON 190', 'Carrelage 190', 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c1901000-0000-4000-8000-000000000001', 'entreprise', 'cus_c190', 'sub_c190', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c1901000-0000-4000-8000-000000000001', 'c1900000-0000-4000-8000-000000000003', 'ouvrier', 'c1900000-0000-4000-8000-000000000001');
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at) values
  ('c1902000-0000-4000-8000-000000000001', 'c1900000-0000-4000-8000-000000000005', 'criteres_valides',
   'Projet 190', 'carreleur', '06004', 'Antibes', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('c1903000-0000-4000-8000-000000000001', 'c1902000-0000-4000-8000-000000000001', 'c1901000-0000-4000-8000-000000000001',
   'c1900000-0000-4000-8000-000000000005', '+33600001900', 'acceptee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('c1904000-0000-4000-8000-000000000001', 'c1902000-0000-4000-8000-000000000001', 'c1903000-0000-4000-8000-000000000001',
   'c1901000-0000-4000-8000-000000000001', 'c1900000-0000-4000-8000-000000000005', 'Carrelage salle de bains');
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'planifie' where id = 'c1904000-0000-4000-8000-000000000001';
select set_config('menao.transition_chantier', '', true);

select pg_temp.connecter('c1900000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is(public.artisan_plan_work_days('c1904000-0000-4000-8000-000000000001',
  array[current_date + 5, current_date + 6], '08:00', '17:00'), 2, 'deux jours de travaux');
select lives_ok($$ select public.artisan_notify_work_days('c1904000-0000-4000-8000-000000000001') $$,
  'patron : client prévenu');
select lives_ok($$ select public.artisan_save_work_slot('c1904000-0000-4000-8000-000000000001',
  current_date + 7, '08:00', '12:00') $$, 'un troisième jour');
select lives_ok($$ select public.artisan_notify_work_days('c1904000-0000-4000-8000-000000000001') $$,
  'patron : prévenu de nouveau');
reset role;

select is((select count(*)::int from public.notifications
  where user_id = 'c1900000-0000-4000-8000-000000000005' and type = 'travaux_modifies'), 1,
  'un seul message tant que le précédent n''est pas parti');
select is((select jsonb_array_length(data -> 'jours') from public.notifications
  where user_id = 'c1900000-0000-4000-8000-000000000005' and type = 'travaux_modifies'), 3,
  'le message donne les trois jours à jour');

update public.notifications set status = 'envoyee', sent_at = now()
where user_id = 'c1900000-0000-4000-8000-000000000005' and type = 'travaux_modifies';
select pg_temp.connecter('c1900000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok($$ select public.artisan_notify_work_days('c1904000-0000-4000-8000-000000000001') $$,
  'après envoi : nouveau message');
reset role;
select is((select count(*)::int from public.notifications
  where user_id = 'c1900000-0000-4000-8000-000000000005' and type = 'travaux_modifies'), 2,
  'deuxième message après le premier envoi');

select pg_temp.connecter('c1900000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select throws_ok($$ select public.artisan_notify_work_days('c1904000-0000-4000-8000-000000000001') $$,
  '42501', null, 'ouvrier : ne prévient pas le client');
reset role;

select * from finish();
rollback;
