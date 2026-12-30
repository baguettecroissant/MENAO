-- Manon prépare, et s'en occupe seule si l'artisan le veut (F-483, ADR 0644) : une préparation par
-- demande ou message, accord, temps d'annuler, heures interdites, confiance, clients sans compte.
-- Données fictives (e302…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3020000-0000-4000-8000-000000000001', 'prepare302.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3020000-0000-4000-8000-000000000002', 'prepare302.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3020000-0000-4000-8000-000000000003', 'prepare302.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e3020000-0000-4000-8000-000000000004', 'prepare302.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e3021000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000001', 'valide', 'PREPARE 302', 'communes', true),
  ('e3021000-0000-4000-8000-000000000002', 'e3020000-0000-4000-8000-000000000002', 'valide', 'AUTRE 302', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e3021000-0000-4000-8000-000000000001', 'base', 'cus_e302a', 'sub_e302a', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e3021000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000004', 'ouvrier', 'e3020000-0000-4000-8000-000000000001');
insert into public.projects (id, user_id, description, trade_code, ville_code_insee, ville_nom) values
  ('e3023000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000003', 'Fuite sous évier', 'plombier', '06088', 'Nice'),
  ('e3023000-0000-4000-8000-000000000002', 'e3020000-0000-4000-8000-000000000003', 'Robinet', 'plombier', '06088', 'Nice'),
  ('e3023000-0000-4000-8000-000000000003', 'e3020000-0000-4000-8000-000000000003', 'Douche', 'plombier', '06088', 'Nice');
insert into public.clients (id, artisan_id, kind, first_name, last_name, phone) values
  ('e3025000-0000-4000-8000-000000000001', 'e3021000-0000-4000-8000-000000000001', 'particulier', 'Lou', 'Essai', '+33600000001');
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('e3022000-0000-4000-8000-000000000003', 'e3023000-0000-4000-8000-000000000003', 'e3021000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000003', '+33612345678', 'acceptee');
select set_config('menao.transition_chantier', 'on', true);
insert into public.chantiers (id, artisan_id, client_id, particulier_id, project_id, request_id, origin, title) values
  ('e3024000-0000-4000-8000-000000000001', 'e3021000-0000-4000-8000-000000000001', null, 'e3020000-0000-4000-8000-000000000003', 'e3023000-0000-4000-8000-000000000003', 'e3022000-0000-4000-8000-000000000003', 'menao', 'Cuisine 302'),
  ('e3024000-0000-4000-8000-000000000002', 'e3021000-0000-4000-8000-000000000001', 'e3025000-0000-4000-8000-000000000001', null, null, null, 'client', 'Carnet 302');
update public.chantiers set status = 'en_cours' where id::text like 'e3024000%';
select set_config('menao.transition_chantier', '', true);

create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;
create function pg_temp.prep(p_source text) returns public.assistant_preparations language sql security definer as $$
  select * from public.assistant_preparations where source = p_source order by created_at desc, statut = 'perimee' limit 1
$$;
-- Jour ouvré, 10 h, dans N jours au moins.
create function pg_temp.creneau(n int) returns timestamptz language sql as $$
  select min((d + time '10:00') at time zone 'Europe/Paris') from (
    select ((now() at time zone 'Europe/Paris')::date + n + g)::date as d from generate_series(0, 6) g) x
  where extract(isodow from d) between 1 and 5
$$;
-- La fonction serveur a préparé.
create function pg_temp.preparer(p_source text, p_result jsonb) returns void language plpgsql security definer as $$
begin
  update public.assistant_preparations set preparer_a = now() where source = p_source and statut = 'a_preparer';
  perform public.assistant_prepare_claim(10);
  perform public.assistant_prepare_finish((pg_temp.prep(p_source)).id, p_result);
end $$;
-- Le temps d'annuler est passé.
create function pg_temp.passer() returns integer language plpgsql security definer as $$
begin
  update public.assistant_preparations set part_le = now() where statut = 'programmee';
  return app.send_assistant_preparations(now());
end $$;
create function pg_temp.creneaux(p_n int, p_autonome boolean) returns jsonb language sql as $$
  select jsonb_build_object('autonome', p_autonome, 'texte', 'Bonjour, je peux passer.',
    'args', jsonb_build_object('creneaux', jsonb_build_array(pg_temp.creneau(p_n), pg_temp.creneau(p_n + 7))),
    'view', jsonb_build_object('de', 'Demande de Zoé', 'titre', 'Fuite', 'dit', 'Prenez-la', 'client', 'Zoé', 'creneaux',
      jsonb_build_array(jsonb_build_object('debut', pg_temp.creneau(p_n), 'detail', 'Libre'),
        jsonb_build_object('debut', pg_temp.creneau(p_n + 7), 'detail', 'Libre'))))
$$;

-- 1. L'heure du départ.
select is(app.assistant_departure('2027-01-05 10:00+01', 10), '2027-01-05 10:10+01'::timestamptz, 'dix minutes après');
select is(app.assistant_departure('2027-01-05 18:55+01', 10), '2027-01-06 08:00+01'::timestamptz, 'après 19 h : le lendemain à 8 h');
select is(app.assistant_departure('2027-01-05 05:00+01', 10), '2027-01-05 08:00+01'::timestamptz, 'avant 8 h : à 8 h');
select is(app.assistant_departure('2027-01-09 20:00+01', 10), '2027-01-11 08:00+01'::timestamptz, 'samedi soir : lundi');
select is(app.assistant_departure('2027-01-10 11:00+01', 30), '2027-01-11 08:00+01'::timestamptz, 'dimanche : lundi');

-- 2. Une demande la réveille ; elle prépare, l'artisan accorde.
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, created_at) values
  ('e3022000-0000-4000-8000-000000000001', 'e3023000-0000-4000-8000-000000000001', 'e3021000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000003', '+33612345678', now());
