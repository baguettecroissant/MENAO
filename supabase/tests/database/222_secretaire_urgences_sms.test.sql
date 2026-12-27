-- Urgences, SMS et démarchage de la secrétaire (F-277, ADR 0473) : réglages par le patron et le
-- chef d'équipe (un utilisateur de chaque rôle), contexte de l'appel, transfert d'urgence préparé
-- puis lancé, anti-boucle de l'appel revenu par le renvoi, SMS réservés une fois par appel,
-- démarchage écarté sans minute décomptée, lectures selon le rôle. Données fictives (identifiants
-- c222…, numéros +33970…, +33493… et +33600…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2220000-0000-4000-8000-000000000001', 'urgence222.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2220000-0000-4000-8000-000000000002', 'urgence222.chef@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2220000-0000-4000-8000-000000000003', 'urgence222.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2220000-0000-4000-8000-000000000004', 'urgence222.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2220000-0000-4000-8000-000000000005', 'urgence222.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('c2220000-0000-4000-8000-000000000007', 'urgence222.support@example.test', false, now(), '{"role":"support"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2221000-0000-4000-8000-000000000001', 'c2220000-0000-4000-8000-000000000001', 'valide', 'PATRON 222', 'Plomberie 222', 'communes'),
  ('c2221000-0000-4000-8000-000000000004', 'c2220000-0000-4000-8000-000000000004', 'valide', 'AUTRE 222', null, 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2221000-0000-4000-8000-000000000001', 'premium', 'cus_c222a', 'sub_c222a', 'active'),
  ('c2221000-0000-4000-8000-000000000004', 'premium', 'cus_c222b', 'sub_c222b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c2221000-0000-4000-8000-000000000001', 'c2220000-0000-4000-8000-000000000002', 'chef', 'c2220000-0000-4000-8000-000000000001'),
  ('c2221000-0000-4000-8000-000000000001', 'c2220000-0000-4000-8000-000000000003', 'ouvrier', 'c2220000-0000-4000-8000-000000000001');
update public.secretary_numbers set active = false;
insert into public.secretary_numbers (e164, kind, artisan_id, vapi_phone_number_id, active) values
  ('+33970022201', 'partage', null, 'vapi-c222-1', true);
insert into public.secretary_settings (artisan_id, forward_line, forward_mode) values
  ('c2221000-0000-4000-8000-000000000001', '+33600022201', 'sans_reponse'),
  ('c2221000-0000-4000-8000-000000000004', '+33493022204', 'sans_reponse');
-- Urgences passées à toute heure : ces essais tournent aussi la nuit (F-423, essai 283 pour la nuit).
update public.secretary_settings set transfer_night = true;

-- ---------- Structure ----------
select ok((select relrowsecurity from pg_class where oid = 'public.secretary_transfers'::regclass),
  'RLS activée sur secretary_transfers');
select ok((select relrowsecurity from pg_class where oid = 'public.secretary_sms'::regclass),
  'RLS activée sur secretary_sms');
select ok((select relrowsecurity from pg_class where oid = 'public.secretary_spam_calls'::regclass),
  'RLS activée sur secretary_spam_calls');
select is((select array[transfer_urgent, sms_caller, screen_spam, announce_closed]
  from public.secretary_settings where artisan_id = 'c2221000-0000-4000-8000-000000000001'),
  array[true, true, true, true], 'les quatre réglages sont activés par défaut');
select throws_ok(
  $$ update public.secretary_settings set urgent_phone = '0600000000'
     where artisan_id = 'c2221000-0000-4000-8000-000000000001' $$,
  '23514', null, 'portable des urgences hors format E.164 : refusé');

-- ---------- Patron : réglages ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2220000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select lives_ok(
  $$ select public.save_secretary_settings(null, true, 60, null, 'lucie', '  Plomberie 222,   bonjour ! ', false,
       '+33600022209', false, false, false) $$,
  'patron : enregistre les réglages du lot 4');
select is((select array[greeting, urgent_phone] from public.secretary_settings
  where artisan_id = 'c2221000-0000-4000-8000-000000000001'),
  array['Plomberie 222, bonjour !', '+33600022209'], 'phrase nettoyée et portable enregistrés');
select is((select array[transfer_urgent, sms_caller, screen_spam, announce_closed]
  from public.secretary_settings where artisan_id = 'c2221000-0000-4000-8000-000000000001'),
  array[false, false, false, false], 'interrupteurs coupés');
select lives_ok($$ select public.save_secretary_settings('Paul', true, 90, 'Pas le dimanche') $$,
  'appel à quatre arguments : toujours accepté');
select is((select array[greeting, urgent_phone, voice] from public.secretary_settings
  where artisan_id = 'c2221000-0000-4000-8000-000000000001'),
  array['Plomberie 222, bonjour !', '+33600022209', 'lucie'], 'les autres réglages sont gardés');
select is((select transfer_urgent from public.secretary_settings
  where artisan_id = 'c2221000-0000-4000-8000-000000000001'), false, 'interrupteur gardé');
select throws_ok(
  $$ select public.save_secretary_settings(null, true, 60, null, null, repeat('a', 201)) $$,
  '22023', 'La première phrase est trop longue (200 caractères au plus).', 'phrase trop longue : refusée');
select throws_ok(
  $$ select public.save_secretary_settings(null, true, 60, null, null, null, null, '0600000000') $$,
  '22023', 'Le numéro pour les urgences n''est pas valide.', 'portable invalide : refusé');
select throws_ok(
  $$ select public.save_secretary_settings(null, true, 60, null, null, null, null, '+33970022201') $$,
  '22023', 'Indiquez votre propre portable, pas un numéro de la secrétaire.', 'numéro MENAO : refusé');

-- ---------- Chef d'équipe : remet par défaut ----------
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2220000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select lives_ok(
  $$ select public.save_secretary_settings(null, true, 60, null, null, '', true, '', true, true, true) $$,
  'chef d''équipe : remet la phrase et le portable par défaut, réactive tout');
select is((select array[greeting, urgent_phone] from public.secretary_settings
  where artisan_id = 'c2221000-0000-4000-8000-000000000001'), array[null, null]::text[],
  'phrase et portable remis par défaut');

-- ---------- Ouvrier, particulier ----------
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2220000-0000-4000-8000-000000000003',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok($$ select public.save_secretary_settings(null, true, 60, null, null, 'Allô') $$,
  '42501', null, 'ouvrier : réglages refusés');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2220000-0000-4000-8000-000000000005',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select throws_ok($$ select public.save_secretary_settings(null, true, 60, null) $$,
  '42501', null, 'particulier : réglages refusés');
