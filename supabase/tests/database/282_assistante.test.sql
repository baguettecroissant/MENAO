-- Assistante personnelle (F-422, ADR 0590) : conversation privée de chacun, gestes faits une seule
-- fois avec les droits de la personne, annulation, rappels, mémoire et ménage. Données fictives (e282…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2820000-0000-4000-8000-000000000001', 'assistante282.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2820000-0000-4000-8000-000000000002', 'assistante282.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2820000-0000-4000-8000-000000000003', 'assistante282.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e2820000-0000-4000-8000-000000000004', 'assistante282.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2820000-0000-4000-8000-000000000005', 'assistante282.equipe@example.test', false, now(), '{"role":"admin"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2821000-0000-4000-8000-000000000001', 'e2820000-0000-4000-8000-000000000001', 'valide', 'ASSISTANTE 282', 'communes', true),
  ('e2821000-0000-4000-8000-000000000002', 'e2820000-0000-4000-8000-000000000002', 'valide', 'AUTRE 282', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2821000-0000-4000-8000-000000000001', 'premium', 'cus_e282a', 'sub_e282a', 'active'),
  ('e2821000-0000-4000-8000-000000000002', 'premium', 'cus_e282b', 'sub_e282b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2821000-0000-4000-8000-000000000001', 'e2820000-0000-4000-8000-000000000004', 'ouvrier', 'e2820000-0000-4000-8000-000000000001');
insert into public.projects (id, user_id, description, trade_code, ville_code_insee, ville_nom) values
  ('e2822000-0000-4000-8000-000000000001', 'e2820000-0000-4000-8000-000000000003', 'Refaire la salle de bain', 'plombier', '06088', 'Nice');
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('e2823000-0000-4000-8000-000000000001', 'e2822000-0000-4000-8000-000000000001',
   'e2821000-0000-4000-8000-000000000001', 'e2820000-0000-4000-8000-000000000003', '+33600000000', 'acceptee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('e2824000-0000-4000-8000-000000000001', 'e2822000-0000-4000-8000-000000000001', 'e2823000-0000-4000-8000-000000000001',
   'e2821000-0000-4000-8000-000000000001', 'e2820000-0000-4000-8000-000000000003', 'Salle de bain 282');
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'rdv_planifie' where id = 'e2824000-0000-4000-8000-000000000001';
select set_config('menao.transition_chantier', '', true);
insert into public.appointments (chantier_id, starts_at, status, duration_minutes) values
  ('e2824000-0000-4000-8000-000000000001', now() + interval '3 days', 'planifie', 60);

create function pg_temp.connecter(uid uuid, p_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;
-- Geste préparé par la fonction serveur, comme le fait artisan-agent.
create function pg_temp.geste(p_kind text, p_args jsonb, uid uuid default 'e2820000-0000-4000-8000-000000000001')
returns uuid language sql security definer as $$
  insert into public.assistant_actions (message_id, user_id, artisan_id, kind, args, view)
  select m.id, m.user_id, m.artisan_id, p_kind, p_args,
    jsonb_strip_nulls(jsonb_build_object('titre', 'essai', 'texte', p_args -> 'texte'))
  from public.assistant_messages m
  where m.user_id = uid and m.role = 'assistante' order by m.created_at desc limit 1
  returning id
$$;
create function pg_temp.fini(uid uuid default 'e2820000-0000-4000-8000-000000000001') returns void language sql security definer as $$
  update public.assistant_messages set status = 'terminee', content = 'Réponse' where user_id = uid and status = 'en_cours'
$$;
create temp table g (cle text primary key, id uuid);
grant all on g to authenticated;

set local role authenticated;

-- 1. Une question, une réponse à la fois, dans la limite du mois.
select pg_temp.connecter('e2820000-0000-4000-8000-000000000001');
select ok(public.assistant_ask('Qu''est-ce que j''ai demain ?') ? 'reponse_id', 'question enregistrée');
select results_eq($$ select role, status, content from public.assistant_messages order by created_at $$,
  $$ values ('artisan'::text, 'terminee'::text, 'Qu''est-ce que j''ai demain ?'::text), ('assistante', 'en_cours', '') $$,
  'question et place de la réponse');
select throws_ok($$ select public.assistant_ask('Et lundi ?') $$, '55P03', null, 'une réponse à la fois');
select throws_ok($$ select public.assistant_ask('  ') $$, '22023', null, 'message vide : refusé');
select pg_temp.fini();
reset role;
update public.plans set limites = jsonb_set(limites, '{agents,assistante_questions}', '1') where code = 'premium';
set local role authenticated;
select throws_ok($$ select public.assistant_ask('Encore ?') $$, '53400', null, 'limite du mois atteinte');
reset role;
update public.plans set limites = jsonb_set(limites, '{agents,assistante_questions}', '800') where code = 'premium';
set local role authenticated;
select public.assistant_ask('Une question sans réponse');
reset role;
select is((select questions from public.assistant_usage where user_id = 'e2820000-0000-4000-8000-000000000001'), 2, 'deux questions comptées');
update public.assistant_messages set status = 'echec' where status = 'en_cours' and user_id = 'e2820000-0000-4000-8000-000000000001';
select is((select questions from public.assistant_usage where user_id = 'e2820000-0000-4000-8000-000000000001'), 1, 'une réponse qui échoue ne compte pas');
delete from public.assistant_messages where user_id = 'e2820000-0000-4000-8000-000000000001' and content = 'Une question sans réponse';
delete from public.assistant_messages where user_id = 'e2820000-0000-4000-8000-000000000001' and status = 'echec';
set local role authenticated;

-- 2. Rien ne s'écrit en direct, et chacun ne voit que la sienne.
select throws_ok($$ insert into public.assistant_messages (user_id, artisan_id, role, content)
  values ('e2820000-0000-4000-8000-000000000001', 'e2821000-0000-4000-8000-000000000001', 'artisan', 'x') $$,
  '42501', null, 'pas d''écriture directe d''un message');
select throws_ok($$ insert into public.assistant_actions (message_id, user_id, artisan_id, kind, args, view)
  select id, user_id, artisan_id, 'pause', '{}', '{}' from public.assistant_messages limit 1 $$,
  '42501', null, 'pas d''écriture directe d''un geste');
select throws_ok($$ select count(*) from public.assistant_usage $$, '42501', null, 'compteur du mois fermé');
insert into g values ('pause', pg_temp.geste('pause', '{"en_pause": true}'));
insert into g values ('message', pg_temp.geste('message',
  '{"chantier_id": "e2824000-0000-4000-8000-000000000001", "texte": "Bonjour, je passe à 9 h."}'));
select is((select count(*)::int from public.assistant_actions), 2, 'la personne voit ses gestes');
select pg_temp.connecter('e2820000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.assistant_messages), 0, 'un autre artisan ne lit rien');
select is((select count(*)::int from public.assistant_actions), 0, 'ni les gestes');
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'pause')) $$, '42501', null, 'ni ne les fait');
select pg_temp.connecter('e2820000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.assistant_messages), 0, 'l''ouvrier de l''entreprise ne lit pas celle du patron');
select pg_temp.connecter('e2820000-0000-4000-8000-000000000005', 'admin');
select is((select count(*)::int from public.assistant_messages), 0, 'l''équipe MENAO non plus');
select throws_ok($$ select public.my_assistant_thread() $$, '42501', null, 'pas de fil sans fiche artisan');
select pg_temp.connecter('e2820000-0000-4000-8000-000000000003', 'particulier');
select throws_ok($$ select public.assistant_ask('Bonjour') $$, '42501', null, 'réservée aux artisans');

-- 3. Un geste direct se fait puis s'annule.
select pg_temp.connecter('e2820000-0000-4000-8000-000000000001');
select is(public.assistant_run_action((select id from g where cle = 'pause')),
  '{"status": "faite", "reversible": true}'::jsonb, 'mise en pause');
select ok((select paused from public.artisans where id = 'e2821000-0000-4000-8000-000000000001'), 'demandes en pause');
select lives_ok($$ select public.assistant_undo_action((select id from g where cle = 'pause')) $$, 'pause annulée');
select ok(not (select paused from public.artisans where id = 'e2821000-0000-4000-8000-000000000001'), 'demandes reprises');
select is((select status from public.assistant_actions where id = (select id from g where cle = 'pause')), 'annulee', 'geste marqué annulé');

-- 4. Un message part une seule fois, avec le texte relu, et ne s'annule pas.
select throws_ok($$ select public.assistant_edit_action((select id from g where cle = 'message'), '  ') $$, '22023', null, 'texte vide refusé');
select lives_ok($$ select public.assistant_edit_action((select id from g where cle = 'message'), 'Bonjour, je passe à 11 h.') $$, 'texte corrigé sur la carte');
select results_eq($$ select args ->> 'texte', view ->> 'texte', status from public.assistant_actions where id = (select id from g where cle = 'message') $$,
  $$ values ('Bonjour, je passe à 11 h.'::text, 'Bonjour, je passe à 11 h.'::text, 'a_confirmer'::text) $$, 'gardé, toujours à confirmer');
select is(public.assistant_run_action((select id from g where cle = 'message'), 'Bonjour, je passe à 10 h.') ->> 'status',
  'faite', 'message envoyé');
select is(public.assistant_run_action((select id from g where cle = 'message')) ->> 'status', 'faite', 'deuxième toucher sans effet');
select results_eq($$ select body from public.chantier_messages('e2824000-0000-4000-8000-000000000001') where kind = 'texte' $$,
  $$ values ('Bonjour, je passe à 10 h.'::text) $$, 'un seul message, celui relu');
select is((select view ->> 'texte' from public.assistant_actions where id = (select id from g where cle = 'message')),
  'Bonjour, je passe à 10 h.', 'la carte montre le texte parti');
select throws_ok($$ select public.assistant_edit_action((select id from g where cle = 'message'), 'Trop tard') $$, '22023', null, 'un message parti ne se corrige plus');
select throws_ok($$ select public.assistant_drop_action((select id from g where cle = 'message')) $$, '22023', 'Ce geste est déjà fait', 'ni ne s''écarte');
select throws_ok($$ select public.assistant_undo_action((select id from g where cle = 'message')) $$, '22023', null, 'un message envoyé ne s''annule pas');

-- 5. Agenda : bloquer, libérer, absence, jours de travaux.
insert into g values ('bloquer', pg_temp.geste('bloquer', jsonb_build_object(
  'date', (current_date + 5)::text, 'debut', '14:00', 'fin', '16:00', 'motif', 'Médecin')));
select public.assistant_run_action((select id from g where cle = 'bloquer'));
select is((select count(*)::int from public.artisan_blocked_slots where label = 'Médecin'), 1, 'créneau bloqué');
insert into g values ('liberer', pg_temp.geste('liberer',
  jsonb_build_object('id', (select id from public.artisan_blocked_slots where label = 'Médecin'))));
select public.assistant_run_action((select id from g where cle = 'liberer'));
select is((select count(*)::int from public.artisan_blocked_slots where label = 'Médecin'), 0, 'créneau libéré');
select public.assistant_undo_action((select id from g where cle = 'liberer'));
select is((select count(*)::int from public.artisan_blocked_slots where label = 'Médecin'), 1, 'libération annulée : le créneau revient');
reset role;
insert into public.secretary_calls (call_id, artisan_id, outcome)
values ('appel-282', 'e2821000-0000-4000-8000-000000000001', 'rendez_vous');
insert into public.secretary_messages (id, artisan_id, call_id, kind, caller_name, caller_phone, reason, appointment_at, blocked_slot_id)
select 'e2825000-0000-4000-8000-000000000001', artisan_id, 'appel-282', 'rendez_vous', 'Mme Exemple', '+33600000001', 'Fuite', starts_at, id
from public.artisan_blocked_slots where label = 'Médecin' and artisan_id = 'e2821000-0000-4000-8000-000000000001';
set local role authenticated;
insert into g values ('liberer2', pg_temp.geste('liberer',
  jsonb_build_object('id', (select id from public.artisan_blocked_slots where label = 'Médecin'))));
select public.assistant_run_action((select id from g where cle = 'liberer2'));
select is((select blocked_slot_id from public.secretary_messages where id = 'e2825000-0000-4000-8000-000000000001'), null, 'rendez-vous de la secrétaire retiré');
select public.assistant_undo_action((select id from g where cle = 'liberer2'));
select is((select blocked_slot_id from public.secretary_messages where id = 'e2825000-0000-4000-8000-000000000001'),
  (select id from public.artisan_blocked_slots where label = 'Médecin'), 'remis, le message retrouve son créneau');
select public.assistant_undo_action((select id from g where cle = 'bloquer'));
select is((select count(*)::int from public.artisan_blocked_slots where label = 'Médecin'), 0, 'blocage annulé');
insert into g values ('absence', pg_temp.geste('absence', jsonb_build_object(
  'du', (current_date + 20)::text, 'au', (current_date + 27)::text, 'motif', 'Congés')));
select public.assistant_run_action((select id from g where cle = 'absence'));
select is((select count(*)::int from public.artisan_absences where label = 'Congés'), 1, 'absence posée');
select public.assistant_undo_action((select id from g where cle = 'absence'));
select is((select count(*)::int from public.artisan_absences where label = 'Congés'), 0, 'absence annulée');
insert into g values ('jours', pg_temp.geste('jours_travaux', jsonb_build_object(
  'chantier_id', 'e2824000-0000-4000-8000-000000000001', 'debut', '08:00', 'fin', '17:00',
  'jours', jsonb_build_array((current_date + 10)::text, (current_date + 11)::text))));
select public.assistant_run_action((select id from g where cle = 'jours'));
select is((select count(*)::int from public.chantier_work_slots where chantier_id = 'e2824000-0000-4000-8000-000000000001'), 2, 'deux jours de travaux');
select public.assistant_undo_action((select id from g where cle = 'jours'));
select is((select count(*)::int from public.chantier_work_slots where chantier_id = 'e2824000-0000-4000-8000-000000000001'), 0, 'jours retirés');

-- 6. Un refus de la règle existante remonte, et le geste reste à confirmer.
insert into g values ('passe', pg_temp.geste('bloquer', jsonb_build_object(
  'date', (current_date - 5)::text, 'debut', '14:00', 'fin', '16:00')));
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'passe')) $$, '22023', 'Ce créneau est déjà passé', 'règle de l''agenda respectée');
select is((select status from public.assistant_actions where id = (select id from g where cle = 'passe')), 'a_confirmer', 'geste pas fait');
select public.assistant_drop_action((select id from g where cle = 'passe'));
select is((select status from public.assistant_actions where id = (select id from g where cle = 'passe')), 'ecartee', 'proposition écartée');
insert into g values ('inconnu', pg_temp.geste('effacer_tout', '{}'));
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'inconnu')) $$, '22023', 'Geste inconnu', 'geste inconnu refusé');