select is((pg_temp.prep('demande:e3022000-0000-4000-8000-000000000001')).statut, 'a_preparer', 'demande reçue : à préparer');
select is((select count(*)::int from public.assistant_prepare_claim(10) c where c.id =
  (pg_temp.prep('demande:e3022000-0000-4000-8000-000000000001')).id), 0, 'pas avant que ses photos arrivent');
update public.assistant_preparations set preparer_a = now() where source = 'demande:e3022000-0000-4000-8000-000000000001';
select is((public.assistant_prepare_context((pg_temp.prep('demande:e3022000-0000-4000-8000-000000000001')).id) ->> 'metier'),
  (select label from public.trades where code = 'plombier'), 'contexte de la demande');
select ok(not public.assistant_prepare_context((pg_temp.prep('demande:e3022000-0000-4000-8000-000000000001')).id)::text like '%612345678%',
  'sans le téléphone du client');
select pg_temp.preparer('demande:e3022000-0000-4000-8000-000000000001', pg_temp.creneaux(3, true));
select is((pg_temp.prep('demande:e3022000-0000-4000-8000-000000000001')).statut, 'prete', 'au départ, elle demande');

select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select is(jsonb_array_length(public.my_assistant_board() -> 'pretes'), 1, 'une chose prête');
select is(public.my_assistant_board() #>> '{pretes,0,view,creneaux,1,detail}', 'Libre', 'ses deux créneaux');
select throws_ok($$ insert into public.assistant_preparations (artisan_id, user_id, geste, source) values
  ('e3021000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000001', 'relance', 'x') $$, '42501', null, 'lecture seule');
select throws_ok($$ select public.assistant_prepare_claim(1) $$, '42501', null, 'file réservée au serveur');
select throws_ok($$ select public.assistant_prepare_finish(gen_random_uuid(), null) $$, '42501', null, 'fin réservée au serveur');
select throws_ok($$ select public.assistant_prepare_context(gen_random_uuid()) $$, '42501', null, 'contexte réservé au serveur');
select throws_ok($$ select public.assistant_preparation_go((select id from public.assistant_preparations), 'Bonjour',
  array[pg_temp.creneau(20)]) $$, '22023', null, 'créneau qu''elle n''a pas proposé : refusé');
select ok(public.assistant_preparation_go((select id from public.assistant_preparations), 'Bonjour, voyons-nous.',
  array[pg_temp.creneau(3)]) >= now() + interval '10 minutes', 'part dans dix minutes au plus tôt');
select results_eq($$ select statut, modifiee, seule, jsonb_array_length(args -> 'creneaux') from public.assistant_preparations $$,
  $$ values ('programmee'::text, true, false, 1) $$, 'corrigé, un seul créneau gardé');
select is((select count(*)::int from public.appointment_proposals), 0, 'rien n''est parti');
select lives_ok($$ select public.assistant_preparation_cancel((select id from public.assistant_preparations)) $$, 'annulé');
select is((select statut from public.assistant_preparations), 'prete', 'retrouvé dans la pile');
select lives_ok($$ select public.assistant_preparation_later((select id from public.assistant_preparations)) $$, 'plus tard');
select is(jsonb_array_length(public.my_assistant_board() -> 'pretes'), 0, 'plus rien aujourd''hui');
select lives_ok($$ select public.assistant_preparation_go((select id from public.assistant_preparations)) $$, 'accordé finalement');
reset role;
select is((select expires_at from public.requests where id = 'e3022000-0000-4000-8000-000000000001')
  >= (pg_temp.prep('demande:e3022000-0000-4000-8000-000000000001')).part_le, true, 'la demande attend le départ');
select is(pg_temp.passer(), 1, 'parti');
select results_eq($$ select message, cardinality(slots) from public.appointment_proposals where request_id = 'e3022000-0000-4000-8000-000000000001' $$,
  $$ values ('Bonjour, voyons-nous.'::text, 1) $$, 'créneau et message reçus');
select is((select data ->> 'message' from public.notifications where type = 'creneaux_proposes'
  and data ->> 'request_id' = 'e3022000-0000-4000-8000-000000000001'), 'Bonjour, voyons-nous.', 'dans l''e-mail aussi');
select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select throws_ok($$ select public.assistant_preparation_cancel((select id from public.assistant_preparations)) $$, '22023', null, 'trop tard');
select is(jsonb_array_length(public.my_assistant_board() -> 'faites'), 1, 'au journal');

-- 3. Autres personnes : rien.
select pg_temp.connecter('e3020000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.assistant_preparations), 0, 'autre artisan : ne voit rien');
select throws_ok(format('select public.assistant_preparation_go(%L)', (pg_temp.prep('demande:e3022000-0000-4000-8000-000000000001')).id), '42501', null, 'ni ne décide');
select pg_temp.connecter('e3020000-0000-4000-8000-000000000004');
select is(public.my_assistant_board(), null, 'ouvrier : pas de pile');
select throws_ok($$ select public.set_assistant_trust('relance', true) $$, '42501', null, 'ni de réglage de confiance');
select ok(not (public.my_assistant_thread() -> 'reglages') ? 'confiance', 'ses réglages ne la montrent pas');
select pg_temp.connecter('e3020000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.assistant_preparations), 0, 'client : ne voit rien');
select is((select message from public.particulier_slot_proposals()), 'Bonjour, voyons-nous.', 'client : lit le message');
reset role;

-- 4. Message du client : réponse, reprise s'il réécrit, périmée si l'artisan répond.
create function pg_temp.ecrire(uid uuid, p_text text) returns uuid language sql security definer as $$
  insert into public.messages (chantier_id, author_id, kind, body) values ('e3024000-0000-4000-8000-000000000001', uid, 'texte', p_text) returning id
$$;
select pg_temp.ecrire('e3020000-0000-4000-8000-000000000003', 'La visite est à quelle heure ?');
select is((pg_temp.prep('message:e3024000-0000-4000-8000-000000000001')).statut, 'a_preparer', 'message : à préparer');
select pg_temp.ecrire('e3020000-0000-4000-8000-000000000003', 'Et combien de temps ?');
select results_eq($$ select statut, count(*)::int from public.assistant_preparations where source like 'message:e3024%' group by 1 order by 1 $$,
  $$ values ('a_preparer'::text, 1), ('perimee', 1) $$, 'il réécrit : une seule vivante');
select pg_temp.ecrire('e3020000-0000-4000-8000-000000000001', 'À 14 h');
select is((select count(*)::int from public.assistant_preparations where source like 'message:e3024%' and statut <> 'perimee'), 0,
  'l''artisan a répondu : rien à préparer');

-- 5. Faire seule : fermé tant que l'équipe ne l'ouvre pas, puis seulement si l'artisan l'a dit.
update public.platform_settings set value = 'false' where key = 'manon_fait_seule';
select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select is(public.my_assistant_thread() #>> '{reglages,seule_ouverte}', 'false', 'fermé : le choix est caché');
select throws_ok($$ select public.set_assistant_trust('reponse', true) $$, '22023', 'Ce réglage arrive bientôt', 'fermé : refusé aussi par la base');
reset role;
insert into public.assistant_settings (user_id, artisan_id, confiance) values
  ('e3020000-0000-4000-8000-000000000001', 'e3021000-0000-4000-8000-000000000001', '{"reponse": true}')
on conflict (user_id) do update set confiance = excluded.confiance;
select ok(not app.assistant_trusts('e3020000-0000-4000-8000-000000000001', 'reponse'), 'fermé : elle demande, même si c''était confié');
select ok(app.assistant_trusts('e3020000-0000-4000-8000-000000000001', 'rappel'), 'le rappel de la veille continue');
update public.assistant_settings set confiance = '{}' where user_id = 'e3020000-0000-4000-8000-000000000001';
update public.platform_settings set value = 'true' where key = 'manon_fait_seule';
select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.set_assistant_trust('reponse', true) $$, 'réponses confiées');
select throws_ok($$ select public.set_assistant_trust('devis', true) $$, '22023', null, 'un devis, jamais');
select lives_ok($$ select public.set_assistant_delay(30) $$, 'une demi-heure pour annuler');
select throws_ok($$ select public.set_assistant_delay(0) $$, '22023', null, 'jamais sans délai');
select is(public.my_assistant_thread() #>> '{reglages,delai}', '30', 'délai rendu');
select is(public.my_assistant_thread() #> '{reglages,confiance}',
  '{"rappel": true, "retard": false, "reponse": true, "nouvelles": false, "relance": false, "creneaux": false}'::jsonb, 'confiance rendue');
select lives_ok($$ select public.set_assistant_settings(true, false, true, 8) $$, 'autres réglages');
select is(public.my_assistant_thread() #>> '{reglages,confiance,reponse}', 'true', 'la confiance reste');
reset role;
select pg_temp.ecrire('e3020000-0000-4000-8000-000000000003', 'La visite est bien à 14 h ?');
select pg_temp.preparer('message:e3024000-0000-4000-8000-000000000001',
  '{"autonome": true, "texte": "Oui, à 14 h.", "view": {"titre": "Heure", "client": "Zoé"}}');
select results_eq($$ select statut, seule from public.assistant_preparations where source like 'message:e3024%' and statut <> 'perimee' $$,
  $$ values ('programmee'::text, true) $$, 'question simple : programmée seule');
select ok((pg_temp.prep('message:e3024000-0000-4000-8000-000000000001')).part_le >= now() + interval '30 minutes', 'avec son délai');
select is((select count(*)::int from public.notifications where user_id = 'e3020000-0000-4000-8000-000000000001'
  and type = 'assistante_message' and data ->> 'moment' = 'seule'), 1, 'l''artisan est prévenu avant');
select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.set_assistant_trust('reponse', false) $$, 'main reprise');
select is((select statut from public.assistant_preparations where geste = 'reponse' and statut <> 'perimee'), 'prete', 'elle attend un accord');
select lives_ok($$ select public.assistant_preparation_go((select id from public.assistant_preparations where geste = 'reponse' and statut = 'prete')) $$, 'accordée');
reset role;
select pg_temp.ecrire('e3020000-0000-4000-8000-000000000003', 'Finalement non');
select is((select count(*)::int from public.notifications where user_id = 'e3020000-0000-4000-8000-000000000001'
  and type = 'assistante_message' and data ->> 'moment' = 'depart'), 1, 'le client réécrit avant le départ : rien ne part, l''artisan le sait');
select is(pg_temp.passer(), 0, 'rien ne part');
select pg_temp.preparer('message:e3024000-0000-4000-8000-000000000001',
  '{"autonome": true, "texte": "Entendu.", "args": {"jours": []}, "view": {"titre": "Décalage", "client": "Zoé"}}');
select is((pg_temp.prep('message:e3024000-0000-4000-8000-000000000001')).autonome, false, 'des travaux qui bougent : jamais seule');
update public.assistant_preparations set statut = 'perimee' where source like 'message:e3024%';

-- 6. Client sans compte MENAO : SMS du téléphone, jamais seule.
insert into public.quotes (id, chantier_id, artisan_id, version, status, numero, total_ht_cents, total_tva_cents, total_ttc_cents, sent_at, valid_until, start_date, duration_days, payment_schedule, document) values
  ('e3026000-0000-4000-8000-000000000001', 'e3024000-0000-4000-8000-000000000002', 'e3021000-0000-4000-8000-000000000001', 1, 'envoye', 'DEVIS-2026-0302', 142000, 14200, 156200,
   now() - interval '12 days', current_date + 20, current_date + 30, 2, '[{"label":"Solde","percent":100}]', '{}');
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'devis_envoye' where id = 'e3024000-0000-4000-8000-000000000002';
select set_config('menao.transition_chantier', '', true);
insert into public.artisan_pricing_settings (artisan_id, quote_reminder_days) values ('e3021000-0000-4000-8000-000000000001', 0)
  on conflict (artisan_id) do update set quote_reminder_days = 0;
select app.assistant_sweep('2027-01-10 11:00+01');
select is((select count(*)::int from public.assistant_preparations where geste = 'relance' and artisan_id = 'e3021000-0000-4000-8000-000000000001'), 0, 'dimanche : pas de relance');
select app.assistant_sweep(date_trunc('week', now()) + interval '8 days 10 hours');
select is((pg_temp.prep('devis:e3026000-0000-4000-8000-000000000001')).statut, 'a_preparer', 'devis sans réponse : relance à préparer');
select pg_temp.preparer('devis:e3026000-0000-4000-8000-000000000001',
  '{"autonome": true, "texte": "Bonjour Lou, une question sur le devis ?", "view": {"titre": "Relance", "client": "Lou Essai", "sms": "+33600000001"}}');
select is((pg_temp.prep('devis:e3026000-0000-4000-8000-000000000001')).autonome, false, 'client du carnet : jamais seule');
select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select throws_ok($$ select public.assistant_preparation_go((select id from public.assistant_preparations where geste = 'relance')) $$,
  '22023', 'Ce message part de votre téléphone', 'pas d''envoi par MENAO');
select lives_ok($$ select public.assistant_preparation_sent((select id from public.assistant_preparations where geste = 'relance'), 'Bonjour Lou') $$, 'SMS parti du téléphone');
select throws_ok($$ select public.assistant_write_client('e3024000-0000-4000-8000-000000000002', 'Bonjour') $$, '22023', null, 'pas de conversation avec lui');
reset role;
select app.assistant_sweep(date_trunc('week', now()) + interval '8 days 11 hours');
select is((select count(*)::int from public.assistant_preparations where geste = 'relance'
  and artisan_id = 'e3021000-0000-4000-8000-000000000001'), 1, 'une fois par semaine au plus');

-- 7. « Je m'en occupe ? » après dix accords sans retouche.
insert into public.assistant_preparations (artisan_id, user_id, geste, source, statut, autonome, decidee_le, partie_le)
select 'e3021000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000001', 'relance', 'passe:' || g, 'partie', true,
  now() - make_interval(days => 20 - g), now() - make_interval(days => 20 - g) from generate_series(1, 9) g;
select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select is(public.my_assistant_board() -> 'proposition', 'null'::jsonb, 'neuf : pas encore');
reset role;
insert into public.assistant_preparations (artisan_id, user_id, geste, source, statut, autonome, decidee_le, partie_le) values
  ('e3021000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000001', 'relance', 'passe:10', 'partie', true, now() - interval '1 day', now() - interval '1 day');
select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select is(public.my_assistant_board() -> 'proposition', '{"geste": "relance", "nombre": 10}'::jsonb, 'dix : elle propose');
select lives_ok($$ select public.assistant_trust_later('relance') $$, 'non merci');
select is(public.my_assistant_board() -> 'proposition', 'null'::jsonb, 'elle n''insiste pas');
reset role;

-- 8. Discussion : nouvelles du chantier confiées, annulables ; un retard part aussitôt.
insert into public.assistant_messages (id, user_id, artisan_id, role, status, content) values
  ('e3027000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000001', 'e3021000-0000-4000-8000-000000000001', 'assistante', 'terminee', 'Voilà');
insert into public.assistant_actions (id, message_id, user_id, artisan_id, kind, args, view) values
  ('e3028000-0000-4000-8000-000000000001', 'e3027000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000001', 'e3021000-0000-4000-8000-000000000001',
   'journal_client', '{"chantier_id": "e3024000-0000-4000-8000-000000000001", "texte": "Le receveur est posé."}', '{"titre": "Suivi", "texte": "x"}'),
  ('e3028000-0000-4000-8000-000000000002', 'e3027000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000001', 'e3021000-0000-4000-8000-000000000001',
   'en_route', '{"chantier_id": "e3024000-0000-4000-8000-000000000001", "minutes": 15}', '{"titre": "Prévenir", "fait": "Zoé sait que vous arrivez"}');
select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select is(public.assistant_trust_action('e3028000-0000-4000-8000-000000000001'), null, 'pas confié : elle demande');
select public.set_assistant_trust('nouvelles', true), public.set_assistant_trust('retard', true);
select is(public.assistant_trust_action('e3028000-0000-4000-8000-000000000001') ->> 'status', 'faite', 'confié : programmé');
select lives_ok($$ select public.assistant_undo_action('e3028000-0000-4000-8000-000000000001') $$, 'annulé depuis la discussion');
select is((select statut from public.assistant_preparations where geste = 'nouvelles'), 'annulee', 'rien ne partira');
select is(public.assistant_trust_action('e3028000-0000-4000-8000-000000000002') ->> 'status', 'faite', 'retard : aussitôt');
reset role;
select is((select count(*)::int from public.notifications where type = 'artisan_en_route' and user_id = 'e3020000-0000-4000-8000-000000000003'), 1, 'le client le sait');

-- 9. Rappel de la veille : seule par défaut, sur accord si l'artisan le veut.
insert into public.appointments (id, chantier_id, starts_at) values
  ('e3029000-0000-4000-8000-000000000001', 'e3024000-0000-4000-8000-000000000001', ('2027-03-03'::date + time '14:00') at time zone 'Europe/Paris');
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'rdv_planifie' where id = 'e3024000-0000-4000-8000-000000000001';
select set_config('menao.transition_chantier', '', true);
create function pg_temp.rappels() returns integer language sql security definer as $$
  select count(*)::int from public.notifications where type = 'rdv_rappel' and user_id = 'e3020000-0000-4000-8000-000000000003'
$$;
select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select public.set_assistant_trust('rappel', false);
reset role;
select app.enqueue_appointment_reminders('2027-03-02 18:05+01');
select is(pg_temp.rappels(), 0, 'me demander : le client n''est pas prévenu sans accord');
select app.assistant_sweep('2027-03-02 09:07+01');
select is((pg_temp.prep('rdv:e3029000-0000-4000-8000-000000000001')).statut, 'prete', 'rappel à accorder, la veille au matin');
update public.assistant_preparations set statut = 'programmee', part_le = now() where source = 'rdv:e3029000-0000-4000-8000-000000000001';
select is(app.send_assistant_preparations(now()), 1, 'accordé : il part');
select is(pg_temp.rappels(), 1, 'le client est prévenu');
delete from public.assistant_preparations where geste = 'rappel';
select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select public.set_assistant_trust('rappel', true);
reset role;
update public.appointments set reminder_sent_at = null where id = 'e3029000-0000-4000-8000-000000000001';
select app.enqueue_appointment_reminders('2027-03-02 18:05+01');
select is(pg_temp.rappels(), 2, 'faire seule : prévenu à 18 h, comme avant');
select is((pg_temp.prep('rdv:e3029000-0000-4000-8000-000000000001')).statut, 'partie', 'et c''est au journal');

-- 10. Relecture d'un devis : « Laisser » tient, réservé au patron ; un devis ne part jamais d'ici.
insert into public.quotes (id, chantier_id, artisan_id, version, status, total_ttc_cents) values
  ('e3026000-0000-4000-8000-000000000002', 'e3024000-0000-4000-8000-000000000001', 'e3021000-0000-4000-8000-000000000001', 1, 'brouillon', 0);
select is(public.quote_review_context('e3026000-0000-4000-8000-000000000002', 'e3021000-0000-4000-8000-000000000001') ->> 'titre', 'Cuisine 302', 'contexte de relecture');
select is(public.quote_review_context('e3026000-0000-4000-8000-000000000002', 'e3021000-0000-4000-8000-000000000002'), null, 'jamais le devis d''un autre');
select public.save_quote_review('e3026000-0000-4000-8000-000000000002', '2-abc', '[{"key": "k"}]');
select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.leave_quote_point('e3026000-0000-4000-8000-000000000002', 'tva:10 %') $$, 'laissé');
select results_eq($$ select empreinte, laisses from public.quote_reviews $$, $$ values ('2-abc'::text, array['tva:10 %']) $$, 'retenu');
select pg_temp.connecter('e3020000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.quote_reviews), 0, 'autre artisan : rien');
select throws_ok($$ select public.leave_quote_point('e3026000-0000-4000-8000-000000000002', 'x') $$, '42501', null, 'ni décider');
reset role;
select throws_ok($$ insert into public.assistant_preparations (artisan_id, user_id, geste, source, statut, part_le) values
  ('e3021000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000001', 'devis', 'x', 'programmee', now()) $$, '23514', null,
  'un devis ne se programme pas');

-- 11. Plusieurs demandes à la fois : jamais les mêmes créneaux pour deux clients.
reset role;
select set_config('request.jwt.claims', '', true);
delete from public.assistant_preparations;
insert into public.projects (id, user_id, description, trade_code, ville_code_insee, ville_nom) values
  ('e3023000-0000-4000-8000-000000000004', 'e3020000-0000-4000-8000-000000000003', 'Lavabo', 'plombier', '06088', 'Nice'),
  ('e3023000-0000-4000-8000-000000000005', 'e3020000-0000-4000-8000-000000000003', 'Chasse', 'plombier', '06088', 'Nice');
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e3022000-0000-4000-8000-000000000004', 'e3023000-0000-4000-8000-000000000004', 'e3021000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000003', '+33612345678'),
  ('e3022000-0000-4000-8000-000000000005', 'e3023000-0000-4000-8000-000000000005', 'e3021000-0000-4000-8000-000000000001', 'e3020000-0000-4000-8000-000000000003', '+33612345678');
update public.assistant_preparations set preparer_a = now() - interval '1 minute';
select is((select count(*)::int from public.assistant_prepare_claim(10)), 1, 'deux demandes : une à la fois');
select public.assistant_prepare_finish((select id from public.assistant_preparations where statut = 'en_cours' and geste = 'creneaux'), pg_temp.creneaux(30, false));
select is(jsonb_path_exists(app.assistant_agenda_rows('e3021000-0000-4000-8000-000000000001') -> 'proposes', '$[*].slots[1]'), true,
  'ses créneaux sont réservés dans l''agenda qu''elle lit');
select is((select count(*)::int from public.assistant_prepare_claim(10)), 1, 'puis la suivante');
select public.assistant_prepare_finish((select id from public.assistant_preparations where statut = 'en_cours' and geste = 'creneaux'), pg_temp.creneaux(30, false));
select pg_temp.connecter('e3020000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.assistant_preparation_go((select id from public.assistant_preparations order by request_id limit 1)) $$, 'premier accord');
select throws_ok($$ select public.assistant_preparation_go((select id from public.assistant_preparations order by request_id desc limit 1)) $$,
  '22023', null, 'mêmes créneaux pour un autre client : refusé tout de suite, pas au départ');
reset role;

select * from finish();
rollback;
