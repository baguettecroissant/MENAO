-- De l'appel au client, au devis et au rendez-vous (F-424, ADR 0592). Données fictives (identifiants
-- c284…, numéros +33600028… et +33970028…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2840000-0000-4000-8000-000000000001', 'devis284.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2840000-0000-4000-8000-000000000002', 'devis284.chef@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2840000-0000-4000-8000-000000000003', 'devis284.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2840000-0000-4000-8000-000000000004', 'devis284.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2840000-0000-4000-8000-000000000005', 'devis284.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2841000-0000-4000-8000-000000000001', 'c2840000-0000-4000-8000-000000000001', 'valide', 'PATRON 284', 'Plomberie 284', 'communes'),
  ('c2841000-0000-4000-8000-000000000004', 'c2840000-0000-4000-8000-000000000004', 'valide', 'AUTRE 284', null, 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2841000-0000-4000-8000-000000000001', 'premium', 'cus_c284', 'sub_c284', 'active'),
  ('c2841000-0000-4000-8000-000000000004', 'premium', 'cus_c284b', 'sub_c284b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c2841000-0000-4000-8000-000000000001', 'c2840000-0000-4000-8000-000000000002', 'chef', 'c2840000-0000-4000-8000-000000000001'),
  ('c2841000-0000-4000-8000-000000000001', 'c2840000-0000-4000-8000-000000000003', 'ouvrier', 'c2840000-0000-4000-8000-000000000001');
insert into public.profiles (user_id, first_name, last_name, phone)
values ('c2840000-0000-4000-8000-000000000005', 'Camille', 'Martin', '+33600028405')
on conflict (user_id) do update set first_name = excluded.first_name, last_name = excluded.last_name, phone = excluded.phone;
insert into public.clients (id, artisan_id, kind, first_name, last_name, phone, archived_at) values
  ('c2845000-0000-4000-8000-000000000001', 'c2841000-0000-4000-8000-000000000001', 'particulier', 'Léa', 'Martin', '06 00 02 84 11', null),
  ('c2845000-0000-4000-8000-000000000002', 'c2841000-0000-4000-8000-000000000001', 'particulier', 'Ancien', 'Client', '0600028412', now()),
  ('c2845000-0000-4000-8000-000000000004', 'c2841000-0000-4000-8000-000000000004', 'particulier', 'Client', 'Ailleurs', '0600028413', null);
insert into public.projects (id, user_id, description, trade_code, ville_code_insee, ville_nom) values
  ('c2842000-0000-4000-8000-000000000001', 'c2840000-0000-4000-8000-000000000005', 'Chauffe-eau', 'plombier', '06088', 'Nice');
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('c2843000-0000-4000-8000-000000000001', 'c2842000-0000-4000-8000-000000000001', 'c2841000-0000-4000-8000-000000000001',
    'c2840000-0000-4000-8000-000000000005', '+33600028406', 'acceptee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('c2844000-0000-4000-8000-000000000001', 'c2842000-0000-4000-8000-000000000001', 'c2843000-0000-4000-8000-000000000001',
    'c2841000-0000-4000-8000-000000000001', 'c2840000-0000-4000-8000-000000000005', 'Chauffe-eau à changer');
insert into public.secretary_calls (id, call_id, artisan_id, channel, caller_name, caller_phone, city, outcome, summary) values
  ('c2846000-0000-4000-8000-000000000001', 'appel-c284-1', 'c2841000-0000-4000-8000-000000000001', 'telephone', 'Léa Martin',
    '+33600028411', 'Antibes', 'message', 'Veut un devis pour ses toilettes.'),
  ('c2846000-0000-4000-8000-000000000002', 'appel-c284-2', 'c2841000-0000-4000-8000-000000000001', 'telephone', null, null, null,
    'message', 'Numéro masqué.'),
  ('c2846000-0000-4000-8000-000000000003', 'appel-c284-3', 'c2841000-0000-4000-8000-000000000001', 'telephone', 'Marc', '+33600028414',
    null, 'urgent', 'Fuite.'),
  ('c2846000-0000-4000-8000-000000000004', 'appel-c284-4', 'c2841000-0000-4000-8000-000000000004', 'telephone', 'Zoé', '+33600028413',
    null, 'message', 'Autre artisan.');
create function pg_temp.connecte(p_user text, p_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2840000-0000-4000-8000-00000000000' || p_user,
    'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', p_role))::text, true)
$$;

-- ---------- Numéros ----------
select results_eq(
  $$ select app.phone_key(n) from unnest(array['06 12 34 56 78', '+33612345678', '0033 6 12 34 56 78', '+33 (0)6.12.34.56.78',
       '+41 79 123 45 67', '12', null]) n $$,
  $$ values ('612345678'), ('612345678'), ('612345678'), ('612345678'), ('41791234567'), (null), (null) $$,
  'un numéro se reconnaît quelle que soit son écriture');