select throws_ok(
  $$ select public.voice_secretary_transfer_prepare('c2221000-0000-4000-8000-000000000001', 'appel-c222-x',
       null, 'phrase', 'sms') $$, '42501', null, 'particulier : transfert réservé au serveur');
select throws_ok($$ select public.voice_secretary_screen('c2221000-0000-4000-8000-000000000001', 'appel-c222-x') $$,
  '42501', null, 'particulier : démarchage réservé au serveur');
reset role;

-- ---------- Contexte de l'appel ----------
insert into public.artisan_absences (artisan_id, starts_on, ends_on) values
  ('c2221000-0000-4000-8000-000000000001', (now() at time zone 'Europe/Paris')::date + 3,
   (now() at time zone 'Europe/Paris')::date + 5),
  ('c2221000-0000-4000-8000-000000000001', (now() at time zone 'Europe/Paris')::date - 10,
   (now() at time zone 'Europe/Paris')::date - 8);
set local role service_role;
select is(jsonb_array_length(public.voice_secretary_context('c2221000-0000-4000-8000-000000000001') -> 'absences'),
  1, 'contexte : les absences à venir seulement');
select is(public.voice_secretary_context('c2221000-0000-4000-8000-000000000001') ->> 'ligne', '+33600022201',
  'contexte : la ligne (pour savoir si une urgence peut être passée)');
select is((public.voice_secretary_context('c2221000-0000-4000-8000-000000000001') ->> 'urgences')::boolean, true,
  'contexte : urgences activées');
select is(public.voice_secretary_context('c2221000-0000-4000-8000-000000000001') ->> 'accueil', null,
  'contexte : phrase par défaut');

-- ---------- Transfert d'urgence ----------
select is(public.voice_secretary_transfer_prepare('c2221000-0000-4000-8000-000000000001', 'appel-c222-1',
    '+33611122201', 'Urgence de Mme Test : fuite.', 'Urgence : Mme Test, fuite - rappelez au 06 11 12 22 01'),
  '{"transfert": "+33600022201", "sms": "+33600022201"}'::jsonb,
  'urgence : transfert vers la ligne de l''artisan, SMS sur ce portable');
