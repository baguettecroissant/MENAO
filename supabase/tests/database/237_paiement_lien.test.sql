-- Lot 113 (F-298, ADR 0491) : payer depuis le lien, sans compte. IBAN facultatif du patron (lu
-- par lui seul, figé sur les factures à régler), somme due maintenant recalculée en base,
-- « J'ai fait le virement » (une annonce par somme, jamais un paiement, relance suspendue, « Je
-- l'ai reçu » / « Pas encore »), paiement par carte d'une situation (enregistré une seule fois),
-- reçu et e-mails au client du carnet, droits de chaque rôle. Données fictives (e237…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2371000-0000-4000-8000-000000000001', 'lien237.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie"}'),
  ('e2372000-0000-4000-8000-000000000001', 'lien237.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2372000-0000-4000-8000-000000000002', 'lien237.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}'),
  ('e2372000-0000-4000-8000-000000000003', 'lien237.chef@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Chef"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
create function pg_temp.anonyme() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, nom_commercial, forme_juridique_code,
  adresse_ligne, adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id,
  assujetti_tva) values
  ('e2374000-0000-4000-8000-000000000001', 'e2372000-0000-4000-8000-000000000001', 'valide', '00000002700037',
   'PLATRERIE 237', 'LB Exemple', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'acct_e237', true),
  ('e2374000-0000-4000-8000-000000000002', 'e2372000-0000-4000-8000-000000000002', 'valide', '00000001900000',
   'AUTRE 237', null, '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, 'acct_e237b', true);
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2374000-0000-4000-8000-000000000001', 'e2372000-0000-4000-8000-000000000003', 'chef',
   'e2372000-0000-4000-8000-000000000001');
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2374000-0000-4000-8000-000000000001', 'decennale', 'e2374000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-237', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2374000-0000-4000-8000-000000000001', 'premium', 'cus_e237', 'sub_e237', 'active');

-- ---------- IBAN du patron ----------
select pg_temp.connecter('e2372000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ select public.artisan_set_iban('FR76 3000 6000 0112 3456 7890 188') $$,
  '22023', 'IBAN invalide : vérifiez les caractères et la clé', 'clé de contrôle vérifiée');
select is(public.artisan_set_iban(' fr76 3000 6000 0112 3456 7890 189 '), 'FR7630006000011234567890189',
  'IBAN enregistré sans espaces, en capitales');
select is((select count(*)::int from public.artisan_bank_details), 1, 'le patron lit son IBAN');
select pg_temp.connecter('e2372000-0000-4000-8000-000000000003', 'artisan');
select is((select count(*)::int from public.artisan_bank_details), 0, 'le chef d''équipe ne lit pas l''IBAN');
select throws_ok($$ select public.artisan_set_iban('FR7630006000011234567890189') $$,
  '42501', 'Réservé au responsable de l''entreprise', 'le chef d''équipe ne le change pas');
select pg_temp.connecter('e2372000-0000-4000-8000-000000000002', 'artisan');
select is((select count(*)::int from public.artisan_bank_details), 0, 'un autre artisan ne le lit pas');
reset role;
select ok(not app.iban_valid('FR76'), 'IBAN trop court refusé');
select ok(app.iban_valid('DE89370400440532013000'), 'IBAN étranger accepté');
select throws_ok($$ insert into public.artisan_bank_details (artisan_id, iban) values ('e2374000-0000-4000-8000-000000000002', 'FR7630006000011234567890188') $$,
  '23514', null, 'la table refuse un IBAN invalide');

-- ---------- Chantier du carnet : devis de 2 200 € TTC, acompte 30 %, signé ----------
select pg_temp.connecter('e2372000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple","email":"helene237@example.test"}')::text, true);
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Rénovation du séjour')::text, true);
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"autre","designation":"Cloisons","section":"Cloisons","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":100000,"vatRateBp":1000},
  {"type":"autre","designation":"Peinture","section":"Peinture","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":100000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.devis'), current_date + 10),
  'devis envoyé (acompte 30 %)');
