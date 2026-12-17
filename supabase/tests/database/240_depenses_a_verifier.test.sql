-- Lot 115 C (F-302, ADR 0495) : dépenses « À vérifier ». Une pièce en attente ne compte nulle part
-- (ni `expenses`, ni marge du mois, ni rentabilité du chantier) avant la validation du patron ;
-- ticket d'un ouvrier attribué ou d'un chef accepté, d'un ouvrier non attribué refusé ; l'ouvrier et
-- le chef ne lisent aucune dépense ni aucune pièce ; le patron seul valide et écarte ; une autre
-- entreprise ne voit rien ; le patron est prévenu d'un ticket (lui seul, sans e-mail).
-- Données fictives (e240…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2401000-0000-4000-8000-000000000001', 'av240.particulier@example.test', false, now(), '{"role":"particulier"}', '{"first_name":"Lucie"}'),
  ('e2401000-0000-4000-8000-000000000002', 'av240.equipe@example.test', false, now(), '{"role":"admin"}', '{"first_name":"Equipe"}'),
  ('e2402000-0000-4000-8000-000000000001', 'av240.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2402000-0000-4000-8000-000000000002', 'av240.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}'),
  ('e2402000-0000-4000-8000-000000000003', 'av240.chef@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Chef"}'),
  ('e2402000-0000-4000-8000-000000000004', 'av240.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Karim"}'),
  ('e2402000-0000-4000-8000-000000000005', 'av240.ouvrier2@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Nadia"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, nom_commercial, forme_juridique_code,
  adresse_ligne, adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id,
  assujetti_tva) values
  ('e2404000-0000-4000-8000-000000000001', 'e2402000-0000-4000-8000-000000000001', 'valide', '00000002700037',
   'PLATRERIE 240', 'LB Exemple', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'acct_e240', true),
  ('e2404000-0000-4000-8000-000000000002', 'e2402000-0000-4000-8000-000000000002', 'valide', '00000001900000',
   'AUTRE 240', null, '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, 'acct_e240b', true);
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2404000-0000-4000-8000-000000000001', 'e2402000-0000-4000-8000-000000000003', 'chef',
   'e2402000-0000-4000-8000-000000000001'),
  ('e2404000-0000-4000-8000-000000000001', 'e2402000-0000-4000-8000-000000000004', 'ouvrier',
   'e2402000-0000-4000-8000-000000000001'),
  ('e2404000-0000-4000-8000-000000000001', 'e2402000-0000-4000-8000-000000000005', 'ouvrier',
   'e2402000-0000-4000-8000-000000000001');
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2404000-0000-4000-8000-000000000001', 'decennale', 'e2404000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-240', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2404000-0000-4000-8000-000000000001', 'entreprise', 'cus_e240', 'sub_e240', 'active');

-- ---------- Structure : RLS, fonctions fermées ----------
select ok((select relrowsecurity from pg_class where oid = 'public.expense_pieces'::regclass),
  'RLS activée sur expense_pieces');
select is((select array_agg(e.enumlabel::text order by e.enumsortorder) from pg_enum e
  where e.enumtypid = 'public.expense_piece_source'::regtype),
  array['depot_groupe', 'ticket', 'email', 'facture_electronique'], 'sources : dépôt groupé, ticket, e-mail, facture électronique');

-- ---------- Chantier de l'entreprise, devis de 3 000 € HT signé, Karim attribué ----------
select pg_temp.connecter('e2402000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple","email":"helene240@example.test"}')::text, true);
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Rénovation du séjour')::text, true);
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"materiel","designation":"Plaques de plâtre","quantityMilli":10000,"unit":"u","unitPriceHtCents":10000,"vatRateBp":1000},
  {"type":"main_oeuvre","designation":"Pose","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":200000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.devis'), current_date + 10),
  'devis envoyé');
