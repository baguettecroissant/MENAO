-- Secrétaire fiable (F-423, ADR 0591) : une seule règle pour les plages occupées, à la proposition
-- comme à la réservation ; aucun appel perdu (pause, formule, raccroché, message non enregistré) ;
-- adresse dans l'agenda ; essais effacés ; urgences la nuit. Données fictives (identifiants c283…,
-- numéros +33600028… et +33970028…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2830000-0000-4000-8000-000000000001', 'fiable283.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2830000-0000-4000-8000-000000000002', 'fiable283.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2830000-0000-4000-8000-000000000004', 'fiable283.base@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2830000-0000-4000-8000-000000000005', 'fiable283.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2831000-0000-4000-8000-000000000001', 'c2830000-0000-4000-8000-000000000001', 'valide', 'PATRON 283', 'Plomberie 283', 'communes'),
  ('c2831000-0000-4000-8000-000000000004', 'c2830000-0000-4000-8000-000000000004', 'valide', 'BASE 283', null, 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2831000-0000-4000-8000-000000000001', 'premium', 'cus_c283', 'sub_c283', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c2831000-0000-4000-8000-000000000001', 'c2830000-0000-4000-8000-000000000002', 'ouvrier', 'c2830000-0000-4000-8000-000000000001');
insert into public.artisan_hours (artisan_id, weekday, start_time, end_time)
select 'c2831000-0000-4000-8000-000000000001'::uuid, d, time '08:00', time '12:00' from generate_series(1, 7) d
union all
select 'c2831000-0000-4000-8000-000000000001'::uuid, d, time '13:30', time '18:00' from generate_series(1, 7) d;
insert into public.secretary_settings (artisan_id, forward_line, forward_mode) values
  ('c2831000-0000-4000-8000-000000000001', '+33600028301', 'sans_reponse'),
  ('c2831000-0000-4000-8000-000000000004', '+33600028304', 'toujours');

-- « Dans n jours, à telle heure », heure de Paris.
create function pg_temp.at(p_days integer, p_time time) returns timestamptz language sql stable as $$
  select (((now() at time zone 'Europe/Paris')::date + p_days) + p_time) at time zone 'Europe/Paris'
$$;
create function pg_temp.libre(p_days integer, p_time time, p_minutes integer default 60) returns boolean
language sql stable as $$
  select app.secretary_slot_free('c2831000-0000-4000-8000-000000000001', pg_temp.at(p_days, p_time), p_minutes)
$$;
create function pg_temp.prevenu(p_type text) returns integer language sql stable as $$
  select count(*)::int from public.notifications n
  where n.user_id in ('c2830000-0000-4000-8000-000000000001', 'c2830000-0000-4000-8000-000000000004')
    and n.type = 'secretaire_message' and n.data ->> 'type' = p_type
$$;

-- ---------- Un rendez-vous tient dans les horaires ----------
select ok(pg_temp.libre(3, '09:00'), 'dans les horaires, rien de prévu : libre');
select ok(not pg_temp.libre(3, '11:30'), 'une heure à 11 h 30 déborde sur midi : refusé');
select ok(pg_temp.libre(3, '11:30', 30), 'une demi-heure à 11 h 30 : libre');
select ok(not pg_temp.libre(3, '19:00'), 'après la fermeture : refusé');
insert into public.artisan_absences (artisan_id, starts_on, ends_on, label)
values ('c2831000-0000-4000-8000-000000000001', (now() at time zone 'Europe/Paris')::date + 4,
  (now() at time zone 'Europe/Paris')::date + 4, 'Congés');
select ok(not pg_temp.libre(4, '09:00'), 'jour de congé : refusé');

-- ---------- Tout ce qui occupe l'artisan ----------
insert into public.artisan_blocked_slots (artisan_id, starts_at, ends_at, label, repeat_until)
values ('c2831000-0000-4000-8000-000000000001', pg_temp.at(-9, '09:00'), pg_temp.at(-9, '10:00'), 'Réunion',
  (now() at time zone 'Europe/Paris')::date + 60);
select ok(not pg_temp.libre(5, '09:30'), 'créneau bloqué chaque semaine : occupé aussi cette semaine');
insert into public.artisan_external_busy (artisan_id, starts_at, ends_at)
values ('c2831000-0000-4000-8000-000000000001', pg_temp.at(6, '09:00'), pg_temp.at(6, '10:00'));
select ok(not pg_temp.libre(6, '09:30'), 'calendrier du téléphone : occupé');