-- ---------- Qui appelle ----------
set local role authenticated;
select pg_temp.connecte('1');
select results_eq(
  $$ select phone, client_id::text, name, title from public.my_secretary_callers(
       array['+33600028411', '+33600028412', '+33600028413', '+33600028405', '+33600028499']) order by phone $$,
  $$ values ('+33600028411', 'c2845000-0000-4000-8000-000000000001', 'Léa Martin', null) $$,
  'le client du carnet ; ni un client archivé, ni celui d''un autre, ni une demande pas encore acceptée');
reset role;
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'rdv_planifie' where id = 'c2844000-0000-4000-8000-000000000001';
select set_config('menao.transition_chantier', '', true);
set local role authenticated;
select pg_temp.connecte('1');
select results_eq(
  $$ select phone, client_id::text, name, title from public.my_secretary_callers(array['+33600028405', '+33600028406']) order by phone $$,
  $$ values ('+33600028405', null, 'Camille Martin', 'Chauffe-eau à changer'),
            ('+33600028406', null, 'Camille Martin', 'Chauffe-eau à changer') $$,
  'un client MENAO, par le numéro de sa demande ou de son compte');
select pg_temp.connecte('2');
select results_eq(
  $$ select phone, client_id::text, name from public.my_secretary_callers(array['+33600028411', '+33600028405']) $$,
  $$ values ('+33600028405', null::text, 'Camille Martin') $$,
  'chef d''équipe : ses chantiers, pas le carnet');
select pg_temp.connecte('3');
select is((select count(*)::int from public.my_secretary_callers(array['+33600028411', '+33600028405'])), 0, 'ouvrier : personne');
select pg_temp.connecte('5', 'particulier');
select is((select count(*)::int from public.my_secretary_callers(array['+33600028411'])), 0, 'client : personne');

-- ---------- Client et chantier de l'appel ----------
select pg_temp.connecte('2');
select throws_ok($$ select public.secretary_attach_call('c2846000-0000-4000-8000-000000000001', 'c2845000-0000-4000-8000-000000000001') $$,
  '42501', null, 'chef : le carnet est au patron');
select pg_temp.connecte('1');
select throws_ok($$ select public.secretary_attach_call('c2846000-0000-4000-8000-000000000001', 'c2845000-0000-4000-8000-000000000004') $$,
  '42501', null, 'client d''un autre artisan : refusé');
select throws_ok($$ select public.secretary_attach_call('c2846000-0000-4000-8000-000000000004', 'c2845000-0000-4000-8000-000000000001') $$,
  '42501', null, 'appel d''un autre artisan : refusé');
select throws_ok($$ select public.secretary_attach_call('c2846000-0000-4000-8000-000000000001', 'c2845000-0000-4000-8000-000000000001',
  'c2844000-0000-4000-8000-000000000001') $$, '42501', null, 'chantier d''un autre client : refusé');
select lives_ok($$ select public.secretary_attach_call('c2846000-0000-4000-8000-000000000001', 'c2845000-0000-4000-8000-000000000001') $$,
  'client ajouté');
select is((select done_at from public.secretary_calls where id = 'c2846000-0000-4000-8000-000000000001'), null,
  'client ajouté : l''appel reste à traiter');
select lives_ok($$ select public.secretary_attach_call('c2846000-0000-4000-8000-000000000001', 'c2845000-0000-4000-8000-000000000001',
  public.artisan_create_client_chantier('c2845000-0000-4000-8000-000000000001', 'Toilettes à changer')) $$, 'chantier créé');
select ok((select done_at is not null and chantier_id is not null from public.secretary_calls
  where id = 'c2846000-0000-4000-8000-000000000001'), 'devis commencé : appel traité');

-- ---------- Rendez-vous posé après avoir rappelé ----------
select pg_temp.connecte('3');
select throws_ok($$ select public.secretary_book_call('c2846000-0000-4000-8000-000000000003',
  (now() at time zone 'Europe/Paris')::date + 3, '09:00', 60) $$, '42501', null, 'ouvrier : refusé');
select pg_temp.connecte('2');
select throws_ok($$ select public.secretary_book_call('c2846000-0000-4000-8000-000000000004',
  (now() at time zone 'Europe/Paris')::date + 3, '09:00', 60) $$, '42501', null, 'appel d''un autre artisan : refusé');
select throws_ok($$ select public.secretary_book_call('c2846000-0000-4000-8000-000000000002',
  (now() at time zone 'Europe/Paris')::date + 3, '09:00', 60) $$, '22023', null, 'numéro masqué : dit d''aller dans l''agenda');
select throws_ok($$ select public.secretary_book_call('c2846000-0000-4000-8000-000000000003',
  (now() at time zone 'Europe/Paris')::date - 1, '09:00', 60) $$, '22023', null, 'date passée : refusée');
