-- Le point à voix haute et les habitudes de Manon (F-510, ADR 0669) : réglages, sonnerie, réponse,
-- refus, appel manqué, ce qui est prêt, départ différé, habitudes et leur rythme. Données fictives (f315…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('f3150000-0000-4000-8000-000000000001', 'point315.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('f3150000-0000-4000-8000-000000000002', 'point315.base@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('f3150000-0000-4000-8000-000000000003', 'point315.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('f3150000-0000-4000-8000-000000000004', 'point315.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('f3150000-0000-4000-8000-000000000005', 'point315.chef@example.test', false, now(), '{"role":"artisan"}', '{}');
update public.profiles set first_name = 'Thomas' where user_id = 'f3150000-0000-4000-8000-000000000001';
update public.profiles set first_name = 'Camille' where user_id = 'f3150000-0000-4000-8000-000000000003';
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('f3151000-0000-4000-8000-000000000001', 'f3150000-0000-4000-8000-000000000001', 'valide', 'POINT 315', 'communes', true),
  ('f3151000-0000-4000-8000-000000000002', 'f3150000-0000-4000-8000-000000000002', 'valide', 'BASE 315', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('f3151000-0000-4000-8000-000000000001', 'premium', 'cus_f315a', 'sub_f315a', 'active'),
  ('f3151000-0000-4000-8000-000000000002', 'base', 'cus_f315b', 'sub_f315b', 'active');
insert into public.push_tokens (user_id, token, platform) values
  ('f3150000-0000-4000-8000-000000000001', 'ExponentPushToken[essai315]', 'ios');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('f3151000-0000-4000-8000-000000000001', 'f3150000-0000-4000-8000-000000000004', 'ouvrier', 'f3150000-0000-4000-8000-000000000001'),
  ('f3151000-0000-4000-8000-000000000001', 'f3150000-0000-4000-8000-000000000005', 'chef', 'f3150000-0000-4000-8000-000000000001');
insert into public.clients (id, artisan_id, kind, first_name, last_name, email, phone) values
  ('f3155000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', 'particulier', 'Lou', 'Essai', 'lou315@example.test', '+33600000001');
select set_config('menao.transition_chantier', 'on', true);
insert into public.chantiers (id, artisan_id, client_id, particulier_id, origin, title) values
  ('f3154000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', 'f3155000-0000-4000-8000-000000000001', null, 'client', 'Chauffe-eau 315'),
  ('f3154000-0000-4000-8000-000000000002', 'f3151000-0000-4000-8000-000000000001', 'f3155000-0000-4000-8000-000000000001', null, 'client', 'Terrasse 315');
update public.chantiers set status = 'en_cours'::public.chantier_status where id = 'f3154000-0000-4000-8000-000000000001';
update public.chantiers set status = 'devis_envoye'::public.chantier_status where id = 'f3154000-0000-4000-8000-000000000002';
select set_config('menao.transition_chantier', '', true);

create function pg_temp.connecter(uid uuid, p_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;
create function pg_temp.a_paris(p_jour date, p_heure time) returns timestamptz language sql as $$
  select (p_jour + p_heure) at time zone 'Europe/Paris'
$$;
-- Un jour ouvré, puis un samedi, tous deux à venir.
create temp table j as
  select (select d::date from generate_series(current_date + 1, current_date + 20, interval '1 day') d
      where extract(isodow from d) = 3 and not app.is_french_public_holiday(d::date) order by d limit 1) as ouvre,
    (select d::date from generate_series(current_date + 1, current_date + 20, interval '1 day') d
      where extract(isodow from d) = 6 order by d limit 1) as samedi;
grant all on j to public;
create temp table k (cle text primary key, id uuid, v jsonb);
grant all on k to public;

-- ---------- Réglages ----------
select pg_temp.connecter('f3150000-0000-4000-8000-000000000001');
set local role authenticated;
select is(public.my_assistant_thread() #> '{reglages,points}', '{"soir_a": 1110, "appels": true, "soir_appel": false, "matin_appel": false}'::jsonb,
  'au départ : aucun appel, point du soir à 18 h 30');
select throws_ok($$ select public.set_assistant_points(true, false, 7, true, true, 1100) $$, '22023', null, 'heure du soir hors de la liste : refusée');
select lives_ok($$ select public.set_assistant_points(true, true, 7, true, true, 1080) $$, 'le patron choisit les deux appels, le soir à 18 h');
select is(public.my_assistant_thread() #> '{reglages,points}', '{"soir_a": 1080, "appels": true, "soir_appel": true, "matin_appel": true}'::jsonb, 'réglages relus');
select lives_ok($$ select public.set_assistant_settings(true, true, true, 7) $$, 'ancienne version de l''application : réglages acceptés');
select is(public.my_assistant_thread() #>> '{reglages,points,soir_appel}', 'true', 'et le choix de l''appel reste');
reset role;
select pg_temp.connecter('f3150000-0000-4000-8000-000000000002');
set local role authenticated;
select is(public.my_assistant_thread() #>> '{reglages,points,appels}', 'false', 'formule Base : pas d''appel');
select throws_ok($$ select public.set_assistant_points(true, false, 7, true, true, 1110) $$, '22023', 'Votre formule ne comprend pas la voix', 'formule sans voix : refusé');
select lives_ok($$ select public.set_assistant_points(true, false, 7, true, false, 1020) $$, 'elle choisit quand même l''heure du point écrit');
reset role;
select is(app.assistant_can_call('f3150000-0000-4000-8000-000000000005', 'f3151000-0000-4000-8000-000000000001'), true, 'chef d''équipe : il peut être appelé');
select is(app.assistant_can_call('f3150000-0000-4000-8000-000000000004', 'f3151000-0000-4000-8000-000000000001'), false, 'ouvrier : jamais');

-- ---------- Elle sonne ----------
select is(app.assistant_may_ring('f3150000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', pg_temp.a_paris((select samedi from j), '18:00')), false, 'jamais le samedi');
select is(app.assistant_may_ring('f3150000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', '2027-05-06 18:00+02'), false, 'jamais un jour férié');
select is(app.assistant_may_ring('f3150000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', pg_temp.a_paris((select ouvre from j), '18:00')), true, 'un jour ouvré : oui');
insert into public.appointments (id, chantier_id, starts_at, status) values
  ('f3156000-0000-4000-8000-000000000001', 'f3154000-0000-4000-8000-000000000002', pg_temp.a_paris((select ouvre from j), '17:30'), 'planifie');
select is(app.assistant_may_ring('f3150000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', pg_temp.a_paris((select ouvre from j), '18:00')), false, 'jamais pendant un rendez-vous');
delete from public.appointments where id = 'f3156000-0000-4000-8000-000000000001';
insert into public.assistant_voice_usage (artisan_id, month, seconds)
select 'f3151000-0000-4000-8000-000000000001', app.paris_month(now()), (app.assistant_voice('f3151000-0000-4000-8000-000000000001') ->> 'incluses')::int - 60;
select is(app.assistant_may_ring('f3150000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', pg_temp.a_paris((select ouvre from j), '18:00')), false, 'plus assez de minutes de voix : elle écrit');
delete from public.assistant_voice_usage where artisan_id = 'f3151000-0000-4000-8000-000000000001';

select is((select count(*)::int from public.assistant_calls where user_id::text like 'f3150000-%'), 0, 'rien n''a encore sonné');
select app.send_assistant_briefs(pg_temp.a_paris((select ouvre from j), '18:30'));
select is((select count(*)::int from public.assistant_calls where user_id = 'f3150000-0000-4000-8000-000000000001'), 0, '18 h 30 : ce n''est pas son heure');
select app.send_assistant_briefs(pg_temp.a_paris((select ouvre from j), '18:00'));
select results_eq($$ select moment, statut, ouverture from public.assistant_calls where user_id = 'f3150000-0000-4000-8000-000000000001' $$,
  $$ values ('soir', 'sonne', 'Bonsoir Thomas. Alors, cette journée ?') $$, '18 h : elle sonne');
select results_eq($$ select data ->> 'moment', data ->> 'quand', push_status::text from public.notifications
    where user_id = 'f3150000-0000-4000-8000-000000000001' and data ->> 'moment' = 'appel' $$,
  $$ values ('appel', 'soir', 'a_envoyer') $$, 'le téléphone est prévenu');
select is((select count(*)::int from public.assistant_messages where user_id = 'f3150000-0000-4000-8000-000000000001' and moment = 'soir'), 0, 'rien d''écrit tant qu''elle sonne');
select app.send_assistant_briefs(pg_temp.a_paris((select ouvre from j), '18:00'));
select is((select count(*)::int from public.assistant_calls where user_id = 'f3150000-0000-4000-8000-000000000001'), 1, 'une seule sonnerie');
select is((select count(*)::int from public.assistant_calls where user_id = 'f3150000-0000-4000-8000-000000000002'), 0, 'formule Base : jamais d''appel');

-- ---------- Il décroche, raconte, raccroche ----------
update public.assistant_calls set sonne_le = now() where user_id = 'f3150000-0000-4000-8000-000000000001';
insert into k (cle, id) select 'appel', id from public.assistant_calls where user_id = 'f3150000-0000-4000-8000-000000000001';
select pg_temp.connecter('f3150000-0000-4000-8000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.assistant_calls), 0, 'un autre artisan ne voit pas l''appel');
select throws_ok($$ select public.assistant_call_answer((select id from k where cle = 'appel')) $$, '42501', null, 'ni ne décroche');
reset role;
select pg_temp.connecter('f3150000-0000-4000-8000-000000000001');
set local role authenticated;
select is(public.my_assistant_call() ->> 'statut', 'sonne', 'son écran sait qu''elle appelle');
select is(public.assistant_call_answer((select id from k where cle = 'appel')) ->> 'statut', 'repondu', 'il décroche');
select is(public.my_assistant_call() ->> 'statut', 'repondu', 'conversation en cours');
select is((select (m ->> 'content') || '|' || (m ->> 'moment') || '|' || (m ->> 'appel') from jsonb_array_elements(public.my_assistant_thread() -> 'messages') m order by m ->> 'created_at' desc limit 1),
  'Bonsoir Thomas. Alors, cette journée ?|soir|' || (select id from k where cle = 'appel'), 'sa première phrase est dans la discussion');
select lives_ok($$ insert into k (cle, v) select 'reponse', public.assistant_ask('J''ai posé le chauffe-eau.', (select id from k where cle = 'appel')) $$, 'il raconte');
reset role;
select is((select count(*)::int from public.notifications where user_id = 'f3150000-0000-4000-8000-000000000001' and data ->> 'moment' = 'appel'), 0, 'la notification de l''appel est retirée');
select is((select count(*)::int from public.assistant_messages where appel_id = (select id from k where cle = 'appel')), 3, 'ses mots et la réponse se rattachent à l''appel');
update public.assistant_messages set status = 'terminee', content = 'C''est noté.' where status = 'en_cours' and user_id = 'f3150000-0000-4000-8000-000000000001';

-- Ce qui est prêt : un message, un brouillon à relire, un ticket à photographier.
insert into public.quotes (id, chantier_id, artisan_id, version, status) values
  ('f3157000-0000-4000-8000-000000000001', 'f3154000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', 1, 'brouillon');
insert into public.expenses (id, artisan_id, chantier_id, title, kind, category, origin, issued_on, total_ht_cents, total_tva_cents) values
  ('f3158000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', 'f3154000-0000-4000-8000-000000000001', 'Raccords', 'ticket', 'materiaux', 'manuelle', current_date, 2000, 400);
insert into public.assistant_actions (id, message_id, user_id, artisan_id, position, kind, args, view, status, undo)
select x.id::uuid, (select (v ->> 'reponse_id')::uuid from k where cle = 'reponse'), 'f3150000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001',
  x.n, x.kind, x.args::jsonb, x.view::jsonb, x.status, x.undo::jsonb
from (values
  ('f3159000-0000-4000-8000-000000000001', 1, 'depense', '{"chantier_id": "f3154000-0000-4000-8000-000000000001"}', '{"titre": "Raccords"}', 'faite', '{"id": "f3158000-0000-4000-8000-000000000001"}'),
  ('f3159000-0000-4000-8000-000000000002', 2, 'devis', '{"chantier_id": "f3154000-0000-4000-8000-000000000001"}', '{"titre": "Devis"}', 'faite', '{"id": "f3157000-0000-4000-8000-000000000001"}'),
  ('f3159000-0000-4000-8000-000000000003', 3, 'rappel', jsonb_build_object('texte', 'Rappeler Lou', 'le', now() + interval '2 days')::text, '{"titre": "Programmer un rappel", "texte": "Rappeler Lou"}', 'a_confirmer', null),
  ('f3159000-0000-4000-8000-000000000004', 4, 'message', '{"chantier_id": "f3154000-0000-4000-8000-000000000001", "texte": "Bonjour Lou"}', '{"titre": "Message à Lou", "texte": "Bonjour Lou"}', 'a_confirmer', null),
  ('f3159000-0000-4000-8000-000000000005', 5, 'retenir', '{}', '{"titre": "Écarté"}', 'ecartee', null)) x (id, n, kind, args, view, status, undo);
select pg_temp.connecter('f3150000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.assistant_call_end((select id from k where cle = 'appel')) $$, 'il raccroche');
select is(public.my_assistant_call(), null, 'plus d''appel en cours');
select is((select string_agg((x ->> 'genre') || ':' || (x ->> 'kind'), ',' order by n) from jsonb_array_elements(public.my_assistant_ready() -> 'choses') with ordinality q (x, n)),
  'geste:rappel,geste:message,ticket:depense,devis:devis', 'gestes à valider, ticket à photographier, puis devis à relire');
select is(public.my_assistant_ready() #>> '{choses,0,client}', null, 'sans chantier : pas de client');
select is(public.my_assistant_ready() #>> '{choses,1,client}', 'Lou Essai', 'le client du message');
select lives_ok($$ select public.assistant_ready_seen('f3159000-0000-4000-8000-000000000001') $$, 'sans ticket : vu');
select is((select string_agg(x ->> 'genre', ',' order by n) from jsonb_array_elements(public.my_assistant_ready() -> 'choses') with ordinality q (x, n)),
  'geste,geste,devis', 'l''achat ne revient plus');
select throws_ok($$ select public.assistant_ready_seen('f3159000-0000-4000-8000-000000000004') $$, '42501', null, 'un geste à valider ne se marque pas « vu »');

-- Vers un client : le temps d'annuler ; le reste, aussitôt.
select is(public.assistant_action_go('f3159000-0000-4000-8000-000000000004', 'Bonjour Lou, je passe demain.') ->> 'status', 'programmee', 'le message attend son départ');
select is((select (x ->> 'status') || '|' || (x #>> '{view,texte}') from jsonb_array_elements(public.my_assistant_ready() -> 'choses') x where x ->> 'id' = 'f3159000-0000-4000-8000-000000000004'),
  'programmee|Bonjour Lou, je passe demain.', 'avec les mots corrigés');
select is(public.assistant_action_hold('f3159000-0000-4000-8000-000000000004') ->> 'status', 'a_confirmer', 'annulé à temps');
select is(public.assistant_action_go('f3159000-0000-4000-8000-000000000003') ->> 'status', 'faite', 'un rappel se pose aussitôt');
select is((select body from public.assistant_reminders where user_id = 'f3150000-0000-4000-8000-000000000001'), 'Rappeler Lou', 'rappel posé');
reset role;
select pg_temp.connecter('f3150000-0000-4000-8000-000000000002');
set local role authenticated;
select throws_ok($$ select public.assistant_action_go('f3159000-0000-4000-8000-000000000004') $$, '42501', null, 'la carte d''un autre : refusée');
select is(public.my_assistant_ready((select id from k where cle = 'appel')), null, 'ni ses choses prêtes');
reset role;

-- « Écrire » pendant l'appel : ce qu'elle n'a pas eu le temps de dire s'écrit, le reste non.
insert into public.assistant_calls (id, user_id, artisan_id, moment, jour, statut, repondu_le, faits, ouverture)
select 'f3156000-0000-4000-8000-00000000000e', c.user_id, c.artisan_id, 'matin', c.jour - 1, 'repondu', now(),
  '[{"genre": "appel", "dit": "Madame Petit a appelé à 15 h. Elle demande un devis"}, {"genre": "message", "dit": "Lou Santini vous a écrit : « Quand revenez-vous ? »"}]', 'Bonjour.'
from public.assistant_calls c where c.id = (select id from k where cle = 'appel');
insert into public.assistant_messages (user_id, artisan_id, role, content, appel_id)
select c.user_id, c.artisan_id, 'assistante', 'Dernière chose : madame Petit a appelé à 15 h.', c.id
from public.assistant_calls c where c.id = 'f3156000-0000-4000-8000-00000000000e';
select pg_temp.connecter('f3150000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.assistant_call_end('f3156000-0000-4000-8000-00000000000e', true) $$, 'il préfère écrire');
select lives_ok($$ select public.assistant_call_end('f3156000-0000-4000-8000-00000000000e', true) $$, 'raccroché deux fois : rien de plus');
reset role;
select is((select string_agg(content, '|' order by created_at, id) from public.assistant_messages
  where appel_id = 'f3156000-0000-4000-8000-00000000000e' and content like 'Je vous%'),
  E'Je vous l''écris, répondez quand vous voulez.\n\n- Lou Santini vous a écrit : « Quand revenez-vous ? »', 'seulement ce qui n''était pas dit');

-- L'heure passée, le départ se fait avec ses droits ; impossible, la carte revient et il le sait.
update public.assistant_actions set status = 'programmee', part_le = now() - interval '1 minute' where id = 'f3159000-0000-4000-8000-000000000004';
select is(app.send_assistant_actions(now()), 1, 'l''heure venue, le message part');
select is((select status from public.assistant_actions where id = 'f3159000-0000-4000-8000-000000000004'), 'faite', 'et la carte le dit');
select is((select body from public.messages where chantier_id = 'f3154000-0000-4000-8000-000000000001'), 'Bonjour Lou, je passe demain.', 'dans les mots de l''artisan');
insert into public.assistant_actions (id, message_id, user_id, artisan_id, position, kind, args, view, status, part_le)
select 'f3159000-0000-4000-8000-000000000006', (v ->> 'reponse_id')::uuid, 'f3150000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', 6, 'message',
  '{"chantier_id": "f3154000-0000-4000-8000-000000000099", "texte": "Bonjour"}', '{"titre": "Message à un inconnu"}', 'programmee', now() - interval '1 minute' from k where cle = 'reponse';
select is(app.send_assistant_actions(now()), 0, 'départ impossible');
select is((select status from public.assistant_actions where id = 'f3159000-0000-4000-8000-000000000006'), 'a_confirmer', 'la carte revient');
select is((select count(*)::int from public.notifications where user_id = 'f3150000-0000-4000-8000-000000000001' and data ->> 'moment' = 'depart'), 1, 'et il est prévenu');

-- Deux minutes après, ce qui attend est dit une fois.
update public.assistant_calls set fini_le = now() - interval '2 minutes' where id = (select id from k where cle = 'appel');
select app.assistant_calls_tick(now());
select app.assistant_calls_tick(now());
select results_eq($$ select data ->> 'texte' from public.notifications where user_id = 'f3150000-0000-4000-8000-000000000001' and data ->> 'moment' = 'appel_fini' $$,
  $$ values ('2 choses sont prêtes. Une minute suffit.') $$, '« 2 choses sont prêtes », une seule fois');

-- ---------- Refusé, manqué ----------
delete from public.assistant_messages where user_id = 'f3150000-0000-4000-8000-000000000001';
update public.assistant_calls set statut = 'sonne', sonne_le = now(), repondu_le = null, fini_le = null where id = (select id from k where cle = 'appel');
delete from public.notifications where user_id = 'f3150000-0000-4000-8000-000000000001';
select pg_temp.connecter('f3150000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.assistant_call_decline((select id from k where cle = 'appel')) $$, 'il refuse');
reset role;
select ok((select content like 'Pas de souci, je vous l''ai écrit.%Racontez-moi votre journée%' from public.assistant_messages
  where user_id = 'f3150000-0000-4000-8000-000000000001' and moment = 'soir'), 'elle écrit le point à la place');
select is((select count(*)::int from public.notifications where user_id = 'f3150000-0000-4000-8000-000000000001'), 0, 'sans faire sonner le téléphone une seconde fois');
delete from public.assistant_messages where user_id = 'f3150000-0000-4000-8000-000000000001';
insert into public.chantier_work_slots (chantier_id, artisan_id, starts_at, ends_at) values
  ('f3154000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', now() - interval '20 minutes', now() - interval '5 minutes');
update public.assistant_calls set statut = 'sonne', sonne_le = now() - interval '2 minutes' where id = (select id from k where cle = 'appel');
select app.assistant_calls_tick(now());
select is((select statut from public.assistant_calls where id = (select id from k where cle = 'appel')), 'manque', 'sans réponse : appel manqué');
select is((select count(*)::int from public.assistant_messages where user_id = 'f3150000-0000-4000-8000-000000000001' and moment = 'soir'), 1, 'le point est écrit');
select is((select count(*)::int from public.notifications where user_id = 'f3150000-0000-4000-8000-000000000001' and data ->> 'moment' = 'soir'), 1, 'et il en est prévenu');

-- ---------- Le matin : seulement s'il y a une décision ----------
select is(app.assistant_call_decisions('f3151000-0000-4000-8000-000000000001', true, now()), '[]'::jsonb, 'rien à décider');
select is(app.assistant_ring('f3150000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', 'matin', pg_temp.a_paris((select ouvre from j), '07:00')), false, 'rien à décider : elle ne sonne pas');
insert into public.quotes (id, chantier_id, artisan_id, version, status, numero, sent_at, valid_until,
  start_date, duration_days, payment_schedule, document) values
  ('f3157000-0000-4000-8000-000000000002', 'f3154000-0000-4000-8000-000000000002', 'f3151000-0000-4000-8000-000000000001', 1, 'envoye', 'DEVIS-2027-3151', now() - interval '3 days', current_date + 20, current_date + 30, 2, '[]', '{}');
insert into public.quote_links (quote_id, artisan_id, token_hash, channel, opened_at, last_opened_at, open_count) values
  ('f3157000-0000-4000-8000-000000000002', 'f3151000-0000-4000-8000-000000000001', repeat('a', 64), 'email', now() - interval '2 days', now() - interval '3 hours', 3);
select is(app.assistant_call_decisions('f3151000-0000-4000-8000-000000000001', true, now()) #>> '{0,genre}', 'devis', 'devis rouvert trois fois : une décision');
select ok((app.assistant_call_decisions('f3151000-0000-4000-8000-000000000001', true, now()) #>> '{0,dit}') like 'Lou Essai a ouvert votre devis 3 fois, la dernière %, sans répondre. Je prépare un mot ?', 'dit avec sa question');
select is(app.assistant_call_decisions('f3151000-0000-4000-8000-000000000001', false, now()), '[]'::jsonb, 'l''argent reste au patron');
select is(app.assistant_call_opening('f3150000-0000-4000-8000-000000000001', 'matin', '[{"dit": "Un."}, {"dit": "Deux."}]'), 'Bonjour Thomas. Deux choses à décider avant de partir. Un.', 'première phrase du matin');
insert into public.assistant_calls (user_id, artisan_id, moment, jour, ouverture, faits, statut) values
  ('f3150000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', 'matin', current_date - 1, 'Bonjour', '[{"quote_id": "f3157000-0000-4000-8000-000000000002"}]', 'termine');
select is(app.assistant_call_decisions('f3151000-0000-4000-8000-000000000001', true, now()), '[]'::jsonb, 'déjà dit cette semaine : elle n''insiste pas');
insert into public.assistant_calls (id, user_id, artisan_id, moment, jour, ouverture, faits, statut) values
  ('f315b000-0000-4000-8000-000000000001', 'f3150000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', 'matin', current_date, 'Bonjour',
   '[{"genre": "devis", "dit": "Lou Essai a ouvert votre devis 3 fois, sans répondre. Je prépare un mot ?"}, {"genre": "demande", "dit": "La demande de Lou se ferme à 9 h."}]', 'sonne');
select pg_temp.connecter('f3150000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.assistant_call_decline('f315b000-0000-4000-8000-000000000001') $$, 'il refuse l''appel du matin');
reset role;
select ok((select content like 'Pas de souci, je vous l''ai écrit.%À décider :%- Lou Essai a ouvert votre devis 3 fois, sans répondre. Je prépare un mot ?' from public.assistant_messages
  where user_id = 'f3150000-0000-4000-8000-000000000001' and moment = 'matin'), 'le devis rouvert est écrit quand même');
select ok((select content not like '%se ferme%' from public.assistant_messages
  where user_id = 'f3150000-0000-4000-8000-000000000001' and moment = 'matin'), 'la demande est déjà dans « À ne pas oublier » : pas deux fois');
select is(app.assistant_day_spoken(date '2027-03-04', date '2027-03-01'), 'jeudi', 'un jour se dit');
select is(app.assistant_day_spoken(date '2027-03-02', date '2027-03-01'), 'demain', 'demain');

-- ---------- Habitudes : rythme ----------
select is(app.habit_rhythm_ok('{"genre":"semaine","jours":[5]}'), true, 'chaque vendredi');
select is(app.habit_rhythm_ok('{"genre":"semaine","jours":[8]}'), false, 'jour inconnu');
select is(app.habit_rhythm_ok('{"genre":"semaine","jours":["5"]}'), false, 'jour écrit en lettres');
select is(app.habit_rhythm_ok('{"genre":"lune"}'), false, 'rythme inconnu');
select is(app.habit_next('{"genre":"semaine","jours":[5]}', 1020, '2027-03-01 10:00+01'), '2027-03-05 17:00+01'::timestamptz, 'vendredi à 17 h');
select is(app.habit_next('{"genre":"semaine","jours":[5]}', 1020, '2027-03-05 17:00+01'), '2027-03-12 17:00+01'::timestamptz, 'puis le vendredi d''après');
select is(app.habit_next('{"genre":"semaine","jours":[7]}', 540, '2027-03-27 10:00+01'), '2027-03-28 09:00+02'::timestamptz, 'passage à l''heure d''été : toujours 9 h');
select is(app.habit_next('{"genre":"mois","jour":31}', 480, '2027-02-10 10:00+01'), '2027-02-28 08:00+01'::timestamptz, 'le 31 : le dernier jour du mois');
select is(app.habit_next('{"genre":"mois","jour":5}', 480, '2027-02-10 10:00+01'), '2027-03-05 08:00+01'::timestamptz, 'le 5 du mois suivant');
select is(app.habit_next('{"genre":"chantier"}', 1080, '2027-03-06 19:00+01'), '2027-03-08 18:00+01'::timestamptz, 'chaque soir de chantier : pas le dimanche');

-- ---------- Habitudes : les siennes seulement ----------
select pg_temp.connecter('f3150000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ insert into k (cle, v) select 'impayes', public.save_assistant_habit(null, 'Qui me doit de l''argent', 'Dis-moi qui me doit de l''argent.', '{"genre":"semaine","jours":[5]}', 1020, 'impayes') $$, 'une habitude proposée');
select lives_ok($$ select public.save_assistant_habit(null, 'Qui me doit de l''argent', 'Dis-moi qui me doit de l''argent.', '{"genre":"semaine","jours":[4]}', 1020, 'impayes') $$, 'relancée : pas de doublon');
select is(jsonb_array_length(public.my_assistant_habits() -> 'habitudes'), 1, 'une seule');
select is(public.my_assistant_habits() #>> '{habitudes,0,rythme,jours,0}', '4', 'au nouveau rythme');
select throws_ok($$ select public.save_assistant_habit(null, 'Trop tard', 'Dis-moi quelque chose.', '{"genre":"semaine","jours":[5]}', 1380) $$, '22023', null, 'la nuit : refusé');
select is(public.set_assistant_habit((select (v ->> 'id')::uuid from k where cle = 'impayes'), false) ->> 'prochaine', null, 'arrêtée');
select isnt(public.set_assistant_habit((select (v ->> 'id')::uuid from k where cle = 'impayes'), true) ->> 'prochaine', null, 'reprise');
select throws_ok($$ select session_id from public.assistant_habits $$, '42501', null, 'la session ne se lit pas');
select throws_ok($$ insert into public.assistant_habits (user_id, artisan_id, titre, consigne, rythme, heure) values ('f3150000-0000-4000-8000-000000000001', 'f3151000-0000-4000-8000-000000000001', 'Directe', 'Directe', '{"genre":"chantier"}', 480) $$, '42501', null, 'pas d''écriture directe');
reset role;
select pg_temp.connecter('f3150000-0000-4000-8000-000000000002');
set local role authenticated;
select is(public.my_assistant_habits() -> 'habitudes', '[]'::jsonb, 'un autre artisan n''en voit aucune');
select throws_ok($$ select public.set_assistant_habit((select (v ->> 'id')::uuid from k where cle = 'impayes'), false) $$, '42501', null, 'ni ne l''arrête');
select lives_ok($$ select public.save_assistant_habit(null, 'En Base aussi', 'Dis-moi qui me doit de l''argent.', '{"genre":"semaine","jours":[5]}', 1020) $$, 'les habitudes sont dans toutes les formules');
reset role;
select pg_temp.connecter('f3150000-0000-4000-8000-000000000004');
set local role authenticated;
select throws_ok($$ select public.save_assistant_habit(null, 'Ouvrier', 'Dis-moi quelque chose.', '{"genre":"semaine","jours":[5]}', 1020) $$, '42501', null, 'un ouvrier n''en donne pas');
select throws_ok($$ select public.assistant_habit_claim(5) $$, '42501', null, 'la file est au serveur seul');
reset role;

-- ---------- Habitudes : à l'heure dite ----------
delete from public.assistant_habits where user_id = 'f3150000-0000-4000-8000-000000000002';
update public.assistant_habits set prochaine = now() - interval '1 minute' where user_id = 'f3150000-0000-4000-8000-000000000001';
update auth.users set last_sign_in_at = now() - interval '3 days' where id = 'f3150000-0000-4000-8000-000000000001';
select is(app.assistant_habits_tick(now()), 1, 'l''heure est venue');
select is((select user_id from public.assistant_habit_claim(5)), 'f3150000-0000-4000-8000-000000000001'::uuid, 'prise par le serveur');
select is((select count(*)::int from public.assistant_habit_claim(5)), 0, 'une seule fois');
insert into auth.sessions (id, user_id, created_at, updated_at) values ('f315a000-0000-4000-8000-000000000001', 'f3150000-0000-4000-8000-000000000001', now(), now()),
  ('f315a000-0000-4000-8000-000000000002', 'f3150000-0000-4000-8000-000000000001', now(), now());
update auth.users set last_sign_in_at = now() where id = 'f3150000-0000-4000-8000-000000000001';
select public.assistant_habit_session((select (v ->> 'id')::uuid from k where cle = 'impayes'), 'f315a000-0000-4000-8000-000000000001', now() - interval '3 days');
select is((select last_sign_in_at from auth.users where id = 'f3150000-0000-4000-8000-000000000001'), now() - interval '3 days', 'sa dernière connexion reste la sienne');
insert into k (cle, v) select 'contexte', public.assistant_habit_context((select (v ->> 'id')::uuid from k where cle = 'impayes'), 'f3150000-0000-4000-8000-000000000001');
select is((select v ->> 'titre' from k where cle = 'contexte'), 'Qui me doit de l''argent', 'ce qu''elle doit faire');
select is(public.assistant_habit_context((select (v ->> 'id')::uuid from k where cle = 'impayes'), 'f3150000-0000-4000-8000-000000000001'), null, 'pas deux fois en même temps');
select pg_temp.connecter('f3150000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select count(*)::int from jsonb_array_elements(public.my_assistant_thread() -> 'messages') m where m ->> 'moment' = 'habitude'), 0, 'rien ne se montre avant la fin');
select lives_ok($$ select public.assistant_ask('Et demain ?') $$, 'elle ne bloque pas la discussion');
reset role;
select public.assistant_habit_finish((select (v ->> 'id')::uuid from k where cle = 'impayes'), (select (v ->> 'message_id')::uuid from k where cle = 'contexte'), 'Deux factures sont en retard.', '2 factures en retard');
select is((select array_agg(id::text order by id) from auth.sessions where user_id = 'f3150000-0000-4000-8000-000000000001'), array['f315a000-0000-4000-8000-000000000002'], 'sa session se referme, pas celle de la personne');
select results_eq($$ select etat, dernier, prochaine > now(), session_id is null from public.assistant_habits where user_id = 'f3150000-0000-4000-8000-000000000001' $$,
  $$ values ('attente', '2 factures en retard', true, true) $$, 'finie, et prête pour la prochaine fois');
select results_eq($$ select data ->> 'titre', data ->> 'texte' from public.notifications where user_id = 'f3150000-0000-4000-8000-000000000001' and data ->> 'moment' = 'habitude' $$,
  $$ values ('Qui me doit de l''argent', '2 factures en retard') $$, 'il est prévenu');
select pg_temp.connecter('f3150000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select m ->> 'habitude' from jsonb_array_elements(public.my_assistant_thread() -> 'messages') m where m ->> 'moment' = 'habitude'), 'Qui me doit de l''argent', 'elle se lit dans la discussion');
reset role;

-- Rien à signaler : elle se tait.
update public.assistant_habits set etat = 'en_cours', en_cours_le = now() where user_id = 'f3150000-0000-4000-8000-000000000001';
insert into k (cle, v) select 'contexte2', public.assistant_habit_context((select (v ->> 'id')::uuid from k where cle = 'impayes'), 'f3150000-0000-4000-8000-000000000001');
select public.assistant_habit_finish((select (v ->> 'id')::uuid from k where cle = 'impayes'), (select (v ->> 'message_id')::uuid from k where cle = 'contexte2'), null, null);
select is((select dernier from public.assistant_habits where user_id = 'f3150000-0000-4000-8000-000000000001'), 'rien à signaler', 'dit dans la liste');
select is((select count(*)::int from public.notifications where user_id = 'f3150000-0000-4000-8000-000000000001' and data ->> 'moment' = 'habitude'), 1, 'et nulle part ailleurs');
-- En panne : un second essai, puis la fois suivante.
update public.assistant_habits set etat = 'en_cours', en_cours_le = now() - interval '8 minutes', essais = 1 where user_id = 'f3150000-0000-4000-8000-000000000001';
select app.assistant_habits_tick(now());
select is((select etat from public.assistant_habits where user_id = 'f3150000-0000-4000-8000-000000000001'), 'a_faire', 'restée en route : elle réessaie');
update public.assistant_habits set etat = 'en_cours', en_cours_le = now() - interval '8 minutes', essais = 2 where user_id = 'f3150000-0000-4000-8000-000000000001';
select app.assistant_habits_tick(now());
select is((select etat from public.assistant_habits where user_id = 'f3150000-0000-4000-8000-000000000001'), 'attente', 'puis elle attend la prochaine fois');

-- Un an après un chauffe-eau ; chaque soir de chantier.
select pg_temp.connecter('f3150000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.save_assistant_habit(null, 'Proposer l''entretien', 'Propose l''entretien au client.', '{"genre":"apres","mois":12,"mot":"chauffe-eau"}', 540, 'entretien') $$, 'un an après');
reset role;
select is(app.habit_has_reason(h, now()), false, 'aucun chantier fini il y a un an') from public.assistant_habits h where h.modele = 'entretien';
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'receptionne'::public.chantier_status where id = 'f3154000-0000-4000-8000-000000000001';
select set_config('menao.transition_chantier', '', true);
delete from public.chantier_events where chantier_id = 'f3154000-0000-4000-8000-000000000001';
insert into public.chantier_events (chantier_id, event, from_status, to_status, actor_role, created_at) values
  ('f3154000-0000-4000-8000-000000000001', 'pv_sans_reserves', 'travaux_termines', 'receptionne', 'artisan', now() - interval '1 year');
select is((select f.titre from public.assistant_habits h, app.habit_finished(h, now()) f where h.modele = 'entretien'), 'Chauffe-eau 315', 'fini il y a un an, son titre en parle');
select is(app.habit_has_reason(h, now() + interval '20 days'), false, 'trop tard ensuite') from public.assistant_habits h where h.modele = 'entretien';

-- D'un mot dans la discussion, et annulable.
select pg_temp.connecter('f3150000-0000-4000-8000-000000000001');
insert into k (cle, v) select 'geste', app.assistant_run('habitude', '{"titre":"Météo des chantiers","consigne":"Dis-moi si la météo gêne mes chantiers.","rythme":{"genre":"semaine","jours":[4]},"heure":1080}');
select is((select count(*)::int from public.assistant_habits where titre = 'Météo des chantiers'), 1, 'créée d''un mot');
select app.assistant_undo('habitude', (select v from k where cle = 'geste'));
select is((select count(*)::int from public.assistant_habits where titre = 'Météo des chantiers'), 0, 'et défaite');
insert into k (cle, v) select 'retrait', app.assistant_run('retirer_habitude', jsonb_build_object('id', (select id from public.assistant_habits where modele = 'entretien')));
select is((select count(*)::int from public.assistant_habits where modele = 'entretien'), 0, 'retirée');
select app.assistant_undo('retirer_habitude', (select v from k where cle = 'retrait'));
select is((select titre from public.assistant_habits where modele = 'entretien'), 'Proposer l''entretien', 'puis remise');

-- Membre retiré : ses réglages, appels et habitudes partent.
insert into public.assistant_calls (user_id, artisan_id, moment, jour, ouverture) values ('f3150000-0000-4000-8000-000000000005', 'f3151000-0000-4000-8000-000000000001', 'soir', current_date, 'Bonsoir');
delete from public.artisan_members where user_id = 'f3150000-0000-4000-8000-000000000005';
select is((select count(*)::int from public.assistant_calls where user_id = 'f3150000-0000-4000-8000-000000000005'), 0, 'rien ne reste d''un membre retiré');

select * from finish();
rollback;
