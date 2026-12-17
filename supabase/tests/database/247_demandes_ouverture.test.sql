-- Demandes de travaux prêtes pour l'ouverture (lot 117, F-309, ADR 0501) : date d'ouverture
-- vérifiée par la base, code SMS du particulier, alerte « Me prévenir » avec le projet gardé,
-- signalement des mauvaises demandes (règle « injoignable », décision de l'équipe, d'office après
-- 48 h, décompte), filet quand un artisan annule après avoir accepté. Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2470000-0000-4000-9000-000000000001', 'l247.c1@example.test', false, now(), '{"role":"particulier"}',
   '{"first_name":"Yohann"}'),
  ('c2470000-0000-4000-9000-000000000002', 'l247.c2@example.test', false, now(), '{"role":"particulier"}',
   '{"first_name":"Inès"}'),
  ('c2470000-0000-4000-9000-000000000003', 'l247.c3@example.test', false, now(), '{"role":"particulier"}',
   '{"first_name":"Karim"}'),
  ('c2470000-0000-4000-9000-000000000009', 'l247.admin@example.test', false, now(), '{"role":"admin"}', '{}');
insert into auth.users (id, email, is_anonymous, raw_app_meta_data, raw_user_meta_data) values
  ('c2470000-0000-4000-9000-000000000008', null, true, '{}', '{}');
insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
select ('c2470000-0000-4000-9000-00000000010' || n)::uuid, 'l247.a' || n || '@example.test', false, now(),
  '{"role":"artisan"}', '{}'
from generate_series(1, 4) n;

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
create function pg_temp.artisan(n int) returns uuid language sql as $$
  select ('c2471000-0000-4000-9000-00000000000' || n)::uuid
$$;
create function pg_temp.projet(n int) returns uuid language sql as $$
  select ('c2472000-0000-4000-9000-00000000000' || n)::uuid
$$;
create function pg_temp.demande(p int, a int) returns uuid language sql as $$
  select id from public.requests where project_id = pg_temp.projet(p) and artisan_id = pg_temp.artisan(a)
$$;

-- Isolement : artisans du seed et des autres tests en pause.
update public.artisans set paused = true;
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, connect_charges_enabled)
select pg_temp.artisan(n), ('c2470000-0000-4000-9000-00000000010' || n)::uuid, 'valide', 'L247 ' || n, 'communes', true
from generate_series(1, 4) n;
insert into public.artisan_trades (artisan_id, trade_code) select pg_temp.artisan(n), 'plombier' from generate_series(1, 4) n;
insert into public.artisan_zones (artisan_id, code_insee, nom) select pg_temp.artisan(n), '06088', 'Nice' from generate_series(1, 4) n;
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status, trial_end)
select pg_temp.artisan(n), 'base', 'cus_l247_' || n, 'sub_l247_' || n, 'trialing', now() + interval '30 days'
from generate_series(1, 4) n;

-- P1, P2 : Yohann ; P3, P4 : Inès ; P5 : Karim ; P6 : session anonyme (alerte d'ouverture).
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  criteria_validated_at)
select pg_temp.projet(n),
  case when n <= 2 then 'c2470000-0000-4000-9000-000000000001' when n <= 4 then 'c2470000-0000-4000-9000-000000000002'
    when n = 5 then 'c2470000-0000-4000-9000-000000000003' else 'c2470000-0000-4000-9000-000000000008' end::uuid,
  'criteres_valides', 'Fuite ' || n, 'Fuite sous évier ' || n, 'plombier', '06088', 'Nice', now()
from generate_series(1, 6) n;

create function pg_temp.envoyer(p int, artisans int[], p_phone text) returns int language sql as $$
  select public.send_project_requests(pg_temp.projet(p), (select array_agg(pg_temp.artisan(a)) from unnest(artisans) a),
    null, p_phone, 'des_que_possible', null, null)