select lives_ok($$ select public.secretary_book_call('c2846000-0000-4000-8000-000000000003',
  (now() at time zone 'Europe/Paris')::date + 3, '09:00', 90, '  4 rue   des Lilas, Nice ') $$, 'chef : rendez-vous posé');
select throws_ok($$ select public.secretary_book_call('c2846000-0000-4000-8000-000000000003',
  (now() at time zone 'Europe/Paris')::date + 4, '09:00', 60) $$, '22023', 'Un rendez-vous est déjà posé pour cet appel.', 'un seul à la fois');
select results_eq($$ select b.label, b.place, (extract(epoch from b.ends_at - b.starts_at) / 60)::int
  from public.artisan_blocked_slots b join public.secretary_messages m on m.blocked_slot_id = b.id where m.call_id = 'appel-c284-3' $$,
  $$ values ('RDV : Marc', '4 rue des Lilas, Nice', 90) $$, 'dans l''agenda, avec le lieu et la durée');
select results_eq($$ select outcome, done_at is not null from public.secretary_calls where id = 'c2846000-0000-4000-8000-000000000003' $$,
  $$ values ('urgent', true) $$, 'l''urgence garde son étiquette, l''appel est traité');
reset role;
delete from public.artisan_blocked_slots where artisan_id = 'c2841000-0000-4000-8000-000000000001';
set local role authenticated;
select pg_temp.connecte('2');
select lives_ok($$ select public.secretary_book_call('c2846000-0000-4000-8000-000000000003',
  (now() at time zone 'Europe/Paris')::date + 5, '10:00', 60) $$, 'rendez-vous retiré de l''agenda : un autre peut être posé');

-- ---------- « En ce moment » ----------
select throws_ok($$ select public.secretary_set_notice('En congés', (now() at time zone 'Europe/Paris')::date - 1) $$,
  '22023', null, 'date passée : refusée');
select throws_ok($$ select public.secretary_set_notice(repeat('a', 301)) $$, '22023', null, 'trop long : refusé');
select lives_ok($$ select public.secretary_set_notice('  Urgences   seulement ', (now() at time zone 'Europe/Paris')::date + 10) $$,
  'chef : consigne du moment');
select pg_temp.connecte('3');
select throws_ok($$ select public.secretary_set_notice('Non') $$, '42501', null, 'ouvrier : refusé');
reset role;
set local role service_role;
select is(public.voice_secretary_context('c2841000-0000-4000-8000-000000000001') ->> 'en_ce_moment', 'Urgences seulement',
  'lue pendant l''appel');
reset role;
update public.secretary_settings set notice_until = (now() at time zone 'Europe/Paris')::date - 1
where artisan_id = 'c2841000-0000-4000-8000-000000000001';
set local role service_role;
select is(public.voice_secretary_context('c2841000-0000-4000-8000-000000000001') ->> 'en_ce_moment', null, 'oubliée après sa date');
reset role;
set local role authenticated;
select pg_temp.connecte('1');
select lives_ok($$ select public.secretary_set_notice('', null) $$, 'patron : effacée');
select is((select notice from public.secretary_settings where artisan_id = 'c2841000-0000-4000-8000-000000000001'), null, 'plus rien');
reset role;

-- ---------- Numéro dédié : branchement vérifié ----------
update public.secretary_numbers set active = false;
insert into public.secretary_numbers (e164, kind, artisan_id, vapi_phone_number_id, active) values
  ('+33970028401', 'dedie', 'c2841000-0000-4000-8000-000000000001', 'vapi-c284-1', true);
update public.secretary_settings set forward_line = '+33600028401', forward_mode = 'sans_reponse', line_verified_at = null
where artisan_id = 'c2841000-0000-4000-8000-000000000001';
set local role service_role;
select is(public.voice_secretary_resolve('+33970028401', null, '+33970028401') ->> 'statut', 'ok',
  'sans vérification en cours : un appel comme un autre');
select is(public.voice_secretary_line_check('c2841000-0000-4000-8000-000000000001') ->> 'statut', 'ok', 'vérification lancée');
select is(public.voice_secretary_resolve('+33970028401', null, '+33600028499') ->> 'statut', 'ok',
  'un client qui appelle au même moment n''est pas pris pour la vérification');
select is(public.voice_secretary_resolve('+33970028401', null, '+33970028401') ->> 'statut', 'verification',
  'l''appel de vérification revient : reconnu');
reset role;
select ok((select line_verified_at is not null from public.secretary_settings
  where artisan_id = 'c2841000-0000-4000-8000-000000000001'), 'ligne vérifiée');

set local role anon;
select throws_ok($$ select * from public.my_secretary_callers(array['+33600028411']) $$, '42501', null, 'visiteur : refusé');
select throws_ok($$ select public.secretary_set_notice('x') $$, '42501', null, 'visiteur : refusé (consigne)');
reset role;

select * from finish();
rollback;