select lives_ok(format('select public.set_chantier_team(%L, array[%L]::uuid[])', current_setting('test.chantier'),
  'e2402000-0000-4000-8000-000000000004'), 'patron : Karim attribué au chantier');
reset role;
select public.transition_chantier(current_setting('test.chantier')::uuid, 'devis_signe', '{}');
update public.quotes set status = 'signe', signed_at = now() - interval '1 day', signed_pdf_path = 'e2404000/signe.pdf'
where id = current_setting('test.devis')::uuid;

-- Chantier de l'autre entreprise.
select pg_temp.connecter('e2402000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select set_config('test.client_autre', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Autre","last_name":"Exemple","email":"autre240@example.test"}')::text, true);
select set_config('test.chantier_autre', public.artisan_create_client_chantier(
  current_setting('test.client_autre')::uuid, 'Chantier de l''autre entreprise')::text, true);
reset role;

-- ---------- Qui peut envoyer un ticket ? ----------
select is(public.expense_ticket_artisan('e2402000-0000-4000-8000-000000000004', current_setting('test.chantier')::uuid),
  'e2404000-0000-4000-8000-000000000001'::uuid, 'ouvrier attribué : ticket accepté');
select is(public.expense_ticket_artisan('e2402000-0000-4000-8000-000000000003', current_setting('test.chantier')::uuid),
  'e2404000-0000-4000-8000-000000000001'::uuid, 'chef d''équipe : ticket accepté');
select is(public.expense_ticket_artisan('e2402000-0000-4000-8000-000000000005', current_setting('test.chantier')::uuid),
  null, 'ouvrier non attribué : refusé');
select is(public.expense_ticket_artisan('e2402000-0000-4000-8000-000000000004', current_setting('test.chantier_autre')::uuid),
  null, 'chantier d''une autre entreprise : refusé');
select is(public.expense_ticket_artisan('e2401000-0000-4000-8000-000000000001', current_setting('test.chantier')::uuid),
  null, 'particulier : refusé');
select is(public.expense_ticket_artisan('e2402000-0000-4000-8000-000000000002', current_setting('test.chantier')::uuid),
  null, 'patron d''une autre entreprise : refusé');

-- ---------- Dépôt des pièces (Edge Function, clé de service) ----------
set local role service_role;
select set_config('test.ticket', public.add_expense_piece(
  'e2404000-0000-4000-8000-000000000001', 'ticket', 'e2402000-0000-4000-8000-000000000004',
  current_setting('test.chantier')::uuid, '  Bandes et enduit, il en manquait ',
  'e2404000-0000-4000-8000-000000000001/a-verifier/t1/ticket.jpg', 'image/jpeg',
  $j${"is_read":true,"title":"Bandes, enduit et visserie","supplier_name":"Leroy Merlin","kind":"ticket",
      "category":"materiaux","issued_on":"2027-01-15","paid":true,"total_ht_cents":7850,"total_tva_cents":1570,
      "lines":[{"designation":"Enduit 5 kg","reference":null,"quantity_milli":2000,"unit":"u",
                "unit_price_ht_cents":1200,"total_ht_cents":2400}]}$j$::jsonb)::text, true);
select throws_ok(format($$ select public.add_expense_piece(
  'e2404000-0000-4000-8000-000000000001', 'ticket', 'e2402000-0000-4000-8000-000000000005', %L,
  null, 'e2404000-0000-4000-8000-000000000001/a-verifier/t2/ticket.jpg', 'image/jpeg', null) $$,
  current_setting('test.chantier')), '42501', 'acces_refuse', 'ticket d''un ouvrier non attribué : refusé');
select throws_ok(format($$ select public.add_expense_piece(
  'e2404000-0000-4000-8000-000000000002', 'ticket', 'e2402000-0000-4000-8000-000000000004', %L,
  null, 'e2404000-0000-4000-8000-000000000002/a-verifier/t3/ticket.jpg', 'image/jpeg', null) $$,
  current_setting('test.chantier_autre')), '42501', 'acces_refuse', 'ticket sur le chantier d''une autre entreprise : refusé');