-- 7. Carnet, notes et dictée.
insert into g values ('chantier', pg_temp.geste('nouveau_chantier', jsonb_build_object(
  'client', '{"first_name": "Paul", "last_name": "Durand282", "phone": "0600000000"}'::jsonb,
  'titre', 'Fuite salle de bain', 'ville', 'Antibes',
  'visite', jsonb_build_object('date', (current_date + 4)::text, 'heure', '10:00', 'duree', 45))));
select public.assistant_run_action((select id from g where cle = 'chantier'));
select results_eq($$ select c.title, c.ville_nom, a.duration_minutes::int from public.chantiers c
  join public.appointments a on a.chantier_id = c.id where c.title = 'Fuite salle de bain' $$,
  $$ values ('Fuite salle de bain'::text, 'Antibes'::text, 45) $$, 'client, chantier et visite en un geste');
insert into g values ('client', pg_temp.geste('client', '{"client": {"last_name": "Seul282", "phone": "0600000001"}}'));
select public.assistant_run_action((select id from g where cle = 'client'));
select is((select count(*)::int from public.clients where last_name = 'Seul282'), 1, 'client ajouté au carnet');
select public.assistant_undo_action((select id from g where cle = 'client'));
select is((select count(*)::int from public.clients where last_name = 'Seul282'), 0, 'fiche encore vide : retirée');
insert into g values ('visite', pg_temp.geste('note_visite',
  '{"chantier_id": "e2824000-0000-4000-8000-000000000001", "texte": "20 m² de faïence à déposer"}'));