insert into public.projects (id, user_id, description, trade_code, ville_code_insee, ville_nom) values
  ('c2832000-0000-4000-8000-000000000001', 'c2830000-0000-4000-8000-000000000005', 'Fuite sous l''évier', 'plombier', '06088', 'Nice'),
  ('c2832000-0000-4000-8000-000000000002', 'c2830000-0000-4000-8000-000000000005', 'Chauffe-eau', 'plombier', '06088', 'Nice');
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('c2833000-0000-4000-8000-000000000001', 'c2832000-0000-4000-8000-000000000001', 'c2831000-0000-4000-8000-000000000001',
    'c2830000-0000-4000-8000-000000000005', '+33600028305', 'acceptee'),
  ('c2833000-0000-4000-8000-000000000002', 'c2832000-0000-4000-8000-000000000002', 'c2831000-0000-4000-8000-000000000001',
    'c2830000-0000-4000-8000-000000000005', '+33600028305', 'envoyee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('c2834000-0000-4000-8000-000000000001', 'c2832000-0000-4000-8000-000000000001', 'c2833000-0000-4000-8000-000000000001',
    'c2831000-0000-4000-8000-000000000001', 'c2830000-0000-4000-8000-000000000005', 'Fuite sous l''évier');
insert into public.appointments (chantier_id, starts_at, duration_minutes)
values ('c2834000-0000-4000-8000-000000000001', pg_temp.at(7, '08:00'), 180);
select ok(not pg_temp.libre(7, '10:00'), 'visite de trois heures : encore occupé deux heures après le début');
select ok(pg_temp.libre(7, '11:00'), 'et libre dès sa fin');
insert into public.chantier_work_slots (chantier_id, artisan_id, starts_at, ends_at)
values ('c2834000-0000-4000-8000-000000000001', 'c2831000-0000-4000-8000-000000000001', pg_temp.at(8, '08:00'), pg_temp.at(8, '17:00'));
select ok(not pg_temp.libre(8, '14:00'), 'jour de travaux : occupé');
insert into public.appointment_proposals (request_id, artisan_id, particulier_id, slots)
values ('c2833000-0000-4000-8000-000000000002', 'c2831000-0000-4000-8000-000000000001', 'c2830000-0000-4000-8000-000000000005',
  array[pg_temp.at(9, '09:00'), pg_temp.at(9, '14:00')]);
select ok(not pg_temp.libre(9, '14:30'), 'créneau proposé à un autre client, sans réponse : gardé pour lui');
insert into public.messages (chantier_id, author_id, kind, slots) values
  ('c2834000-0000-4000-8000-000000000001', 'c2830000-0000-4000-8000-000000000001', 'creneaux', array[pg_temp.at(10, '09:00')]);
select ok(not pg_temp.libre(10, '09:00'), 'créneau proposé dans une conversation : gardé aussi');
select is(
  (select count(*)::int from jsonb_array_elements(public.voice_secretary_agenda('c2831000-0000-4000-8000-000000000001',
    now(), now() + interval '22 days') -> 'occupe')),
  (select count(*)::int from app.artisan_busy('c2831000-0000-4000-8000-000000000001', now(), now() + interval '22 days')),
  'la proposition et la réservation lisent les mêmes plages');

-- ---------- Rendez-vous pris au téléphone ----------
set local role service_role;
select throws_ok(
  $$ select public.voice_secretary_record('c2831000-0000-4000-8000-000000000001', 'appel-c283-1', 'rendez_vous',
       'Léa Martin', '+33600028311', 'Fuite', 'Nice', false, pg_temp.at(8, '14:00'), 'telephone', true) $$,
  '22023', 'Créneau déjà pris.', 'jour de travaux : réservation refusée');
select lives_ok(
  $$ select public.voice_secretary_record('c2831000-0000-4000-8000-000000000001', 'appel-c283-1', 'rendez_vous',
       'Léa Martin', '+33600028311', 'Fuite', 'Nice', false, pg_temp.at(3, '09:00'), 'telephone', true,
       '  12 rue   de la Paix ') $$, 'rendez-vous pris avec son adresse');
select is(
  public.voice_secretary_record('c2831000-0000-4000-8000-000000000001', 'appel-c283-1', 'rendez_vous',
    'Léa Martin', '+33600028311', 'Fuite', 'Nice', false, pg_temp.at(3, '09:00'), 'telephone', true, '12 rue de la Paix'),
  (select id from public.secretary_messages where call_id = 'appel-c283-1'),
  'la même réservation renvoyée rend la première');