select set_config('test.lien', public.artisan_quote_link(current_setting('test.devis')::uuid), true);
reset role;

set local role anon;
select pg_temp.anonyme();
select is(public.client_link_payment(current_setting('test.lien')) -> 'due', 'null'::jsonb,
  'devis pas encore signé : rien à payer');
select is(public.client_link_payment(repeat('b', 64)), null, 'jeton inconnu : rien');
reset role;

select public.transition_chantier(current_setting('test.chantier')::uuid, 'devis_signe', '{}');
update public.quotes set status = 'signe', signed_at = now() - interval '1 day', signed_pdf_path = 'e2374000/signe.pdf'
where id = current_setting('test.devis')::uuid;
select set_config('test.numero', (select numero from public.quotes where id = current_setting('test.devis')::uuid), true);

-- ---------- Lien : la somme due maintenant ----------
set local role anon;
select pg_temp.anonyme();
select results_eq(
  $$ select v #>> '{due,due_key}', v #>> '{due,tranche}', (v #>> '{due,montant_cents}')::bigint, v ->> 'company',
       v ->> 'iban', v ->> 'reference' = current_setting('test.numero'),
       v ->> 'announced_at', (v ->> 'card')::boolean, v -> 'due' ? 'client', v -> 'due' ? 'relances'
     from (select public.client_link_payment(current_setting('test.lien')) as v) x $$,
  $$ values ('acompte'::text, 'acompte'::text, 66000::bigint, 'LB Exemple'::text, 'FR7630006000011234567890189'::text,
       true, null::text, true, false, false) $$,
  'acompte du devis : 660 €, IBAN et référence (numéro du devis), sans autre donnée');
select throws_ok(format('select public.client_start_link_payment(%L)', current_setting('test.lien')),
  '42501', null, 'la préparation du paiement par carte est réservée au serveur');
select throws_ok($$ select count(*) from public.transfer_notices $$, '42501', null, 'annonces : rien pour anon');
select throws_ok($$ select count(*) from public.invoice_payments $$, '42501', null, 'paiements de facture : rien pour anon');
select throws_ok($$ select count(*) from public.artisan_bank_details $$, '42501', null, 'IBAN : rien pour anon');

-- ---------- « J'ai fait le virement » ----------
select throws_ok(format('select public.client_announce_transfer(%L)', repeat('b', 64)),
  '42501', 'Lien introuvable', 'jeton inconnu refusé');
select set_config('test.annonce', public.client_announce_transfer(current_setting('test.lien'))::text, true);
select is(public.client_announce_transfer(current_setting('test.lien'))::text, current_setting('test.annonce'),
  'annonce rejouée : la même (idempotent)');
select is((public.client_link_payment(current_setting('test.lien')) ->> 'announced_at')::timestamptz,
  current_setting('test.annonce')::timestamptz, 'le lien montre l''annonce');
reset role;
select results_eq(
  $$ select kind, due_key, amount_cents, source, status from public.transfer_notices
     where chantier_id = current_setting('test.chantier')::uuid $$,
  $$ values ('acompte'::text, 'acompte'::text, 66000::bigint, 'lien'::text, 'annonce'::text) $$,
  'une seule annonce pour la somme due');
select is((select count(*)::int from public.payments where chantier_id = current_setting('test.chantier')::uuid), 0,
  'rien n''est marqué payé');
select results_eq(
  $$ select data ->> 'destinataire', data ->> 'tranche', (data ->> 'montant')::bigint, data ->> 'client' from public.notifications
     where user_id = 'e2372000-0000-4000-8000-000000000001' and type = 'virement_annonce' $$,
  $$ values ('artisan'::text, 'acompte'::text, 66000::bigint, 'Hélène Exemple'::text) $$,
  'le patron est prévenu une fois');
