-- « Brancher ma ligne » (F-275, ADR 0471) : branchement, débranchement et pause par le patron ou
-- le chef d'équipe (un utilisateur de chaque rôle), ligne unique entre artisans, numéro MENAO à
-- composer, ligne vérifiée par un appel arrivé par le renvoi, appel de vérification reconnu,
-- limite de 3 vérifications par heure. Données fictives (identifiants c220…, numéros +33970…,
-- +33493… et +33600…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2200000-0000-4000-8000-000000000001', 'ligne220.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2200000-0000-4000-8000-000000000002', 'ligne220.chef@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2200000-0000-4000-8000-000000000003', 'ligne220.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2200000-0000-4000-8000-000000000004', 'ligne220.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2200000-0000-4000-8000-000000000005', 'ligne220.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('c2200000-0000-4000-8000-000000000006', 'ligne220.troisieme@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2200000-0000-4000-8000-000000000007', 'ligne220.support@example.test', false, now(), '{"role":"support"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2201000-0000-4000-8000-000000000001', 'c2200000-0000-4000-8000-000000000001', 'valide', 'PATRON 220', 'Plomberie 220', 'communes'),
  ('c2201000-0000-4000-8000-000000000004', 'c2200000-0000-4000-8000-000000000004', 'valide', 'AUTRE 220', null, 'communes'),
  ('c2201000-0000-4000-8000-000000000006', 'c2200000-0000-4000-8000-000000000006', 'valide', 'TROISIEME 220', null, 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2201000-0000-4000-8000-000000000001', 'premium', 'cus_c220a', 'sub_c220a', 'active'),
  ('c2201000-0000-4000-8000-000000000006', 'premium', 'cus_c220c', 'sub_c220c', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c2201000-0000-4000-8000-000000000001', 'c2200000-0000-4000-8000-000000000002', 'chef', 'c2200000-0000-4000-8000-000000000001'),
  ('c2201000-0000-4000-8000-000000000001', 'c2200000-0000-4000-8000-000000000003', 'ouvrier', 'c2200000-0000-4000-8000-000000000001');
-- Les numéros des autres tests ou du seed ne comptent pas ici.
update public.secretary_numbers set active = false;
insert into public.secretary_numbers (e164, kind, artisan_id, vapi_phone_number_id, active, created_at) values
  ('+33970022001', 'partage', null, 'vapi-c220-1', true, now() - interval '2 days'),
  ('+33970022002', 'partage', null, null, true, now() - interval '1 day'),
  ('+33970022006', 'dedie', 'c2201000-0000-4000-8000-000000000006', null, true, now());

-- ---------- Structure ----------
select ok((select relrowsecurity from pg_class where oid = 'public.secretary_line_checks'::regclass),
  'RLS activée sur secretary_line_checks');
select throws_ok(
  $$ insert into public.secretary_settings (artisan_id, forward_mode)
     values ('c2201000-0000-4000-8000-000000000004', 'parfois') $$,
  '23514', null, 'mode de renvoi inconnu : refusé');

-- ---------- Patron ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2200000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is(public.my_secretary_line(),
  '{"ligne": null, "mode": null, "numero": "+33970022001", "en_pause": false, "verifiee_le": null}'::jsonb,
  'patron : pas encore branchée, le premier numéro partagé à composer');
select is(public.secretary_line_setup('+33493022001', 'sans_reponse'), '+33970022001',
  'patron : branche sa ligne et reçoit le numéro à composer');
select is(public.my_secretary_line() ->> 'ligne', '+33493022001', 'ligne enregistrée');
select is(public.my_secretary_line() ->> 'mode', 'sans_reponse', 'mode enregistré');
select throws_ok($$ select public.secretary_line_setup('0493022001', 'toujours') $$,
  '22023', 'Ce numéro de téléphone n''est pas valide.', 'ligne hors format E.164 : refusée');
select throws_ok($$ select public.secretary_line_setup('+33493022001', 'jamais') $$,
  '22023', 'Choisissez quand la secrétaire décroche.', 'mode inconnu : refusé');
select throws_ok($$ select public.secretary_line_setup('+33970022002', 'toujours') $$,
  '22023', 'Indiquez votre propre ligne, pas un numéro de la secrétaire.', 'numéro MENAO : refusé');
select lives_ok($$ select public.secretary_set_paused(true) $$, 'patron : met en pause');
select is((public.my_secretary_line() ->> 'en_pause')::boolean, true, 'en pause');
select lives_ok($$ select public.secretary_set_paused(false) $$, 'patron : reprend');
select throws_ok($$ select public.voice_secretary_line_check('c2201000-0000-4000-8000-000000000001') $$,
  '42501', null, 'vérification réservée au serveur');
select throws_ok($$ insert into public.secretary_line_checks (artisan_id) values ('c2201000-0000-4000-8000-000000000001') $$,
  '42501', null, 'patron : aucune vérification ajoutée à la main');

-- ---------- Chef d'équipe ----------
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2200000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is(public.my_secretary_line() ->> 'ligne', '+33493022001', 'chef d''équipe : lit la ligne de l''entreprise');
select is(public.secretary_line_setup('+33493022002', 'toujours'), '+33970022001',
  'chef d''équipe : change la ligne et le mode');
select is(public.my_secretary_line() ->> 'mode', 'toujours', 'nouveau mode');

-- ---------- Ouvrier, particulier ----------
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2200000-0000-4000-8000-000000000003',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok($$ select public.my_secretary_line() $$, '42501', null, 'ouvrier : lecture refusée');
select throws_ok($$ select public.secretary_line_setup('+33493022003', 'toujours') $$, '42501', null,
  'ouvrier : branchement refusé');
select throws_ok($$ select public.secretary_line_disconnect() $$, '42501', null, 'ouvrier : débranchement refusé');
select throws_ok($$ select public.secretary_set_paused(true) $$, '42501', null, 'ouvrier : pause refusée');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2200000-0000-4000-8000-000000000005',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select throws_ok($$ select public.my_secretary_line() $$, '42501', null, 'particulier : lecture refusée');
select throws_ok($$ select public.secretary_set_paused(true) $$, '42501', null, 'particulier : pause refusée');
select is((select count(*)::int from public.secretary_line_checks), 0, 'particulier : aucune vérification lue');

-- ---------- Autre artisan sans secrétaire ----------
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2200000-0000-4000-8000-000000000004',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok($$ select public.secretary_line_setup('+33493022004', 'toujours') $$,
  '22023', 'La secrétaire n''est pas comprise dans votre formule.', 'formule sans secrétaire : refusé');

-- ---------- Troisième artisan : unicité et numéro dédié ----------
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2200000-0000-4000-8000-000000000006',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok($$ select public.secretary_line_setup('+33493022002', 'toujours') $$,
  '22023', 'Cette ligne est déjà branchée sur un autre compte MENAO. Contactez un conseiller si c''est bien la vôtre.',
  'ligne déjà branchée par un autre artisan : refusée');
select is(public.secretary_line_setup('+33493022006', 'sans_reponse'), '+33970022006',
  'numéro dédié de l''artisan à composer en priorité');
select is((select forward_line from public.secretary_settings
  where artisan_id = 'c2201000-0000-4000-8000-000000000001'), null,
  'les réglages d''un autre artisan ne sont pas lus');
reset role;

-- ---------- Appel arrivé par le renvoi ----------
set local role service_role;
select is(public.voice_secretary_resolve('+33970022001', '+33493022002') ->> 'statut', 'ok',
  'vrai appel renvoyé : pris');
reset role;
select isnt((select line_verified_at from public.secretary_settings
  where artisan_id = 'c2201000-0000-4000-8000-000000000001'), null, 'ligne vérifiée par l''appel');
update public.secretary_settings set line_verified_at = null, paused = true
  where artisan_id = 'c2201000-0000-4000-8000-000000000001';
set local role service_role;
select is(public.voice_secretary_resolve('+33970022001', '+33493022002', '+33612340000'),
  '{"statut": "pause", "artisan_id": "c2201000-0000-4000-8000-000000000001"}'::jsonb,
  'en pause : non pris, l''artisan est connu pour garder l''appel');
reset role;
select isnt((select line_verified_at from public.secretary_settings
  where artisan_id = 'c2201000-0000-4000-8000-000000000001'), null, 'en pause, le renvoi est quand même vérifié');
update public.secretary_settings set line_verified_at = null, paused = false
  where artisan_id = 'c2201000-0000-4000-8000-000000000001';
set local role service_role;
select is(public.voice_secretary_resolve('+33970022001', '+33493022002', '+33970022001'),
  '{"statut": "verification"}'::jsonb, 'appel de vérification revenu par le renvoi : non pris');
select is(public.voice_secretary_resolve('+33970022001', null, '+33970022001'),
  '{"statut": "non_attribue"}'::jsonb, 'appel d''un numéro MENAO sans renvoi : non attribué');
reset role;
select isnt((select line_verified_at from public.secretary_settings
  where artisan_id = 'c2201000-0000-4000-8000-000000000001'), null, 'vérification enregistrée');

-- Nouveau branchement : vérification remise à vide.
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2200000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is(public.secretary_line_setup('+33493022002', 'sans_reponse'), '+33970022001', 'patron : rebranche');
select is(public.my_secretary_line() ->> 'verifiee_le', null, 'vérification à refaire');
reset role;

-- ---------- Vérifications : 3 par heure ----------
set local role service_role;
select is(public.voice_secretary_line_check('c2201000-0000-4000-8000-000000000001'),
  '{"statut": "ok", "ligne": "+33493022002", "vapi_phone_number_id": "vapi-c220-1"}'::jsonb,
  'vérification : ligne et numéro MENAO de l''appel');
select is(public.voice_secretary_line_check('c2201000-0000-4000-8000-000000000001') ->> 'statut', 'ok', '2e vérification');
select is(public.voice_secretary_line_check('c2201000-0000-4000-8000-000000000001') ->> 'statut', 'ok', '3e vérification');
select is(public.voice_secretary_line_check('c2201000-0000-4000-8000-000000000001'),
  '{"statut": "trop"}'::jsonb, '4e vérification dans l''heure : refusée');
select is(public.voice_secretary_line_check('c2201000-0000-4000-8000-000000000004'),
  '{"statut": "non_inclus"}'::jsonb, 'formule sans secrétaire : pas de vérification');
select is(public.voice_secretary_line_check('c2201000-0000-4000-8000-000000000006'),
  '{"statut": "indisponible"}'::jsonb, 'numéro MENAO sans identifiant Vapi : indisponible');
reset role;
update public.secretary_line_checks set created_at = now() - interval '61 minutes'
  where artisan_id = 'c2201000-0000-4000-8000-000000000001';
set local role service_role;
select is(public.voice_secretary_line_check('c2201000-0000-4000-8000-000000000001') ->> 'statut', 'ok',
  'une heure plus tard : de nouveau possible');
reset role;

-- Équipe MENAO : lit les vérifications.
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2200000-0000-4000-8000-000000000007',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'support'))::text, true);
select is((select count(*)::int from public.secretary_line_checks
  where artisan_id = 'c2201000-0000-4000-8000-000000000001'), 4, 'support : lit les vérifications');

-- ---------- Débranchement ----------
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2200000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select lives_ok($$ select public.secretary_line_disconnect() $$, 'patron : débranche');
select is(public.my_secretary_line() ->> 'ligne', null, 'ligne oubliée');
select is(public.my_secretary_line() ->> 'mode', null, 'mode oublié');
reset role;
set local role service_role;
select is(public.voice_secretary_line_check('c2201000-0000-4000-8000-000000000001'),
  '{"statut": "non_branchee"}'::jsonb, 'ligne débranchée : pas de vérification');
select is(public.voice_secretary_resolve('+33970022001', '+33493022002'),
  '{"statut": "non_attribue"}'::jsonb, 'ligne débranchée : plus reconnue');
reset role;
set local role anon;
select throws_ok($$ select public.my_secretary_line() $$, '42501', null, 'visiteur : lecture refusée');
select throws_ok('select 1 from public.secretary_line_checks', '42501', null, 'visiteur : aucune vérification');
reset role;

select * from finish();
rollback;