select public.assistant_run_action((select id from g where cle = 'visite'));
select is((select artisan_notes from public.appointments where chantier_id = 'e2824000-0000-4000-8000-000000000001'),
  '20 m² de faïence à déposer', 'note de visite');
select public.artisan_save_appointment_notes('e2824000-0000-4000-8000-000000000001', '20 m² de faïence à déposer, sol compris');
select throws_ok($$ select public.assistant_undo_action((select id from g where cle = 'visite')) $$, '22023', null, 'corrigée depuis : la correction reste');
select public.artisan_save_appointment_notes('e2824000-0000-4000-8000-000000000001', '20 m² de faïence à déposer');
select public.assistant_undo_action((select id from g where cle = 'visite'));
select is((select artisan_notes from public.appointments where chantier_id = 'e2824000-0000-4000-8000-000000000001'), null, 'note retirée');
insert into g values ('note', pg_temp.geste('note_chantier',
  '{"chantier_id": "e2824000-0000-4000-8000-000000000001", "texte": "Code du portail 4512"}'));
select public.assistant_run_action((select id from g where cle = 'note'));
select is((select count(*)::int from public.chantier_notes where body = 'Code du portail 4512'), 1, 'note interne');
select public.assistant_undo_action((select id from g where cle = 'note'));
select is((select count(*)::int from public.chantier_notes where body = 'Code du portail 4512'), 0, 'note interne retirée');
insert into g values ('dictee', pg_temp.geste('dictee_devis',
  '{"chantier_id": "e2824000-0000-4000-8000-000000000001", "texte": "Dépose de 20 m² de faïence"}'));