select throws_ok(format($$ select public.add_expense_piece(
  'e2404000-0000-4000-8000-000000000002', 'ticket', 'e2402000-0000-4000-8000-000000000004', %L,
  null, 'e2404000-0000-4000-8000-000000000002/a-verifier/t3/ticket.jpg', 'image/jpeg', null) $$,
  current_setting('test.chantier')), '42501', 'acces_refuse', 'ticket rangé chez une autre entreprise : refusé');
select throws_ok($$ select public.add_expense_piece(
  'e2404000-0000-4000-8000-000000000001', 'ticket', 'e2402000-0000-4000-8000-000000000004', null,
  null, 'e2404000-0000-4000-8000-000000000001/a-verifier/t4/ticket.jpg', 'image/jpeg', null) $$,
  '42501', 'acces_refuse', 'ticket sans chantier : refusé');
-- Chef d'équipe : ticket non lu (limite horaire atteinte, par exemple).
select set_config('test.ticket_chef', public.add_expense_piece(
  'e2404000-0000-4000-8000-000000000001', 'ticket', 'e2402000-0000-4000-8000-000000000003',
  current_setting('test.chantier')::uuid, null,
  'e2404000-0000-4000-8000-000000000001/a-verifier/t5/ticket.jpg', 'image/jpeg', null)::text, true);
-- Dépôt groupé : le patron seulement.
select set_config('test.depot', public.add_expense_piece(
  'e2404000-0000-4000-8000-000000000001', 'depot_groupe', 'e2402000-0000-4000-8000-000000000001', null, null,
  'e2404000-0000-4000-8000-000000000001/a-verifier/d1/facture.pdf', 'application/pdf',
  $j${"is_read":true,"supplier_name":"Point P","reference":"FA-88213","kind":"facture","issued_on":"2027-01-12",
      "due_on":"2027-02-12","total_ht_cents":107050,"total_tva_cents":21410,
      "chantier_hint":{"clientName":"Exemple"},"lines":[]}$j$::jsonb)::text, true);
select throws_ok($$ select public.add_expense_piece(
  'e2404000-0000-4000-8000-000000000001', 'depot_groupe', 'e2402000-0000-4000-8000-000000000003', null, null,
  'e2404000-0000-4000-8000-000000000001/a-verifier/d2/facture.pdf', 'application/pdf', null) $$,
  '42501', 'acces_refuse', 'dépôt groupé par le chef d''équipe : refusé');
select throws_ok($$ select public.add_expense_piece(
  'e2404000-0000-4000-8000-000000000001', 'depot_groupe', 'e2402000-0000-4000-8000-000000000001', null, null,
  'e2404000-0000-4000-8000-000000000002/a-verifier/d3/facture.pdf', 'application/pdf', null) $$,
  '22023', 'piece_invalide', 'pièce rangée hors du dossier de l''entreprise : refusée');
select throws_ok($$ select public.add_expense_piece(
  'e2404000-0000-4000-8000-000000000001', 'email', 'e2402000-0000-4000-8000-000000000001', null, null,
  'e2404000-0000-4000-8000-000000000001/a-verifier/d4/facture.pdf', 'application/pdf', null) $$,
  '22023', 'source_invalide', 'source « e-mail » : prévue, pas encore ouverte');
reset role;

select is((select count(*)::int from public.expense_pieces), 3, 'trois pièces en attente');
select results_eq(
  $$ select source::text, sender_first_name, note, chantier_id is not null, is_read, total_ht_cents, jsonb_array_length(lines)
     from public.expense_pieces where id = current_setting('test.ticket')::uuid $$,
  $$ values ('ticket', 'Karim', 'Bandes et enduit, il en manquait', true, true, 7850::bigint, 1) $$,
  'ticket : prénom de l''ouvrier, mot pour le patron, chantier indiqué, lecture');