select is(pg_temp.prevenu('rendez_vous'), 1, 'et l''artisan n''est prévenu qu''une fois');
reset role;
select is((select place from public.artisan_blocked_slots b join public.secretary_messages m on m.blocked_slot_id = b.id
  where m.call_id = 'appel-c283-1'), '12 rue de la Paix, Nice', 'l''adresse est dans l''agenda (itinéraire)');
select is((select details ->> 'adresse' from public.secretary_calls where call_id = 'appel-c283-1'),
  '12 rue de la Paix', 'et sur la fiche de l''appel');
select is((select data ->> 'appel_id' from public.notifications where type = 'secretaire_message'
    and user_id = 'c2830000-0000-4000-8000-000000000001' and data ->> 'type' = 'rendez_vous'),
  (select id::text from public.secretary_calls where call_id = 'appel-c283-1'), 'la notification ouvre la fiche');

-- Adresse entendue seulement par le résumé : elle complète le créneau, sans écraser un lieu corrigé.
set local role service_role;
select lives_ok(
  $$ select public.voice_secretary_record('c2831000-0000-4000-8000-000000000001', 'appel-c283-2', 'rendez_vous',
       'Marc Durand', '+33600028312', 'Devis', 'Cannes', false, pg_temp.at(3, '10:00'), 'telephone', true) $$,
  'rendez-vous sans adresse');
select lives_ok(
  $$ select public.voice_secretary_call_report('c2831000-0000-4000-8000-000000000001', 'appel-c283-2', 'telephone',
       '+33600028312', true, now(), 90, 'message', 'Demande un devis.', 'Marc Durand', 'Cannes',
       '{"adresse": "8 avenue des Pins"}') $$, 'rapport de fin d''appel');
reset role;
select is((select place from public.artisan_blocked_slots b join public.secretary_messages m on m.blocked_slot_id = b.id
  where m.call_id = 'appel-c283-2'), '8 avenue des Pins, Cannes', 'adresse complétée à la fin de l''appel');
update public.artisan_blocked_slots b set place = 'Chantier, entrée B' from public.secretary_messages m
where m.blocked_slot_id = b.id and m.call_id = 'appel-c283-2';
set local role service_role;
select lives_ok(
  $$ select public.voice_secretary_call_report('c2831000-0000-4000-8000-000000000001', 'appel-c283-2', 'telephone',
       p_details => '{"adresse": "8 avenue des Pins"}') $$, 'rapport renvoyé');
reset role;
select is((select place from public.artisan_blocked_slots b join public.secretary_messages m on m.blocked_slot_id = b.id
  where m.call_id = 'appel-c283-2'), 'Chantier, entrée B', 'lieu corrigé par l''artisan : gardé');

-- ---------- Messages : ni doublon, ni urgence refusée ----------
set local role service_role;
select lives_ok($$ select public.voice_secretary_record('c2831000-0000-4000-8000-000000000001', 'appel-c283-3', 'message',
  'Zoé', '+33600028313', 'Rappel ' || n, null, false, null, 'telephone', true) from generate_series(1, 3) n $$, 'trois messages');
select throws_ok($$ select public.voice_secretary_record('c2831000-0000-4000-8000-000000000001', 'appel-c283-3', 'message',
  'Zoé', '+33600028313', 'Rappel 4', null, false, null, 'telephone', true) $$, '22023', null, 'quatrième message : refusé');
select lives_ok($$ select public.voice_secretary_record('c2831000-0000-4000-8000-000000000001', 'appel-c283-3', 'message',
  'Zoé', '+33600028313', 'Ça déborde', null, true, null, 'telephone', true) $$, 'une urgence passe toujours');
select lives_ok($$ select public.voice_secretary_record('c2831000-0000-4000-8000-000000000001', 'appel-c283-3', 'message',
  'Zoé', '+33600028313', 'Rappel 1', null, false, null, 'telephone', true) $$, 'message répété : accepté sans rien créer');
reset role;
select is((select count(*)::int from public.secretary_messages where call_id = 'appel-c283-3'), 4, 'quatre messages, pas cinq');

-- ---------- Appel utile sans message enregistré : l'artisan est prévenu, une fois ----------
delete from public.notifications where user_id = 'c2830000-0000-4000-8000-000000000001';
set local role service_role;
select lives_ok($$ select public.voice_secretary_call_report('c2831000-0000-4000-8000-000000000001', 'appel-c283-4', 'telephone',
  '+33600028314', true, now(), 20, 'urgent', 'De l''eau coule du plafond.', 'Inès Garnier', 'Nice') $$, 'raccroché après l''urgence');
select lives_ok($$ select public.voice_secretary_call_report('c2831000-0000-4000-8000-000000000001', 'appel-c283-4', 'telephone',
  '+33600028314', true, now(), 20, 'urgent') $$, 'rapport renvoyé');
