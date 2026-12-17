-- Lot 118, facture électronique lot A « socle » (F-311, ADR 0502) : TVA de l'artisan, identité
-- figée, nature de l'opération, facture verrouillée, SIREN du client pro, avoir automatique après
-- un remboursement fait dans Stripe. Données fictives (e248…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2482000-0000-4000-8000-000000000001', 'tva248.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2482000-0000-4000-8000-000000000002', 'tva248.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva, stripe_account_id) values
  ('e2484000-0000-4000-8000-000000000001', 'e2482000-0000-4000-8000-000000000001', 'valide', '00000002700011',
   'PLATRERIE 248', '1000', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true, 'acct_test_248'),
  ('e2484000-0000-4000-8000-000000000002', 'e2482000-0000-4000-8000-000000000002', 'valide', '00000001900018',
   'AUTRE 248', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true, 'acct_test_248b');
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2484000-0000-4000-8000-000000000001', 'decennale', 'e2484000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-248', 'Assurances Exemple', 'France métropolitaine', 'valide');

-- ---------- 1. Ma TVA ----------
select pg_temp.connecter('e2482000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ select public.save_vat_settings('inconnu', false, null, null) $$, '22023',
  'Choisissez votre régime de TVA', 'régime obligatoire');
select throws_ok($$ select public.save_vat_settings('franchise', true, null, null) $$, '22023',
  'L''option sur les débits ne concerne pas la franchise en base', 'pas de débits en franchise');
select throws_ok($$ select public.save_vat_settings('reel_simplifie', false, 'RM', null) $$, '22023',
  'Immatriculation invalide (RM ou RCS, ville et numéro)', 'immatriculation trop courte');
select lives_ok($$ select public.save_vat_settings('franchise', false, null, null) $$, 'franchise enregistrée');
select is((select assujetti_tva from public.artisans where id = 'e2484000-0000-4000-8000-000000000001'), false,
  'franchise : ne facture pas la TVA');
select lives_ok($$ select public.save_vat_settings('reel_simplifie', true, ' RM de Nice 000 000 027 ', null) $$,
  'réel simplifié, option sur les débits');
select results_eq(
  $$ select regime_tva, tva_sur_debits, assujetti_tva, immatriculation, tva_confirmee_le is not null
     from public.artisans where id = 'e2484000-0000-4000-8000-000000000001' $$,
  $$ values ('reel_simplifie'::text, true, true, 'RM de Nice 000 000 027'::text, true) $$,
  'régime, option, TVA facturée, immatriculation sans espaces autour, date de confirmation');
select throws_ok($$ update public.artisans set regime_tva = 'reel_normal' where id = 'e2484000-0000-4000-8000-000000000001' $$,
  '42501', null, 'pas d''écriture directe : seulement par save_vat_settings');

select pg_temp.connecter('e2482000-0000-4000-8000-000000000002', 'artisan');
select lives_ok($$ select public.save_vat_settings('reel_normal', false, null, 500000) $$,
  'un autre artisan règle sa propre TVA');
reset role;
select is((select regime_tva from public.artisans where id = 'e2484000-0000-4000-8000-000000000001'), 'reel_simplifie',
  'sans toucher à celle du premier');
select set_config('request.jwt.claims', '', true);
select throws_ok($$ select public.save_vat_settings('reel_normal', false, null, null) $$, '42501',
  'Réservé au responsable de l''entreprise', 'sans compte : refusé');

-- Question « assujetti ? » de l'inscription : le régime suit.
update public.artisans set assujetti_tva = false where id = 'e2484000-0000-4000-8000-000000000002';
select results_eq($$ select regime_tva, tva_sur_debits from public.artisans where id = 'e2484000-0000-4000-8000-000000000002' $$,
  $$ values ('franchise'::text, false) $$, 'plus de TVA : franchise');
update public.artisans set assujetti_tva = true where id = 'e2484000-0000-4000-8000-000000000002';
select results_eq($$ select regime_tva, tva_confirmee_le from public.artisans where id = 'e2484000-0000-4000-8000-000000000002' $$,
  $$ values (null::text, null::timestamptz) $$, 'de nouveau la TVA : régime à confirmer');

-- ---------- 2. Identité figée ----------
select results_eq(
  $$ select s ->> 'regime_tva', (s ->> 'tva_sur_debits')::boolean, s ->> 'immatriculation'
     from app.issuer_snapshot('e2484000-0000-4000-8000-000000000001') s $$,
  $$ values ('reel_simplifie'::text, true, 'RM de Nice 000 000 027'::text) $$,
  'l''identité figée sur les documents porte le régime, l''option et l''immatriculation');

-- ---------- 3. Chantier, facture d'acompte : nature et verrou ----------
select pg_temp.connecter('e2482000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple","email":"helene248@example.test"}')::text, true);
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Faux plafond')::text, true);
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"main_oeuvre","designation":"Pose du faux plafond","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":60000,"vatRateBp":1000},
  {"type":"materiel","designation":"Plaques BA13","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":40000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2, false, null)', current_setting('test.devis'), current_date + 10),
  'devis envoyé (acompte 30 %)');
reset role;
select public.transition_chantier(current_setting('test.chantier')::uuid, 'devis_signe', '{}');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = 'e2484000/signe.pdf' where id = current_setting('test.devis')::uuid;
set local role authenticated;
select set_config('test.acompte', (public.artisan_record_settlement('e2489000-0000-4000-8000-0000000000a1',
  current_setting('test.chantier')::uuid, 'acompte', 'cheque', current_date) ->> 'invoice_id'), true);
