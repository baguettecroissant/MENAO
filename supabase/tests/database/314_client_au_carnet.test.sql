-- De l'appel au carnet, tout seul (F-509, ADR 0668). Données fictives (identifiants c314…, numéros
-- +33600031… et +33970031…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c3140000-0000-4000-8000-000000000001', 'carnet314.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c3140000-0000-4000-8000-000000000002', 'carnet314.chef@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c3140000-0000-4000-8000-000000000004', 'carnet314.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c3140000-0000-4000-8000-000000000005', 'carnet314.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode) values
  ('c3141000-0000-4000-8000-000000000001', 'c3140000-0000-4000-8000-000000000001', 'valide', 'PATRON 314', 'communes'),
  ('c3141000-0000-4000-8000-000000000004', 'c3140000-0000-4000-8000-000000000004', 'valide', 'AUTRE 314', 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c3141000-0000-4000-8000-000000000001', 'premium', 'cus_c314', 'sub_c314', 'active'),
  ('c3141000-0000-4000-8000-000000000004', 'premium', 'cus_c314b', 'sub_c314b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c3141000-0000-4000-8000-000000000001', 'c3140000-0000-4000-8000-000000000002', 'chef', 'c3140000-0000-4000-8000-000000000001');
insert into public.profiles (user_id, first_name, last_name, phone) values
  ('c3140000-0000-4000-8000-000000000001', 'Paul', 'Patron', '+33600031401'),
  ('c3140000-0000-4000-8000-000000000002', 'Chloé', 'Chef', '+33600031402'),
  ('c3140000-0000-4000-8000-000000000005', 'Camille', 'Martin', '+33600031405')
on conflict (user_id) do update set first_name = excluded.first_name, last_name = excluded.last_name, phone = excluded.phone;
insert into public.clients (id, artisan_id, kind, first_name, last_name, phone, adresse, archived_at) values
  ('c3145000-0000-4000-8000-000000000001', 'c3141000-0000-4000-8000-000000000001', 'particulier', 'Léa', 'Roux', '06 00 03 14 11', null, null),
  ('c3145000-0000-4000-8000-000000000002', 'c3141000-0000-4000-8000-000000000001', 'particulier', 'Ancien', 'Fournisseur', '0600031412', null, now()),
  ('c3145000-0000-4000-8000-000000000003', 'c3141000-0000-4000-8000-000000000001', 'particulier', 'Hélène', 'Petit', null, null, null);
insert into public.projects (id, user_id, description, trade_code, ville_code_insee, ville_nom) values
  ('c3142000-0000-4000-8000-000000000001', 'c3140000-0000-4000-8000-000000000005', 'Chauffe-eau', 'plombier', '06088', 'Nice');
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('c3143000-0000-4000-8000-000000000001', 'c3142000-0000-4000-8000-000000000001', 'c3141000-0000-4000-8000-000000000001',
    'c3140000-0000-4000-8000-000000000005', '+33600031406', 'envoyee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('c3144000-0000-4000-8000-000000000001', 'c3142000-0000-4000-8000-000000000001', 'c3143000-0000-4000-8000-000000000001',
    'c3141000-0000-4000-8000-000000000001', 'c3140000-0000-4000-8000-000000000005', 'Chauffe-eau à changer');

create function pg_temp.connecte(p_user text, p_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'c3140000-0000-4000-8000-00000000000' || p_user,
    'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', p_role))::text, true)
$$;
-- Fin d'un appel : ce que le rapport enregistre, puis la fiche du carnet née de cet appel.
create function pg_temp.appel(p_n text, p_phone text, p_name text, p_details jsonb, p_outcome text default 'message',
  p_channel text default 'telephone', p_city text default null) returns uuid language sql as $$
  select public.voice_secretary_call_report('c3141000-0000-4000-8000-000000000001', 'appel-c314-' || p_n, p_channel,
    p_caller_phone => p_phone, p_caller_phone_captured => true, p_started_at => '2027-01-04 09:00+01', p_outcome => p_outcome,
    p_summary => 'Résumé.', p_caller_name => p_name, p_city => p_city, p_details => p_details)
$$;
create function pg_temp.ne(p_n text) returns public.clients language sql as $$
  select cl from public.secretary_calls c join public.clients cl on cl.id = c.created_client_id
  where c.call_id = 'appel-c314-' || p_n
