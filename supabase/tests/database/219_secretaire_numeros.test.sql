-- Secrétaire sur la ligne de l'artisan (F-274, ADR 0470) : numéros de la secrétaire (RLS avec un
-- utilisateur de chaque rôle), ligne renvoyée unique entre artisans, artisan d'un appel par la
-- ligne d'origine puis par le numéro dédié, formule et pause respectées, canal et numéro capté des
-- messages. Données fictives (identifiants c219…, numéros +33970… et +33493…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2190000-0000-4000-8000-000000000001', 'numeros219.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2190000-0000-4000-8000-000000000002', 'numeros219.chef@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2190000-0000-4000-8000-000000000003', 'numeros219.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2190000-0000-4000-8000-000000000004', 'numeros219.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2190000-0000-4000-8000-000000000005', 'numeros219.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('c2190000-0000-4000-8000-000000000006', 'numeros219.admin@example.test', false, now(), '{"role":"admin"}', '{}'),
  ('c2190000-0000-4000-8000-000000000007', 'numeros219.support@example.test', false, now(), '{"role":"support"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2191000-0000-4000-8000-000000000001', 'c2190000-0000-4000-8000-000000000001', 'valide', 'PATRON 219', 'Plomberie 219', 'communes'),
  ('c2191000-0000-4000-8000-000000000004', 'c2190000-0000-4000-8000-000000000004', 'valide', 'AUTRE 219', null, 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2191000-0000-4000-8000-000000000001', 'premium', 'cus_c219', 'sub_c219', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c2191000-0000-4000-8000-000000000001', 'c2190000-0000-4000-8000-000000000002', 'chef', 'c2190000-0000-4000-8000-000000000001'),
  ('c2191000-0000-4000-8000-000000000001', 'c2190000-0000-4000-8000-000000000003', 'ouvrier', 'c2190000-0000-4000-8000-000000000001');
insert into public.secretary_numbers (e164, kind, artisan_id, vapi_phone_number_id, active) values
  ('+33970021901', 'partage', null, 'vapi-c219-1', true),
  ('+33970021902', 'dedie', 'c2191000-0000-4000-8000-000000000001', 'vapi-c219-2', true),
  ('+33970021903', 'dedie', 'c2191000-0000-4000-8000-000000000004', null, true),
  ('+33970021904', 'partage', null, null, false);
insert into public.secretary_settings (artisan_id, forward_line) values
  ('c2191000-0000-4000-8000-000000000001', '+33493021901'),
  ('c2191000-0000-4000-8000-000000000004', '+33493021904');

-- ---------- Structure ----------
select ok((select relrowsecurity from pg_class where oid = 'public.secretary_numbers'::regclass),
  'RLS activée sur secretary_numbers');
select throws_ok($$ insert into public.secretary_numbers (e164, kind) values ('0970021905', 'partage') $$,
  '23514', null, 'numéro hors format E.164 : refusé');
select throws_ok(
  $$ insert into public.secretary_numbers (e164, kind, artisan_id)
     values ('+33970021905', 'partage', 'c2191000-0000-4000-8000-000000000001') $$,
  '23514', null, 'numéro partagé rattaché à un artisan : refusé');
select throws_ok($$ insert into public.secretary_numbers (e164, kind) values ('+33970021901', 'partage') $$,
  '23505', null, 'numéro déjà enregistré : refusé');
select throws_ok(
  $$ update public.secretary_settings set forward_line = '+33493021901'
     where artisan_id = 'c2191000-0000-4000-8000-000000000004' $$,
  '23505', null, 'ligne renvoyée unique entre artisans');
select throws_ok(
  $$ update public.secretary_settings set forward_line = '04 93 02 19 04'
     where artisan_id = 'c2191000-0000-4000-8000-000000000004' $$,
  '23514', null, 'ligne renvoyée hors format E.164 : refusée');
select is((select paused from public.secretary_settings where artisan_id = 'c2191000-0000-4000-8000-000000000001'),
  false, 'secrétaire active par défaut');

-- ---------- Lecture des numéros, un utilisateur de chaque rôle ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2190000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select results_eq($$ select e164 from public.secretary_numbers $$, array['+33970021902'],
  'patron : son numéro dédié seulement');
select throws_ok($$ insert into public.secretary_numbers (e164, kind) values ('+33970021906', 'partage') $$,
  '42501', null, 'patron : aucun ajout de numéro');
update public.secretary_numbers set active = false where e164 = '+33970021902';
select is((select active from public.secretary_numbers where e164 = '+33970021902'), true,
  'patron : ne modifie pas son numéro');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2190000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select results_eq($$ select e164 from public.secretary_numbers $$, array['+33970021902'],
  'chef d''équipe : le numéro dédié de l''entreprise');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2190000-0000-4000-8000-000000000003',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.secretary_numbers), 0, 'ouvrier : aucun numéro');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2190000-0000-4000-8000-000000000004',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select results_eq($$ select e164 from public.secretary_numbers $$, array['+33970021903'],
  'autre artisan : son numéro dédié, jamais celui d''un autre');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2190000-0000-4000-8000-000000000005',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select is((select count(*)::int from public.secretary_numbers), 0, 'particulier : aucun numéro');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2190000-0000-4000-8000-000000000006',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'admin'))::text, true);
