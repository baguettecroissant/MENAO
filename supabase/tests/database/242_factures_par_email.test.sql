-- Lot 115 C (F-304, ADR 0497) : factures reçues par e-mail. Une adresse par entreprise, lisible
-- (slug du nom) et non devinable (suffixe), unique, insensible à la casse, lue par le patron seul
-- (ni chef, ni ouvrier, ni autre entreprise, ni équipe MENAO) ; rien tant que la réception n'est pas
-- en service ; une pièce jointe d'un message ne crée qu'une pièce, même rejouée, même après sa mise
-- à l'écart ; la pièce reçue ne compte nulle part ; le patron est prévenu une fois par message
-- (sans e-mail), et des pièces refusées (avec e-mail, trois fois par heure au plus).
-- Données fictives (e242…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2421000-0000-4000-8000-000000000002', 'fe242.equipe@example.test', false, now(), '{"role":"admin"}', '{"first_name":"Equipe"}'),
  ('e2422000-0000-4000-8000-000000000001', 'fe242.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2422000-0000-4000-8000-000000000002', 'fe242.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}'),
  ('e2422000-0000-4000-8000-000000000003', 'fe242.chef@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Chef"}'),
  ('e2422000-0000-4000-8000-000000000004', 'fe242.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Karim"}'),
  ('e2422000-0000-4000-8000-000000000005', 'fe242.attente@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Lina"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, nom_commercial, forme_juridique_code,
  adresse_ligne, adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id,
  assujetti_tva) values
  ('e2424000-0000-4000-8000-000000000001', 'e2422000-0000-4000-8000-000000000001', 'valide', '00000002700037',
   'PLATRERIE 242', 'LB Plâtrerie', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'acct_e242', true),
  ('e2424000-0000-4000-8000-000000000002', 'e2422000-0000-4000-8000-000000000002', 'valide', '00000001900000',
   'AUTRE 242', null, '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, 'acct_e242b', true);
-- Dossier pas encore validé : espace pro fermé.
insert into public.artisans (id, user_id, status, raison_sociale) values
  ('e2424000-0000-4000-8000-000000000003', 'e2422000-0000-4000-8000-000000000005', 'brouillon', 'ATTENTE 242');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2424000-0000-4000-8000-000000000001', 'e2422000-0000-4000-8000-000000000003', 'chef',
   'e2422000-0000-4000-8000-000000000001'),
  ('e2424000-0000-4000-8000-000000000001', 'e2422000-0000-4000-8000-000000000004', 'ouvrier',
   'e2422000-0000-4000-8000-000000000001');
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2424000-0000-4000-8000-000000000001', 'decennale', 'e2424000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-242', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2424000-0000-4000-8000-000000000001', 'entreprise', 'cus_e242', 'sub_e242', 'active');

-- ---------- Structure ----------
select ok((select relrowsecurity from pg_class where oid = 'public.expense_inbound_addresses'::regclass),
  'RLS activée sur expense_inbound_addresses');
select ok((select relrowsecurity from pg_class where oid = 'public.expense_email_receipts'::regclass),
  'RLS activée sur expense_email_receipts');
select is((select value from public.platform_settings where key = 'factures_email_actives'), 'false'::jsonb,
  'réception fermée par défaut');

-- ---------- Partie lisible de l'adresse (mêmes cas que @menao/core) ----------
select is(app.expense_inbound_slug('LB Plâtrerie'), 'lb-platrerie', 'slug : sans accents, minuscules, tirets');
select is(app.expense_inbound_slug('  Électricité & Fils (06)  '), 'electricite-fils-06', 'slug : signes retirés');
select is(app.expense_inbound_slug('Œuvres d''Art Rénovation'), 'oeuvres-d-art-renovation', 'slug : œ devient oe');
select is(app.expense_inbound_slug('Entreprise générale du bâtiment des Alpes-Maritimes'),
  'entreprise-generale-du-b', 'slug : 24 caractères au plus');
select is(app.expense_inbound_slug('Plomberie chauffage sud - est'), 'plomberie-chauffage-sud',
  'slug : pas de tiret au bout');