$$;
create function pg_temp.reglages(p_ouverture text, p_sms boolean) returns void language sql as $$
  update public.platform_settings set value = to_jsonb(p_ouverture) where key = 'ouverture_demandes';
  update public.platform_settings set value = to_jsonb(p_sms) where key = 'verification_sms_particulier';
$$;

-- =====================================================================================
-- 1. Date d'ouverture vérifiée par la base
-- =====================================================================================
select pg_temp.reglages('2099-04-01T00:00:00+02:00', false);
select is(public.requests_opening() ->> 'open', 'false', 'avant la date : fermé');
select is((public.requests_opening() ->> 'opens_at')::timestamptz, '2099-04-01T00:00:00+02:00'::timestamptz,
  'date lue par le site, l''application et Manon');
select pg_temp.connecter('c2470000-0000-4000-9000-000000000003', 'particulier');
set local role authenticated;
select throws_ok($$ select pg_temp.envoyer(5, array[4], '+33611111111') $$,
  '22023', 'Les demandes de travaux ouvrent le 1er avril 2099.', 'avant l''ouverture : aucune demande ne part');
reset role;

-- Réglage par l'équipe : administrateurs seulement.
select pg_temp.connecter('c2470000-0000-4000-9000-000000000101', 'artisan');
set local role authenticated;
select throws_ok($$ select public.admin_save_request_settings(now(), true) $$, '42501', null,
  'réglage refusé à un artisan');
reset role;
select pg_temp.connecter('c2470000-0000-4000-9000-000000000009', 'admin');
set local role authenticated;
select lives_ok($$ select public.admin_save_request_settings(now() - interval '1 minute', true) $$,
  'l''administrateur ouvre les demandes et allume le code SMS');
reset role;
select ok((public.requests_opening() ->> 'open')::boolean and (public.requests_opening() ->> 'sms')::boolean,
  'ouvert, code SMS allumé');
select ok(exists (select 1 from public.audit_logs where action = 'demandes.ouverture'), 'réglage journalisé');

-- =====================================================================================
-- 2. Code SMS
-- =====================================================================================
select pg_temp.connecter('c2470000-0000-4000-9000-000000000003', 'particulier');
set local role authenticated;
select throws_ok($$ select pg_temp.envoyer(5, array[4], '+33611111111') $$,
  '22023', 'Confirmez d''abord votre numéro avec le code reçu par SMS.', 'numéro non vérifié : envoi refusé');
select throws_ok($$ select public.phone_verification_start('c2470000-0000-4000-9000-000000000003', '+33611111111') $$,
  '42501', null, 'création du code réservée à la fonction serveur');
select throws_ok($$ select 1 from public.phone_verifications $$, '42501', null, 'codes illisibles');
reset role;

select throws_ok($$ select public.phone_verification_start('c2470000-0000-4000-9000-000000000003', '+33411111111') $$,
  '22023', 'Indiquez un numéro de portable français (06 ou 07).', 'fixe ou étranger : refusé');
select set_config('test.code', public.phone_verification_start('c2470000-0000-4000-9000-000000000003', '+33611111111'), true);
select matches(current_setting('test.code'), '^[0-9]{6}$', 'code à 6 chiffres');
select is((select count(*)::int from public.phone_verifications
  where user_id = 'c2470000-0000-4000-9000-000000000003' and code_hash !~ current_setting('test.code')), 1,
  'seule l''empreinte du code est gardée');
select throws_ok($$ select public.phone_verification_start('c2470000-0000-4000-9000-000000000003', '+33611111111') $$,
  '22023', 'Un code vient de partir : attendez une minute avant d''en demander un autre.', 'un code par minute');

select pg_temp.connecter('c2470000-0000-4000-9000-000000000003', 'particulier');
set local role authenticated;
select is(public.verify_phone_code('+33611111111',
  case when current_setting('test.code') = '000000' then '111111' else '000000' end), 'faux', 'mauvais code');
