-- Espace commercial V3 (F-514, ADR 0673) : agenda, « À faire », présentation par lien, livre d'or,
-- taux de réussite, vue du responsable. Chacun ne lit que ses lignes ; l'agenda d'un conseiller
-- indépendant n'est jamais donné au responsable. Données fictives (SIRET 00000317…, c317…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c3170000-0000-4000-8000-000000000001', 'c317.admin@example.test', false, now(), '{"role":"admin"}', '{}'),
  ('c3170000-0000-4000-8000-000000000002', 'c317.sarah@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c3170000-0000-4000-8000-000000000003', 'c317.hugo@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c3170000-0000-4000-8000-000000000004', 'c317.marc@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c3170000-0000-4000-8000-000000000005', 'c317.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('c3170000-0000-4000-8000-000000000006', 'c317.artisan@example.test', false, now(), '{"role":"artisan"}', '{}');

-- Sarah est indépendante, Hugo salarié, Marc responsable.
insert into public.commercials (id, user_id, code, nom, status, emploi) values
  ('c3171000-0000-4000-8000-000000000001', 'c3170000-0000-4000-8000-000000000002', 'sarah-317', 'Sarah Exemple', 'actif', 'independant'),
  ('c3171000-0000-4000-8000-000000000002', 'c3170000-0000-4000-8000-000000000003', 'hugo-317', 'Hugo Exemple', 'actif', 'salarie'),
  ('c3171000-0000-4000-8000-000000000003', 'c3170000-0000-4000-8000-000000000004', 'marc-317', 'Marc Exemple', 'actif', 'salarie');

insert into public.prospects (id, siret, denomination, ape_code, code_postal, commune, departement, location) values
  ('c3173000-0000-4000-8000-000000000001', '00000317100011', 'PLOMBERIE C317 UN', '43.22A', '06300', 'NICE', '06',
   extensions.st_setsrid(extensions.st_makepoint(7.28, 43.701), 4326)::extensions.geography),
  ('c3173000-0000-4000-8000-000000000002', '00000317200019', 'ELEC C317 DEUX', '43.21A', '06300', 'NICE', '06',
   extensions.st_setsrid(extensions.st_makepoint(7.28, 43.702), 4326)::extensions.geography),
  ('c3173000-0000-4000-8000-000000000003', '00000317300017', 'PEINTURE C317 TROIS', '43.34Z', '06300', 'NICE', '06',
   extensions.st_setsrid(extensions.st_makepoint(7.28, 43.703), 4326)::extensions.geography);

insert into public.artisans (id, user_id, status, raison_sociale, zone_mode) values
  ('c3174000-0000-4000-8000-000000000001', 'c3170000-0000-4000-8000-000000000006', 'brouillon', 'CARRELAGE C317', 'communes');
insert into public.commercial_attributions (artisan_id, commercial_id)
values ('c3174000-0000-4000-8000-000000000001', 'c3171000-0000-4000-8000-000000000001');

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
create function pg_temp.jour(n int) returns date language sql as $$
  select (now() at time zone 'Europe/Paris')::date + n $$;

select ok((select bool_and(c.relrowsecurity) from pg_class c where c.oid in (
  'public.commercial_events'::regclass, 'public.commercial_tasks'::regclass, 'public.commercial_todo_marks'::regclass,
  'public.commercial_booklets'::regclass, 'public.commercial_words'::regclass)), 'RLS sur les cinq tables');
select ok(not has_function_privilege('anon', 'public.commercial_agenda(date, date)', 'execute'), 'agenda fermé aux visiteurs');
select ok(not has_function_privilege('anon', 'public.lead_team()', 'execute'), 'équipe fermée aux visiteurs');
select ok(not has_function_privilege('authenticated', 'public.voice_commercial_busy(uuid, timestamptz, timestamptz)', 'execute'),
  'créneaux de Manon réservés au serveur');

-- ---------- Sarah : agenda ----------
select pg_temp.connecter('c3170000-0000-4000-8000-000000000002', 'commercial');
set local role authenticated;
select throws_ok($$ insert into public.commercial_events (commercial_id, kind, starts_at, minutes, title)
  values ('c3171000-0000-4000-8000-000000000001', 'perso', now(), 30, 'x') $$, '42501', null, 'aucune écriture directe');
select lives_ok($$ select public.commercial_save_event('rdv', now() + interval '1 day', 45, 'c3173000-0000-4000-8000-000000000001') $$,
  'rendez-vous avec un prospect libre : il devient le mien');
select is((select f.status::text from public.prospect_follows f where f.prospect_id = 'c3173000-0000-4000-8000-000000000001'),
  'rdv_pris', 'la fiche du prospect suit l''agenda');
select lives_ok($$ select public.commercial_update_prospect('c3173000-0000-4000-8000-000000000001', 'rdv_pris', now() + interval '2 days', '+33639980001', 'Note fictive') $$,
  'rendez-vous déplacé depuis la fiche');
select is((select count(*)::int from public.commercial_events where status = 'prevu'), 1, 'toujours un seul rendez-vous');
select is((select e.starts_at from public.commercial_events e where e.status = 'prevu'), now() + interval '2 days',
  'l''agenda suit la fiche');
select is(public.commercial_agenda(pg_temp.jour(0), pg_temp.jour(7)) -> 0 ->> 'phone', '+33639980001', 'numéro dans l''agenda');
select lives_ok($$ select public.commercial_move_entry('agenda', (select id from public.commercial_events where status = 'prevu'), now() + interval '3 days') $$,
  'rendez-vous glissé');
select is((select f.next_action_at from public.prospect_follows f where f.prospect_id = 'c3173000-0000-4000-8000-000000000001'),
  now() + interval '3 days', 'la fiche suit le glissement');
select lives_ok($$ select public.commercial_cancel_entry('agenda', (select id from public.commercial_events where status = 'prevu')) $$, 'annulé');
select is((select f.status::text from public.prospect_follows f where f.prospect_id = 'c3173000-0000-4000-8000-000000000001'),
  'a_contacter', 'la fiche n''a plus de rendez-vous');
select lives_ok($$ select public.commercial_cancel_entry('agenda', (select id from public.commercial_events order by created_at limit 1), false) $$, 'remis');
select is((select f.status::text from public.prospect_follows f where f.prospect_id = 'c3173000-0000-4000-8000-000000000001'),
  'rdv_pris', 'la fiche retrouve son rendez-vous');
select is((select count(*)::int from public.commercial_events where status = 'prevu'), 1, 'un seul rendez-vous après « Annuler »');
select lives_ok($$ select public.commercial_save_event('perso', now() + interval '1 day', 60, null, null, 'Point d''équipe') $$, 'temps personnel');
select throws_ok($$ select public.commercial_save_event('perso', now() + interval '1 day', 60) $$, '23514', null, 'sans titre : refusé');
select throws_ok($$ select public.commercial_save_event('rdv', now() - interval '3 days', 60, null, null, 'x') $$, '22023', null, 'date passée refusée');
select lives_ok($$ select public.commercial_save_event('appel', now() + interval '4 days', 30, null, 'c3174000-0000-4000-8000-000000000001') $$,
  'appel avec un de mes artisans');

-- Suite d'une visite.
select lives_ok($$ select public.commercial_entry_outcome('agenda', (select id from public.commercial_events where prospect_id is not null and status = 'prevu'), 'interesse') $$,
  'suite notée');
select is((select f.status::text from public.prospect_follows f where f.prospect_id = 'c3173000-0000-4000-8000-000000000001'),
  'demo_faite', 'intéressé : démo faite');
select is((select e.status from public.commercial_events e where e.prospect_id is not null and e.outcome = 'interesse'), 'fait', 'rendez-vous fait');
select throws_ok($$ select public.commercial_entry_outcome('agenda', (select id from public.commercial_events where kind = 'perso'), 'a_rappeler') $$,
  '22023', 'Date de relance invalide.', 'à rappeler : une date est demandée');

-- ---------- Sarah : à faire ----------
select lives_ok($$ select public.commercial_add_task('Rappeler Elec', pg_temp.jour(0), 'appeler') $$, 'tâche notée');
select throws_ok($$ select public.commercial_add_task('Hier', pg_temp.jour(-1)) $$, '22023', null, 'tâche dans le passé refusée');
select throws_ok($$ select public.commercial_add_task('Triche', pg_temp.jour(1), null, null, null, null, 'responsable') $$, '22023', null,
  'personne ne se fait passer pour le responsable');
select lives_ok($$ select public.commercial_update_prospect('c3173000-0000-4000-8000-000000000001', 'demo_faite', now() - interval '3 days', '+33639980001', null) $$, 'relance passée');
select is((select count(*)::int from jsonb_array_elements(public.commercial_todo()) r where r ->> 'kind' = 'relance' and (r ->> 'due_on')::date < pg_temp.jour(0)),
  1, 'relance en retard');
select lives_ok($$ select public.commercial_todo_done('relance:c3173000-0000-4000-8000-000000000001', true) $$, 'relance cochée');
select is((select count(*)::int from jsonb_array_elements(public.commercial_todo()) r where r ->> 'kind' = 'relance'), 0, 'elle quitte la liste');
select lives_ok($$ select public.commercial_todo_done('relance:c3173000-0000-4000-8000-000000000001', false) $$, 'décochée');
select is((select f.next_action_at from public.prospect_follows f where f.prospect_id = 'c3173000-0000-4000-8000-000000000001'),
  now() - interval '3 days', 'sa date revient');
select throws_ok($$ select public.commercial_todo_done('relance:c3173000-0000-4000-8000-000000000002', true) $$, '22023', null, 'prospect d''un autre : refusé');

-- ---------- Sarah : tournée préparée ----------
select lives_ok($$ select public.commercial_plan_tour(array['c3173000-0000-4000-8000-000000000002']::uuid[], '{}', 'matinee', 900, now() + interval '2 days') $$, 'tournée préparée');
select is((select t.status from public.commercial_tours t), 'prevue', 'elle attend son jour');
select is((select count(*)::int from jsonb_array_elements(public.commercial_agenda(pg_temp.jour(0), pg_temp.jour(7))) r where r ->> 'kind' = 'tournee' and (r ->> 'stops')::int = 1), 1, 'elle est dans la semaine');
select lives_ok($$ select public.commercial_cancel_entry('tournee', (select id from public.commercial_tours)) $$, 'tournée annulée');
select is((select count(*)::int from public.prospect_follows where prospect_id = 'c3173000-0000-4000-8000-000000000002'), 0, 'prospect rendu aux collègues');
select lives_ok($$ select public.commercial_cancel_entry('tournee', (select id from public.commercial_tours), false) $$, 'tournée remise');
select lives_ok($$ select public.commercial_launch_tour((select id from public.commercial_tours)) $$, 'départ');
select lives_ok($$ select public.commercial_tour_outcome((select id from public.commercial_tours), 'c3173000-0000-4000-8000-000000000002', 'inscrit') $$, 'inscrit pendant la tournée');
select is((select f.status::text from public.prospect_follows f where f.prospect_id = 'c3173000-0000-4000-8000-000000000002'), 'demo_faite', 'inscrit : plus à contacter');

-- ---------- Sarah : présentation ----------
select lives_ok($$ select public.commercial_send_booklet('Elec C317', 'sms', 'Karim', 'electricien', 'c3173000-0000-4000-8000-000000000002', null, pg_temp.jour(2)) $$, 'présentation envoyée');
select is((select count(*)::int from public.commercial_tasks where source = 'presentation'), 1, 'relance notée toute seule');
select lives_ok($$ select public.commercial_booklet_opened((select token from public.commercial_booklets)) $$, 'son auteur relit son lien');
select is((select opens from public.commercial_booklets), 0, 'sa propre lecture ne compte pas');
select is(public.commercial_booklet((select token from public.commercial_booklets)) ->> 'company', 'Elec C317', 'le lien donne le livret');
create temp table jetons as select (select token from public.commercial_booklets) as livret, public.commercial_ask_word('c3174000-0000-4000-8000-000000000001') as mot;
grant select on jetons to anon, authenticated;
select is(public.commercial_ask_word('c3174000-0000-4000-8000-000000000001'), (select mot from jetons), 'même lien tant qu''il n''a pas répondu');
select is(jsonb_array_length(public.commercial_guestbook() -> 'words'), 0, 'rien dans le livre avant sa réponse');
select is((public.commercial_scorecard() -> 'now' ->> 'met')::int, 3, 'rencontrés : deux visites et un inscrit');
select is((public.commercial_scorecard() -> 'now' ->> 'signups')::int, 1, 'un inscrit');
select throws_ok('select public.lead_team()', '42501', null, 'une conseillère ne lit pas l''équipe');
select throws_ok($$ select public.lead_bravo('c3171000-0000-4000-8000-000000000002', 'Bravo') $$, '42501', null, 'bravo réservé au responsable');
reset role;

-- ---------- L'artisan, sans compte ----------
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is(public.commercial_booklet('000000000000000000000000'), null, 'lien inconnu : rien');
select lives_ok('select public.commercial_booklet_opened((select livret from jetons))', 'ouverture');
select lives_ok('select public.commercial_booklet_opened((select livret from jetons))', 'deuxième ouverture');
select is(public.commercial_word_request((select mot from jetons)) ->> 'advisor', 'Sarah', 'demande de mot : prénom du conseiller');
select throws_ok('select public.commercial_write_word((select mot from jetons), ''Très bien'', false)', '22023', 'Votre accord est nécessaire.', 'rien sans accord');
select lives_ok('select public.commercial_write_word((select mot from jetons), ''Elle a pris le temps.'', true)', 'mot écrit');
select throws_ok('select public.commercial_write_word((select mot from jetons), ''Encore'', true)', 'P0002', null, 'un seul mot par lien');
select throws_ok('select * from public.commercial_booklets', '42501', null, 'table fermée aux visiteurs');
reset role;
select is((select opens from public.commercial_booklets where commercial_id = 'c3171000-0000-4000-8000-000000000001'), 2, 'deux ouvertures');
select is((select count(*)::int from public.notifications where user_id = 'c3170000-0000-4000-8000-000000000002' and type = 'conseiller_livret'), 1, 'prévenue une seule fois');
select is((select count(*)::int from public.notifications where user_id = 'c3170000-0000-4000-8000-000000000002' and type = 'conseiller_mot'), 1, 'prévenue du mot');
select ok((select count(*) from unnest(public.voice_commercial_busy('c3171000-0000-4000-8000-000000000001', now(), now() + interval '7 days'))) >= 3,
  'Manon voit l''agenda');

-- ---------- Hugo : cloisonnement ----------
select pg_temp.connecter('c3170000-0000-4000-8000-000000000003', 'commercial');
set local role authenticated;
select is((select count(*)::int from public.commercial_events), 0, 'agenda d''un collègue invisible');
select is((select count(*)::int from public.commercial_tasks), 0, 'tâches d''un collègue invisibles');
select is((select count(*)::int from public.commercial_booklets), 0, 'présentations d''un collègue invisibles');
select is((select count(*)::int from public.commercial_words), 0, 'livre d''or d''un collègue invisible');
select throws_ok($$ select public.commercial_save_event('rdv', now() + interval '1 day', 45, 'c3173000-0000-4000-8000-000000000001') $$,
  '22023', 'Déjà suivi par un collègue.', 'prospect d''une collègue refusé');
select throws_ok($$ select public.commercial_ask_word('c3174000-0000-4000-8000-000000000001') $$, '42501', null, 'artisan d''une collègue refusé');
select throws_ok($$ select public.commercial_save_event('appel', now() + interval '1 day', 30, null, 'c3174000-0000-4000-8000-000000000001') $$, '42501', null, 'appel à l''artisan d''une collègue refusé');
select lives_ok($$ select public.commercial_save_event('rdv', now(), 45, 'c3173000-0000-4000-8000-000000000003') $$, 'son rendez-vous à lui');
select throws_ok($$ select public.admin_set_commercial_lead('c3171000-0000-4000-8000-000000000002', true) $$, '42501', null, 'on ne se nomme pas responsable');
reset role;

-- ---------- Un particulier ----------
select pg_temp.connecter('c3170000-0000-4000-8000-000000000005', 'particulier');
set local role authenticated;
select throws_ok('select public.commercial_todo()', '42501', null, 'à faire refusé à un particulier');
select throws_ok('select public.commercial_guestbook()', '42501', null, 'livre d''or refusé à un particulier');
select throws_ok('select * from public.commercial_coverage()', '42501', null, 'couverture refusée à un particulier');
reset role;

-- ---------- Marc, responsable ----------
select pg_temp.connecter('c3170000-0000-4000-8000-000000000001', 'admin');
set local role authenticated;
select lives_ok($$ select public.admin_set_commercial_lead('c3171000-0000-4000-8000-000000000003', true) $$, 'la direction nomme le responsable');
reset role;
select pg_temp.connecter('c3170000-0000-4000-8000-000000000004', 'commercial');
set local role authenticated;
create temp table equipe as select m from jsonb_array_elements(public.lead_team() -> 'members') m;
select is((select count(*)::int from equipe where m ->> 'nom' = 'Marc Exemple'), 0, 'il n''est pas dans sa propre équipe');
select is((select m -> 'agenda' from equipe where m ->> 'nom' = 'Sarah Exemple'), 'null'::jsonb, 'indépendante : aucun agenda');
select is((select (m -> 'agenda' -> 0 ->> 'count')::int from equipe where m ->> 'nom' = 'Hugo Exemple'), 1, 'salarié : nombre de visites par jour');
select ok((select m -> 'agenda' -> 0 ->> 'starts_at' is null from equipe where m ->> 'nom' = 'Hugo Exemple'), 'jamais d''heure, même pour un salarié');
select is((select jsonb_array_length(m -> 'late') from equipe where m ->> 'nom' = 'Sarah Exemple'), 1, 'relance en retard de Sarah');
select lives_ok($$ select public.lead_propose('c3171000-0000-4000-8000-000000000001', 'Carreleurs à Nice', 'Il en manque quatre') $$, 'proposition');
select lives_ok($$ select public.lead_bravo('c3171000-0000-4000-8000-000000000001', 'Belle semaine') $$, 'bravo');
select throws_ok($$ select public.lead_bravo('c3171000-0000-4000-8000-000000000003', 'Moi') $$, '22023', null, 'pas de bravo à soi-même');
select lives_ok($$ select public.lead_announce('Réunion', 'Lundi à 9 h') $$, 'annonce');
select is((select count(*)::int from public.commercial_events), 0, 'les tables restent fermées au responsable');
select ok(jsonb_array_length(public.commercial_guestbook() -> 'words') >= 2, 'les mots de l''équipe');
reset role;

-- ---------- Sarah relit ----------
select pg_temp.connecter('c3170000-0000-4000-8000-000000000002', 'commercial');
set local role authenticated;
select is((select count(*)::int from jsonb_array_elements(public.commercial_guestbook() -> 'words') w where (w ->> 'new')::boolean), 2, 'un mot et un bravo nouveaux');
select lives_ok('select public.commercial_guestbook_seen()', 'livre d''or lu');
select is((select count(*)::int from jsonb_array_elements(public.commercial_guestbook() -> 'words') w where (w ->> 'new')::boolean), 0, 'plus rien de nouveau');
select lives_ok($$ select public.commercial_hide_word((select id from public.commercial_words where kind = 'mot')) $$, 'mot retiré');
select is(jsonb_array_length(public.commercial_guestbook() -> 'words'), 1, 'il n''apparaît plus');
select is((select r ->> 'detail' from jsonb_array_elements(public.commercial_todo()) r where r ->> 'source' = 'responsable'),
  'Proposé par Marc. Il en manque quatre', 'la proposition est dans « À faire »');
reset role;

-- ---------- Hugo note la suite d'un appel, sans rendez-vous ni tournée ----------
select pg_temp.connecter('c3170000-0000-4000-8000-000000000003', 'commercial');
set local role authenticated;
select lives_ok($$ select public.commercial_follow_prospect('c3173000-0000-4000-8000-000000000003') $$, 'Hugo suit la peinture');
select lives_ok($$ select public.commercial_contact_outcome('c3173000-0000-4000-8000-000000000003', 'a_rappeler', now() + interval '2 days') $$, 'suite d''appel notée');
select ok(exists (select 1 from jsonb_array_elements(public.commercial_todo()) r
  where r ->> 'prospect_id' = 'c3173000-0000-4000-8000-000000000003'), 'le rappel est dans « À faire »');
select throws_ok($$ select public.commercial_contact_outcome('c317ffff-0000-4000-8000-000000000001', 'a_rappeler', now() + interval '2 days') $$,
  'P0002', null, 'artisan inconnu');
reset role;
select pg_temp.connecter('c3170000-0000-4000-8000-000000000005', 'particulier');
set local role authenticated;
select throws_ok($$ select public.commercial_contact_outcome('c3173000-0000-4000-8000-000000000003', 'a_rappeler', now() + interval '2 days') $$,
  '42501', null, 'suite d''appel refusée à un particulier');
reset role;

select pg_temp.connecter('c3170000-0000-4000-8000-000000000003', 'commercial');
set local role authenticated;
select lives_ok($$ select public.set_push_preference('conseiller_livret', false) $$, 'alerte de présentation coupée');
select lives_ok($$ select public.set_push_preference('conseiller_lien', true) $$, 'les anciennes alertes se règlent toujours');
select throws_ok($$ select public.set_push_preference('inconnue', false) $$, '22023', null, 'alerte inconnue refusée');
reset role;

-- ---------- Relecture : un rendez-vous à venir ne se perd pas ----------
select pg_temp.connecter('c3170000-0000-4000-8000-000000000003', 'commercial');
set local role authenticated;
select lives_ok($$ select public.commercial_save_event('rdv', now() + interval '5 days', 45, 'c3173000-0000-4000-8000-000000000003') $$, 'premier rendez-vous');
select is((select (f.status::text, f.next_action_at)::text from public.prospect_follows f where f.prospect_id = 'c3173000-0000-4000-8000-000000000003'),
  ('rdv_pris', now() + interval '5 days')::text, 'la fiche a le premier rendez-vous');
select lives_ok($$ select public.commercial_contact_outcome('c3173000-0000-4000-8000-000000000003', 'a_rappeler', now() + interval '1 day') $$, 'pas de réponse en confirmant');
select is((select count(*)::int from public.commercial_events where status = 'prevu' and starts_at = now() + interval '5 days'), 1, 'le rendez-vous reste');
select is((select f.status::text from public.prospect_follows f where f.prospect_id = 'c3173000-0000-4000-8000-000000000003'), 'rdv_pris', 'la fiche aussi');
select is((select count(*)::int from public.commercial_tasks where title = 'Rappeler PEINTURE C317 TROIS' and action = 'appeler'), 1, 'le rappel est une tâche');
select lives_ok($$ select public.commercial_contact_outcome('c3173000-0000-4000-8000-000000000003', 'interesse', now() + interval '2 days') $$, 'intéressé');
select is((select count(*)::int from public.commercial_events where status = 'prevu' and starts_at = now() + interval '5 days'), 1, 'le rendez-vous reste encore');
select lives_ok($$ select public.commercial_save_event('rdv', now() + interval '6 days', 45, 'c3173000-0000-4000-8000-000000000003') $$, 'un autre rendez-vous le remplace');
select is((select count(*)::int from public.commercial_events where kind = 'rdv' and status = 'prevu' and starts_at > now()), 1, 'un seul à venir');
select lives_ok($$ select public.commercial_cancel_entry('agenda', (select id from public.commercial_events where status = 'prevu' and starts_at = now() + interval '6 days')) $$, '« Annuler » juste après');
select is((select string_agg(starts_at::text, ',') from public.commercial_events where kind = 'rdv' and status = 'prevu' and starts_at > now()),
  (now() + interval '5 days')::text, 'le premier rendez-vous revient');
select is((select f.next_action_at from public.prospect_follows f where f.prospect_id = 'c3173000-0000-4000-8000-000000000003'), now() + interval '5 days', 'la fiche retrouve sa date');
select lives_ok($$ select public.commercial_contact_outcome('c3173000-0000-4000-8000-000000000003', 'pas_interesse') $$, 'pas intéressé');
select is((select count(*)::int from public.commercial_events where kind = 'rdv' and status = 'prevu' and starts_at > now()), 0, 'là, le rendez-vous est annulé');
select lives_ok($$ select public.commercial_save_event('rdv', now() + interval '7 days', 45, 'c3173000-0000-4000-8000-000000000003') $$, 'nouveau rendez-vous, avant son départ');
reset role;
select pg_temp.connecter('c3170000-0000-4000-8000-000000000001', 'admin');
set local role authenticated;
select lives_ok($$ select public.admin_transfer_prospects('c3171000-0000-4000-8000-000000000002', 'c3171000-0000-4000-8000-000000000001') $$, 'prospects transférés');
reset role;
select is((select commercial_id from public.commercial_events where status = 'prevu' and starts_at = now() + interval '7 days'),
  'c3171000-0000-4000-8000-000000000001'::uuid, 'le rendez-vous suit chez la repreneuse');

-- ---------- Un suivi de compte d'essai ne bloque ni tournée ni appel ----------
insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c3170000-0000-4000-8000-000000000007', 'c317.essai@example.test', false, now(), '{"role":"commercial"}', '{}');
insert into public.commercials (id, user_id, code, nom, status, compte_essai) values
  ('c3171000-0000-4000-8000-000000000007', 'c3170000-0000-4000-8000-000000000007', 'essai-317', 'Essai Exemple', 'actif', true);
insert into public.prospects (id, siret, denomination, ape_code, code_postal, commune, departement) values
  ('c3173000-0000-4000-8000-000000000004', '00000317400015', 'MACON C317 QUATRE', '43.99C', '06300', 'NICE', '06'),
  ('c3173000-0000-4000-8000-000000000005', '00000317500012', 'TOIT C317 CINQ', '43.91B', '06300', 'NICE', '06');
insert into public.prospect_follows (prospect_id, commercial_id) values
  ('c3173000-0000-4000-8000-000000000004', 'c3171000-0000-4000-8000-000000000007'),
  ('c3173000-0000-4000-8000-000000000005', 'c3171000-0000-4000-8000-000000000007');
select pg_temp.connecter('c3170000-0000-4000-8000-000000000003', 'commercial');
set local role authenticated;
select lives_ok($$ select public.commercial_plan_tour(array['c3173000-0000-4000-8000-000000000004']::uuid[], '{}', 'court', 500, now() + interval '2 days') $$, 'tournée avec un suivi d''essai');
select lives_ok($$ select public.commercial_contact_outcome('c3173000-0000-4000-8000-000000000005', 'a_rappeler', now() + interval '2 days') $$, 'appel avec un suivi d''essai');
reset role;
update public.commercial_tours set created_at = now() - interval '3 days' where commercial_id = 'c3171000-0000-4000-8000-000000000002';
set local role authenticated;
select lives_ok($$ select public.commercial_launch_tour((select id from public.commercial_tours where status = 'prevue')) $$, 'départ trois jours après');
select is((select created_at from public.commercial_tours where status = 'en_cours'), now(), 'le bilan compte depuis le départ');
reset role;

-- ---------- Le responsable ne lit ni tâche personnelle, ni rendez-vous d'une indépendante ----------
insert into public.commercial_tasks (commercial_id, title, due_on, source) values
  ('c3171000-0000-4000-8000-000000000001', 'Dentiste', pg_temp.jour(0), 'perso'),
  ('c3171000-0000-4000-8000-000000000002', 'Dentiste', pg_temp.jour(0), 'perso'),
  ('c3171000-0000-4000-8000-000000000002', 'Rappeler Exemple', pg_temp.jour(0), 'visite');
update public.prospect_follows set status = 'rdv_pris', next_action_at = now() - interval '4 days'
where prospect_id = 'c3173000-0000-4000-8000-000000000001';
select pg_temp.connecter('c3170000-0000-4000-8000-000000000004', 'commercial');
set local role authenticated;
select ok(public.lead_team()::text not like '%Dentiste%', 'aucune tâche personnelle');
select ok(public.lead_team()::text like '%Rappeler Exemple%', 'le travail d''un salarié se voit');
select is((select count(*)::int from jsonb_array_elements(public.lead_team() -> 'members') m, jsonb_array_elements(m -> 'late') l
  where m ->> 'nom' = 'Sarah Exemple' and l ->> 'kind' = 'suite'), 0, 'aucun rendez-vous passé d''une indépendante');
reset role;

-- ---------- Classement de la semaine : seulement si l'équipe le voit ----------
update public.launch_settings set classement_visible = true;
select pg_temp.connecter('c3170000-0000-4000-8000-000000000002', 'commercial');
set local role authenticated;
select is((select count(*)::int from jsonb_array_elements(public.commercial_pace() -> 'equipe_semaine') r
  where (r ->> 'moi')::boolean and r ->> 'nom' = 'Sarah E.'), 1, 'Sarah se voit dans la semaine, prénom et initiale');
select ok((select bool_and(r ?& array['nom', 'moi', 'valides', 'objectif'] and (select count(*) from jsonb_object_keys(r)) = 4)
  from jsonb_array_elements(public.commercial_pace() -> 'equipe_semaine') r), 'des nombres, rien d''autre');
reset role;
update public.launch_settings set classement_visible = false;
set local role authenticated;
select is(public.commercial_pace() -> 'equipe_semaine', 'null'::jsonb, 'classement masqué : aucune ligne');
reset role;

select * from finish();
rollback;