select results_eq(
  $$ select is_read, title, total_ht_cents from public.expense_pieces where id = current_setting('test.ticket_chef')::uuid $$,
  $$ values (false, null::text, null::bigint) $$, 'ticket non lu : arrive vide');

-- ---------- Notification : le patron seul, sans e-mail ----------
select is((select count(*)::int from public.notifications
  where user_id = 'e2402000-0000-4000-8000-000000000001' and type = 'ticket_envoye'), 2,
  'patron prévenu de chaque ticket');
select is((select count(*)::int from public.notifications where type = 'ticket_envoye'), 2,
  'ticket envoyé : personne d''autre n''est prévenu (ni chef, ni ouvrier)');
select results_eq(
  $$ select data ->> 'prenom', data ->> 'fournisseur', (data ->> 'montant')::int, data ->> 'titre',
       data ->> 'chantier_id' = current_setting('test.chantier')
     from public.notifications
     where type = 'ticket_envoye' and data ->> 'piece_id' = current_setting('test.ticket') $$,
  $$ values ('Karim', 'Leroy Merlin', 9420, 'Rénovation du séjour', true) $$,
  'notification du ticket : prénom, fournisseur, montant TTC, chantier');
select ok(not (select data ? 'montant' from public.notifications
  where type = 'ticket_envoye' and data ->> 'piece_id' = current_setting('test.ticket_chef')),
  'ticket non lu : notification sans montant');
select ok(not app.email_wanted('e2402000-0000-4000-8000-000000000001', 'ticket_envoye'),
  'ticket envoyé : jamais d''e-mail');
select ok(app.email_wanted('e2402000-0000-4000-8000-000000000001', 'acompte_paye'),
  'les autres notifications gardent leur e-mail');

-- ---------- Pièces rangées : l'espace privé du patron ----------
insert into storage.objects (bucket_id, name) values
  ('expense-documents', 'e2404000-0000-4000-8000-000000000001/a-verifier/t1/ticket.jpg');