select is(public.voice_secretary_transfer_prepare('c2221000-0000-4000-8000-000000000001', 'appel-c222-2',
    '+33600022201', 'phrase', 'sms') ->> 'transfert', null, 'l''appelant est la ligne elle-même : pas de transfert');
select is(public.voice_secretary_transfer_prepare('c2221000-0000-4000-8000-000000000004', 'appel-c222-3',
    '+33611122201', 'phrase', 'sms'),
  '{"transfert": "+33493022204", "sms": null}'::jsonb, 'ligne fixe : transfert possible, aucun portable pour le SMS');
reset role;
update public.secretary_settings set forward_mode = 'toujours'
  where artisan_id = 'c2221000-0000-4000-8000-000000000004';
set local role service_role;
select is(public.voice_secretary_transfer_prepare('c2221000-0000-4000-8000-000000000004', 'appel-c222-4',
    '+33611122201', 'phrase', 'sms') ->> 'transfert', null,
  'ligne renvoyée en permanence : la rappeler reviendrait à la secrétaire');
reset role;
update public.secretary_settings set transfer_urgent = false
  where artisan_id = 'c2221000-0000-4000-8000-000000000004';
set local role service_role;
select is(public.voice_secretary_transfer_prepare('c2221000-0000-4000-8000-000000000004', 'appel-c222-5',
    '+33611122201', 'phrase', 'sms') ->> 'transfert', null, 'urgences coupées : pas de transfert');

-- Lancé par Vapi : destination et phrase.
select is(public.voice_secretary_transfer_launch('c2221000-0000-4000-8000-000000000001', 'appel-c222-1'),
  '{"destination": "+33600022201", "phrase": "Urgence de Mme Test : fuite."}'::jsonb, 'transfert lancé');
select is(public.voice_secretary_transfer_launch('c2221000-0000-4000-8000-000000000004', 'appel-c222-1'),
  null, 'transfert d''un autre artisan : rien');

-- Anti-boucle : l'artisan ne décroche pas, sa ligne renvoie vers MENAO.
select is(public.voice_secretary_resolve('+33970022201', '+33600022201', '+33611122201'),
  '{"statut": "transfert_retour"}'::jsonb, 'même appelant revenu par le renvoi : non pris');
select is(public.voice_secretary_resolve('+33970022201', '+33600022201', '+33970022201'),
  '{"statut": "transfert_retour"}'::jsonb, 'numéro MENAO présenté par le transfert : non pris');
select is(public.voice_secretary_resolve('+33970022201', '+33600022201', '+33611199999') ->> 'statut', 'ok',
  'autre client pendant ce temps : pris');
reset role;
update public.secretary_transfers set launched_at = now() - interval '91 seconds' where call_id = 'appel-c222-1';
set local role service_role;
select is(public.voice_secretary_resolve('+33970022201', '+33600022201', '+33611122201') ->> 'statut', 'ok',
  'après 90 secondes : le client qui rappelle est pris');
select is(public.voice_secretary_resolve('+33970022201', '+33600022201', '+33970022201'),
  '{"statut": "verification"}'::jsonb, 'après 90 secondes : appel de vérification comme avant');

-- Fin de l'appel sans transfert abouti : SMS d'urgence une seule fois.
select is(public.voice_secretary_transfer_finish('appel-c222-1', false),
  jsonb_build_object('statut', 'echec', 'artisan_id', 'c2221000-0000-4000-8000-000000000001',
    'sms', '+33600022201', 'texte', 'Urgence : Mme Test, fuite - rappelez au 06 11 12 22 01'),
  'transfert sans réponse : SMS d''urgence à envoyer');
select is(public.voice_secretary_transfer_finish('appel-c222-1', false), null, 'une seule fois');
select is(public.voice_secretary_transfer_finish('appel-c222-3', true) ->> 'statut', 'echec',
  'transfert jamais lancé : non abouti');

-- ---------- SMS ----------
select is(public.voice_secretary_sms_claim('c2221000-0000-4000-8000-000000000001', 'appel-c222-1', 'appelant', 'message'),
  true, 'SMS au client : réservé');
select is(public.voice_secretary_sms_claim('c2221000-0000-4000-8000-000000000001', 'appel-c222-1', 'appelant', 'rendez_vous'),
  false, 'un seul SMS au client par appel');
select is(public.voice_secretary_sms_claim('c2221000-0000-4000-8000-000000000001', 'appel-c222-1', 'artisan', 'urgence'),
  true, 'SMS d''urgence à l''artisan : réservé à part');
