-- Agenda idéal, lot 89a (F-200, ADR 0400) : durée des visites, jours de travaux d'un chantier,
-- créneaux « perso / bureau » modifiables et répétés chaque semaine ; abonnement .ics et agenda de
-- la secrétaire. Données fictives (c189…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('c1890000-0000-4000-8000-000000000001', 'agenda189.patron@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c1890000-0000-4000-8000-000000000002', 'agenda189.chef@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c1890000-0000-4000-8000-000000000003', 'agenda189.ouvrier@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c1890000-0000-4000-8000-000000000004', 'agenda189.ouvrier2@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c1890000-0000-4000-8000-000000000005', 'agenda189.client@example.test', false, now(), now(), '{"role":"particulier"}', '{}'),
  ('c1890000-0000-4000-8000-000000000006', 'agenda189.autre@example.test', false, now(), now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c1891000-0000-4000-8000-000000000001', 'c1890000-0000-4000-8000-000000000001', 'valide', 'PATRON 189', 'Menuiserie 189', 'communes'),
  ('c1891000-0000-4000-8000-000000000006', 'c1890000-0000-4000-8000-000000000006', 'valide', 'AUTRE 189', null, 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c1891000-0000-4000-8000-000000000001', 'entreprise', 'cus_c189', 'sub_c189', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c1891000-0000-4000-8000-000000000001', 'c1890000-0000-4000-8000-000000000002', 'chef', 'c1890000-0000-4000-8000-000000000001'),
  ('c1891000-0000-4000-8000-000000000001', 'c1890000-0000-4000-8000-000000000003', 'ouvrier', 'c1890000-0000-4000-8000-000000000001'),
  ('c1891000-0000-4000-8000-000000000001', 'c1890000-0000-4000-8000-000000000004', 'ouvrier', 'c1890000-0000-4000-8000-000000000001');

-- Deux chantiers : le premier planifié (jours de travaux), le second au stade du rendez-vous.
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at)
select ('c1892000-0000-4000-8000-00000000000' || n)::uuid, 'c1890000-0000-4000-8000-000000000005', 'criteres_valides',
  'Projet 189-' || n, 'menuisier', '06004', 'Antibes', now()
from generate_series(1, 2) n;
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status)
select ('c1893000-0000-4000-8000-00000000000' || n)::uuid, ('c1892000-0000-4000-8000-00000000000' || n)::uuid,
  'c1891000-0000-4000-8000-000000000001', 'c1890000-0000-4000-8000-000000000005', '+33600001890', 'acceptee'
from generate_series(1, 2) n;
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title, code_postal, ville_nom)
select ('c1894000-0000-4000-8000-00000000000' || n)::uuid, ('c1892000-0000-4000-8000-00000000000' || n)::uuid,
  ('c1893000-0000-4000-8000-00000000000' || n)::uuid, 'c1891000-0000-4000-8000-000000000001',
  'c1890000-0000-4000-8000-000000000005', 'Chantier 189-' || n, '06600', 'Antibes'
from generate_series(1, 2) n;
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'planifie' where id = 'c1894000-0000-4000-8000-000000000001';
update public.chantiers set status = 'rdv_planifie' where id = 'c1894000-0000-4000-8000-000000000002';
select set_config('menao.transition_chantier', '', true);
insert into public.appointments (chantier_id, starts_at, reminder_sent_at) values
  ('c1894000-0000-4000-8000-000000000002', ((current_date + 3) + time '14:00') at time zone 'Europe/Paris', now());
insert into public.chantier_assignments (chantier_id, user_id, assigned_by) values
  ('c1894000-0000-4000-8000-000000000001', 'c1890000-0000-4000-8000-000000000003', 'c1890000-0000-4000-8000-000000000001');

-- ---------- Durée des visites ----------
select is((select duration_minutes::int from public.appointments where chantier_id = 'c1894000-0000-4000-8000-000000000002'),
  60, 'une visite dure 60 minutes par défaut');

select pg_temp.connecter('c1890000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ select public.artisan_update_appointment('c1894000-0000-4000-8000-000000000002',
  current_date + 3, '14:00', 5) $$, '22023', null, 'une visite dure au moins 15 minutes');
select lives_ok($$ select public.artisan_update_appointment('c1894000-0000-4000-8000-000000000002',
  current_date + 3, '14:00', 90) $$, 'patron : visite allongée à 1 h 30');
reset role;
select is((select duration_minutes::int from public.appointments where chantier_id = 'c1894000-0000-4000-8000-000000000002'),
  90, 'durée enregistrée');
select ok((select reminder_sent_at is not null from public.appointments where chantier_id = 'c1894000-0000-4000-8000-000000000002'),
  'même heure : le rappel déjà envoyé reste noté');

select pg_temp.connecter('c1890000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok($$ select public.artisan_update_appointment('c1894000-0000-4000-8000-000000000002',
  current_date + 4, '09:00', 90) $$, 'patron : visite déplacée');
reset role;
select ok((select reminder_sent_at is null from public.appointments where chantier_id = 'c1894000-0000-4000-8000-000000000002'),
  'heure changée : le rappel repartira la veille');