-- ---------- En attente : hors des comptes ----------
select pg_temp.connecter('e2402000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.expense_pieces), 3, 'patron : ses trois pièces en attente');
select is((select count(*)::int from public.expenses), 0, 'en attente : aucune dépense enregistrée');
select is((select count(*)::int from public.expense_lines), 0, 'en attente : aucune ligne de dépense');
select results_eq(
  $$ select expenses_ht_cents, expense_count from public.artisan_chantier_profits() $$,
  $$ values (0::bigint, 0) $$, 'en attente : hors de la rentabilité du chantier');
select is((public.my_money_overview(now()) -> 'mois' ->> 'depenses_cents')::bigint, 0::bigint,
  'en attente : hors des dépenses du mois');
select is((select count(*)::int from storage.objects where bucket_id = 'expense-documents'), 1,
  'patron : lit la pièce rangée');
select throws_ok($$ insert into public.expense_pieces (artisan_id, source, document_path, document_mime)
  values ('e2404000-0000-4000-8000-000000000001', 'depot_groupe', 'x', 'image/jpeg') $$,
  '42501', null, 'patron : aucune écriture directe');
select throws_ok($$ update public.expense_pieces set total_ht_cents = 1 $$, '42501', null,
  'patron : aucune modification directe');
select throws_ok(format($$ select public.add_expense_piece(
  'e2404000-0000-4000-8000-000000000001', 'depot_groupe', 'e2402000-0000-4000-8000-000000000001', null, null,
  'e2404000-0000-4000-8000-000000000001/a-verifier/d9/f.pdf', 'application/pdf', null) $$),
  '42501', null, 'dépôt direct sans l''Edge Function : fonction fermée');
select throws_ok($$ select public.expense_ticket_artisan('e2402000-0000-4000-8000-000000000004', gen_random_uuid()) $$,
  '42501', null, 'expense_ticket_artisan : fonction fermée');

-- ---------- Ouvrier : ni dépense, ni pièce, ni montant ----------
select pg_temp.connecter('e2402000-0000-4000-8000-000000000004', 'artisan');
select is((select count(*)::int from public.expense_pieces), 0, 'ouvrier : aucune pièce en attente, même la sienne');
select is((select count(*)::int from public.expenses), 0, 'ouvrier : aucune dépense');
select is((select count(*)::int from public.expense_lines), 0, 'ouvrier : aucune ligne de dépense');
select is((select count(*)::int from storage.objects where bucket_id = 'expense-documents'), 0,
  'ouvrier : ne relit aucune pièce rangée');
select is((select count(*)::int from public.notifications where type = 'ticket_envoye'), 0,
  'ouvrier : pas la notification du patron (montant lu)');
select throws_ok(format('select public.artisan_validate_expense_piece(%L, null, null, null)', current_setting('test.ticket')),
  '42501', 'acces_refuse', 'ouvrier : ne valide pas');
select throws_ok(format('select public.artisan_dismiss_expense_piece(%L)', current_setting('test.ticket')),
  '42501', 'acces_refuse', 'ouvrier : n''écarte pas');

-- ---------- Chef d'équipe : pas l'argent (ADR 0466) ----------
select pg_temp.connecter('e2402000-0000-4000-8000-000000000003', 'artisan');
select is((select count(*)::int from public.expense_pieces), 0, 'chef : aucune pièce en attente');
select is((select count(*)::int from public.expenses), 0, 'chef : aucune dépense');
select is((select count(*)::int from storage.objects where bucket_id = 'expense-documents'), 0,
  'chef : ne relit aucune pièce rangée');
select is((select count(*)::int from public.notifications where type = 'ticket_envoye'), 0,
  'chef : pas la notification du patron');
select throws_ok(format('select public.artisan_validate_expense_piece(%L, null, null, null)', current_setting('test.ticket')),
  '42501', 'acces_refuse', 'chef : ne valide pas');
select throws_ok(format('select public.artisan_dismiss_expense_piece(%L)', current_setting('test.ticket')),
  '42501', 'acces_refuse', 'chef : n''écarte pas');

-- ---------- Autre entreprise, particulier, équipe MENAO : rien ----------
select pg_temp.connecter('e2402000-0000-4000-8000-000000000002', 'artisan');
select is((select count(*)::int from public.expense_pieces), 0, 'autre entreprise : aucune pièce');
select throws_ok(format('select public.artisan_validate_expense_piece(%L, null, null, null)', current_setting('test.ticket')),
  'P0002', 'piece_inconnue', 'autre entreprise : ne valide pas');
select throws_ok(format('select public.artisan_dismiss_expense_piece(%L)', current_setting('test.ticket')),
  'P0002', 'piece_inconnue', 'autre entreprise : n''écarte pas');
select pg_temp.connecter('e2401000-0000-4000-8000-000000000001', 'particulier');
select is((select count(*)::int from public.expense_pieces), 0, 'particulier : aucune pièce');
select pg_temp.connecter('e2401000-0000-4000-8000-000000000002', 'admin');
select is((select count(*)::int from public.expense_pieces), 0, 'équipe MENAO : aucune pièce');
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok('select count(*) from public.expense_pieces', '42501', null, 'visiteur : table fermée');
select throws_ok('select public.artisan_dismiss_expense_piece(gen_random_uuid())', '42501', null,
  'visiteur : fonction fermée');
reset role;

-- ---------- Validation par le patron ----------
select pg_temp.connecter('e2402000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok(format('select public.artisan_validate_expense_piece(%L, null, null, null)', current_setting('test.ticket_chef')),
  '22023', 'piece_incomplete', 'pièce non lue : pas de validation d''un coup');
select throws_ok(format('select public.artisan_validate_expense_piece(%L, %L, null, null)', current_setting('test.ticket'),
  current_setting('test.chantier_autre')), '22023', 'chantier_inconnu', 'validation : chantier d''une autre entreprise refusé');
select is((select count(*)::int from public.expense_pieces), 3, 'refus : la pièce reste en attente');
-- « Valider » : le ticket de Karim, sur le chantier confirmé.
select set_config('test.depense', public.artisan_validate_expense_piece(
  current_setting('test.ticket')::uuid, current_setting('test.chantier')::uuid, null, null)::text, true);
select results_eq(
  $$ select title, supplier_name, kind::text, origin::text, issued_on, paid_on, total_ht_cents, total_ttc_cents,
       chantier_id = current_setting('test.chantier')::uuid, notes, document_path, document_mime
     from public.expenses where id = current_setting('test.depense')::uuid $$,
  $$ values ('Bandes, enduit et visserie', 'Leroy Merlin', 'ticket', 'lecture_ia', '2027-01-15'::date,
       '2027-01-15'::date, 7850::bigint, 9420::bigint, true, 'Bandes et enduit, il en manquait',
       'e2404000-0000-4000-8000-000000000001/a-verifier/t1/ticket.jpg', 'image/jpeg') $$,
  'validation : la pièce devient une dépense, avec sa pièce jointe');
select is((select count(*)::int from public.expense_lines where expense_id = current_setting('test.depense')::uuid), 1,
  'validation : lignes lues reprises');
select is((select count(*)::int from public.expense_pieces), 2, 'validation : la pièce quitte la boîte');
select results_eq(
  $$ select expenses_ht_cents, expense_count from public.artisan_chantier_profits() $$,
  $$ values (7850::bigint, 1) $$, 'validée : compte dans la rentabilité du chantier');
select throws_ok(format('select public.artisan_validate_expense_piece(%L, null, null, null)', current_setting('test.ticket')),
  'P0002', 'piece_inconnue', 'une pièce n''est validée qu''une fois');
-- Ouverte et corrigée dans le formulaire : le ticket du chef, complété, « À classer ».
select set_config('test.depense2', public.artisan_validate_expense_piece(
  current_setting('test.ticket_chef')::uuid, null,
  format('{"title":"Carburant","kind":"ticket","issued_on":"%s","total_ht_cents":5000,"total_tva_cents":1000,"origin":"lecture_ia"}',
    current_date)::jsonb, '[]'::jsonb)::text, true);
select results_eq(
  $$ select title, origin::text, chantier_id, total_ttc_cents, document_mime
     from public.expenses where id = current_setting('test.depense2')::uuid $$,
  $$ values ('Carburant', 'manuelle', null::uuid, 6000::bigint, 'image/jpeg') $$,
  'pièce corrigée : valeurs du formulaire, origine d''après la lecture (pas d''après le formulaire)');
select is((public.my_money_overview(now()) -> 'mois' ->> 'depenses_cents')::bigint, 6000::bigint,
  'validée : compte dans les dépenses du mois');

-- ---------- Mise à l'écart par le patron ----------
select is(public.artisan_dismiss_expense_piece(current_setting('test.depot')::uuid),
  'e2404000-0000-4000-8000-000000000001/a-verifier/d1/facture.pdf', 'écartée : chemin de la pièce à retirer');
select is((select count(*)::int from public.expense_pieces), 0, 'écartée : la boîte est vide');
select is((select count(*)::int from public.expenses), 2, 'écartée : aucune dépense de plus');
select throws_ok(format('select public.artisan_dismiss_expense_piece(%L)', current_setting('test.depot')),
  'P0002', 'piece_inconnue', 'pièce déjà écartée : inconnue');
reset role;

-- ---------- Chantier annulé : plus de ticket ----------
select public.transition_chantier(current_setting('test.chantier')::uuid, 'annulation');
select is(public.expense_ticket_artisan('e2402000-0000-4000-8000-000000000004', current_setting('test.chantier')::uuid),
  null, 'chantier annulé : plus de ticket');

select * from finish();
rollback;
