-- Fiche d'appel de la secrétaire (F-276, ADR 0472) : un appel = une ligne, même sans message ; le
-- message s'y rattache ; rapport de fin d'appel idempotent ; issue la plus forte gardée ; lecture
-- avec un utilisateur de chaque rôle ; « Traité » et chiffres de la semaine. Données fictives
-- (identifiants c221…, numéros +33600022…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2210000-0000-4000-8000-000000000001', 'appels221.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2210000-0000-4000-8000-000000000002', 'appels221.chef@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2210000-0000-4000-8000-000000000003', 'appels221.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2210000-0000-4000-8000-000000000004', 'appels221.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2210000-0000-4000-8000-000000000005', 'appels221.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('c2210000-0000-4000-8000-000000000006', 'appels221.admin@example.test', false, now(), '{"role":"admin"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2211000-0000-4000-8000-000000000001', 'c2210000-0000-4000-8000-000000000001', 'valide', 'PATRON 221', 'Plomberie 221', 'communes'),
  ('c2211000-0000-4000-8000-000000000004', 'c2210000-0000-4000-8000-000000000004', 'valide', 'AUTRE 221', null, 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2211000-0000-4000-8000-000000000001', 'premium', 'cus_c221', 'sub_c221', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c2211000-0000-4000-8000-000000000001', 'c2210000-0000-4000-8000-000000000002', 'chef', 'c2210000-0000-4000-8000-000000000001'),
  ('c2211000-0000-4000-8000-000000000001', 'c2210000-0000-4000-8000-000000000003', 'ouvrier', 'c2210000-0000-4000-8000-000000000001');

-- ---------- Structure ----------
select ok((select relrowsecurity from pg_class where oid = 'public.secretary_calls'::regclass),
  'RLS activée sur secretary_calls');
select has_index('public', 'secretary_calls', 'secretary_calls_artisan_idx', 'appels rangés par artisan et date');
select throws_ok(
  $$ insert into public.secretary_calls (artisan_id, call_id, outcome)
     values ('c2211000-0000-4000-8000-000000000001', 'appel-c221-x', 'perdu') $$,
  '23514', null, 'issue inconnue : refusée');
select throws_ok(
  $$ insert into public.secretary_calls (artisan_id, call_id, caller_phone)
     values ('c2211000-0000-4000-8000-000000000001', 'appel-c221-x', '0600022100') $$,
  '23514', null, 'numéro hors format E.164 : refusé');

-- ---------- Message pendant l'appel, puis rapport de fin d'appel ----------
set local role service_role;
select lives_ok(
  $$ select public.voice_secretary_record('c2211000-0000-4000-8000-000000000001', 'appel-c221-1', 'message',
       'Léa Martin', '+33600022101', 'Fuite sous l''évier', 'Antibes', false, null, 'telephone', true) $$,
  'message d''un vrai appel');
select is((select outcome from public.secretary_calls where call_id = 'appel-c221-1'), 'message',
  'l''appel est créé au premier message, issue « message »');
select is((select caller_name || ' · ' || city from public.secretary_calls where call_id = 'appel-c221-1'),
  'Léa Martin · Antibes', 'nom et commune du message sur l''appel');
select lives_ok(
  $$ select public.voice_secretary_record('c2211000-0000-4000-8000-000000000001', 'appel-c221-1', 'message',
       'Léa Martin', '+33600022101', 'Et c''est urgent', null, true, null, 'telephone', true) $$,
  'second message urgent du même appel');
select is((select outcome from public.secretary_calls where call_id = 'appel-c221-1'), 'urgent',
  'un message urgent rend l''appel urgent');
select lives_ok(
  $$ select public.voice_secretary_call_report('c2211000-0000-4000-8000-000000000001', 'appel-c221-1', 'telephone',
       '+33600022199', true, now() - interval '3 minutes', 160, 'message', 'Fuite sous l''évier, eau coupée.',
       'Autre nom', 'Nice', '{"metier": "Plomberie · fuite"}',
       '[{"role": "secretaire", "text": "Bonjour"}, {"role": "appelant", "text": "Une fuite"}]') $$,
  'rapport de fin d''appel');
select is((select outcome from public.secretary_calls where call_id = 'appel-c221-1'), 'urgent',
  'l''analyse ne rabaisse pas l''issue');
select is(
  (select caller_name || ' · ' || city || ' · ' || caller_phone from public.secretary_calls where call_id = 'appel-c221-1'),
  'Léa Martin · Antibes · +33600022101', 'nom, commune et numéro du message gardés');
select is((select duration_s from public.secretary_calls where call_id = 'appel-c221-1'), 160, 'durée enregistrée');
select is((select jsonb_array_length(transcript) from public.secretary_calls where call_id = 'appel-c221-1'), 2,
  'conversation enregistrée');
select lives_ok(
  $$ select public.voice_secretary_call_report('c2211000-0000-4000-8000-000000000001', 'appel-c221-1', 'telephone',
       null, false, null, null, 'sans_suite', null, null, null, '{"souhait": "Un passage aujourd''hui"}', '[]') $$,
  'rapport reçu deux fois');
select is((select count(*)::int from public.secretary_calls where call_id = 'appel-c221-1'), 1,
  'idempotent : une seule ligne par appel');
select is(
  (select summary || ' | ' || (details ->> 'metier') || ' | ' || (details ->> 'souhait') || ' | ' || duration_s
   from public.secretary_calls where call_id = 'appel-c221-1'),
  'Fuite sous l''évier, eau coupée. | Plomberie · fuite | Un passage aujourd''hui | 160',
  'le second rapport complète sans effacer');
select is((select count(*)::int from public.secretary_messages m join public.secretary_calls c using (call_id)
  where c.call_id = 'appel-c221-1'), 2, 'les messages sont rattachés à leur appel');

-- Appel sans message : démarchage, numéro de l'appel.
select lives_ok(
  $$ select public.voice_secretary_call_report('c2211000-0000-4000-8000-000000000001', 'appel-c221-2', 'telephone',
       '+33600022102', true, now() - interval '1 minute', 40, 'demarchage', 'Vente de panneaux solaires.') $$,
  'appel sans message enregistré');
select is((select outcome || ' · ' || caller_phone from public.secretary_calls where call_id = 'appel-c221-2'),
  'demarchage · +33600022102', 'démarchage, avec le numéro qui appelle');
select lives_ok(
  $$ select public.voice_secretary_call_report('c2211000-0000-4000-8000-000000000001', 'appel-c221-3', 'essai',
       null, false, null, 30, 'sans_suite') $$,
  'appel d''essai sans suite');
select throws_ok(
  $$ select public.voice_secretary_call_report('c2211000-0000-4000-8000-000000000001', 'appel-c221-4', 'telephone',
       null, false, null, null, 'perdu') $$,
  '22023', 'Issue inconnue', 'issue inconnue : refusée');
select throws_ok(
  $$ select public.voice_secretary_call_report('c2211000-0000-4000-8000-000000000004', 'appel-c221-1', 'telephone') $$,
  '22023', 'Appel inconnu', 'appel d''un autre artisan : jamais modifié');
select throws_ok(
  $$ select public.voice_secretary_record('c2211000-0000-4000-8000-000000000004', 'appel-c221-2', 'message',
       'Marc Durand', '+33600022103', 'Devis', null, false, null, 'telephone', false) $$,
  '22023', 'Appel inconnu', 'message sur l''appel d''un autre artisan : refusé');
select throws_ok(
  $$ select public.voice_secretary_call_report('c2211000-0000-4000-8000-000000000001', 'appel-c221-5', 'telephone',
       null, false, null, null, 'message', null, null, null, '[]', '[]') $$,
  '22023', 'Fiche d''appel invalide', 'détails qui ne sont pas un objet : refusés');
reset role;

-- ---------- Lecture, un utilisateur de chaque rôle ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2210000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.secretary_calls), 3, 'patron : ses appels');
select throws_ok(
  $$ insert into public.secretary_calls (artisan_id, call_id) values ('c2211000-0000-4000-8000-000000000001', 'appel-c221-6') $$,
  '42501', null, 'patron : aucun ajout direct');