select public.assistant_run_action((select id from g where cle = 'dictee'));
insert into g values ('dictee2', pg_temp.geste('dictee_devis',
  '{"chantier_id": "e2824000-0000-4000-8000-000000000001", "texte": "Pose de 20 m² de carrelage"}'));
select public.assistant_run_action((select id from g where cle = 'dictee2'));
reset role;
select is((select transcript from public.quote_dictations where chantier_id = 'e2824000-0000-4000-8000-000000000001'),
  E'Dépose de 20 m² de faïence\nPose de 20 m² de carrelage', 'dictée à la suite');
set local role authenticated;
select throws_ok($$ select public.assistant_undo_action((select id from g where cle = 'dictee')) $$, '22023', null, 'la première ne s''annule plus seule');
select public.assistant_undo_action((select id from g where cle = 'dictee2'));
select public.assistant_undo_action((select id from g where cle = 'dictee'));
reset role;
select is((select count(*)::int from public.quote_dictations where chantier_id = 'e2824000-0000-4000-8000-000000000001'), 0, 'dictée posée puis retirée');
set local role authenticated;

-- 8. Consigne de la secrétaire : ajoutée à la suite, puis retirée.
insert into g values ('consigne', pg_temp.geste('secretaire_consigne', '{"texte": "Pas de dépannage le week-end."}'));
select public.assistant_run_action((select id from g where cle = 'consigne'));
insert into g values ('consigne2', pg_temp.geste('secretaire_consigne', '{"texte": "Fermé du 24 au 2."}'));
select public.assistant_run_action((select id from g where cle = 'consigne2'));
select is((select instructions from public.secretary_settings where artisan_id = 'e2821000-0000-4000-8000-000000000001'),
  E'Pas de dépannage le week-end.\nFermé du 24 au 2.', 'consignes à la suite');