select is(public.verify_phone_code('+33611111111', current_setting('test.code')), 'ok', 'bon code');
select is((select count(*)::int from public.verified_phones), 1, 'numéro vérifié, visible de son compte');
select is(pg_temp.envoyer(5, array[4], '+33611111111'), 1, 'numéro vérifié : demande envoyée');
reset role;
select is(public.phone_verification_start('c2470000-0000-4000-9000-000000000003', '+33611111111'), null,
  'numéro déjà vérifié : pas de nouveau code');
select ok((select phone_verified from public.requests where project_id = pg_temp.projet(5)),
  'l''artisan voit que le numéro est vérifié');

-- Le reste du test sans code SMS.
select pg_temp.reglages('2026-01-01T00:00:00+01:00', false);

-- =====================================================================================
-- 3. Alerte « Me prévenir » : projet gardé, e-mail du jour J
-- =====================================================================================
select pg_temp.connecter('c2470000-0000-4000-9000-000000000008', 'anon');
set local role authenticated;
select lives_ok($$ select public.subscribe_launch_alert('L247.Alerte@example.test', true, null, null,
  'c2472000-0000-4000-9000-000000000006') $$, 'alerte avec le projet de la session');
select lives_ok($$ select public.subscribe_launch_alert('l247.autre@example.test', true, null, null,
  'c2472000-0000-4000-9000-000000000001') $$, 'alerte avec le projet d''un autre');
reset role;
select is((select project_id from public.launch_alerts where email = 'l247.alerte@example.test'),
  pg_temp.projet(6), 'projet gardé avec l''alerte');
select is((select project_id from public.launch_alerts where email = 'l247.autre@example.test'), null,
  'projet d''un autre : ignoré');

-- Manon : projet noté, numéro de l'appel.
update public.projects set user_id = 'c2470000-0000-4000-9000-000000000008' where id = pg_temp.projet(4);
select lives_ok($$ select public.voice_keep_for_opening('c2472000-0000-4000-9000-000000000004', 'Inès',
  'l247.manon@example.test', '+33644444444', true) $$, 'Manon note le projet pour le jour J');

select pg_temp.reglages('2099-04-01T00:00:00+02:00', false);
select is_empty($$ select * from public.claim_launch_alerts(50) $$, 'avant l''ouverture : rien ne part');
select pg_temp.reglages('2026-01-01T00:00:00+01:00', false);
create temp table jour_j as select * from public.claim_launch_alerts(200)
  where email like 'l247.%';
select is((select count(*)::int from jour_j), 3, 'jour J : les trois alertes');
select matches((select path from jour_j where email = 'l247.alerte@example.test'), '^/demande-preparee/[0-9a-f]{64}$',
  'projet d''une session anonyme : lien de reprise');
select is((select path from jour_j where email = 'l247.autre@example.test'), '/', 'sans projet : l''accueil');
select is((select trade_label || ' · ' || ville_nom from jour_j where email = 'l247.alerte@example.test'),
  (select label from public.trades where code = 'plombier') || ' · Nice', 'métier et commune pour l''e-mail');
select ok((select via_ouverture and expires_at > now() + interval '29 days' from public.project_transfers
  where project_id = pg_temp.projet(6)), 'lien de 30 jours');
select is((select first_name || ' ' || coalesce(phone, '') from public.voice_work_request_preview(
  substr((select path from jour_j where email = 'l247.alerte@example.test'), 19))), null,
  'aperçu du lien sans coordonnées dictées');
select is((select summary from public.voice_work_request_preview(
  substr((select path from jour_j where email = 'l247.alerte@example.test'), 19))), 'Fuite sous évier 6',
  'aperçu du projet gardé');
select is((select first_name || ' · ' || phone || ' · ' || phone_verified::text from public.voice_work_requests
  where project_id = pg_temp.projet(4)), 'Inès · +33644444444 · true', 'projet de Manon : coordonnées dictées reprises');