$$;

-- ---------- Le nom dit au téléphone ----------
select results_eq(
  $$ select n, i.first_name, i.last_name from unnest(array['Léa Martin', 'madame Martin', 'Monsieur Paul Le Goff', 'Léa', 'M. et Mme Durand',
       'Mr. Blanc', 'Marc', 'Madeleine Roy']) with ordinality x (n, o) left join lateral app.caller_identity(n) i on true order by o $$,
  $$ values ('Léa Martin', 'Léa', 'Martin'), ('madame Martin', null, 'Mme Martin'), ('Monsieur Paul Le Goff', 'Paul', 'Le Goff'),
            ('Léa', 'Léa', null), ('M. et Mme Durand', null, 'M. et Mme Durand'), ('Mr. Blanc', null, 'M. Blanc'),
            ('Marc', 'Marc', null), ('Madeleine Roy', 'Madeleine', 'Roy') $$,
  'prénom, nom et civilité');
select is_empty(
  $$ select * from unnest(array['Client', 'la cliente', 'Madame', 'Inconnu', 'non communiqué', 'Non précisé', '?', '', null]) n,
       lateral app.caller_identity(n) $$,
  'ce qui n''est pas un nom ne fait pas de fiche');

-- ---------- La fiche du client ----------
select lives_ok($$ select pg_temp.appel('1', '+33600031421', 'Madame Sophie Blanc',
  '{"client": true, "metier": "Plomberie · fuite", "adresse": "14 avenue de la Gare, 06800 Cagnes-sur-Mer"}', 'urgent',
  p_city => 'Cagnes-sur-Mer') $$, 'un client appelle');
select results_eq(
  $$ select kind, first_name, last_name, phone, adresse, code_postal, ville_nom, notes, artisan_id::text from pg_temp.ne('1') $$,
  $$ values ('particulier', 'Sophie', 'Blanc', '06 00 03 14 21', '14 avenue de la Gare', '06800', 'Cagnes-sur-Mer',
       'Premier appel le 04/01/2027 : Plomberie · fuite.', 'c3141000-0000-4000-8000-000000000001') $$,
  'sa fiche est au carnet, prête pour un devis');
select is((select client_id from public.secretary_calls where call_id = 'appel-c314-1'), (pg_temp.ne('1')).id, 'l''appel lui est rattaché');

select pg_temp.appel('1', '+33600031421', 'Madame Sophie Blanc', '{"client": true}', 'urgent');
select is((select count(*)::int from public.clients where phone = '06 00 03 14 21'), 1, 'le rapport reçu deux fois : une seule fiche');
select pg_temp.appel('2', '+33600031421', 'Sophie', '{"client": true}');
select results_eq(
  $$ select c.client_id = (pg_temp.ne('1')).id, c.created_client_id is null from public.secretary_calls c where c.call_id = 'appel-c314-2' $$,
  $$ values (true, true) $$, 'elle rappelle : même fiche, rattachée à ce nouvel appel');

-- ---------- Ceux qui n'y entrent pas ----------
select pg_temp.appel('10', '+33600031430', 'Jean Vendeur', '{"client": false}');
select pg_temp.appel('11', '+33600031431', 'Jean Pub', '{"client": true}', 'demarchage');
select pg_temp.appel('12', '+33600031432', 'Jean Essai', '{"client": true}', 'message', 'essai');
select pg_temp.appel('13', null, 'Jean Masqué', '{"client": true}');
select pg_temp.appel('14', '+33600031434', null, '{"client": true}');
select pg_temp.appel('15', '+33600031435', 'Jean Inconnu', '{}');
select pg_temp.appel('16', '+33600031401', 'Paul Patron', '{"client": true}');
select pg_temp.appel('17', '+33600031402', 'Chloé', '{"client": true}');
select pg_temp.appel('18', '+33600031405', 'Camille Martin', '{"client": true}');
select pg_temp.appel('19', '+33600031406', 'Camille Martin', '{"client": true}');
select pg_temp.appel('20', '+33600031412', 'Ancien Fournisseur', '{"client": true}');
select pg_temp.appel('21', '+33600031436', 'Madame Helene PETIT', '{"client": true}');
select pg_temp.appel('9', '+33600031429', 'Marc Lenoir', '{"client": true, "societe": "Syndic des Pins"}');
select is_empty(
  $$ select call_id from public.secretary_calls where artisan_id = 'c3141000-0000-4000-8000-000000000001'
     and call_id ~ '^appel-c314-(9|1[0-9]|2[01])$' and (created_client_id is not null or client_id is not null) $$,
  'ni fournisseur, démarchage, essai, numéro masqué, sans nom, sans analyse, patron, équipe, client MENAO, client rangé ou homonyme, ni société sans SIREN');