select public.assistant_undo_action((select id from g where cle = 'consigne2'));
select is((select instructions from public.secretary_settings where artisan_id = 'e2821000-0000-4000-8000-000000000001'),
  'Pas de dépannage le week-end.', 'la dernière retirée');

-- 9. Rappels et mémoire.
insert into g values ('rappel', pg_temp.geste('rappel', jsonb_build_object(
  'texte', 'Commander le carrelage', 'le', now() + interval '1 hour', 'chantier_id', 'e2824000-0000-4000-8000-000000000001')));
select public.assistant_run_action((select id from g where cle = 'rappel'));
insert into g values ('retenir', pg_temp.geste('retenir', '{"texte": "Pas de rendez-vous le vendredi après-midi"}'));
select public.assistant_run_action((select id from g where cle = 'retenir'));
select is(jsonb_array_length(public.my_assistant_thread() -> 'rappels'), 1, 'rappel à venir dans le fil');
select is(public.my_assistant_thread() #>> '{rappels,0,chantier}', 'Salle de bain 282', 'avec son chantier');
select is(public.my_assistant_thread() #>> '{memoire,0,texte}', 'Pas de rendez-vous le vendredi après-midi', 'mémoire dans le fil');
insert into g values ('hier', pg_temp.geste('rappel', jsonb_build_object('texte', 'Trop tard', 'le', now() - interval '1 hour')));
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'hier')) $$, '22023', null, 'pas de rappel dans le passé');
select is(jsonb_array_length((public.my_assistant_thread() -> 'messages' -> 1) -> 'actions') > 5, true, 'gestes rangés sous leur réponse');
reset role;
select is(app.send_assistant_reminders(), 0, 'rien avant l''heure');
update public.assistant_reminders set remind_at = now() - interval '1 minute' where body = 'Commander le carrelage';
select is(app.send_assistant_reminders(), 1, 'rappel envoyé à l''heure');
select is(app.send_assistant_reminders(), 0, 'une seule fois');
select results_eq($$ select data ->> 'texte', data ->> 'titre' from public.notifications
  where user_id = 'e2820000-0000-4000-8000-000000000001' and type = 'assistante_rappel' $$,
  $$ values ('Commander le carrelage'::text, 'Salle de bain 282'::text) $$, 'notification du rappel');

