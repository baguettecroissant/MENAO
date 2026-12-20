-- Agenda, couleurs franches et finitions (F-333, ADR 0516) : annuler la visite depuis l'agenda,
-- lien de confirmation du rappel de la veille. Données fictives (c260…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2600000-0000-4000-8000-000000000001', 'agenda260.patron@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('c2600000-0000-4000-8000-000000000002', 'agenda260.chef@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Chloé"}'),
  ('c2600000-0000-4000-8000-000000000003', 'agenda260.ouvrier@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Oscar"}'),
  ('c2600000-0000-4000-8000-000000000004', 'agenda260.autre@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Alain"}'),
  ('c2600000-0000-4000-8000-000000000005', 'agenda260.client@example.test', false, now(), now(), '{"role":"particulier"}', '{"first_name":"Claire"}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2601000-0000-4000-8000-000000000001', 'c2600000-0000-4000-8000-000000000001', 'valide', 'PATRON 260', 'Plomberie 260', 'communes'),
  ('c2601000-0000-4000-8000-000000000004', 'c2600000-0000-4000-8000-000000000004', 'valide', 'AUTRE 260', 'Autre 260', 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2601000-0000-4000-8000-000000000001', 'entreprise', 'cus_c260', 'sub_c260', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c2601000-0000-4000-8000-000000000001', 'c2600000-0000-4000-8000-000000000002', 'chef', 'c2600000-0000-4000-8000-000000000001'),
  ('c2601000-0000-4000-8000-000000000001', 'c2600000-0000-4000-8000-000000000003', 'ouvrier', 'c2600000-0000-4000-8000-000000000001');
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at) values
  ('c2602000-0000-4000-8000-000000000001', 'c2600000-0000-4000-8000-000000000005', 'criteres_valides', 'Projet 260',
   'plombier', '06004', 'Antibes', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('c2603000-0000-4000-8000-000000000001', 'c2602000-0000-4000-8000-000000000001', 'c2601000-0000-4000-8000-000000000001',
   'c2600000-0000-4000-8000-000000000005', '+33600002600', 'acceptee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title, ville_nom, code_postal) values
  ('c2604000-0000-4000-8000-000000000001', 'c2602000-0000-4000-8000-000000000001', 'c2603000-0000-4000-8000-000000000001',
   'c2601000-0000-4000-8000-000000000001', 'c2600000-0000-4000-8000-000000000005', 'Chantier 260', 'Antibes', '06600');
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'rdv_planifie' where id = 'c2604000-0000-4000-8000-000000000001';
select set_config('menao.transition_chantier', '', true);
-- Visite dans deux jours à 10 h (Paris) ; le rappel part la veille à 19 h.
insert into public.appointments (id, chantier_id, starts_at) values
  ('c2605000-0000-4000-8000-000000000001', 'c2604000-0000-4000-8000-000000000001',
   (((now() at time zone 'Europe/Paris')::date + 2) + time '10:00') at time zone 'Europe/Paris');

create temporary table t260 (k text primary key, v text) on commit drop;
grant all on t260 to anon, authenticated;

-- ---------- Table du lien : RLS, aucune lecture directe ----------
select ok((select relrowsecurity from pg_class where oid = 'public.appointment_confirmation_links'::regclass),
  'appointment_confirmation_links : RLS activée');
select ok(not has_table_privilege('authenticated', 'public.appointment_confirmation_links', 'select'),
  'lien : rien pour les comptes');
select ok(not has_table_privilege('anon', 'public.appointment_confirmation_links', 'select'),
  'lien : rien pour les visiteurs');
select ok(has_function_privilege('anon', 'public.answer_visit_confirmation(text, text)', 'execute'),
  'réponse : ouverte sans connexion');
select ok(not has_function_privilege('anon', 'public.artisan_cancel_visit(uuid, text)', 'execute'),
  'annulation : jamais sans connexion');
select ok(has_function_privilege('authenticated', 'public.artisan_cancel_visit(uuid)', 'execute'),
  'ancienne annulation par chantier : gardée pour les applis déjà installées');

-- ---------- Rappel de la veille : lien pour le client seulement ----------
select ok(app.enqueue_appointment_reminders(
  (((now() at time zone 'Europe/Paris')::date + 1) + time '19:00') at time zone 'Europe/Paris') >= 1,
  'rappel : envoyé la veille');
-- Le rappel peut exister en plusieurs exemplaires (copie SMS, ADR 0239) : un seul lien pour tous.
select is((select count(distinct data ->> 'confirmation')::int from public.notifications
  where user_id = 'c2600000-0000-4000-8000-000000000005' and type = 'rdv_rappel'), 1,
  'rappel client : un seul lien, même avec la copie SMS');
insert into t260 select distinct 'code', data ->> 'confirmation' from public.notifications
where user_id = 'c2600000-0000-4000-8000-000000000005' and type = 'rdv_rappel';
select matches((select v from t260 where k = 'code'), '^[A-Za-z0-9_-]{16}$', 'rappel client : code de 16 caractères');
select ok(not exists (select 1 from public.notifications where user_id = 'c2600000-0000-4000-8000-000000000001'
  and type = 'rdv_rappel' and data ? 'confirmation'), 'rappel artisan : sans lien');
select ok(exists (select 1 from public.appointment_confirmation_links
  where token_hash = encode(extensions.digest((select v from t260 where k = 'code'), 'sha256'), 'hex')),
  'lien : seule l''empreinte est gardée');

-- ---------- Page publique ----------
set local role anon;
select is((public.visit_confirmation((select v from t260 where k = 'code'))) ->> 'artisan', 'Paul', 'page : prénom de l''artisan');
select is((public.visit_confirmation((select v from t260 where k = 'code'))) ->> 'commune', 'Antibes', 'page : commune');
select is((public.visit_confirmation((select v from t260 where k = 'code'))) ->> 'ouvert', 'true', 'page : réponse possible');
select ok((public.visit_confirmation((select v from t260 where k = 'code'))) -> 'reponse' = 'null'::jsonb, 'page : pas encore de réponse');
select is(public.visit_confirmation('AAAAAAAAAAAAAAAA'), null, 'page : code inconnu');
select is(public.visit_confirmation('trop-court'), null, 'page : code mal formé');
select throws_ok($$ select public.answer_visit_confirmation('AAAAAAAAAAAAAAAA', 'confirme') $$, '42501', null,
  'réponse : mauvais code refusé');
select throws_ok($$ select public.answer_visit_confirmation((select v from t260 where k = 'code'), 'peut-etre') $$, '22023', null,
  'réponse : valeur inconnue refusée');

-- « Je confirme », deux fois : rien ne change la seconde fois.
select is(public.answer_visit_confirmation((select v from t260 where k = 'code'), 'confirme'), 'confirme', 'client : confirme');
reset role;
insert into t260 select 'at', client_confirmed_at::text from public.appointments where id = 'c2605000-0000-4000-8000-000000000001';
set local role anon;
select is(public.answer_visit_confirmation((select v from t260 where k = 'code'), 'confirme'), 'confirme', 'client : confirme encore');
reset role;
select is((select client_confirmation from public.appointments where id = 'c2605000-0000-4000-8000-000000000001'), 'confirme',
  'agenda : visite confirmée');
select is((select client_confirmed_at::text from public.appointments where id = 'c2605000-0000-4000-8000-000000000001'),
  (select v from t260 where k = 'at'), 'idempotence : heure de réponse inchangée');

-- « Je dois décaler », deux fois : l'artisan est prévenu une seule fois.
set local role anon;
select is(public.answer_visit_confirmation((select v from t260 where k = 'code'), 'a_decaler'), 'a_decaler', 'client : doit décaler');
select is(public.answer_visit_confirmation((select v from t260 where k = 'code'), 'a_decaler'), 'a_decaler', 'client : doit décaler encore');
reset role;
select is((select count(*)::int from public.notifications where user_id = 'c2600000-0000-4000-8000-000000000001'
  and type = 'rdv_a_decaler'), 1, 'patron : prévenu une fois');
select is((select client_confirmation from public.appointments where id = 'c2605000-0000-4000-8000-000000000001'), 'a_decaler',
  'agenda : visite à décaler');

-- ---------- L'heure change : tout repart de zéro ----------
update public.appointments set starts_at = starts_at + interval '1 hour' where id = 'c2605000-0000-4000-8000-000000000001';
select is((select client_confirmation from public.appointments where id = 'c2605000-0000-4000-8000-000000000001'), null,
  'déplacement : réponse effacée');
select is((select reminder_sent_at from public.appointments where id = 'c2605000-0000-4000-8000-000000000001'), null,
  'déplacement : rappel à renvoyer');
select is(public.visit_confirmation((select v from t260 where k = 'code')), null, 'déplacement : ancien lien sans effet');

-- ---------- Expiration ----------
select ok(app.enqueue_appointment_reminders(
  (((now() at time zone 'Europe/Paris')::date + 1) + time '19:00') at time zone 'Europe/Paris') >= 1,
  'rappel : renvoyé après le déplacement');
insert into t260 select distinct 'code2', data ->> 'confirmation' from public.notifications
where user_id = 'c2600000-0000-4000-8000-000000000005' and type = 'rdv_rappel'
  and encode(extensions.digest(data ->> 'confirmation', 'sha256'), 'hex')
    in (select token_hash from public.appointment_confirmation_links);
update public.appointment_confirmation_links set expires_at = now() - interval '1 minute'
where appointment_id = 'c2605000-0000-4000-8000-000000000001';
set local role anon;
select is((public.visit_confirmation((select v from t260 where k = 'code2'))) ->> 'ouvert', 'false', 'expiré : page fermée');
select throws_ok($$ select public.answer_visit_confirmation((select v from t260 where k = 'code2'), 'confirme') $$, '22023', null,
  'expiré : réponse refusée');
reset role;
update public.appointment_confirmation_links set expires_at = now() + interval '2 days'
where appointment_id = 'c2605000-0000-4000-8000-000000000001';

-- ---------- Annuler la visite : patron ou chef ; ni ouvrier, ni autre artisan ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2600000-0000-4000-8000-000000000003',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok($$ select public.artisan_cancel_visit('c2605000-0000-4000-8000-000000000001', 'meteo') $$, '42501', null,
  'ouvrier : n''annule pas la visite');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2600000-0000-4000-8000-000000000004',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok($$ select public.artisan_cancel_visit('c2605000-0000-4000-8000-000000000001', 'meteo') $$, '42501', null,
  'autre artisan : n''annule pas la visite');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2600000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok($$ select public.artisan_cancel_visit('c2605000-0000-4000-8000-000000000001', 'flemme') $$, '22023', null,
  'chef : motif obligatoire');