select lives_ok($$ select public.voice_secretary_call_report('c2831000-0000-4000-8000-000000000001', 'appel-c283-5', 'essai',
  null, false, now(), 20, 'message', 'Essai.') $$, 'appel d''essai');
select lives_ok($$ select public.voice_secretary_call_report('c2831000-0000-4000-8000-000000000001', 'appel-c283-6', 'telephone',
  '+33600028316', true, now(), 20, 'demarchage', 'Vente.') $$, 'démarchage');
reset role;
select is(pg_temp.prevenu('message'), 1, 'prévenu une seule fois, ni pour l''essai ni pour le démarchage');
select results_eq($$ select data ->> 'prenom', data ->> 'urgent', data ->> 'motif' from public.notifications
  where user_id = 'c2830000-0000-4000-8000-000000000001' and type = 'secretaire_message' $$,
  $$ values ('Inès', 'true', 'De l''eau coule du plafond.') $$, 'avec le prénom et le résumé');
select is((select count(*)::int from public.notifications where user_id = 'c2830000-0000-4000-8000-000000000001'
  and data::text like '%28314%'), 0, 'jamais le numéro dans la notification');

-- ---------- Appels non pris ----------
set local role service_role;
select lives_ok($$ select public.voice_secretary_call_report('c2831000-0000-4000-8000-000000000001', 'appel-c283-7', 'telephone',
  '+33600028317', true, now(), 4, 'manque') $$, 'raccroché avant de parler');
reset role;
select is((select outcome from public.secretary_calls where call_id = 'appel-c283-7'), 'manque', 'appel à rappeler');
select is(pg_temp.prevenu('manque'), 0, 'le téléphone a sonné et montre l''appel manqué : pas de notification');
update public.secretary_settings set forward_mode = 'toujours' where artisan_id = 'c2831000-0000-4000-8000-000000000001';
set local role service_role;
select lives_ok($$ select public.voice_secretary_missed('c2831000-0000-4000-8000-000000000001', 'appel-c283-8', '+33600028317', 'pause') $$,
  'secrétaire en pause : appel gardé');
select lives_ok($$ select public.voice_secretary_missed('c2831000-0000-4000-8000-000000000001', 'appel-c283-9', '+33600028317', 'pause') $$,
  'même numéro, plus tard');
select is(public.voice_secretary_missed('c2831000-0000-4000-8000-000000000001', 'appel-c283-9', '+33600028317', 'pause'), null,
  'même appel renvoyé : rien de plus');
select lives_ok($$ select public.voice_secretary_missed('c2831000-0000-4000-8000-000000000001', 'appel-c283-10', '', 'pause') $$,
  'numéro masqué');
select throws_ok($$ select public.voice_secretary_missed('c2831000-0000-4000-8000-000000000001', 'appel-c283-11', '', 'autre') $$,
  '22023', null, 'raison inconnue : refusée');
reset role;
select is(pg_temp.prevenu('manque'), 1, 'renvoi permanent : prévenu, une fois par numéro');
select results_eq($$ select call_id, details ->> 'fois' from public.secretary_calls
  where artisan_id = 'c2831000-0000-4000-8000-000000000001' and outcome = 'manque' and done_at is null $$,
  $$ values ('appel-c283-9', '3') $$, 'une seule ligne à rappeler par numéro, avec le nombre d''appels');
select is((select outcome from public.secretary_calls where call_id = 'appel-c283-10'), 'sans_suite',
  'numéro masqué : personne à rappeler');
set local role service_role;
select lives_ok($$ select public.voice_secretary_call_report('c2831000-0000-4000-8000-000000000001', 'appel-c283-12', 'telephone',
  '+33600028317', true, now(), 60, 'message', 'Veut un devis.') $$, 'il rappelle et laisse un message');
reset role;
select is((select count(*)::int from public.secretary_calls where artisan_id = 'c2831000-0000-4000-8000-000000000001'
  and outcome = 'manque' and done_at is null), 0, 'ses appels manqués sont classés');

-- Formule sans secrétaire, ligne toujours renvoyée : prévenu une fois par jour, avec le code.
set local role service_role;
select lives_ok($$ select public.voice_secretary_missed('c2831000-0000-4000-8000-000000000004', 'appel-c283-20', '+33600028320', 'non_inclus') $$, 'premier appel');
select lives_ok($$ select public.voice_secretary_missed('c2831000-0000-4000-8000-000000000004', 'appel-c283-21', '+33600028321', 'non_inclus') $$, 'second appel');
reset role;
select is(pg_temp.prevenu('ligne'), 1, 'une notification par jour');
select is((select data ->> 'code' from public.notifications where user_id = 'c2830000-0000-4000-8000-000000000004'
  and type = 'secretaire_message'), '##21#', 'avec le code qui débranche sa ligne');