select pg_temp.connecter('c1890000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select throws_ok($$ select public.artisan_update_appointment('c1894000-0000-4000-8000-000000000002',
  current_date + 4, '10:00', 60) $$, '42501', null, 'ouvrier : ne déplace pas une visite');
reset role;

-- ---------- Jours de travaux ----------
select pg_temp.connecter('c1890000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select is(public.artisan_plan_work_days('c1894000-0000-4000-8000-000000000001',
  array[current_date + 8, current_date + 9, current_date + 10, current_date + 9], '08:00', '17:00'),
  3, 'chef : trois jours de travaux d''un coup (doublon ignoré)');
select throws_ok($$ select public.artisan_save_work_slot('c1894000-0000-4000-8000-000000000001',
  current_date + 11, '17:00', '08:00') $$, '22023', null, 'fin avant le début : refusé');
select throws_ok($$ select public.artisan_save_work_slot('c1894000-0000-4000-8000-000000000001',
  current_date - 2, '08:00', '17:00') $$, '22023', null, 'jour passé : refusé');
select lives_ok($$ select public.artisan_save_work_slot('c1894000-0000-4000-8000-000000000001',
  current_date + 12, '08:00', '12:00',
  (select id from public.chantier_work_slots where starts_at::date = current_date + 10)) $$,
  'chef : un jour de travaux déplacé et raccourci');
reset role;
select is((select count(*)::int from public.chantier_work_slots
  where chantier_id = 'c1894000-0000-4000-8000-000000000001' and ends_at - starts_at = interval '4 hours'), 1,
  'jour déplacé à 4 heures');

select pg_temp.connecter('c1890000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.chantier_work_slots), 3, 'ouvrier attribué : voit les jours de son chantier');
select throws_ok($$ select public.artisan_save_work_slot('c1894000-0000-4000-8000-000000000001',
  current_date + 15, '08:00', '17:00') $$, '42501', null, 'ouvrier : ne planifie pas');
select throws_ok($$ select public.artisan_delete_work_slot((select id from public.chantier_work_slots limit 1)) $$,
  '42501', null, 'ouvrier : ne supprime pas');
reset role;

select pg_temp.connecter('c1890000-0000-4000-8000-000000000004', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.chantier_work_slots), 0, 'ouvrier non attribué : rien');
reset role;

select pg_temp.connecter('c1890000-0000-4000-8000-000000000005', 'particulier');
set local role authenticated;
select is((select count(*)::int from public.chantier_work_slots), 3, 'client : voit ses dates de travaux');
reset role;

select pg_temp.connecter('c1890000-0000-4000-8000-000000000006', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.chantier_work_slots), 0, 'autre artisan : rien');
select throws_ok($$ select public.artisan_save_work_slot('c1894000-0000-4000-8000-000000000001',
  current_date + 15, '08:00', '17:00') $$, '42501', null, 'autre artisan : chantier introuvable');
reset role;

-- ---------- Créneaux « perso / bureau » répétés ----------
select pg_temp.connecter('c1890000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ select public.save_artisan_blocked_slot(current_date + 1, '17:30', '18:30', 'Point P',
  'Antibes', current_date + 400) $$, '22023', null, 'répétition de plus d''un an : refusée');
select lives_ok($$ select public.save_artisan_blocked_slot(current_date + 1, '17:30', '18:30', 'Point P',
  'Antibes', current_date + 1 + 21) $$, 'patron : créneau répété 4 semaines');
select lives_ok($$ select public.save_artisan_blocked_slot(current_date + 1, '17:00', '18:30', 'Point P Antibes',
  'Antibes', current_date + 1 + 21, (select id from public.artisan_blocked_slots where label = 'Point P')) $$, 'patron : créneau modifié');
reset role;
select is((select label from public.artisan_blocked_slots where place = 'Antibes'), 'Point P Antibes', 'motif modifié');
select is((select count(*)::int from app.blocked_slot_occurrences('c1891000-0000-4000-8000-000000000001',
  now(), now() + interval '60 days')), 4, 'quatre occurrences, une par semaine');

-- ---------- Abonnement .ics et agenda de la secrétaire ----------
insert into public.artisan_calendar_feeds (artisan_id, token)
values ('c1891000-0000-4000-8000-000000000001', repeat('c189', 12));
select is((select count(*)::int from public.artisan_calendar_events(repeat('c189', 12)) where kind = 'chantier'), 3,
  '.ics : les trois jours de travaux');
select is((select count(*)::int from public.artisan_calendar_events(repeat('c189', 12)) where kind = 'creneau'), 4,
  '.ics : le créneau à chaque semaine');
select is((select (ends_at - starts_at) from public.artisan_calendar_events(repeat('c189', 12)) where kind = 'visite'),
  interval '90 minutes', '.ics : la visite à sa vraie durée');
select is((select count(*)::int from public.artisan_calendar_events(repeat('c189', 12)) where kind = 'demarrage'), 0,
  '.ics : pas de démarrage pour un chantier qui a ses jours de travaux');
select is(jsonb_array_length(public.voice_secretary_agenda('c1891000-0000-4000-8000-000000000001', now(),
  now() + interval '30 days') -> 'occupe'), 1 + 3 + 4, 'secrétaire : visite, jours de travaux et créneaux occupés');

select * from finish();
rollback;
