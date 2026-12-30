-- F-338 (ADR 0521) : « Besoin d'aide ? ». Droits de chaque rôle, créneaux d'après les horaires
-- d'accueil, une seule demande ouverte par artisan, prise en charge par une seule personne, ligne qui
-- s'efface quand l'étape est passée, alertes. Personnes et numéros fictifs.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('26302630-0000-4000-8000-000000000001', 'aide.a1@example.test', '{}', '{"account_type":"artisan","siret":"00026310000018"}'),
  ('26302630-0000-4000-8000-000000000002', 'aide.a2@example.test', '{}', '{"account_type":"artisan","siret":"00026320900019"}'),
  ('26302630-0000-4000-8000-000000000003', 'aide.part@example.test', '{}', '{}'),
  ('26302630-0000-4000-8000-000000000004', 'aide.sup@example.test', '{"role":"support"}', '{}'),
  ('26302630-0000-4000-8000-000000000005', 'aide.adm@example.test', '{"role":"admin"}', '{}'),
  ('26302630-0000-4000-8000-000000000006', 'aide.verif@example.test', '{"role":"verification"}', '{}'),
  ('26302630-0000-4000-8000-000000000007', 'aide.com@example.test', '{"role":"commercial"}', '{}');
update public.profiles set role = 'support', first_name = 'Julie', last_name = 'Martin'
  where user_id = '26302630-0000-4000-8000-000000000004';
update public.profiles set role = 'admin', first_name = 'Alex', last_name = 'Durand'
  where user_id = '26302630-0000-4000-8000-000000000005';

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
create function pg_temp.artisan(uid uuid) returns uuid language sql security definer as $$
  select id from public.artisans where user_id = uid;
$$;
create temp table fiches as
  select pg_temp.artisan('26302630-0000-4000-8000-000000000001') as a1,
         pg_temp.artisan('26302630-0000-4000-8000-000000000002') as a2;
grant select on fiches to authenticated;
update public.artisans set raison_sociale = 'LENOIR C263', nom_commercial = null, adresse_commune = 'Antibes'
  where id = (select a1 from fiches);
insert into public.commercials (id, user_id, code, nom, status) values
  ('26303630-0000-4000-8000-000000000001', '26302630-0000-4000-8000-000000000007', 'sarah-263', 'Sarah Costa', 'actif');
insert into public.commercial_attributions (artisan_id, commercial_id)
  select a1, '26303630-0000-4000-8000-000000000001' from fiches;

-- ---------- Horaires : du lundi au vendredi, 9 h à 18 h ----------
update public.reception_settings set
  hours = '[{"jour":1,"debut":"09:00","fin":"18:00"},{"jour":2,"debut":"09:00","fin":"18:00"},{"jour":3,"debut":"09:00","fin":"18:00"},{"jour":4,"debut":"09:00","fin":"18:00"},{"jour":5,"debut":"09:00","fin":"18:00"}]',
  closed_dates = '{}', holidays_closed = true;