select results_eq(
  $$ select count(*)::int, bool_or(data ? 'montant') from public.notifications
     where user_id = 'e2372000-0000-4000-8000-000000000003' and type = 'virement_annonce' $$,
  $$ values (1, false) $$, 'copie au chef d''équipe, sans montant');
select ok(not app.remind_payment('e2374000-0000-4000-8000-000000000001', current_setting('test.chantier')::uuid,
  'acompte', 'auto', 7::smallint, now()), 'relance suspendue pendant l''annonce');

-- ---------- Ce que voit chacun ----------
select pg_temp.connecter('e2372000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select results_eq(
  $$ select x ->> 'due_key', x ->> 'client', (x ->> 'montant_cents')::bigint
     from jsonb_array_elements(public.my_money_overview() -> 'virements_annonces') x $$,
  $$ values ('acompte'::text, 'Hélène Exemple'::text, 66000::bigint) $$, 'Argent : virement annoncé à vérifier');
select pg_temp.connecter('e2372000-0000-4000-8000-000000000003', 'artisan');
select is((select count(*)::int from public.transfer_notices), 1, 'le chef d''équipe voit l''annonce');
select throws_ok(format('select public.artisan_dismiss_transfer(%L)',
  (select id from public.transfer_notices limit 1)), '42501', 'Annonce introuvable', 'seul le patron répond');
select pg_temp.connecter('e2372000-0000-4000-8000-000000000002', 'artisan');
select is((select count(*)::int from public.transfer_notices), 0, 'un autre artisan ne voit rien');
select pg_temp.connecter('e2371000-0000-4000-8000-000000000001', 'particulier');
select is((select count(*)::int from public.transfer_notices), 0, 'un particulier ne voit rien');
select throws_ok(format('select public.particulier_pay_view(%L)', current_setting('test.chantier')),
  '42501', 'Chantier introuvable', 'le chantier d''un autre client est refusé');
select throws_ok(format('select public.particulier_announce_transfer(%L)', current_setting('test.chantier')),
  '42501', 'Chantier introuvable', 'pas d''annonce sur le chantier d''un autre');
reset role;

-- ---------- « Pas encore » : la relance reprend, par e-mail avec le lien ----------
select set_config('test.notice', (select id::text from public.transfer_notices
  where chantier_id = current_setting('test.chantier')::uuid), true);