select is_empty($$ select * from public.claim_launch_alerts(200) where email like 'l247.%' $$,
  'une seule prise en charge');
select lives_ok($$ select public.launch_alerts_sent(array(select id from jour_j)) $$, 'envoyées');
select is((select count(*)::int from public.launch_alerts where email like 'l247.%'), 0, 'alertes effacées');
update public.projects set user_id = 'c2470000-0000-4000-9000-000000000002' where id = pg_temp.projet(4);

-- =====================================================================================
-- 4. Mauvaises demandes
-- =====================================================================================
select pg_temp.connecter('c2470000-0000-4000-9000-000000000001', 'particulier');
set local role authenticated;
select is(pg_temp.envoyer(1, array[1], '+33612121212'), 1, 'P1 envoyé à A1');
select is(pg_temp.envoyer(2, array[2], '+33612121212'), 1, 'P2 envoyé à A2');
reset role;

-- A1 fixe un rendez-vous : chantier et conversation.
select pg_temp.connecter('c2470000-0000-4000-9000-000000000101', 'artisan');
select set_config('test.chantier1', public.artisan_fix_appointment(pg_temp.demande(1, 1), current_date + 2, '10:00')::text, true);
select is(app.artisan_month_requests(pg_temp.artisan(1)), 1, 'A1 : 1 demande ce mois');
set local role authenticated;
select throws_ok($$ select public.artisan_report_request(pg_temp.demande(1, 1), 'injoignable') $$, '22023',
  'Pour « injoignable », il faut 3 essais depuis MENAO (messages ou appels) sur 48 heures, sans réponse du client.',
  'injoignable sans essais : refusé');
select lives_ok($$ select public.artisan_log_call(pg_temp.demande(1, 1)) $$, 'appel lancé depuis MENAO');
select lives_ok($$ select public.artisan_log_call(pg_temp.demande(1, 1)) $$, 'second appel tout de suite');
select is((select count(*)::int from public.request_call_attempts), 1, 'un appel par tranche de 10 minutes');
select throws_ok($$ select public.artisan_log_call(pg_temp.demande(2, 2)) $$, '42501', null,
  'appel sur la demande d''un autre : refusé');
reset role;
insert into public.messages (chantier_id, author_id, kind, body, created_at)
select current_setting('test.chantier1')::uuid, 'c2470000-0000-4000-9000-000000000101', 'texte',
  'Bonjour, je vous rappelle ' || n, now() - interval '30 hours' + n * interval '1 hour'
from generate_series(1, 2) n;
update public.request_call_attempts set created_at = now() - interval '50 hours';

select pg_temp.connecter('c2470000-0000-4000-9000-000000000101', 'artisan');
set local role authenticated;
select is((public.artisan_request_detail(pg_temp.demande(1, 1)) -> 'essais' ->> 'calls')::int
  + (public.artisan_request_detail(pg_temp.demande(1, 1)) -> 'essais' ->> 'messages')::int, 3,
  'fiche : 3 essais tracés');
select lives_ok($$ select public.artisan_report_request(pg_temp.demande(1, 1), 'injoignable', 'Messagerie pleine') $$,
  'injoignable avec 3 essais sur 48 h : signalé');
select throws_ok($$ select public.artisan_report_request(pg_temp.demande(1, 1), 'doublon') $$, '22023',
  'Vous avez déjà signalé cette demande.', 'un seul signalement par demande');
select is((public.artisan_request_detail(pg_temp.demande(1, 1)) -> 'signalement' ->> 'statut'), 'en_verification',
  'fiche : signalement en vérification');
select is((select count(*)::int from public.my_request_reports()), 1, 'ses signalements');
reset role;
select is((select t.type::text || ' · ' || t.status::text from public.tickets t join public.request_reports rr on rr.ticket_id = t.id
  where rr.request_id = pg_temp.demande(1, 1)), 'demande_signalee · ouvert', 'ticket pour l''équipe');
