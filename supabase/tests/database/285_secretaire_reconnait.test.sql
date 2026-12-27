-- La secrétaire reconnaît le client, déplace et annule son rendez-vous, et le rappelle la veille
-- (F-425, ADR 0593). Données fictives (identifiants c285…, numéros +33600028… et +33970028…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2850000-0000-4000-8000-000000000001', 'sec285.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2850000-0000-4000-8000-000000000002', 'sec285.base@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2851000-0000-4000-8000-000000000001', 'c2850000-0000-4000-8000-000000000001', 'valide', 'PATRON 285', 'Plomberie 285', 'communes'),
  ('c2851000-0000-4000-8000-000000000002', 'c2850000-0000-4000-8000-000000000002', 'valide', 'BASE 285', null, 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2851000-0000-4000-8000-000000000001', 'premium', 'cus_c285', 'sub_c285', 'active'),
  ('c2851000-0000-4000-8000-000000000002', 'base', 'cus_c285b', 'sub_c285b', 'active');
insert into public.artisan_hours (artisan_id, weekday, start_time, end_time)
select 'c2851000-0000-4000-8000-000000000001'::uuid, d, time '08:00', time '18:00' from generate_series(1, 7) d;
insert into public.clients (id, artisan_id, kind, first_name, last_name, phone) values
  ('c2855000-0000-4000-8000-000000000001', 'c2851000-0000-4000-8000-000000000001', 'particulier', 'Léa', 'Martin', '06 00 02 85 11');
insert into public.chantiers (id, artisan_id, client_id, origin, title) values
  ('c2854000-0000-4000-8000-000000000001', 'c2851000-0000-4000-8000-000000000001', 'c2855000-0000-4000-8000-000000000001', 'client',
    'Faïence de la cuisine');
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'en_cours' where id = 'c2854000-0000-4000-8000-000000000001';
select set_config('menao.transition_chantier', '', true);
insert into public.chantier_work_slots (chantier_id, artisan_id, starts_at, ends_at, created_by) values
  ('c2854000-0000-4000-8000-000000000001', 'c2851000-0000-4000-8000-000000000001', now() + interval '6 days', now() + interval '6 days 2 hours',
    'c2850000-0000-4000-8000-000000000001');

-- Heure de Paris, à `j` jours d'ici.
create function pg_temp.le(j int, h time) returns timestamptz language sql stable as $$
  select (((now() at time zone 'Europe/Paris')::date + j) + h) at time zone 'Europe/Paris'
$$;
create function pg_temp.rdv(p_call text, p_phone text, p_name text, p_at timestamptz, p_artisan text default '1') returns uuid
language sql as $$
  select public.voice_secretary_record(('c2851000-0000-4000-8000-00000000000' || p_artisan)::uuid, p_call, 'rendez_vous', p_name, p_phone,
    'Devis toilettes', 'Nice', false, p_at, 'telephone', true, '4 rue des Lilas')
$$;

-- ---------- Qui appelle ----------
select is(public.voice_secretary_caller('c2851000-0000-4000-8000-000000000001', '+33600028599'), null, 'numéro inconnu : rien');
select is(public.voice_secretary_caller('c2851000-0000-4000-8000-000000000001', 'masqué'), null, 'numéro masqué : rien');
select is(public.voice_secretary_caller('c2851000-0000-4000-8000-000000000002', '+33600028511'), null, 'client d''un autre artisan : rien');
select results_eq(
  $$ select c ->> 'prenom', c -> 'chantier' ->> 'titre', c -> 'chantier' ->> 'statut',
       (c -> 'chantier' ->> 'passage')::timestamptz = now() + interval '6 days', c ? 'rendez_vous', c ? 'message'
     from public.voice_secretary_caller('c2851000-0000-4000-8000-000000000001', '+33600028511') c $$,
  $$ values ('Léa', 'Faïence de la cuisine', 'en_cours', true, false, false) $$,
  'client du carnet : prénom, chantier et prochain passage');
select ok(public.voice_secretary_caller('c2851000-0000-4000-8000-000000000001', '+33600028511')::text !~ 'Martin',
  'jamais le nom de famille');
select lives_ok($$ select public.voice_secretary_record('c2851000-0000-4000-8000-000000000001', 'appel-c285-0', 'message',
  'Madame Roux', '+33600028512', 'Veut un rappel', 'Nice', false, null, 'telephone', true) $$, 'message laissé');
select results_eq(
  $$ select c ? 'prenom', c -> 'message' ->> 'motif'
     from public.voice_secretary_caller('c2851000-0000-4000-8000-000000000001', '+33600028512') c $$,
  $$ values (false, 'Veut un rappel') $$, 'message resté sans réponse ; « Madame » n''est pas un prénom');
update public.secretary_calls set done_at = now() where call_id = 'appel-c285-0';
select is((select c -> 'message' from public.voice_secretary_caller('c2851000-0000-4000-8000-000000000001', '+33600028512') c), null,
  'appel traité : le message n''attend plus');

-- ---------- Déplacer ----------
select is(public.voice_secretary_move('c2851000-0000-4000-8000-000000000001', 'appel-c285-1', '+33600028513', pg_temp.le(4, '10:00')) ->> 'statut',
  'introuvable', 'pas de rendez-vous à ce numéro');
select ok(pg_temp.rdv('appel-c285-2', '+33600028513', 'Paul Exemple', pg_temp.le(3, '10:00')) is not null, 'rendez-vous pris');
select is((public.voice_secretary_caller('c2851000-0000-4000-8000-000000000001', '+33600028513') ->> 'rendez_vous')::timestamptz,
  pg_temp.le(3, '10:00'), 'il est reconnu à l''appel suivant');
select is(public.voice_secretary_caller('c2851000-0000-4000-8000-000000000001', '+33600028513') ->> 'prenom', 'Paul',
  'prénom donné la première fois');
select ok(pg_temp.rdv('appel-c285-3', '+33600028514', 'Autre Client', pg_temp.le(4, '14:00')) is not null, 'un autre client');
select throws_ok($$ select public.voice_secretary_move('c2851000-0000-4000-8000-000000000001', 'appel-c285-4', '+33600028513', pg_temp.le(4, '14:30')) $$,
  '22023', 'Créneau déjà pris.', 'sur un autre rendez-vous : refusé');
select is((select b.starts_at from public.artisan_blocked_slots b join public.secretary_messages m on m.blocked_slot_id = b.id
  where m.call_id = 'appel-c285-2'), pg_temp.le(3, '10:00'), 'refusé : le créneau n''a pas bougé');
select throws_ok($$ select public.voice_secretary_move('c2851000-0000-4000-8000-000000000001', 'appel-c285-4', '+33600028513', now() + interval '40 days') $$,
  '22023', 'Créneau invalide.', 'trop loin : refusé');
select is((public.voice_secretary_move('c2851000-0000-4000-8000-000000000001', 'appel-c285-4', '+33600028513', pg_temp.le(3, '10:30')) ->> 'rendez_vous')::timestamptz,
  pg_temp.le(3, '10:30'), 'une demi-heure plus tard : son propre créneau ne bloque pas');
select results_eq(
  $$ select b.starts_at, b.ends_at, m.appointment_at, m.moved_from from public.artisan_blocked_slots b
     join public.secretary_messages m on m.blocked_slot_id = b.id where m.call_id = 'appel-c285-2' $$,
  $$ values (pg_temp.le(3, '10:30'), pg_temp.le(3, '11:30'), pg_temp.le(3, '10:30'), pg_temp.le(3, '10:00')) $$,
  'l''agenda suit, la durée reste, l''ancienne heure est gardée');
select ok((select m.reason like 'A déplacé son rendez-vous du % à 10 h au % à 10 h 30.' from public.secretary_messages m
  where m.call_id = 'appel-c285-4'), 'trace sur la fiche de l''appel');
select is((select outcome from public.secretary_calls where call_id = 'appel-c285-4'), 'message', 'l''appel est à lire');
select ok(exists (select 1 from public.notifications n where n.user_id = 'c2850000-0000-4000-8000-000000000001'
  and n.type = 'secretaire_message' and n.data ->> 'type' = 'deplace'), 'artisan prévenu du déplacement');
select is(public.voice_secretary_move('c2851000-0000-4000-8000-000000000001', 'appel-c285-4', '+33600028513', pg_temp.le(3, '10:30')) ->> 'statut',
  'ok', 'même demande renvoyée : même réponse');
select is((select count(*)::int from public.secretary_messages where call_id = 'appel-c285-4'), 1, 'et une seule trace');
insert into public.secretary_settings (artisan_id, can_book) values ('c2851000-0000-4000-8000-000000000001', false)
on conflict (artisan_id) do update set can_book = false;
select is(public.voice_secretary_move('c2851000-0000-4000-8000-000000000001', 'appel-c285-5', '+33600028513', pg_temp.le(4, '09:00')) ->> 'statut',
  'ferme', 'l''artisan ne laisse pas prendre de rendez-vous : pas de déplacement');
update public.secretary_settings set can_book = true where artisan_id = 'c2851000-0000-4000-8000-000000000001';

-- ---------- Rappel la veille ----------
select ok(pg_temp.rdv('appel-c285-6', '+33600028515', 'Rose Exemple', pg_temp.le(1, '15:00')) is not null, 'rendez-vous demain');
select ok(pg_temp.rdv('appel-c285-7', '+33970028516', 'Ligne Fixe', pg_temp.le(1, '10:00')) is not null, 'ligne fixe, demain');
create function pg_temp.rappels() returns int language sql stable as $$
  select count(*)::int from public.secretary_sms where artisan_id::text like 'c2851000%' and kind = 'rappel'
$$;
select lives_ok($$ select app.enqueue_secretary_reminders(pg_temp.le(0, '12:00')) $$, 'à midi');
select is(pg_temp.rappels(), 0, 'rien avant 18 h');
select lives_ok($$ select app.enqueue_secretary_reminders(pg_temp.le(0, '22:00')) $$, 'le soir tard');
select is(pg_temp.rappels(), 0, 'rien après 21 h');
insert into public.client_reminder_settings (artisan_id, rdv) values ('c2851000-0000-4000-8000-000000000001', false);
select lives_ok($$ select app.enqueue_secretary_reminders(pg_temp.le(0, '18:10')) $$, 'rappels coupés par l''artisan');
select is(pg_temp.rappels(), 0, 'réglage respecté');
update public.client_reminder_settings set rdv = true where artisan_id = 'c2851000-0000-4000-8000-000000000001';
select lives_ok($$ select app.enqueue_secretary_reminders(pg_temp.le(0, '18:10')) $$, 'à 18 h 10');
select results_eq($$ select status, call_id like 'rappel:%' from public.secretary_sms where artisan_id::text like 'c2851000%' and kind = 'rappel' $$,
  $$ values ('a_envoyer', true) $$, 'un rappel pour demain, sur le portable seulement');
select lives_ok($$ select app.enqueue_secretary_reminders(pg_temp.le(0, '19:10')) $$, 'une heure plus tard');
select is(pg_temp.rappels(), 1, 'un seul rappel par rendez-vous');
select ok(app.artisan_sms_used('c2851000-0000-4000-8000-000000000001') >= 1, 'compté dans les SMS du mois');
create temporary table lot as select * from public.claim_secretary_reminders(100);
select results_eq($$ select phone, entreprise, rendez_vous, lieu from lot where phone like '+336000285%' $$,
  $$ values ('+33600028515', 'Plomberie 285', pg_temp.le(1, '15:00'), '4 rue des Lilas, Nice') $$, 'ce qu''il faut pour écrire le SMS');
select is((select count(*)::int from public.claim_secretary_reminders(100) where phone like '+336000285%'), 0, 'pris une seule fois');
select lives_ok($$ select public.complete_secretary_reminder(id, true) from lot where phone like '+336000285%' $$, 'envoyé');
select is((select status from public.secretary_sms where artisan_id::text like 'c2851000%' and kind = 'rappel'), 'envoye', 'noté envoyé');
-- Annulé entre-temps : rien ne part.
update public.secretary_sms set status = 'a_envoyer' where artisan_id::text like 'c2851000%' and kind = 'rappel';

-- ---------- Annuler ----------
select is(public.voice_secretary_cancel('c2851000-0000-4000-8000-000000000001', 'appel-c285-8', '+33600028599') ->> 'statut',
  'introuvable', 'annuler sans rendez-vous');
select is((public.voice_secretary_cancel('c2851000-0000-4000-8000-000000000001', 'appel-c285-8', '+33600028515') ->> 'rendez_vous')::timestamptz,
  pg_temp.le(1, '15:00'), 'rendez-vous annulé');
select results_eq($$ select cancelled_at is not null, blocked_slot_id is null from public.secretary_messages where call_id = 'appel-c285-6' $$,
  $$ values (true, true) $$, 'le créneau est libéré, le rendez-vous est marqué annulé');
select ok((select m.reason like 'A annulé son rendez-vous du % à 15 h.' from public.secretary_messages m where m.call_id = 'appel-c285-8'),
  'trace sur la fiche');
select is(public.voice_secretary_cancel('c2851000-0000-4000-8000-000000000001', 'appel-c285-8', '+33600028515') ->> 'statut', 'ok',
  'même demande renvoyée : même réponse');
select is((select count(*)::int from public.secretary_messages where call_id = 'appel-c285-8'), 1, 'une seule trace');
select is((select count(*)::int from public.claim_secretary_reminders(100) where phone = '+33600028515'), 0, 'annulé : plus de rappel');
select is(public.voice_secretary_caller('c2851000-0000-4000-8000-000000000001', '+33600028515') -> 'rendez_vous', null, 'plus de rendez-vous connu');

-- ---------- Formule sans rappel, droits ----------
insert into public.secretary_calls (call_id, artisan_id, channel, caller_name, caller_phone, outcome)
values ('appel-c285-9', 'c2851000-0000-4000-8000-000000000002', 'telephone', 'Client Base', '+33600028517', 'rendez_vous');
with slot as (
  insert into public.artisan_blocked_slots (artisan_id, starts_at, ends_at, label)
  values ('c2851000-0000-4000-8000-000000000002', pg_temp.le(1, '09:00'), pg_temp.le(1, '10:00'), 'RDV : Client Base')
  returning id
)
insert into public.secretary_messages (artisan_id, call_id, kind, caller_name, caller_phone, reason, appointment_at, channel, blocked_slot_id)
select 'c2851000-0000-4000-8000-000000000002', 'appel-c285-9', 'rendez_vous', 'Client Base', '+33600028517', 'Devis', pg_temp.le(1, '09:00'),
  'telephone', slot.id
from slot;
select lives_ok($$ select app.enqueue_secretary_reminders(pg_temp.le(0, '18:10')) $$, 'formule Base');
select is((select count(*)::int from public.secretary_sms where artisan_id = 'c2851000-0000-4000-8000-000000000002'), 0,
  'formule sans rappel : aucun SMS');
select is(has_function_privilege('authenticated', 'public.voice_secretary_caller(uuid, text)', 'execute'), false, 'réservé au serveur : qui appelle');
select is(has_function_privilege('authenticated', 'public.voice_secretary_move(uuid, text, text, timestamptz)', 'execute'), false, 'réservé au serveur : déplacer');
select is(has_function_privilege('anon', 'public.voice_secretary_cancel(uuid, text, text)', 'execute'), false, 'réservé au serveur : annuler');
select is(has_function_privilege('authenticated', 'public.claim_secretary_reminders(integer)', 'execute'), false, 'réservé au serveur : rappels');

select * from finish();
rollback;