select pg_temp.connecter('e2372000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is(public.artisan_dismiss_transfer(current_setting('test.notice')::uuid), 'pas_encore', '« Pas encore »');
select is(public.artisan_dismiss_transfer(current_setting('test.notice')::uuid), 'pas_encore', 'rejoué : rien de plus');
reset role;
select ok(app.remind_payment('e2374000-0000-4000-8000-000000000001', current_setting('test.chantier')::uuid,
  'acompte', 'auto', 7::smallint, now()), 'la relance reprend');
select results_eq(
  $$ select data ->> 'tranche', (data ->> 'montant')::bigint, (data ->> 'lien') ~ '^[0-9a-f]{64}$', data ->> 'artisan'
     from public.notifications where client_id = current_setting('test.client')::uuid and data ->> 'moment' = 'relance_paiement' $$,
  $$ values ('acompte'::text, 66000::bigint, true, 'LB Exemple'::text) $$,
  'relance au client du carnet : e-mail avec un lien pour payer');

-- ---------- Nouvelle annonce, « Je l'ai reçu » ----------
set local role anon;
select pg_temp.anonyme();
select lives_ok(format('select public.client_announce_transfer(%L)', current_setting('test.lien')),
  'nouvelle annonce après « Pas encore »');
reset role;
select results_eq(
  $$ select status, count(*)::int from public.transfer_notices where chantier_id = current_setting('test.chantier')::uuid
     group by status order by status $$,
  $$ values ('annonce'::text, 1), ('pas_encore'::text, 1) $$, 'l''ancienne annonce reste annulée, la nouvelle à vérifier');
select set_config('test.notice2', (select id::text from public.transfer_notices
  where chantier_id = current_setting('test.chantier')::uuid and status = 'annonce'), true);
select pg_temp.connecter('e2372000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is(public.artisan_confirm_transfer(current_setting('test.notice2')::uuid), 'recu', '« Je l''ai reçu »');
select is(public.artisan_confirm_transfer(current_setting('test.notice2')::uuid), 'recu', 'rejoué : rien de plus');
reset role;
select results_eq(
  $$ select kind::text, status::text, method, amount_cents from public.payments
     where chantier_id = current_setting('test.chantier')::uuid $$,
  $$ values ('acompte'::text, 'paye'::text, 'virement'::text, 66000::bigint) $$,
  'règlement noté par virement, une seule fois');
select is((select status::text from public.chantiers where id = current_setting('test.chantier')::uuid), 'acompte_paye',
  'chantier : acompte payé');
select ok(not exists (select 1 from public.invoices i join public.payments p on p.id = i.payment_id
  where p.chantier_id = current_setting('test.chantier')::uuid and i.document #> '{invoice,iban}' is not null),
  'facture d''acompte (déjà payée) : pas d''IBAN');
select is((select count(*)::int from public.notifications where client_id = current_setting('test.client')::uuid
  and data ->> 'moment' = 'recu'), 0, 'règlement noté : pas de reçu de paiement par carte');
set local role anon;
select pg_temp.anonyme();
select is(public.client_link_payment(current_setting('test.lien')) -> 'due', 'null'::jsonb, 'plus rien à payer pour l''instant');
select throws_ok(format('select public.client_announce_transfer(%L)', current_setting('test.lien')),
  '22023', 'Rien n''est à payer pour ce chantier', 'pas d''annonce sans somme due');
reset role;

-- ---------- Situation n° 1 payée par carte depuis le lien ----------
select public.transition_chantier(current_setting('test.chantier')::uuid, 'date_confirmee', '{}');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'demarrage', '{}');
select pg_temp.connecter('e2372000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format($$ select public.artisan_issue_situation('e2379000-0000-4000-8000-0000000000c1', %L, '{"Cloisons": 50}') $$,
  current_setting('test.chantier')), 'situation n° 1 émise');
reset role;
select set_config('test.sit', 'e2379000-0000-4000-8000-0000000000c1', true);
select set_config('test.sit_ttc', (select total_ttc_cents::text from public.invoices where id = current_setting('test.sit')::uuid), true);
select set_config('test.sit_numero', (select numero from public.invoices where id = current_setting('test.sit')::uuid), true);
select is((select document #>> '{invoice,iban}' from public.invoices where id = current_setting('test.sit')::uuid),
  'FR7630006000011234567890189', 'IBAN figé sur la facture de situation');
select results_eq(
  $$ select (data ->> 'montant')::bigint, (data ->> 'situation')::int, data ->> 'invoice_id', (data ->> 'lien') ~ '^[0-9a-f]{64}$'
     from public.notifications where client_id = current_setting('test.client')::uuid and data ->> 'moment' = 'facture' $$,
  $$ values (current_setting('test.sit_ttc')::bigint, 1, current_setting('test.sit'), true) $$,
  'e-mail de la facture de situation au client, avec le lien pour payer');

set local role anon;
select pg_temp.anonyme();
select results_eq(
  $$ select v #>> '{due,tranche}', (v #>> '{due,montant_cents}')::bigint, v ->> 'reference',
       v #>> '{due,due_key}' = 'situation:' || current_setting('test.sit')
     from (select public.client_link_payment(current_setting('test.lien')) as v) x $$,
  $$ values ('situation'::text, current_setting('test.sit_ttc')::bigint,
       current_setting('test.sit_numero'), true) $$,
  'le lien demande la situation, référence = numéro de facture');
reset role;

set local role service_role;
select set_config('test.start', public.client_start_link_payment(current_setting('test.lien'))::text, true);
select results_eq(
  $$ select s ->> 'kind', (s ->> 'amount_cents')::bigint, s ->> 'stripe_account_id', s ->> 'invoice_id',
       s ->> 'client_email', s ->> 'previous_session_id'
     from (select current_setting('test.start')::jsonb as s) x $$,
  $$ values ('situation'::text, current_setting('test.sit_ttc')::bigint, 'acct_e237'::text, current_setting('test.sit'),
       'helene237@example.test'::text, null::text) $$,
  'paiement par carte préparé : montant calculé par la base, compte de l''artisan');
update public.invoice_payments set stripe_checkout_session_id = 'cs_e237s'
where id = (current_setting('test.start')::jsonb ->> 'ref')::uuid;
select is(public.client_start_link_payment(current_setting('test.lien')) ->> 'previous_session_id', 'cs_e237s',
  'second essai : même paiement, l''ancienne session est rendue pour être expirée');
select is((select count(*)::int from public.invoice_payments where invoice_id = current_setting('test.sit')::uuid), 1,
  'un seul paiement préparé');
select is(public.record_invoice_payment(current_setting('test.sit')::uuid, 'acct_e237', 'cs_e237s', 'pi_e237s',
  current_setting('test.sit_ttc')::bigint + 1, 'paye'), 'incoherent', 'montant différent : refusé');
select is(public.record_invoice_payment(current_setting('test.sit')::uuid, 'acct_e237', 'cs_e237s', 'pi_e237s',
  current_setting('test.sit_ttc')::bigint, 'paye'), 'paye', 'situation payée par carte');
select is(public.record_invoice_payment(current_setting('test.sit')::uuid, 'acct_e237', 'cs_e237s', 'pi_e237s',
  current_setting('test.sit_ttc')::bigint, 'paye'), 'deja_paye', 'webhook rejoué : rien de plus');
reset role;
select results_eq(
  $$ select paid_on = (now() at time zone 'Europe/Paris')::date, payment_method, document #>> '{invoice,payment,method}', pdf_path
     from public.invoices where id = current_setting('test.sit')::uuid $$,
  $$ values (true, 'stripe'::text, 'stripe'::text, null::text) $$, 'facture acquittée, une seule fois');
select results_eq(
  $$ select (data ->> 'montant')::bigint, (data ->> 'situation')::int from public.notifications
     where user_id = 'e2372000-0000-4000-8000-000000000001' and type = 'situation_payee' $$,
  $$ values (current_setting('test.sit_ttc')::bigint, 1) $$, 'le patron est prévenu');
select results_eq(
  $$ select count(*)::int, bool_or(data ? 'montant') from public.notifications
     where user_id = 'e2372000-0000-4000-8000-000000000003' and type = 'situation_payee' $$,
  $$ values (1, false) $$, 'copie au chef d''équipe, sans montant');
select results_eq(
  $$ select count(*)::int, min(data ->> 'invoice_id') from public.notifications
     where client_id = current_setting('test.client')::uuid and data ->> 'moment' = 'recu' $$,
  $$ values (1, current_setting('test.sit')) $$, 'reçu par e-mail au client, une seule fois');
select ok((select (s ->> 'collected_cents')::bigint = 66000 + current_setting('test.sit_ttc')::bigint
  from (select app.chantier_money_summary_of(current_setting('test.chantier')::uuid) as s) x),
  'argent du chantier : la situation compte une fois dans l''encaissé');

set local role anon;
select pg_temp.anonyme();
select results_eq(
  $$ select r ->> 'kind', (r ->> 'paid')::boolean, r ->> 'invoice_id', (r ->> 'situation')::int, r ->> 'first_name',
       r ->> 'email_hint', (r ->> 'remaining_cents')::bigint
     from (select public.client_link_receipt(current_setting('test.lien'),
       (current_setting('test.start')::jsonb ->> 'ref')::uuid) as r) x $$,
  $$ values ('situation'::text, true, current_setting('test.sit'), 1, 'Hélène'::text, 'h•••@example.test'::text,
       220000 - 66000 - current_setting('test.sit_ttc')::bigint) $$,
  'page de remerciement : situation payée, facture, reste à payer, e-mail masqué');
select is(public.client_link_receipt(current_setting('test.lien'), gen_random_uuid()), null, 'référence inconnue : rien');
select ok(public.client_invoice_document(current_setting('test.lien'), current_setting('test.sit')::uuid) ? 'invoice',
  'facture acquittée lisible par le lien');
select is(public.client_invoice_document(repeat('b', 64), current_setting('test.sit')::uuid), null,
  'pas sans un lien valable');
reset role;

-- ---------- Second chantier : annonce, puis acompte payé par carte (webhook habituel) ----------
select pg_temp.connecter('e2372000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.chantier2', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Cuisine')::text, true);
select set_config('test.devis2', public.artisan_save_quote_draft(current_setting('test.chantier2')::uuid, $j$[
  {"type":"autre","designation":"Cuisine","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":100000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.devis2'), current_date + 10),
  'second devis envoyé');
select set_config('test.lien2', public.artisan_quote_link(current_setting('test.devis2')::uuid), true);
reset role;
select public.transition_chantier(current_setting('test.chantier2')::uuid, 'devis_signe', '{}');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = 'e2374000/signe2.pdf'
where id = current_setting('test.devis2')::uuid;
set local role anon;
select pg_temp.anonyme();
select lives_ok(format('select public.client_announce_transfer(%L)', current_setting('test.lien2')), 'virement annoncé');
select is(public.client_link_receipt(current_setting('test.lien2'), (current_setting('test.start')::jsonb ->> 'ref')::uuid),
  null, 'le reçu d''un autre chantier n''est pas lisible par ce lien');
reset role;
set local role service_role;
select set_config('test.start2', public.client_start_link_payment(current_setting('test.lien2'))::text, true);
select results_eq(
  $$ select s ->> 'kind', (s ->> 'amount_cents')::bigint, s ->> 'quote_id'
     from (select current_setting('test.start2')::jsonb as s) x $$,
  $$ values ('acompte'::text, 33000::bigint, current_setting('test.devis2')) $$, 'acompte préparé dans les paiements');
select is(public.record_payment(current_setting('test.devis2')::uuid, 'acompte', 'acct_e237', 'cs_e237a', 'pi_e237a',
  33000, 'paye'), 'paye', 'acompte payé par carte (même webhook)');
reset role;
select is((select status from public.transfer_notices where chantier_id = current_setting('test.chantier2')::uuid), 'recu',
  'payé par carte : l''annonce n''est plus à vérifier');
select results_eq(
  $$ select data ->> 'tranche', (data ->> 'montant')::bigint, data ->> 'invoice_id' = (select i.id::text from public.invoices i
       join public.payments p on p.id = i.payment_id where p.chantier_id = current_setting('test.chantier2')::uuid)
     from public.notifications where client_id = current_setting('test.client')::uuid and data ->> 'moment' = 'recu'
       and data ->> 'chantier_id' = current_setting('test.chantier2') $$,
  $$ values ('acompte'::text, 33000::bigint, true) $$, 'reçu de l''acompte au client, avec sa facture');
set local role anon;
select pg_temp.anonyme();
select results_eq(
  $$ select r ->> 'kind', (r ->> 'paid')::boolean, r ->> 'invoice_numero' ~ '^FAC-' from (select public.client_link_receipt(
       current_setting('test.lien2'), (current_setting('test.start2')::jsonb ->> 'ref')::uuid) as r) x $$,
  $$ values ('acompte'::text, true, true) $$, 'page de remerciement de l''acompte');
reset role;

select * from finish();
rollback;