-- 10. L'ouvrier a la sienne, sans les droits du patron.
set local role authenticated;
select pg_temp.connecter('e2820000-0000-4000-8000-000000000004');
select ok(public.assistant_ask('Mets l''entreprise en pause') ? 'reponse_id', 'l''ouvrier a son assistante');
insert into g values ('ouvrier', pg_temp.geste('pause', '{"en_pause": true}', 'e2820000-0000-4000-8000-000000000004'));
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'ouvrier')) $$, '42501', null, 'mais pas la main sur les demandes');
insert into g values ('ouvrier2', pg_temp.geste('secretaire_consigne', '{"texte": "x"}', 'e2820000-0000-4000-8000-000000000004'));
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'ouvrier2')) $$, '42501', null, 'ni sur la secrétaire');

insert into g values ('ouvrier3', pg_temp.geste('rappel', jsonb_build_object('texte', 'Prendre la scie', 'le', now() + interval '1 hour'),
  'e2820000-0000-4000-8000-000000000004'));
select public.assistant_run_action((select id from g where cle = 'ouvrier3'));

-- Suspendu : il ne lit plus rien, son rappel attend. Retiré : tout s'efface.
reset role;
update public.assistant_reminders set remind_at = now() - interval '1 minute' where body = 'Prendre la scie';
update public.artisan_members set suspended_at = now(), suspended_reason = 'patron' where user_id = 'e2820000-0000-4000-8000-000000000004';
select is(app.send_assistant_reminders(), 0, 'membre suspendu : rien ne part');
set local role authenticated;
select is((select count(*)::int from public.assistant_messages), 0, 'ni ne se lit');
reset role;
update public.artisan_members set suspended_at = null, suspended_reason = null where user_id = 'e2820000-0000-4000-8000-000000000004';
select is(app.send_assistant_reminders(), 1, 'de retour : le rappel arrive');
set local role authenticated;

-- 11. Effacer la conversation garde les rappels et la mémoire ; ménage à quatre-vingt-dix jours.
select pg_temp.connecter('e2820000-0000-4000-8000-000000000001');
select public.assistant_clear();
select is(jsonb_array_length(public.my_assistant_thread() -> 'messages'), 0, 'conversation effacée');
select is(jsonb_array_length(public.my_assistant_thread() -> 'memoire'), 1, 'mémoire gardée');
select public.assistant_forget((select id from public.assistant_notes limit 1));
select is((select count(*)::int from public.assistant_notes), 0, 'oublié');
reset role;
select is((select count(*)::int from public.assistant_messages where user_id = 'e2820000-0000-4000-8000-000000000004'), 2, 'celle de l''ouvrier reste');
select cmp_ok((select questions from public.assistant_usage where user_id = 'e2820000-0000-4000-8000-000000000001'), '>', 0, 'le compteur du mois survit à l''effacement');
delete from public.artisan_members where user_id = 'e2820000-0000-4000-8000-000000000004';
select is((select count(*)::int from public.assistant_messages where user_id = 'e2820000-0000-4000-8000-000000000004')
  + (select count(*)::int from public.assistant_reminders where user_id = 'e2820000-0000-4000-8000-000000000004'), 0, 'membre retiré : tout s''efface');
insert into public.assistant_messages (user_id, artisan_id, role, content, created_at)
values ('e2820000-0000-4000-8000-000000000001', 'e2821000-0000-4000-8000-000000000001', 'artisan', 'Vieille question', now() - interval '91 days');
select app.purge_assistant();
select is((select count(*)::int from public.assistant_messages where user_id = 'e2820000-0000-4000-8000-000000000001'), 0, 'effacée après 90 jours');

-- 12. Fermé sans connexion.
set local role anon;
select throws_ok($$ select public.my_assistant_thread() $$, '42501', null, 'rien sans connexion');
select throws_ok($$ select count(*) from public.assistant_messages $$, '42501', null, 'aucune table ouverte');
reset role;

select * from finish();
rollback;