select lives_ok($$ select public.voice_secretary_sms_done('appel-c222-1', 'appelant', true) $$, 'SMS envoyé');
select throws_ok(
  $$ select public.voice_secretary_sms_claim('c2221000-0000-4000-8000-000000000001', 'appel-c222-9', 'voisin', 'message') $$,
  '22023', null, 'destinataire inconnu : refusé');
reset role;
update public.secretary_settings set sms_caller = false, screen_spam = false
  where artisan_id = 'c2221000-0000-4000-8000-000000000004';
set local role service_role;
select is(public.voice_secretary_sms_claim('c2221000-0000-4000-8000-000000000004', 'appel-c222-6', 'appelant', 'message'),
  false, 'SMS au client coupé par l''artisan : rien ne part');

-- ---------- Démarchage ----------
select is(public.voice_secretary_screen('c2221000-0000-4000-8000-000000000001', 'appel-c222-7'), true,
  'démarchage écarté');
select is((select outcome from public.secretary_calls where call_id = 'appel-c222-7'), 'demarchage',
  'fiche de l''appel en « démarchage » (compteur de la semaine)');
select lives_ok(
  $$ select public.voice_record_usage('c2221000-0000-4000-8000-000000000001', 'appel-c222-7', 95, 'secretaire') $$,
  'minutes de l''appel de démarchage');
select is((select array[seconds::text, screened::text] from public.voice_usage where call_id = 'appel-c222-7'),
  array['0', 'true'], 'démarchage : 0 seconde décomptée');
select lives_ok(
  $$ select public.voice_record_usage('c2221000-0000-4000-8000-000000000001', 'appel-c222-8', 95, 'secretaire') $$,
  'minutes d''un appel ordinaire');
select is((select array[seconds::text, screened::text] from public.voice_usage where call_id = 'appel-c222-8'),
  array['95', 'false'], 'appel ordinaire : décompté comme avant');
select is(public.voice_secretary_screen('c2221000-0000-4000-8000-000000000004', 'appel-c222-10'), false,
  'filtre coupé par l''artisan : rien n''est écarté');
reset role;

-- ---------- Lectures ----------
-- Fiche de l'appel urgent (F-276), pour « Transfert vers vous » et « SMS au client ».
insert into public.secretary_calls (artisan_id, call_id, outcome)
values ('c2221000-0000-4000-8000-000000000001', 'appel-c222-1', 'urgent')
on conflict (call_id) do nothing;
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2220000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is(public.secretary_call_relay('appel-c222-1'),
  '{"transfert": "echec", "sms_appelant": "envoye", "sms_artisan": "en_cours"}'::jsonb,
  'patron : état du transfert et des SMS de son appel');
select is(public.secretary_call_relay('appel-c222-7') ->> 'transfert', null,
  'patron : appel sans transfert');
select is((select count(*)::int from public.secretary_spam_calls), 1, 'patron : lit ses démarchages écartés');
select is((select count(*)::int from public.secretary_sms), 2, 'patron : lit ses SMS (sans numéro)');
select is((select count(*)::int from public.secretary_transfers), 0, 'patron : transferts non lus');
select throws_ok($$ insert into public.secretary_spam_calls (call_id, artisan_id)
  values ('appel-c222-z', 'c2221000-0000-4000-8000-000000000001') $$, '42501', null, 'patron : aucune écriture');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2220000-0000-4000-8000-000000000003',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.secretary_spam_calls), 0, 'ouvrier : rien');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2220000-0000-4000-8000-000000000004',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.secretary_sms), 0, 'autre artisan : rien');
select is(public.secretary_call_relay('appel-c222-1'), null, 'autre artisan : pas l''appel d''un autre');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2220000-0000-4000-8000-000000000005',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select is((select count(*)::int from public.secretary_spam_calls), 0, 'particulier : rien');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2220000-0000-4000-8000-000000000007',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'support'))::text, true);
select is((select count(*)::int from public.secretary_transfers where call_id like 'appel-c222-%'), 2,
  'support : lit les transferts');
select is((select count(*)::int from public.secretary_sms where call_id like 'appel-c222-%'), 2,
  'support : lit les SMS');
reset role;
set local role anon;
select throws_ok('select 1 from public.secretary_transfers', '42501', null, 'visiteur : aucun transfert');
select throws_ok('select 1 from public.secretary_sms', '42501', null, 'visiteur : aucun SMS');
select throws_ok('select 1 from public.secretary_spam_calls', '42501', null, 'visiteur : aucun démarchage');
reset role;

select * from finish();
rollback;