update public.secretary_calls set summary = 'modifié' where call_id = 'appel-c221-2';
select is((select summary from public.secretary_calls where call_id = 'appel-c221-2'), 'Vente de panneaux solaires.',
  'patron : aucune modification directe');
select results_eq($$ select appels, rendez_vous, demarchages from public.my_secretary_week() $$,
  $$ values (2, 0, 1) $$, 'chiffres de la semaine : vrais appels seulement, démarchage compté');
select lives_ok(
  $$ select public.secretary_call_done((select id from public.secretary_calls where call_id = 'appel-c221-1'), true) $$,
  'patron : appel traité');
select is((select count(*)::int from public.secretary_messages where call_id = 'appel-c221-1' and done_at is not null), 2,
  'ses messages sont traités avec lui');
select throws_ok(
  $$ select public.voice_secretary_call_report('c2211000-0000-4000-8000-000000000001', 'appel-c221-7', 'telephone') $$,
  '42501', null, 'patron : rapport réservé au serveur');

select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2210000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.secretary_calls), 3, 'chef d''équipe : les appels de l''entreprise');
select lives_ok(
  $$ select public.secretary_call_done((select id from public.secretary_calls where call_id = 'appel-c221-1'), false) $$,
  'chef d''équipe : appel remis à traiter');
select is((select done_at from public.secretary_calls where call_id = 'appel-c221-1'), null, 'appel remis à traiter');

select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2210000-0000-4000-8000-000000000003',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.secretary_calls), 0, 'ouvrier : aucun appel');
select throws_ok(
  $$ select public.secretary_call_done((select id from public.secretary_calls limit 1), true) $$,
  '42501', null, 'ouvrier : « Traité » refusé');
select results_eq($$ select appels from public.my_secretary_week() $$, $$ values (0) $$,
  'ouvrier : aucun chiffre');

select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2210000-0000-4000-8000-000000000004',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.secretary_calls), 0, 'autre artisan : aucun appel');
select throws_ok(
  $$ select public.secretary_call_done('00000000-0000-4000-8000-000000000000', true) $$,
  '42501', null, 'autre artisan : « Traité » refusé');

select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2210000-0000-4000-8000-000000000005',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select is((select count(*)::int from public.secretary_calls), 0, 'particulier : aucun appel');

select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2210000-0000-4000-8000-000000000006',
  'role', 'authenticated', 'aal', 'aal2', 'app_metadata', jsonb_build_object('role', 'admin'))::text, true);
select is((select count(*)::int from public.secretary_calls), 0, 'admin : aucun appel (conversations privées)');
reset role;

set local role anon;
select throws_ok('select 1 from public.secretary_calls', '42501', null, 'visiteur : aucun appel');
select throws_ok('select * from public.my_secretary_week()', '42501', null, 'visiteur : aucun chiffre');
reset role;

-- ---------- Purge à 12 mois ----------
update public.secretary_calls set started_at = now() - interval '13 months' where call_id = 'appel-c221-1';
select is(app.purge_secretary_calls(), 1, 'purge : l''appel de plus de 12 mois');
select is((select count(*)::int from public.secretary_messages where call_id = 'appel-c221-1'), 0,
  'ses messages partent avec lui');

select * from finish();
rollback;