-- Mardi 5 janvier 2027, 14 h 04 à Paris.
select is(app.help_calendar('2027-01-05 14:04+01') ->> 'aujourdhui_jusqua',
  to_jsonb('2027-01-05 18:00+01'::timestamptz) #>> '{}', 'ouvert : aujourd''hui, avant 18 h');
select is(app.help_calendar('2027-01-05 14:04+01') ->> 'prochaine_ouverture',
  to_jsonb('2027-01-06 09:00+01'::timestamptz) #>> '{}', 'prochain jour : mercredi 9 h');
select is(app.help_calendar('2027-01-05 14:04+01') #>> '{creneaux,0}',
  to_jsonb('2027-01-05 15:00+01'::timestamptz) #>> '{}', 'premier créneau : 15 h');
select is((select count(distinct (c::timestamptz at time zone 'Europe/Paris')::date)::int
  from jsonb_array_elements_text(app.help_calendar('2027-01-05 14:04+01') -> 'creneaux') c), 3, 'trois jours au plus');
select ok(app.help_calendar('2027-01-05 20:12+01') ->> 'aujourdhui_jusqua' is null, 'le soir : plus aujourd''hui');
select ok(app.help_calendar('2027-01-05 17:40+01') ->> 'aujourdhui_jusqua' is null,
  'à moins de 30 minutes de la fermeture : plus aujourd''hui');
select is(app.help_calendar('2027-01-05 07:30+01') ->> 'aujourdhui_jusqua',
  to_jsonb('2027-01-05 18:00+01'::timestamptz) #>> '{}', 'avant l''ouverture : dans la journée');
select is(app.help_calendar('2027-01-08 19:00+01') ->> 'prochaine_ouverture',
  to_jsonb('2027-01-11 09:00+01'::timestamptz) #>> '{}', 'vendredi soir : lundi');
select is(app.help_calendar('2026-12-31 19:00+01') ->> 'prochaine_ouverture',
  to_jsonb('2027-01-04 09:00+01'::timestamptz) #>> '{}', 'jour férié passé');

-- Pour la suite, l'accueil est ouvert en permanence (l'heure du contrôle ne compte pas).
update public.reception_settings set holidays_closed = false,
  hours = (select jsonb_agg(jsonb_build_object('jour', j, 'debut', '00:00', 'fin', '23:59')) from generate_series(1, 7) j);

-- ---------- Droits ----------
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.help_requests'::regclass,
  'public.help_notes'::regclass, 'public.help_settings'::regclass)), 'RLS sur les trois tables');
set local role anon;
select throws_ok($$ select public.my_help() $$, '42501', null, 'visiteur : fonction refusée');
select throws_ok($$ select * from public.help_requests $$, '42501', null, 'visiteur : table refusée');
reset role;

select pg_temp.connecter('26302630-0000-4000-8000-000000000003', 'particulier', 'aal1');
set local role authenticated;
select throws_ok($$ select public.request_help('telephone', 'formule', '+33612345678') $$, '42501', null,
  'particulier : refusé');
select throws_ok($$ select public.team_call_list() $$, '42501', null, 'particulier : pas la liste');
reset role;
select pg_temp.connecter('26302630-0000-4000-8000-000000000006', 'marketing');
set local role authenticated;
select throws_ok($$ select public.team_call_list() $$, '42501', null, 'marketing : pas la liste');
select is((select count(*)::int from public.help_settings), 0, 'marketing : pas les réglages');
reset role;

-- ---------- Demande d'un appel ----------
select pg_temp.connecter('26302630-0000-4000-8000-000000000001', 'artisan_en_attente', 'aal1');
set local role authenticated;
select is(public.my_help() -> 'demande', 'null'::jsonb, 'aucune demande au départ');
select is((public.my_help() ->> 'visio')::boolean, false, 'sans lien de visio, elle n''est pas proposée');
select throws_ok($$ select public.request_help('telephone', 'formule', '0612345678') $$, '22023',
  'Numéro de téléphone invalide', 'numéro au format international');
select throws_ok($$ select public.request_help('telephone', 'ailleurs', '+33612345678') $$, '22023',
  'Étape inconnue.', 'étape du parcours seulement');
select throws_ok($$ select public.request_help('visio', 'formule', '+33612345678', now() + interval '1 day') $$, '22023',
  'La visio n''est pas disponible pour le moment. Choisissez le téléphone.', 'visio : pas sans lien');
select throws_ok($$ select public.request_help('telephone', 'formule', '+33612345678', now() + interval '1 minute') $$,
  '22023', 'Cette heure vient d''être prise. Choisissez-en une autre.', 'heure : un créneau proposé seulement');
select is(public.request_help('telephone', 'formule', '+33612345678') #>> '{demande,etape}', 'formule',
  'appel demandé, dès que possible');
select is((select count(*)::int from public.help_requests), 0, 'l''artisan ne lit pas la table');
select throws_ok($$ insert into public.help_notes (artisan_id, body) select a1, 'x' from fiches $$, '42501', null,
  'ni n''écrit de note');
reset role;
select is((select count(*)::int from public.help_requests where status = 'ouverte'), 1, 'une demande ouverte');
select is((select count(*)::int from public.notifications where type = 'equipe_aide_demandee'
  and user_id in ('26302630-0000-4000-8000-000000000004', '26302630-0000-4000-8000-000000000005')), 2,
  'admin et support prévenus');
select is((select data ->> 'etape' from public.notifications where type = 'conseiller_aide'
  and user_id = '26302630-0000-4000-8000-000000000007'), 'formule', 'le commercial qui l''a inscrit aussi');

-- Une demande changée reste la même ligne, sans nouvelle alerte.
select pg_temp.connecter('26302630-0000-4000-8000-000000000001', 'artisan_en_attente', 'aal1');
set local role authenticated;
select lives_ok($$ select public.request_help('telephone', 'formule', '+33612345679',
  (select max(c::timestamptz) from jsonb_array_elements_text(public.my_help() -> 'creneaux') c)) $$, 'heure choisie');
reset role;
select is((select count(*)::int from public.help_requests where artisan_id = (select a1 from fiches)), 1, 'toujours une ligne');
select is((select count(*)::int from public.notifications where type = 'equipe_aide_demandee'), 2 * (
  select count(*)::int from public.profiles where role = any (app.team_roles()) and app.role_level(role, 'artisans') > 1) / 2, 'pas de seconde alerte');

-- ---------- Réglage de la visio ----------
select pg_temp.connecter('26302630-0000-4000-8000-000000000004', 'support');
set local role authenticated;
select throws_ok($$ select public.admin_save_help_settings('https://meet.google.com/abc-defg-hij', 2) $$, '42501', null,
  'support : ne règle pas');
reset role;
select pg_temp.connecter('26302630-0000-4000-8000-000000000005', 'admin');
set local role authenticated;
select throws_ok($$ select public.admin_save_help_settings('https://exemple.test/salle', 2) $$, '22023', null,
  'lien Google Meet seulement');
select lives_ok($$ select public.admin_save_help_settings(' https://meet.google.com/abc-defg-hij ', 2) $$, 'admin : lien enregistré');
reset role;

-- ---------- Visio : une seule à la fois ----------
create temp table creneau as
  select max(c::timestamptz) as at from jsonb_array_elements_text(app.help_calendar(now()) -> 'creneaux_visio') c;
grant select on creneau to authenticated;
select pg_temp.connecter('26302630-0000-4000-8000-000000000002', 'artisan_en_attente', 'aal1');
set local role authenticated;
select throws_ok($$ select public.request_help('visio', 'attestations', '+33612345680') $$, '22023',
  'Choisissez une heure.', 'visio : une heure obligatoire');
select is(public.request_help('visio', 'attestations', '+33612345680', (select at from creneau)) #>> '{demande,lien}',
  'https://meet.google.com/abc-defg-hij', 'visio réservée, avec son lien');
select ok(public.my_help() -> 'creneaux_visio' @> to_jsonb((select at from creneau)), 'son propre créneau reste proposé');
reset role;
select is((select count(*)::int from public.notifications where type = 'aide_visio'
  and user_id = '26302630-0000-4000-8000-000000000002'), 1, 'lien envoyé');
select pg_temp.connecter('26302630-0000-4000-8000-000000000001', 'artisan_en_attente', 'aal1');
set local role authenticated;
select ok(not public.my_help() -> 'creneaux_visio' @> to_jsonb((select at from creneau)), 'pris pour les autres');
select throws_ok($$ select public.request_help('visio', 'formule', '+33612345678', (select at from creneau)) $$, '22023',
  'Cette heure vient d''être prise. Choisissez-en une autre.', 'deux visios au même moment : refusé');
select is(public.cancel_help() -> 'demande', 'null'::jsonb, 'annulée');
select is(public.request_help('telephone', 'charte', '+33612345678') #>> '{demande,moyen}', 'telephone', 'nouvelle demande');
reset role;

-- ---------- À appeler ----------
insert into public.tickets (id, type, contact_email, contact_phone, subject, message) values
  ('26304630-0000-4000-8000-000000000001', 'rappel_pro', 'nadia@example.test', '+33633333263',
   'Demande de rappel (assistant des pages Pro)', E'Prénom : Nadia\nMétier : Façadière\nCommune : Le Cannet');
select is((select count(*)::int from public.notifications where type = 'equipe_nouveau_ticket'
  and data ->> 'ticket_id' = '26304630-0000-4000-8000-000000000001'), 0, 'rappel des pages Pro : pas dans les tickets');
select ok((select count(*)::int from public.notifications where type = 'equipe_aide_demandee'
  and data ->> 'ticket_id' = '26304630-0000-4000-8000-000000000001') >= 2, 'mais dans les appels');
-- Comparé au calcul lui-même : entre 23 h 30 et minuit, « maintenant » devient l'ouverture suivante.
select is((select due_at from public.tickets where id = '26304630-0000-4000-8000-000000000001'),
  app.help_due_at(now()), 'rappel attendu dès que l''accueil peut appeler');
create temp table lignes as select a1, a2,
  (select id from public.help_requests where artisan_id = a1 and status = 'ouverte') as r1,
  (select id from public.help_requests where artisan_id = a2 and status = 'ouverte') as r2 from fiches;
grant select on lignes to authenticated;

select pg_temp.connecter('26302630-0000-4000-8000-000000000004', 'support');
set local role authenticated;
select is((select count(*)::int from public.staff_tickets('a_traiter') where type = 'rappel_pro'), 0,
  'plus dans la boîte de réception');
select is((select l ->> 'nom' from jsonb_array_elements(public.team_call_list() -> 'demandes') l
  where l ->> 'id' = (select r1::text from lignes)), 'LENOIR C263', 'support : la demande est dans la liste');
select is((select l ->> 'telephone' from jsonb_array_elements(public.team_call_list() -> 'demandes') l
  where l ->> 'id' = (select r1::text from lignes)), '+33612345678', 'avec le numéro donné');
select is((select l ->> 'commercial' from jsonb_array_elements(public.team_call_list() -> 'demandes') l
  where l ->> 'id' = (select r1::text from lignes)), 'Sarah Costa', 'et son commercial');
select is((select l ->> 'nom' || ' ' || (l ->> 'commune') from jsonb_array_elements(public.team_call_list() -> 'rappels') l
  where l ->> 'ticket_id' = '26304630-0000-4000-8000-000000000001'), 'Nadia Le Cannet', 'et la demande des pages Pro');
select lives_ok($$ select public.team_help_action('prendre', (select r1 from lignes)) $$, 'Julie s''en occupe');
select lives_ok($$ insert into public.help_notes (artisan_id, body) select a1, 'Rappeler après 17 h' from lignes $$, 'une note');
select throws_ok($$ insert into public.help_notes (artisan_id, author_id, body)
  select a1, '26302630-0000-4000-8000-000000000005', 'x' from lignes $$, '42501', null, 'en son nom seulement');
reset role;
select pg_temp.connecter('26302630-0000-4000-8000-000000000005', 'admin');
set local role authenticated;
select throws_ok($$ select public.team_help_action('prendre', (select r1 from lignes)) $$, '22023',
  'Julie M. s''en occupe déjà.', 'une seule personne par artisan');
select throws_ok($$ select public.team_help_action('plus_tard', (select r1 from lignes), p_at => now() - interval '1 hour') $$,
  '22023', 'Choisissez une heure à venir.', 'plus tard : une heure à venir');
select lives_ok($$ select public.team_help_action('pas_de_reponse', (select r1 from lignes)) $$, 'pas de réponse');
select is((select count(*)::int from jsonb_array_elements(public.team_call_list() -> 'demandes') l
  where l ->> 'id' = (select r1::text from lignes)), 0, 'la ligne revient à la prochaine ouverture');
select throws_ok($$ select public.team_help_action('visio', p_ticket => '26304630-0000-4000-8000-000000000001') $$, '22023',
  'Cette personne n''a pas encore de compte.', 'pas de visio sans compte');
select lives_ok($$ select public.team_help_action('regle', p_ticket => '26304630-0000-4000-8000-000000000001') $$, 'rappel réglé');
select ok((public.team_call_list() ->> 'regles')::int >= 1, 'compté dans les réglés du jour');
reset role;
select ok((select hidden_until > now() and attempts = 1 and handled_by is null from public.help_requests
  where id = (select r1 from lignes)), 'essai noté, ligne libre');
select is((select count(*)::int from public.notifications where type = 'aide_injoignable'
  and user_id = '26302630-0000-4000-8000-000000000001'), 1, 'l''artisan choisit une autre heure');

-- Il en choisit une autre : la ligne revient tout de suite et l'équipe est prévenue.
select pg_temp.connecter('26302630-0000-4000-8000-000000000001', 'artisan_en_attente', 'aal1');
set local role authenticated;
select is((public.my_help() #>> '{demande,sans_reponse}')::boolean, true, 'il sait qu''on l''a appelé');
select is((public.request_help('telephone', 'charte', '+33612345678') #>> '{demande,sans_reponse}')::boolean, false, 'nouvelle heure');
reset role;
select ok((select hidden_until is null from public.help_requests where id = (select r1 from lignes)), 'la ligne est revenue');

-- ---------- La ligne s'efface toute seule ----------
select is(app.close_passed_help(), 0, 'étape pas encore passée : rien ne se ferme');
select ok((select not (s ->> 'done')::boolean from jsonb_array_elements(app.signup_guide((select a1 from fiches))) s
  where s ->> 'key' = 'charte'), 'charte à signer');
create or replace function app.signup_step_passed(p_artisan_id uuid, p_step text) returns boolean
  language sql stable as $$ select p_step = 'charte' $$;
select is(app.close_passed_help(), 1, 'étape passée : la demande est réglée');
select is((select closed_reason from public.help_requests where id = (select r1 from lignes)), 'etape_passee', 'toute seule');
select is((select status from public.help_requests where id = (select r2 from lignes)), 'ouverte', 'la visio convenue reste tenue');

-- ---------- Bloqués, sans avoir demandé ----------
delete from public.help_requests where artisan_id = (select a1 from fiches);
create or replace function app.signup_step_passed(p_artisan_id uuid, p_step text) returns boolean
  language sql stable as $$ select false $$;
create or replace function app.signup_last_move(p_artisan_id uuid) returns timestamptz
  language sql stable as $$ select now() - interval '4 days' $$;
select pg_temp.connecter('26302630-0000-4000-8000-000000000004', 'support');
set local role authenticated;
select is((select count(*)::int from jsonb_array_elements(public.team_call_list() -> 'bloques') l
  where l ->> 'artisan_id' = (select a1::text from lignes)), 1, 'rien depuis 4 jours : bloqué');
select is((select count(*)::int from jsonb_array_elements(public.team_call_list() -> 'bloques') l
  where l ->> 'artisan_id' = (select a2::text from lignes)), 0, 'pas celui qui a demandé de l''aide');
select lives_ok($$ select public.team_help_action('prendre', p_artisan => (select a1 from lignes)) $$, 'pris en charge');
select is((select l ->> 'origine' from jsonb_array_elements(public.team_call_list() -> 'demandes') l
  where l ->> 'artisan_id' = (select a1::text from lignes)), 'equipe', 'au nom de l''équipe');
reset role;
select pg_temp.connecter('26302630-0000-4000-8000-000000000001', 'artisan_en_attente', 'aal1');
set local role authenticated;
select is(public.my_help() -> 'demande', 'null'::jsonb, 'l''artisan, qui n''a rien demandé, ne voit rien');
reset role;
select pg_temp.connecter('26302630-0000-4000-8000-000000000004', 'support');
set local role authenticated;
select lives_ok($$ select public.team_help_action('rendre', p_artisan => (select a1 from lignes)) $$, 'rendu');
reset role;
select is((select count(*)::int from public.help_requests where artisan_id = (select a1 from fiches)), 0,
  'de retour dans les inscriptions bloquées');

-- ---------- Numéro effacé ----------
insert into public.help_requests (artisan_id, channel, phone, status, closed_reason, closed_at)
  select a1, 'telephone', '+33612345678', 'reglee', 'regle', now() - interval '91 days' from fiches;
select lives_ok($$ select app.close_passed_help() $$, 'ménage');
select ok((select phone is null from public.help_requests where artisan_id = (select a1 from fiches)), 'numéro effacé après 90 jours');

select * from finish();
rollback;