reset role;
select results_eq(
  $$ select operation_category, document #>> '{invoice,operation_category}', total_ttc_cents
     from public.invoices where id = current_setting('test.acompte')::uuid $$,
  $$ values ('services'::text, 'services'::text, 33000::bigint) $$,
  'fourniture et pose : prestation de services, figée dans le document');
select is(app.operation_category(array['materiel', 'materiel']), 'biens', 'fournitures seules : livraison de biens');
select is(app.operation_category(array[]::text[]), 'services', 'rien de connu : prestation de services');

select throws_ok(format($$ update public.invoices set total_ttc_cents = 1 where id = %L $$, current_setting('test.acompte')),
  '42501', 'Une facture émise ne se modifie plus : faites un avoir', 'montant verrouillé, même pour le service');
select throws_ok(format($$ update public.invoices set document = jsonb_set(document, '{client,last_name}', '"Autre"') where id = %L $$,
  current_setting('test.acompte')), '42501', 'Une facture émise ne se modifie plus : faites un avoir',
  'document verrouillé (client)');
select lives_ok(format($$ update public.invoices set pdf_path = null,
    document = jsonb_set(document, '{invoice,payment}', '{"method":"virement"}') where id = %L $$,
  current_setting('test.acompte')), 'le règlement et le PDF restent notés à côté');

-- ---------- 4. Remboursement fait dans Stripe ----------
update public.payments set method = 'stripe', stripe_account_id = 'acct_test_248', stripe_payment_intent_id = 'pi_test_248'
where id = (select payment_id from public.invoices where id = current_setting('test.acompte')::uuid);
select is(app.quote_balance(current_setting('test.devis')::uuid), 77000::bigint, 'avant : 1 100 − 330 = 770 € à régler');

select is(public.record_stripe_refund('acct_test_248b', 'pi_test_248', 're_test_1', 5500), 'incoherent',
  'compte Stripe d''un autre artisan : rien');
select is(public.record_stripe_refund('acct_test_248', 'pi_inconnu', 're_test_0', 5500), 'inconnu',
  'paiement inconnu : rien');
select is(public.record_stripe_refund('acct_test_248', 'pi_test_248', 're_test_1', 5500), 'avoir',
  'remboursement de 55 € : avoir créé');
select is(public.record_stripe_refund('acct_test_248', 'pi_test_248', 're_test_1', 5500), 'deja',
  'rejoué : un seul avoir');
select results_eq(
  $$ select kind::text, numero ~ '^AV-', total_ht_cents, total_tva_cents, total_ttc_cents, operation_category,
       (document #>> '{invoice,stripe_refund}')::boolean, reason
     from public.invoices where stripe_refund_id = 're_test_1' $$,
  $$ values ('avoir'::text, true, 5000::bigint, 500::bigint, 5500::bigint, 'services'::text, true,
       'Remboursement fait dans Stripe'::text) $$,
  'avoir de 55 € (50 € HT + 5 € de TVA), même nature que la facture');
select is((select credited_invoice_id::text from public.invoices where stripe_refund_id = 're_test_1'),
  current_setting('test.acompte'), 'rattaché à la facture remboursée');
select is(app.quote_balance(current_setting('test.devis')::uuid), 77000::bigint,
  'reste à payer inchangé : le prix baisse, l''argent est déjà rendu');
select is((select count(*)::int from public.notifications n
  where n.user_id = 'e2482000-0000-4000-8000-000000000001' and n.type = 'avoir_remboursement'), 1,
  'l''artisan est prévenu');

select is(public.record_stripe_refund('acct_test_248', 'pi_test_248', 're_test_2', 999999), 'avoir',
  'remboursement plus grand que le reste : avoir du reste');
select is((select total_ttc_cents from public.invoices where stripe_refund_id = 're_test_2'), 27500::bigint,
  'avoir limité aux 275 € restants');
select is(public.record_stripe_refund('acct_test_248', 'pi_test_248', 're_test_3', 100), 'deja_annulee',
  'facture entièrement annulée : plus d''avoir');

-- Remboursement lancé depuis MENAO (trop-perçu d'un avenant) : noté sur son avoir, jamais d'avoir en plus.
update public.invoices set stripe_refunds = '[{"refund_id":"re_menao_1","payment_intent_id":"pi_test_248","amount_cents":100}]'
where id = (select id from public.invoices where stripe_refund_id = 're_test_1');
select is(public.record_stripe_refund('acct_test_248', 'pi_test_248', 're_menao_1', 100), 'deja',
  'remboursement déjà noté par MENAO : rien');

-- ---------- 5. Client professionnel : SIREN obligatoire ----------
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status)
values ('e2484000-0000-4000-8000-000000000001', 'premium', 'cus_248', 'sub_248', 'active');
select pg_temp.connecter('e2482000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ select public.artisan_save_client(null, '{"kind":"pro","company_name":"Riviera Gestion"}') $$,
  '22023', null, 'client pro sans SIREN : refusé');
select lives_ok($$ select public.artisan_save_client(null,
  '{"kind":"pro","company_name":"Riviera Gestion","siren":"834 112 907","vat_number":"FR61834112907"}') $$,
  'client pro avec SIREN : enregistré');

select * from finish();
rollback;