select pg_temp.appel('22', '+33600031411', 'Madame Roux', '{"client": true, "adresse": "1 rue Neuve, Nice"}');
select results_eq(
  $$ select c.client_id::text, c.created_client_id, cl.last_name, cl.adresse from public.secretary_calls c
     join public.clients cl on cl.id = c.client_id where c.call_id = 'appel-c314-22' $$,
  $$ values ('c3145000-0000-4000-8000-000000000001', null::uuid, 'Roux', null) $$,
  'déjà au carnet : l''appel est rattaché, sa fiche n''est pas modifiée');

-- Sans analyse, un rendez-vous pris pendant l'appel suffit.
insert into public.secretary_calls (artisan_id, call_id, channel, caller_phone, caller_name, outcome)
values ('c3141000-0000-4000-8000-000000000001', 'appel-c314-23', 'telephone', '+33600031437', 'Inès Faure', 'rendez_vous');
insert into public.secretary_messages (artisan_id, call_id, kind, caller_name, caller_phone, reason, appointment_at, channel)
values ('c3141000-0000-4000-8000-000000000001', 'appel-c314-23', 'rendez_vous', 'Inès Faure', '+33600031437', 'Devis', now() + interval '2 days', 'telephone');
select pg_temp.appel('23', '+33600031437', 'Inès Faure', '{}');
select is((pg_temp.ne('23')).last_name, 'Faure', 'rendez-vous pris : c''est un client');

-- ---------- Retirer du carnet ----------
create function pg_temp.retirer(p_n text) returns void language sql as $$
  select public.secretary_remove_client((select id from public.secretary_calls where call_id = 'appel-c314-' || p_n))
$$;
set local role authenticated;
select pg_temp.connecte('2');
select throws_ok($$ select app.secretary_add_client(gen_random_uuid()) $$, '42501', null, 'la création n''est pas appelable par un utilisateur');
select throws_ok($$ select pg_temp.retirer('1') $$, '42501', null, 'le chef d''équipe ne touche pas au carnet');
select pg_temp.connecte('4');
select throws_ok($$ select public.secretary_remove_client('c3146000-0000-4000-8000-000000000001') $$, '42501', null, 'ni un autre artisan');
select pg_temp.connecte('1');
select throws_ok($$ select pg_temp.retirer('22') $$, '42501', null, 'une fiche écrite par l''artisan ne se retire pas d''ici');
select lives_ok($$ select pg_temp.retirer('1') $$, 'le patron retire la fiche');
reset role;
select results_eq(
  $$ select (select count(*)::int from public.clients where phone = '06 00 03 14 21' and archived_at is not null),
            (select count(*)::int from public.secretary_calls where call_id in ('appel-c314-1', 'appel-c314-2') and client_id is not null) $$,
  $$ values (1, 0) $$, 'rangée, pas effacée, et ses appels en sont détachés');
select pg_temp.appel('24', '+33600031421', 'Sophie Blanc', '{"client": true}');
select is((select client_id from public.secretary_calls where call_id = 'appel-c314-24'), null, 'elle ne revient pas toute seule');

set local role authenticated;
select pg_temp.connecte('1');
select public.artisan_create_client_chantier((select created_client_id from public.secretary_calls where call_id = 'appel-c314-23'),
  'Devis');
select throws_ok($$ select pg_temp.retirer('23') $$, '22023', null, 'un chantier est ouvert : la fiche reste');
reset role;
set local role anon;
select throws_ok($$ select public.secretary_remove_client('c3146000-0000-4000-8000-000000000001') $$, '42501', null, 'rien sans compte');
reset role;

select * from finish();
rollback;