select is((select count(*)::int from public.secretary_numbers), 0, 'admin sans double authentification : aucun numéro');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2190000-0000-4000-8000-000000000006',
  'role', 'authenticated', 'aal', 'aal2', 'app_metadata', jsonb_build_object('role', 'admin'))::text, true);
select is((select count(*)::int from public.secretary_numbers), 4, 'admin : tous les numéros');
select lives_ok($$ insert into public.secretary_numbers (e164, kind) values ('+33970021907', 'partage') $$,
  'admin : ajoute un numéro');
select lives_ok($$ update public.secretary_numbers set vapi_phone_number_id = 'vapi-c219-2b' where e164 = '+33970021902' $$,
  'admin : modifie un numéro');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2190000-0000-4000-8000-000000000007',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'support'))::text, true);
select is((select count(*)::int from public.secretary_numbers), 5, 'support : tous les numéros');
select throws_ok($$ select public.voice_secretary_resolve('+33970021901', '+33493021901') $$, '42501', null,
  'résolution réservée au serveur');
reset role;
set local role anon;
select throws_ok($$ select public.voice_secretary_resolve('+33970021901', '+33493021901') $$, '42501', null,
  'visiteur : résolution refusée');
select throws_ok('select 1 from public.secretary_numbers', '42501', null, 'visiteur : aucun numéro');
reset role;

-- ---------- Artisan d'un appel ----------
set local role service_role;
select is(public.voice_secretary_resolve('+33970021901', '+33493021901') ->> 'artisan_id',
  'c2191000-0000-4000-8000-000000000001', 'numéro partagé : l''artisan de la ligne renvoyée');
select is(public.voice_secretary_resolve('+33970021901', '+33493021901') ->> 'via', 'renvoi', 'trouvé par le renvoi');
select is(public.voice_secretary_resolve('+33970021901', '+33493021901') -> 'contexte' ->> 'entreprise',
  'Plomberie 219', 'contexte de l''appel dans la même réponse');
select is(public.voice_secretary_resolve('+33970021903', '+33493021901') ->> 'artisan_id',
  'c2191000-0000-4000-8000-000000000001', 'la ligne d''origine passe avant le numéro dédié');
select is(public.voice_secretary_resolve('+33970021902', null) ->> 'via', 'dedie',
  'numéro dédié sans origine : son artisan');
select is(public.voice_secretary_resolve('+33970021902', '+33600021999') ->> 'artisan_id',
  'c2191000-0000-4000-8000-000000000001', 'numéro dédié, origine inconnue : son artisan');
select is(public.voice_secretary_resolve('+33970021901', null),
  '{"statut": "non_attribue"}'::jsonb, 'numéro partagé sans origine : non attribué');
select is(public.voice_secretary_resolve('+33970021901', '+33600021999'),
  '{"statut": "non_attribue"}'::jsonb, 'numéro partagé, origine inconnue : non attribué');