select is(app.expense_inbound_slug(null), 'factures', 'slug : nom absent');
select is(app.expense_inbound_slug('—— !!'), 'factures', 'slug : rien de lisible');
select matches(app.expense_inbound_suffix(), '^[abcdefghjkmnpqrstuvwxyz23456789]{8}$',
  'suffixe : 8 caractères sans i, l, o, 0 ni 1');
select isnt(app.expense_inbound_suffix(), app.expense_inbound_suffix(), 'suffixe : tiré au hasard');

-- ---------- Réception fermée : aucune adresse, pour personne ----------
select pg_temp.connecter('e2422000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select ok(public.artisan_expense_inbound_address() is null, 'réception fermée : pas d''adresse pour le patron');
select throws_ok('select public.artisan_rotate_expense_inbound_address()', '42501', 'acces_refuse',
  'réception fermée : pas de nouvelle adresse');
reset role;
select is((select count(*)::int from public.expense_inbound_addresses), 0, 'réception fermée : aucune adresse créée');

-- ---------- Réception en service ----------
update public.platform_settings set value = 'true' where key = 'factures_email_actives';

select pg_temp.connecter('e2422000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.adresse', public.artisan_expense_inbound_address(), true);
select matches(current_setting('test.adresse'), '^lb-platrerie\.[abcdefghjkmnpqrstuvwxyz23456789]{8}$',
  'patron : adresse lisible (nom commercial) et suffixe non devinable');
select is(public.artisan_expense_inbound_address(), current_setting('test.adresse'),
  'patron : la même adresse à chaque demande');
select results_eq('select local_part from public.expense_inbound_addresses',
  format('values (%L)', current_setting('test.adresse')), 'patron : lit son adresse, et elle seule');
select throws_ok($$ insert into public.expense_inbound_addresses (artisan_id, local_part)
  values ('e2424000-0000-4000-8000-000000000001', 'choisie.abcdefgh') $$, '42501', null,
  'patron : aucune écriture directe');
select throws_ok($$ update public.expense_inbound_addresses set local_part = 'choisie.abcdefgh' $$, '42501', null,
  'patron : aucune modification directe');
select throws_ok('select count(*) from public.expense_email_receipts', '42501', null,
  'patron : registre des pièces reçues fermé');
select throws_ok($$ select * from public.expense_inbound_target('x.abcdefgh') $$, '42501', null,
  'expense_inbound_target : fonction fermée');
select throws_ok($$ select public.add_expense_email_piece('e2424000-0000-4000-8000-000000000001', 'm', 'a',
  'e2424000-0000-4000-8000-000000000001/a-verifier/x/f.pdf', 'application/pdf') $$, '42501', null,
  'add_expense_email_piece : fonction fermée');
select throws_ok($$ select public.notify_expense_email('e2424000-0000-4000-8000-000000000001', 'm', 1, null) $$,
  '42501', null, 'notify_expense_email : fonction fermée');

-- Chef d'équipe et ouvrier : pas l'argent (ADR 0466).
select pg_temp.connecter('e2422000-0000-4000-8000-000000000003', 'artisan');
select ok(public.artisan_expense_inbound_address() is null, 'chef : pas d''adresse');
select is((select count(*)::int from public.expense_inbound_addresses), 0, 'chef : ne lit aucune adresse');
select throws_ok('select public.artisan_rotate_expense_inbound_address()', '42501', 'acces_refuse',
  'chef : ne change pas l''adresse');
select pg_temp.connecter('e2422000-0000-4000-8000-000000000004', 'artisan');
select ok(public.artisan_expense_inbound_address() is null, 'ouvrier : pas d''adresse');
select is((select count(*)::int from public.expense_inbound_addresses), 0, 'ouvrier : ne lit aucune adresse');

-- Équipe MENAO, dossier non validé.
select pg_temp.connecter('e2421000-0000-4000-8000-000000000002', 'admin');
select ok(public.artisan_expense_inbound_address() is null, 'équipe MENAO : pas d''adresse');
select is((select count(*)::int from public.expense_inbound_addresses), 0, 'équipe MENAO : ne lit aucune adresse');
select pg_temp.connecter('e2422000-0000-4000-8000-000000000005', 'artisan');
select ok(public.artisan_expense_inbound_address() is null, 'dossier non validé : pas d''adresse');

-- Autre entreprise : la sienne seulement.
select pg_temp.connecter('e2422000-0000-4000-8000-000000000002', 'artisan');
select set_config('test.adresse_autre', public.artisan_expense_inbound_address(), true);
select matches(current_setting('test.adresse_autre'), '^autre-242\.[abcdefghjkmnpqrstuvwxyz23456789]{8}$',
  'autre entreprise : sa propre adresse (raison sociale)');
select results_eq('select local_part from public.expense_inbound_addresses',
  format('values (%L)', current_setting('test.adresse_autre')), 'autre entreprise : ne lit que la sienne');
reset role;

-- ---------- Unique, en minuscules ----------
select is((select count(*)::int from public.expense_inbound_addresses), 2, 'deux entreprises, deux adresses');
select throws_ok(format($$ insert into public.expense_inbound_addresses (artisan_id, local_part)
  values ('e2424000-0000-4000-8000-000000000003', %L) $$, current_setting('test.adresse')),
  '23505', null, 'une adresse ne sert qu''une entreprise');
select throws_ok($$ insert into public.expense_inbound_addresses (artisan_id, local_part)
  values ('e2424000-0000-4000-8000-000000000003', 'LB-Platrerie.abcdefgh') $$,
  '23514', null, 'adresse gardée en minuscules');
select throws_ok($$ insert into public.expense_inbound_addresses (artisan_id, local_part)
  values ('e2424000-0000-4000-8000-000000000003', 'lb-platrerie.7k2f') $$,
  '23514', null, 'suffixe trop court refusé');

-- ---------- Edge Function : à qui va ce destinataire ? ----------
set local role service_role;
select results_eq(format('select artisan_id, owner_id from public.expense_inbound_target(%L)',
    current_setting('test.adresse')),
  $$ values ('e2424000-0000-4000-8000-000000000001'::uuid, 'e2422000-0000-4000-8000-000000000001'::uuid) $$,
  'destinataire connu : l''entreprise et son patron');
select results_eq(format('select artisan_id from public.expense_inbound_target(%L)',
    '  ' || upper(current_setting('test.adresse')) || ' '),
  $$ values ('e2424000-0000-4000-8000-000000000001'::uuid) $$, 'destinataire : insensible à la casse');
select is_empty($$ select * from public.expense_inbound_target('lb-platrerie.zzzzzzzz') $$,
  'destinataire inconnu : rien');
select is_empty($$ select * from public.expense_inbound_target(null) $$, 'destinataire absent : rien');

-- ---------- Une pièce jointe d'un message = une pièce, une seule fois ----------
select set_config('test.piece', public.add_expense_email_piece(
  'e2424000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
  'e2424000-0000-4000-8000-000000000001/a-verifier/m1/facture.pdf', 'application/pdf')::text, true);
select ok(current_setting('test.piece') <> '', 'pièce reçue par e-mail créée');
select ok(public.add_expense_email_piece(
  'e2424000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
  'e2424000-0000-4000-8000-000000000001/a-verifier/m1bis/facture.pdf', 'application/pdf') is null,
  'même message, même pièce jointe : rien de plus (événement rejoué)');
select set_config('test.piece2', public.add_expense_email_piece(
  'e2424000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002',
  'e2424000-0000-4000-8000-000000000001/a-verifier/m2/photo.jpg', 'image/jpeg')::text, true);
select ok(current_setting('test.piece2') <> '', 'même message, autre pièce jointe : autre pièce');
select ok(public.add_expense_email_piece(
  'e2424000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
  'e2424000-0000-4000-8000-000000000002/a-verifier/m1/facture.pdf', 'application/pdf') is not null,
  'même message adressé à une autre entreprise : sa propre pièce');
select throws_ok($$ select public.add_expense_email_piece(
  'e2424000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001',
  'e2424000-0000-4000-8000-000000000002/a-verifier/m3/facture.pdf', 'application/pdf') $$,
  '22023', 'piece_invalide', 'pièce rangée hors du dossier de l''entreprise : refusée');
select throws_ok($$ select public.add_expense_email_piece(
  'e2424000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001',
  'e2424000-0000-4000-8000-000000000001/a-verifier/m3/macro.docm', 'application/msword') $$,
  '22023', 'piece_invalide', 'ni PDF ni image : refusée');
select throws_ok($$ select public.add_expense_email_piece(
  'e2424000-0000-4000-8000-000000000001', '', 'bbbbbbbb-0000-4000-8000-000000000001',
  'e2424000-0000-4000-8000-000000000001/a-verifier/m3/facture.pdf', 'application/pdf') $$,
  '22023', 'piece_invalide', 'sans identifiant de message : refusée');
select throws_ok($$ select public.add_expense_email_piece(
  'e2424000-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001',
  'e2424000-0000-4000-8000-000000000003/a-verifier/m3/facture.pdf', 'application/pdf') $$,
  '42501', 'acces_refuse', 'entreprise dont l''espace pro est fermé : refusée');
reset role;

select is((select count(*)::int from public.expense_pieces
  where artisan_id = 'e2424000-0000-4000-8000-000000000001'), 2, 'deux pièces en attente, pas trois');
select results_eq(
  $$ select source::text, is_read, sent_by is null, sender_first_name is null, note is null, supplier_name is null,
       document_mime
     from public.expense_pieces where id = current_setting('test.piece')::uuid $$,
  $$ values ('email', false, true, true, true, true, 'application/pdf') $$,
  'pièce « e-mail » : non lue à l''arrivée, sans expéditeur ni mot');
select is((select count(*)::int from public.expense_email_receipts
  where artisan_id = 'e2424000-0000-4000-8000-000000000001'), 2, 'registre : une ligne par pièce jointe reçue');

-- ---------- Lecture posée ensuite ----------
set local role service_role;
select ok(public.set_expense_email_piece_reading(current_setting('test.piece')::uuid,
  $j${"is_read":true,"supplier_name":"Point P","reference":"FA-88213","kind":"facture","category":"materiaux",
      "issued_on":"2027-01-12","due_on":"2027-02-12","paid":false,"total_ht_cents":107050,"total_tva_cents":21410,
      "chantier_hint":{"clientName":"Exemple"},
      "lines":[{"designation":"Plaques BA13","reference":null,"quantity_milli":40000,"unit":"u",
                "unit_price_ht_cents":650,"total_ht_cents":26000}]}$j$::jsonb), 'lecture posée sur la pièce');
select ok(not public.set_expense_email_piece_reading(current_setting('test.piece')::uuid,
  '{"is_read":true,"supplier_name":"Autre"}'::jsonb), 'pièce déjà lue : la lecture n''est pas refaite');
select ok(not public.set_expense_email_piece_reading(gen_random_uuid(), '{"is_read":true}'::jsonb),
  'pièce disparue : rien');
reset role;
select results_eq(
  $$ select is_read, supplier_name, reference, kind::text, issued_on, total_ht_cents, total_tva_cents,
       jsonb_array_length(lines), chantier_hint ->> 'clientName'
     from public.expense_pieces where id = current_setting('test.piece')::uuid $$,
  $$ values (true, 'Point P', 'FA-88213', 'facture', '2027-01-12'::date, 107050::bigint, 21410::bigint, 1, 'Exemple') $$,
  'pièce lue : fournisseur, numéro, date, montants, lignes, indice du chantier');

-- ---------- Notification : une par message, au patron seul, sans e-mail ----------
set local role service_role;
select ok(public.notify_expense_email('e2424000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000001', 2, array['Point P', ' Rexel ', 'Point P', '']),
  'patron prévenu du message reçu');
select ok(not public.notify_expense_email('e2424000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000001', 2, array['Point P']), 'même message : pas de seconde notification');
select ok(not public.notify_expense_email('e2424000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000009', 0, null), 'aucune pièce gardée : pas de notification');
reset role;
select results_eq(
  $$ select user_id, (data ->> 'nombre')::int, data -> 'fournisseurs', data ->> 'email_id'
     from public.notifications where type = 'factures_email_recues' $$,
  $$ values ('e2422000-0000-4000-8000-000000000001'::uuid, 2, '["Point P", "Rexel"]'::jsonb,
       'aaaaaaaa-0000-4000-8000-000000000001') $$,
  'une notification, au patron : nombre de pièces et fournisseurs lus, sans doublon');
select ok(not app.email_wanted('e2422000-0000-4000-8000-000000000001', 'factures_email_recues'),
  'factures reçues : jamais d''e-mail');
select ok(not app.email_wanted('e2422000-0000-4000-8000-000000000001', 'ticket_envoye'),
  'ticket envoyé : toujours sans e-mail');
select ok(app.email_wanted('e2422000-0000-4000-8000-000000000001', 'factures_email_refusees'),
  'pièces refusées : l''explication part par e-mail, au patron');

-- ---------- Pièces refusées : au patron, une fois par message, trois par heure ----------
set local role service_role;
select ok(public.notify_expense_email_refusal('e2424000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000001',
  '{"trop_nombreuses":3,"trop_lourdes":1,"type_refuse":0,"expediteur":"x@example.test"}'::jsonb),
  'patron prévenu des pièces refusées');
select ok(not public.notify_expense_email_refusal('e2424000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000001', '{"trop_nombreuses":3}'::jsonb),
  'même message : pas de seconde explication');
select ok(not public.notify_expense_email_refusal('e2424000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000002', '{"type_refuse":0}'::jsonb), 'rien de refusé : pas d''explication');
select ok(public.notify_expense_email_refusal('e2424000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000002', '{"trop_de_messages":true}'::jsonb), 'deuxième explication de l''heure');
select ok(public.notify_expense_email_refusal('e2424000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000003', '{"boite_pleine":2}'::jsonb), 'troisième explication de l''heure');
select ok(not public.notify_expense_email_refusal('e2424000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000004', '{"type_refuse":1}'::jsonb),
  'quatrième de l''heure : retenue (pas de relais de courrier indésirable)');
reset role;
select is((select count(*)::int from public.notifications where type = 'factures_email_refusees'
  and user_id = 'e2422000-0000-4000-8000-000000000001'), 3, 'trois explications, au patron');
select is((select count(*)::int from public.notifications
  where type in ('factures_email_recues', 'factures_email_refusees')
    and user_id <> 'e2422000-0000-4000-8000-000000000001'), 0, 'personne d''autre n''est prévenu');
select is((select data from public.notifications where type = 'factures_email_refusees'
  and data ->> 'email_id' = 'aaaaaaaa-0000-4000-8000-000000000001'),
  '{"email_id":"aaaaaaaa-0000-4000-8000-000000000001","trop_nombreuses":3,"trop_lourdes":1}'::jsonb,
  'explication : seulement les compteurs attendus, rien du message');

-- ---------- En attente : hors des comptes ; le patron seul la voit ----------
select pg_temp.connecter('e2422000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.expense_pieces), 2, 'patron : ses deux pièces reçues par e-mail');
select is((select count(*)::int from public.expenses), 0, 'en attente : aucune dépense enregistrée');
select is((public.my_money_overview(now()) -> 'mois' ->> 'depenses_cents')::bigint, 0::bigint,
  'en attente : hors des dépenses du mois');
select pg_temp.connecter('e2422000-0000-4000-8000-000000000003', 'artisan');
select is((select count(*)::int from public.expense_pieces), 0, 'chef : aucune pièce reçue par e-mail');
select is((select count(*)::int from public.notifications
  where type in ('factures_email_recues', 'factures_email_refusees')), 0, 'chef : pas les notifications du patron');
select pg_temp.connecter('e2422000-0000-4000-8000-000000000004', 'artisan');
select is((select count(*)::int from public.expense_pieces), 0, 'ouvrier : aucune pièce reçue par e-mail');

-- Écartée par le patron, puis événement rejoué : la pièce ne revient pas.
select pg_temp.connecter('e2422000-0000-4000-8000-000000000001', 'artisan');
select is(public.artisan_dismiss_expense_piece(current_setting('test.piece2')::uuid),
  'e2424000-0000-4000-8000-000000000001/a-verifier/m2/photo.jpg', 'patron : écarte une pièce reçue par e-mail');
reset role;
set local role service_role;
select ok(public.add_expense_email_piece(
  'e2424000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002',
  'e2424000-0000-4000-8000-000000000001/a-verifier/m2ter/photo.jpg', 'image/jpeg') is null,
  'pièce écartée puis événement rejoué : pas recréée');
reset role;
select is((select count(*)::int from public.expense_pieces
  where artisan_id = 'e2424000-0000-4000-8000-000000000001'), 1, 'une seule pièce reste en attente');

-- Validée par le patron : devient une dépense ordinaire, lue par l'IA.
select pg_temp.connecter('e2422000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format('select public.artisan_validate_expense_piece(%L, null, null, null)',
  current_setting('test.piece')), 'patron : valide la pièce reçue par e-mail');
select results_eq(
  $$ select supplier_name, reference, total_ht_cents, origin::text, document_path from public.expenses $$,
  $$ values ('Point P', 'FA-88213', 107050::bigint, 'lecture_ia',
       'e2424000-0000-4000-8000-000000000001/a-verifier/m1/facture.pdf') $$,
  'validée : dépense enregistrée avec sa pièce');
reset role;

-- ---------- Boîte pleine (300 pièces en attente) : refusée, rien n'est inscrit au registre ----------
insert into public.expense_pieces (artisan_id, source, document_path, document_mime)
select 'e2424000-0000-4000-8000-000000000001', 'depot_groupe',
  'e2424000-0000-4000-8000-000000000001/a-verifier/plein/' || n || '.pdf', 'application/pdf'
from generate_series(1, 300) as n;
set local role service_role;
select throws_ok($$ select public.add_expense_email_piece(
  'e2424000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000005', 'bbbbbbbb-0000-4000-8000-000000000001',
  'e2424000-0000-4000-8000-000000000001/a-verifier/m5/facture.pdf', 'application/pdf') $$,
  '54000', 'boite_pleine', 'boîte pleine : pièce refusée');
reset role;
select is((select count(*)::int from public.expense_email_receipts
  where email_id = 'aaaaaaaa-0000-4000-8000-000000000005'), 0, 'boîte pleine : rien au registre, la pièce pourra revenir');

-- ---------- Nouvelle adresse (l'ancienne a été divulguée) ----------
select pg_temp.connecter('e2422000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.adresse_neuve', public.artisan_rotate_expense_inbound_address(), true);
select matches(current_setting('test.adresse_neuve'), '^lb-platrerie\.[abcdefghjkmnpqrstuvwxyz23456789]{8}$',
  'patron : nouvelle adresse de la même forme');
select isnt(current_setting('test.adresse_neuve'), current_setting('test.adresse'), 'nouvelle adresse : autre suffixe');
select is(public.artisan_expense_inbound_address(), current_setting('test.adresse_neuve'),
  'patron : la nouvelle adresse est la sienne');
reset role;
set local role service_role;
select is_empty(format('select * from public.expense_inbound_target(%L)', current_setting('test.adresse')),
  'ancienne adresse : ne reçoit plus rien');
select isnt_empty(format('select * from public.expense_inbound_target(%L)', current_setting('test.adresse_neuve')),
  'nouvelle adresse : reçoit');
reset role;

-- ---------- Réception refermée : plus rien n'entre ----------
update public.platform_settings set value = 'false' where key = 'factures_email_actives';
set local role service_role;
select is_empty(format('select * from public.expense_inbound_target(%L)', current_setting('test.adresse_neuve')),
  'réception refermée : destinataire ignoré');
reset role;

select * from finish();
rollback;