select lives_ok($$ select public.artisan_cancel_visit('c2605000-0000-4000-8000-000000000001', 'meteo') $$,
  'chef : annule la visite (météo)');
select throws_ok($$ select public.artisan_cancel_visit('c2605000-0000-4000-8000-000000000001', 'meteo') $$, '22023', null,
  'chef : visite déjà annulée');
reset role;
select is((select status::text from public.appointments where id = 'c2605000-0000-4000-8000-000000000001'), 'annule',
  'annulation : visite annulée');
select is((select status::text from public.chantiers where id = 'c2604000-0000-4000-8000-000000000001'), 'rdv_planifie',
  'annulation : chantier de nouveau « Rendez-vous à fixer »');
select is((select details ->> 'motif' from public.chantier_events where chantier_id = 'c2604000-0000-4000-8000-000000000001'
  and event = 'visite_annulee'), 'meteo', 'annulation : journalisée avec son motif');
select is((select data ->> 'motif' from public.notifications where user_id = 'c2600000-0000-4000-8000-000000000005'
  and type = 'rdv_annule'), 'meteo', 'annulation : client prévenu, avec le motif');
set local role anon;
select is((public.visit_confirmation((select v from t260 where k = 'code2'))) ->> 'annule', 'true', 'annulation : la page le dit');
select throws_ok($$ select public.answer_visit_confirmation((select v from t260 where k = 'code2'), 'confirme') $$, '22023', null,
  'annulation : plus de réponse possible');
reset role;

-- Le patron, sur une nouvelle visite : « Le client a annulé ».
insert into public.appointments (id, chantier_id, starts_at) values
  ('c2605000-0000-4000-8000-000000000002', 'c2604000-0000-4000-8000-000000000001', now() + interval '5 days');
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2600000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select lives_ok($$ select public.artisan_cancel_visit('c2605000-0000-4000-8000-000000000002', 'client') $$,
  'patron : annule la visite (le client a annulé)');
reset role;
select is((select count(*)::int from public.chantier_events where chantier_id = 'c2604000-0000-4000-8000-000000000001'
  and event = 'visite_annulee'), 2, 'annulation : chaque visite au journal');

select * from finish();
rollback;
