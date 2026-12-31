-- Agenda de l'entreprise et du patron (F-493, ADR 0654) : un créneau gardé par le patron n'est vu,
-- déplacé ni supprimé par personne d'autre ; l'ouvrier ne voit aucun créneau personnel ; l'heure
-- reste prise. Données fictives (adresses agenda310.*).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
select ('a3100000-0000-4000-8000-00000000000' || n)::uuid, 'agenda310.' || n || '@example.test', false, now(),
  '{"role":"artisan"}', '{}'
from generate_series(1, 5) n;
insert into public.artisans (id, user_id, status) values
  ('a3101000-0000-4000-8000-000000000001', 'a3100000-0000-4000-8000-000000000001', 'valide'),
  ('a3101000-0000-4000-8000-000000000004', 'a3100000-0000-4000-8000-000000000004', 'valide'),
  ('a3101000-0000-4000-8000-000000000005', 'a3100000-0000-4000-8000-000000000005', 'valide');
insert into public.artisan_members (artisan_id, user_id, role) values
  ('a3101000-0000-4000-8000-000000000001', 'a3100000-0000-4000-8000-000000000002', 'chef'),
  ('a3101000-0000-4000-8000-000000000001', 'a3100000-0000-4000-8000-000000000003', 'ouvrier');

create function pg_temp.connecter(n int) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', 'a3100000-0000-4000-8000-00000000000' || n, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;
create function pg_temp.creneau(p_label text) returns uuid language sql security definer as $$
  select id from public.artisan_blocked_slots where label = p_label;
$$;

-- ---------- Patron ----------
select pg_temp.connecter(1);
set local role authenticated;
select lives_ok($$ select public.save_artisan_blocked_slot(current_date + 2, '09:00', '10:00', 'Dentiste 310', 'Nice', p_prive => true) $$,
  'patron : créneau gardé pour lui');
select lives_ok($$ select public.save_artisan_blocked_slot(current_date + 2, '11:00', '12:00', 'Dépôt 310', p_prive => false) $$,
  'patron : créneau montré à l''équipe');
select lives_ok($$ select public.save_artisan_blocked_slot(current_date + 2, '13:00', '14:00', 'Banque 310') $$,
  'patron : ajout sans le dire (ancienne application)');
select lives_ok($$ select public.save_artisan_blocked_slot(current_date + 2, '16:00', '17:00', 'École 310', null,
  current_date + 16, p_prive => true) $$, 'patron : créneau répété gardé pour lui');
select results_eq($$ select label, prive from public.artisan_blocked_slots order by starts_at $$,
  $$ values ('Dentiste 310', true), ('Dépôt 310', false), ('Banque 310', true), ('École 310', true) $$,
  'patron : il voit tout ; avec une équipe, un créneau non précisé reste à lui');
select lives_ok($$ select public.save_artisan_blocked_slot(current_date + 3, '09:00', '10:00', 'Dentiste 310', 'Nice',
  null, pg_temp.creneau('Dentiste 310')) $$, 'patron : déplacé');
select is((select prive from public.artisan_blocked_slots where label = 'Dentiste 310'), true, 'déplacé : toujours à lui');
reset role;

-- ---------- Chef d'équipe ----------
select pg_temp.connecter(2);
set local role authenticated;
select results_eq($$ select label from public.artisan_blocked_slots $$, $$ values ('Dépôt 310') $$,
  'chef : seulement ce que le patron montre');
select throws_ok($$ select public.save_artisan_blocked_slot(current_date + 3, '09:00', '10:00', 'Pris', null, null,
  pg_temp.creneau('Dentiste 310')) $$, '42501', 'Créneau introuvable', 'chef : créneau du patron non modifiable');
select throws_ok($$ select public.delete_artisan_blocked_slot(pg_temp.creneau('Dentiste 310')) $$,
  '42501', 'Créneau introuvable', 'chef : ni supprimable');
select throws_ok($$ select public.skip_artisan_blocked_slot_day(pg_temp.creneau('École 310'), current_date + 9) $$,
  '42501', 'Créneau introuvable', 'chef : ni un jour retiré');
select lives_ok($$ select public.save_artisan_blocked_slot(current_date + 4, '09:00', '10:00', 'Chef 310', p_prive => true) $$,
  'chef : il ajoute un créneau');
select is((select prive from public.artisan_blocked_slots where label = 'Chef 310'), false,
  'chef : jamais privé, le patron voit tout');
select lives_ok($$ select public.save_artisan_blocked_slot(current_date + 2, '11:30', '12:30', 'Dépôt 310', null, null,
  pg_temp.creneau('Dépôt 310'), true) $$, 'chef : il déplace un créneau montré');
select is((select prive from public.artisan_blocked_slots where label = 'Dépôt 310'), false, 'chef : sans pouvoir le cacher');
reset role;

-- ---------- Ouvrier, autre entreprise ----------
select pg_temp.connecter(3);
set local role authenticated;
select is_empty($$ select * from public.artisan_blocked_slots $$, 'ouvrier : aucun créneau personnel');
select throws_ok($$ select public.skip_artisan_blocked_slot_day(pg_temp.creneau('École 310'), current_date + 9) $$,
  '42501', 'Créneau introuvable', 'ouvrier : aucun jour retiré');
reset role;
select pg_temp.connecter(4);
set local role authenticated;
select is_empty($$ select * from public.artisan_blocked_slots $$, 'autre entreprise : rien');
reset role;
select pg_temp.connecter(5);
set local role authenticated;
select lives_ok($$ select public.save_artisan_blocked_slot(current_date + 2, '09:00', '10:00', 'Seul 310') $$, 'patron sans équipe');
select is((select prive from public.artisan_blocked_slots where label = 'Seul 310'), false, 'sans équipe : rien ne change');
reset role;
select ok(not has_function_privilege('anon',
  'public.save_artisan_blocked_slot(date, time, time, text, text, date, uuid, boolean)', 'execute'), 'fermée aux visiteurs');

-- ---------- L'heure reste prise, sans le motif ----------
select is((select count(*)::int from app.artisan_busy('a3101000-0000-4000-8000-000000000001', now(), now() + interval '6 days') b
  where b.debut = ((current_date + 3) + time '09:00') at time zone 'Europe/Paris'), 1,
  'heure prise pour les clients et l''assistante');
select unalike(app.assistant_agenda_rows('a3101000-0000-4000-8000-000000000001')::text, '%Dentiste 310%',
  'assistante : pas de motif privé');
select alike(app.assistant_agenda_rows('a3101000-0000-4000-8000-000000000001')::text, '%Dépôt 310%',
  'assistante : motif montré');
insert into public.artisan_calendar_feeds (artisan_id, token)
values ('a3101000-0000-4000-8000-000000000001', repeat('a310', 12));
select is((select count(*)::int from public.artisan_calendar_events(repeat('a310', 12)) e where e.kind = 'creneau'), 7,
  'lien d''agenda : toutes les heures');
select is((select count(*)::int from public.artisan_calendar_events(repeat('a310', 12)) e
  where e::text ~ 'Dentiste|Banque|École|Nice'), 0, 'lien d''agenda : ni motif ni lieu privés');

select * from finish();
rollback;