select is(public.voice_secretary_resolve('+33970021999', '+33493021901'),
  '{"statut": "numero_inconnu"}'::jsonb, 'numéro appelé inconnu : refusé');
select is(public.voice_secretary_resolve('+33970021904', '+33493021901'),
  '{"statut": "numero_inconnu"}'::jsonb, 'numéro coupé : refusé');
select is(public.voice_secretary_resolve('+33970021903', null),
  '{"statut": "non_inclus", "artisan_id": "c2191000-0000-4000-8000-000000000004"}'::jsonb,
  'formule sans secrétaire : appel non pris, l''artisan connu du serveur (F-423)');
select is(public.voice_secretary_resolve('+33970021901', '+33493021904'),
  '{"statut": "non_inclus", "artisan_id": "c2191000-0000-4000-8000-000000000004"}'::jsonb,
  'ligne renvoyée d''un artisan sans secrétaire : non pris');
reset role;

-- Formule sans ligne : non prise.
update public.plans set limites = jsonb_set(limites, '{agents,lignes}', '0') where code = 'premium';
set local role service_role;
select is(public.voice_secretary_resolve('+33970021901', '+33493021901'),
  '{"statut": "non_inclus", "artisan_id": "c2191000-0000-4000-8000-000000000001"}'::jsonb, 'formule sans ligne : non pris');
reset role;
update public.plans set limites = jsonb_set(limites, '{agents,lignes}', '1') where code = 'premium';

-- Secrétaire en pause.
update public.secretary_settings set paused = true where artisan_id = 'c2191000-0000-4000-8000-000000000001';
set local role service_role;
select is(public.voice_secretary_resolve('+33970021901', '+33493021901'),
  '{"statut": "pause", "artisan_id": "c2191000-0000-4000-8000-000000000001"}'::jsonb, 'secrétaire en pause : appel non pris');
reset role;
update public.secretary_settings set paused = false where artisan_id = 'c2191000-0000-4000-8000-000000000001';

-- Artisan suspendu.
update public.artisans set status = 'suspendu' where id = 'c2191000-0000-4000-8000-000000000001';
set local role service_role;
select is(public.voice_secretary_resolve('+33970021902', null),
  '{"statut": "non_inclus", "artisan_id": "c2191000-0000-4000-8000-000000000001"}'::jsonb, 'artisan suspendu : appel non pris');
reset role;
update public.artisans set status = 'valide' where id = 'c2191000-0000-4000-8000-000000000001';

-- ---------- Canal et numéro capté ----------
set local role service_role;
select lives_ok(
  $$ select public.voice_secretary_record('c2191000-0000-4000-8000-000000000001', 'appel-c219-1', 'message',
       'Léa Martin', '+33600021901', 'Fuite sous l''évier', 'Antibes', false, null, 'telephone', true) $$,
  'message d''un vrai appel, numéro capté');
select lives_ok(
  $$ select public.voice_secretary_record('c2191000-0000-4000-8000-000000000001', 'appel-c219-2', 'message',
       'Marc Durand', '+33600021902', 'Chauffe-eau', null, false, null) $$,
  'message d''un appel d''essai (appel sans les nouveaux arguments)');
select throws_ok(
  $$ select public.voice_secretary_record('c2191000-0000-4000-8000-000000000001', 'appel-c219-3', 'message',
       'Nina Petit', '+33600021903', 'Devis', null, false, null, 'fax', false) $$,
  '22023', 'Canal inconnu', 'canal inconnu : refusé');
reset role;
select results_eq(
  $$ select channel || ':' || caller_phone_captured::text from public.secretary_messages
     where artisan_id = 'c2191000-0000-4000-8000-000000000001' order by call_id $$,
  array['telephone:true', 'essai:false'], 'canal et numéro capté enregistrés');
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2190000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok(
  $$ select public.voice_secretary_record('c2191000-0000-4000-8000-000000000001', 'appel-c219-4', 'message',
       'Nina Petit', '+33600021903', 'Devis', null, false, null, 'telephone', false) $$,
  '42501', null, 'enregistrement réservé au serveur');
reset role;

select * from finish();
rollback;