select is((select messages_count || '+' || calls_count from public.request_reports where request_id = pg_temp.demande(1, 1)),
  '2+1', 'essais gardés comme preuve');
select ok(exists (select 1 from public.notifications where type::text = 'artisan_injoignable'
  and user_id = 'c2470000-0000-4000-9000-000000000001'), 'le particulier est prévenu');

-- RLS : l'artisan voit ses signalements, pas ceux des autres ; le particulier aucun.
select pg_temp.connecter('c2470000-0000-4000-9000-000000000102', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.request_reports), 0, 'autre artisan : aucun signalement');
select throws_ok($$ select public.staff_decide_request_report((select id from public.request_reports limit 1), true) $$,
  '42501', null, 'décision réservée à l''équipe');
select lives_ok($$ select public.artisan_report_request(pg_temp.demande(2, 2), 'faux_particulier') $$,
  'faux particulier : signalé');
reset role;
select pg_temp.connecter('c2470000-0000-4000-9000-000000000001', 'particulier');
set local role authenticated;
select is((select count(*)::int from public.request_reports), 0, 'particulier : aucun signalement');
reset role;

-- Décision de l'équipe.
select pg_temp.connecter('c2470000-0000-4000-9000-000000000009', 'admin');
set local role authenticated;
select is((public.staff_request_report((select ticket_id from public.request_reports where request_id = pg_temp.demande(1, 1)))
  ->> 'appels')::int, 1, 'fiche du ticket : ce que MENAO a vu');
select lives_ok($$ select public.staff_decide_request_report(
  (select id from public.request_reports where request_id = pg_temp.demande(1, 1)), true) $$, 'confirmé : ne compte pas');
select lives_ok($$ select public.staff_decide_request_report(
  (select id from public.request_reports where request_id = pg_temp.demande(2, 2)), false, 'Le client a répondu') $$,
  'refusé');
select throws_ok($$ select public.staff_decide_request_report(
  (select id from public.request_reports where request_id = pg_temp.demande(2, 2)), true) $$, '22023',
  'Signalement déjà traité.', 'une seule décision');
reset role;
select is(app.artisan_month_requests(pg_temp.artisan(1)), 0, 'A1 : la demande confirmée ne compte plus dans le mois');
select is(app.artisan_requests_30d(pg_temp.artisan(1)), 0, 'A1 : ni dans l''objectif ni dans la priorité');
select is(app.artisan_month_requests(pg_temp.artisan(2)), 1, 'A2 : signalement refusé, la demande compte');
select is((select t.status::text from public.tickets t join public.request_reports rr on rr.ticket_id = t.id
  where rr.request_id = pg_temp.demande(1, 1)), 'resolu', 'ticket résolu');
select is((select (data ->> 'confirme') from public.notifications where type::text = 'signalement_decide'
  and user_id = 'c2470000-0000-4000-9000-000000000101'), 'true', 'artisan prévenu de la décision');
select pg_temp.connecter('c2470000-0000-4000-9000-000000000101', 'artisan');
set local role authenticated;
select is((public.my_plan_usage() -> 'demandes' ->> 'ne_comptent_pas')::int, 1, 'compteur « ne compte pas »');
reset role;

-- =====================================================================================
-- 5. Filet : un artisan annule après avoir accepté
-- =====================================================================================
select pg_temp.connecter('c2470000-0000-4000-9000-000000000002', 'particulier');
set local role authenticated;
select is(pg_temp.envoyer(3, array[3, 4], '+33613131313'), 2, 'P3 envoyé à A3 et A4');
select is(pg_temp.envoyer(4, array[3], '+33613131313'), 1, 'P4 envoyé à A3 seul');
reset role;
select pg_temp.connecter('c2470000-0000-4000-9000-000000000103', 'artisan');
select set_config('test.chantier3', public.artisan_fix_appointment(pg_temp.demande(3, 3), current_date + 2, '09:00')::text, true);
select set_config('test.chantier4', public.artisan_fix_appointment(pg_temp.demande(4, 3), current_date + 3, '09:00')::text, true);
set local role authenticated;
select lives_ok($$ select public.artisan_cancel_chantier(current_setting('test.chantier3')::uuid, 'Planning complet') $$,
  'annulation alors qu''A4 suit encore P3');