select is((select count(*)::int from public.secretary_calls where artisan_id = 'c2831000-0000-4000-8000-000000000004'
  and outcome = 'manque'), 2, 'les deux clients restent à rappeler');

-- ---------- Essais ----------
set local role service_role;
select lives_ok($$ select public.voice_secretary_record('c2831000-0000-4000-8000-000000000001', 'appel-c283-30', 'rendez_vous',
  'Essai', '+33600028330', 'Pour voir', null, false, pg_temp.at(3, '14:00'), 'essai') $$, 'rendez-vous d''essai');
reset role;
select is((select b.label from public.artisan_blocked_slots b join public.secretary_messages m on m.blocked_slot_id = b.id
  where m.call_id = 'appel-c283-30'), 'Essai de votre secrétaire : Essai', 'reconnaissable dans l''agenda');
select lives_ok($$ select app.purge_secretary_trials() $$, 'ménage des essais');
select is((select count(*)::int from public.secretary_messages where call_id = 'appel-c283-30' and blocked_slot_id is not null),
  1, 'gardé le jour même');
update public.secretary_messages set created_at = now() - interval '25 hours' where call_id in ('appel-c283-30', 'appel-c283-1');
select lives_ok($$ select app.purge_secretary_trials() $$, 'ménage du lendemain');
select is((select count(*)::int from public.secretary_messages where call_id = 'appel-c283-30' and blocked_slot_id is not null),
  0, 'effacé le lendemain');
select is((select count(*)::int from public.artisan_blocked_slots b join public.secretary_messages m on m.blocked_slot_id = b.id
  where m.call_id = 'appel-c283-1'), 1, 'un vrai rendez-vous n''est jamais effacé');

-- ---------- La nuit ----------
select results_eq($$ select app.secretary_night(t::timestamptz) from unnest(array['2026-12-11 20:59:00+00',
  '2026-12-11 21:00:00+00', '2026-12-12 05:59:00+00', '2026-12-12 06:00:00+00', '2027-07-01 20:30:00+00']) t $$,
  $$ values (false), (true), (true), (false), (true) $$, 'de 22 h à 7 h, heure de Paris, été comme hiver');
update public.secretary_settings set urgent_phone = '+33600028399' where artisan_id = 'c2831000-0000-4000-8000-000000000001';
set local role service_role;
select is(public.voice_secretary_transfer_prepare('c2831000-0000-4000-8000-000000000001', 'appel-c283-40',
  '+33600028340', 'Urgence', 'Urgence') ->> 'transfert',
  case when extract(hour from now() at time zone 'Europe/Paris') not between 7 and 21 then null else '+33600028399' end, 'la nuit : pas de sonnerie par défaut');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2830000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select lives_ok($$ select public.save_secretary_settings(null, true, 60, null, p_transfer_night => true) $$,
  'patron : les urgences aussi la nuit');
reset role;
set local role service_role;
select is(public.voice_secretary_transfer_prepare('c2831000-0000-4000-8000-000000000001', 'appel-c283-41',
  '+33600028340', 'Urgence', 'Urgence') ->> 'transfert', '+33600028399', 'réglage actif : transférée à toute heure');
select is((public.voice_secretary_context('c2831000-0000-4000-8000-000000000001') ->> 'urgences_nuit')::boolean, true,
  'le réglage est lu pendant l''appel');
reset role;

-- ---------- Droits ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2830000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.secretary_calls), 0, 'ouvrier : ne voit aucun appel');
select throws_ok($$ select public.voice_secretary_missed('c2831000-0000-4000-8000-000000000001', 'x', '', 'pause') $$,
  '42501', null, 'utilisateur connecté : ne crée pas d''appel');
select throws_ok($$ select app.artisan_busy('c2831000-0000-4000-8000-000000000001', now(), now()) $$,
  '42501', null, 'utilisateur connecté : ne lit pas l''agenda d''un artisan');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2830000-0000-4000-8000-000000000005',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select is((select count(*)::int from public.secretary_calls), 0, 'client : ne voit aucun appel');
reset role;
set local role anon;
select throws_ok($$ select public.voice_secretary_missed('c2831000-0000-4000-8000-000000000001', 'x', '', 'pause') $$,
  '42501', null, 'visiteur : refusé');
reset role;

select * from finish();
rollback;