select lives_ok($$ select public.artisan_cancel_chantier(current_setting('test.chantier4')::uuid,
  'Demande farfelue', 'fausse_demande') $$, 'annulation de P4, plus aucun artisan');
reset role;
select is((select count(*)::int from public.tickets where type = 'demande_sans_reponse' and project_id = pg_temp.projet(3)),
  0, 'P3 suivi par A4 : pas de ticket');
select is((select subject from public.tickets where type = 'demande_sans_reponse' and project_id = pg_temp.projet(4)),
  'Demande sans artisan : ' || (select label from public.trades where code = 'plombier') || ' à Nice', 'P4 : ticket pour l''équipe');
select is((select data ->> 'nouvelle_selection' || ' · ' || (data ->> 'project_id') from public.notifications
  where type = 'chantier_annule' and data ->> 'chantier_id' = current_setting('test.chantier4')),
  'true · ' || pg_temp.projet(4), 'le particulier reçoit le lien pour choisir d''autres artisans');
select ok(not exists (select 1 from public.notifications
  where type = 'chantier_annule' and data ->> 'chantier_id' = current_setting('test.chantier3') and data ? 'nouvelle_selection'),
  'P3 : rien de plus');
select is((select reason::text from public.request_reports where request_id = pg_temp.demande(4, 3)), 'pas_serieuse',
  'motif « demande pas sérieuse » : signalement pour l''équipe');

select pg_temp.connecter('c2470000-0000-4000-9000-000000000002', 'particulier');
set local role authenticated;
select throws_ok($$ select * from public.staff_project_selection('c2472000-0000-4000-9000-000000000004') $$, '42501', null,
  'sélection réservée à l''équipe');
reset role;
select pg_temp.connecter('c2470000-0000-4000-9000-000000000009', 'admin');
set local role authenticated;
select ok(not exists (select 1 from public.staff_project_selection(pg_temp.projet(4)) where artisan_id = pg_temp.artisan(3)),
  'sélection sans l''artisan déjà contacté');
select is((select count(*)::int from public.staff_project_selection(pg_temp.projet(4))), 3, 'trois artisans proposés');
select throws_ok($$ select public.staff_send_selection('c2472000-0000-4000-9000-000000000004',
  array['c2471000-0000-4000-9000-000000000003']::uuid[]) $$, '22023',
  'Un des artisans n''est plus disponible pour ce projet.', 'artisan déjà contacté : refusé');
select lives_ok($$ select public.staff_send_selection('c2472000-0000-4000-9000-000000000004',
  array['c2471000-0000-4000-9000-000000000004']::uuid[]) $$, 'sélection envoyée au particulier');
reset role;
select is((select jsonb_array_length(data -> 'artisan_ids') from public.notifications
  where type::text = 'nouvelle_selection' and user_id = 'c2470000-0000-4000-9000-000000000002'), 1,
  'le particulier reçoit la sélection et choisit');

-- =====================================================================================
-- 6. Sans réponse de l'équipe sous 48 h : ne compte pas d'office
-- =====================================================================================
update public.request_reports set created_at = now() - interval '49 hours' where request_id = pg_temp.demande(4, 3);
select is(app.auto_confirm_request_reports(), 1, 'un signalement confirmé d''office');
select is((select status::text || ' · ' || auto::text from public.request_reports where request_id = pg_temp.demande(4, 3)),
  'confirme · true', 'confirmé, d''office');

select * from finish();
rollback;
