-- Lot 111 · C2a (F-287, ADR 0482) : facture libre (petit travail sans devis, client du carnet) et
-- avoir (annule tout ou partie d'une facture ; sur un chantier, il réduit le solde).
-- Données fictives (e229…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2292000-0000-4000-8000-000000000001', 'regl229.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2292000-0000-4000-8000-000000000002', 'regl229.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2294000-0000-4000-8000-000000000001', 'e2292000-0000-4000-8000-000000000001', 'valide', '00000002700011',
   'RENOVATION 229', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2294000-0000-4000-8000-000000000002', 'e2292000-0000-4000-8000-000000000002', 'valide', '00000001900018',
   'AUTRE 229', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2294000-0000-4000-8000-000000000001', 'decennale', 'e2294000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-229', 'Assurances Exemple', 'France métropolitaine', 'valide');

-- Chantier du carnet : devis de 1 000 € HT à 10 % (1 100 € TTC), acompte 30 %, démarrage 20 %.
select pg_temp.connecter('e2292000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple","email":"helene229@example.test"}')::text, true);
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Rénovation du séjour')::text, true);
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"autre","designation":"Peinture du séjour","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":100000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2, false, 20)', current_setting('test.devis'), current_date + 10),
  'devis envoyé (acompte 30 %, démarrage 20 %)');
reset role;
-- Signature (le parcours du lien est couvert par le test 227).
select public.transition_chantier(current_setting('test.chantier')::uuid, 'devis_signe', '{}');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = 'e2294000/signe.pdf' where id = current_setting('test.devis')::uuid;
set local role authenticated;


-- ---------- Avoir sur un chantier ----------
select set_config('test.acompte', (public.artisan_record_settlement('e2299000-0000-4000-8000-0000000000a1',
  current_setting('test.chantier')::uuid, 'acompte', 'cheque', current_date) ->> 'invoice_id'), true);
select is((select total_ttc_cents from public.invoices where id = current_setting('test.acompte')::uuid), 33000::bigint,
  'facture d''acompte de 330 €');

select pg_temp.connecter('e2292000-0000-4000-8000-000000000002', 'artisan');
select throws_ok(format($$ select public.artisan_issue_credit_note(gen_random_uuid(), %L, 1000, 'Geste') $$,
  current_setting('test.acompte')), '42501', 'Facture introuvable', 'un autre artisan ne fait pas d''avoir');
select is((select count(*)::int from public.invoices), 0, 'un autre artisan ne voit aucune facture');
select is(public.invoice_document(current_setting('test.acompte')::uuid), null, 'ni leur document');
select pg_temp.connecter('e2292000-0000-4000-8000-000000000001', 'artisan');

select throws_ok(format($$ select public.artisan_issue_credit_note(gen_random_uuid(), %L, 1000, '  ') $$,
  current_setting('test.acompte')), '22023', 'Indiquez le motif de l''avoir', 'motif obligatoire');
select throws_ok(format($$ select public.artisan_issue_credit_note(gen_random_uuid(), %L, 33001, 'Trop') $$,
  current_setting('test.acompte')), '22023', 'L''avoir dépasse le montant de la facture (330,00 € au plus)',
  'pas plus que la facture');
select throws_ok(format($$ select public.artisan_issue_credit_note(gen_random_uuid(), %L, 0, 'Rien') $$,
  current_setting('test.acompte')), '22023', 'Le montant de l''avoir doit être positif', 'montant positif');

select set_config('test.av1', public.artisan_issue_credit_note('e2299000-0000-4000-8000-0000000000b1',
  current_setting('test.acompte')::uuid, 11000, 'Bloc-porte non posé')::text, true);
select results_eq(
  $$ select kind::text, numero ~ '^AV-[0-9]{4}-0001$', total_ht_cents, total_tva_cents, total_ttc_cents,
       credited_invoice_id::text, chantier_id::text, reason
     from public.invoices where id = 'e2299000-0000-4000-8000-0000000000b1' $$,
  format($$ values ('avoir'::text, true, 10000::bigint, 1000::bigint, 11000::bigint, %L::text, %L::text, 'Bloc-porte non posé'::text) $$,
    current_setting('test.acompte'), current_setting('test.chantier')),
  'avoir AV- de 110 € (100 € HT + 10 € de TVA) rattaché à la facture et au chantier');
select is(public.artisan_issue_credit_note('e2299000-0000-4000-8000-0000000000b1', current_setting('test.acompte')::uuid,
  11000, 'Bloc-porte non posé'), current_setting('test.av1')::jsonb, 'second envoi : rien de plus (idempotent)');

reset role;
select is(app.quote_balance(current_setting('test.devis')::uuid), 66000::bigint,
  'solde = 1 100 − 330 payés − 110 d''avoir');

set local role authenticated;
select is((select document #>> '{invoice,credited,numero}' from public.invoices where id = 'e2299000-0000-4000-8000-0000000000b1'),
  (select numero from public.invoices where id = current_setting('test.acompte')::uuid), 'le document cite la facture d''origine');
select throws_ok(format($$ select public.artisan_issue_credit_note(gen_random_uuid(), %L, 100, 'Encore') $$,
  'e2299000-0000-4000-8000-0000000000b1'), '22023', 'Un avoir ne s''annule pas par un autre avoir', 'pas d''avoir sur un avoir');

-- Démarrage, réception, puis un avoir qui solderait le chantier avant la fin : refusé.
reset role;
select public.transition_chantier(current_setting('test.chantier')::uuid, 'date_confirmee', '{}');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'demarrage', '{}');
set local role authenticated;
select set_config('test.demarrage', (public.artisan_record_settlement('e2299000-0000-4000-8000-0000000000a2',
  current_setting('test.chantier')::uuid, 'demarrage', 'especes', current_date) ->> 'invoice_id'), true);
select lives_ok(format('select public.artisan_declare_finished(%L)', current_setting('test.chantier')), 'travaux terminés');
select is(public.artisan_record_reception(current_setting('test.chantier')::uuid, current_date),
  'receptionne'::public.chantier_status, 'réception notée');
select lives_ok(format($$ select public.artisan_issue_credit_note('e2299000-0000-4000-8000-0000000000b2', %L, null, 'Démarrage remboursé') $$,
  current_setting('test.demarrage')), 'avoir total sur le démarrage');

reset role;
select is(app.quote_balance(current_setting('test.devis')::uuid), 22000::bigint, 'reste 220 € à régler');

set local role authenticated;
select throws_ok(format($$ select public.artisan_issue_credit_note(gen_random_uuid(), %L, null, 'Tout') $$,
  current_setting('test.acompte')), '22023', 'Cet avoir dépasse ce qui reste à régler sur le chantier (219,99 € au plus)',
  'le solde doit rester à régler pour clôturer');

reset role;
select is((select (money ->> 'montant_cents')::bigint from jsonb_array_elements(app.money_open_items('e2294000-0000-4000-8000-000000000001')) money
  where money ->> 'tranche' = 'solde'), 22000::bigint, 'à encaisser : le solde après avoirs');

set local role authenticated;
select set_config('test.solde', (public.artisan_record_settlement('e2299000-0000-4000-8000-0000000000a3',
  current_setting('test.chantier')::uuid, 'solde', 'virement', current_date) ->> 'invoice_id'), true);
select results_eq(
  $$ select kind::text, total_ht_cents, total_tva_cents, total_ttc_cents, jsonb_array_length(document -> 'deposits')
     from public.invoices where id = current_setting('test.solde')::uuid $$,
  $$ values ('solde'::text, 20000::bigint, 2000::bigint, 22000::bigint, 4) $$,
  'facture de solde : acomptes et avoirs déduits, TVA cohérente');
select is((select status::text from public.chantiers where id = current_setting('test.chantier')::uuid), 'cloture',
  'chantier clôturé');
select lives_ok(format($$ select public.artisan_issue_credit_note(gen_random_uuid(), %L, 5000, 'Geste après la fin') $$,
  current_setting('test.solde')), 'après la clôture, un avoir reste possible (à rembourser)');

-- ---------- Facture libre ----------
select set_config('test.client2', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Marc","last_name":"Exemple","adresse":"2 rue du Test","code_postal":"06000","ville_nom":"Nice"}')::text, true);
select throws_ok(format($$ select public.artisan_issue_free_invoice(gen_random_uuid(), %L, 'Dépannage', '[]'::jsonb) $$,
  current_setting('test.client2')), '22023', 'Ajoutez au moins une ligne', 'au moins une ligne');
select throws_ok(format($$ select public.artisan_issue_free_invoice(gen_random_uuid(), %L, 'Dépannage',
  '[{"designation":"Main d''œuvre","quantityMilli":1000,"unit":"h","unitPriceHtCents":5000,"vatRateBp":0}]'::jsonb) $$,
  current_setting('test.client2')), '22023', 'Taux de TVA incompatible avec votre régime de TVA', 'TVA selon le régime');
select throws_ok(format($$ select public.artisan_issue_free_invoice(gen_random_uuid(), %L, 'Dépannage',
  '[{"designation":"Main d''œuvre","quantityMilli":1000,"unit":"lune","unitPriceHtCents":5000,"vatRateBp":1000}]'::jsonb) $$,
  current_setting('test.client2')), '22023', 'Lignes de la facture invalides', 'unité inconnue refusée');
select throws_ok(format($$ select public.artisan_issue_free_invoice(gen_random_uuid(), %L, 'Dépannage',
  '[{"designation":"Main d''œuvre","quantityMilli":1000,"unit":"h","unitPriceHtCents":5000,"vatRateBp":1000}]'::jsonb,
  current_date - 1) $$, current_setting('test.client2')), '22023', 'Échéance invalide (d''aujourd''hui à un an)',
  'échéance pas dans le passé');

select set_config('test.libre', public.artisan_issue_free_invoice('e2299000-0000-4000-8000-0000000000c1',
  current_setting('test.client2')::uuid, ' Dépannage plafond ', $j$[
    {"designation":"Main d'œuvre","quantityMilli":1500,"unit":"h","unitPriceHtCents":6000,"vatRateBp":1000},
    {"designation":"Plaque de plâtre","quantityMilli":2000,"unit":"u","unitLabel":"la plaque","unitPriceHtCents":1250,"vatRateBp":2000}
  ]$j$::jsonb)::text, true);
select results_eq(
  $$ select kind::text, numero ~ '^FAC-[0-9]{4}-[0-9]{4}$', total_ht_cents, total_tva_cents, total_ttc_cents, due_on,
       paid_on, chantier_id, quote_id, payment_id, document #>> '{invoice,title}', jsonb_array_length(document -> 'lines')
     from public.invoices where id = 'e2299000-0000-4000-8000-0000000000c1' $$,
  $$ values ('libre'::text, true, 11500::bigint, 1400::bigint, 12900::bigint, (now() at time zone 'Europe/Paris')::date + 30, null::date,
       null::uuid, null::uuid, null::uuid, 'Dépannage plafond'::text, 2) $$,
  'facture libre : 90 € HT à 10 % + 25 € HT à 20 %, à régler sous 30 jours');
select is((select document #>> '{issuer,raison_sociale}' from public.invoices where id = 'e2299000-0000-4000-8000-0000000000c1'),
  'RENOVATION 229', 'émetteur figé');
select is(public.artisan_issue_free_invoice('e2299000-0000-4000-8000-0000000000c1', current_setting('test.client2')::uuid,
  'Autre', '[]'::jsonb), current_setting('test.libre')::jsonb, 'second envoi : rien de plus (idempotent)');

reset role;
select is((select (money ->> 'montant_cents')::bigint from jsonb_array_elements(app.money_open_items('e2294000-0000-4000-8000-000000000001')) money
  where money ->> 'tranche' = 'libre'), 12900::bigint, 'à encaisser : la facture libre');

-- Relances automatiques actives (Premium) : la facture libre ne casse pas le passage quotidien.
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2294000-0000-4000-8000-000000000001', 'premium', 'cus_e229', 'sub_e229', 'active')
  on conflict do nothing;
insert into public.payment_reminder_settings (artisan_id, auto) values ('e2294000-0000-4000-8000-000000000001', true)
  on conflict (artisan_id) do update set auto = true;
select lives_ok($$ select app.send_auto_payment_reminders(now() + interval '40 days') $$,
  'relances automatiques : facture libre ignorée sans erreur');

set local role authenticated;
select ok(public.invoice_document('e2299000-0000-4000-8000-0000000000c1') is not null, 'document lisible sans chantier');

select throws_ok($$ select public.artisan_settle_invoice('e2299000-0000-4000-8000-0000000000c1', 'cheque', (now() at time zone 'Europe/Paris')::date + 1) $$,
  '22023', 'La date du règlement ne peut pas être dans le futur', 'pas de date future');
select throws_ok(format($$ select public.artisan_settle_invoice(%L, 'cheque', current_date) $$, current_setting('test.acompte')),
  '22023', 'Cette facture se règle depuis son chantier', 'les factures de chantier se règlent depuis le chantier');
select lives_ok($$ select public.artisan_settle_invoice('e2299000-0000-4000-8000-0000000000c1', 'cheque', current_date, 'n° 42') $$,
  'règlement de la facture libre noté');
select results_eq(
  $$ select paid_on, payment_method, payment_reference, document #>> '{invoice,payment,method}'
     from public.invoices where id = 'e2299000-0000-4000-8000-0000000000c1' $$,
  $$ values (current_date, 'cheque'::text, 'n° 42'::text, 'cheque'::text) $$, 'réglée par chèque, document à jour');
select throws_ok($$ select public.artisan_settle_invoice('e2299000-0000-4000-8000-0000000000c1', 'cheque', current_date) $$,
  '22023', 'Cette facture est déjà réglée', 'pas deux règlements');

reset role;
select is((select count(*)::int from jsonb_array_elements(app.money_open_items('e2294000-0000-4000-8000-000000000001')) money
  where money ->> 'tranche' = 'libre'), 0, 'plus rien à encaisser');

set local role authenticated;

reset role;
select ok((app.money_month('e2294000-0000-4000-8000-000000000001', current_date) ->> 'encaisse_cents')::bigint >= 12900,
  'encaissé du mois : la facture libre comptée');

set local role authenticated;

-- Avoir total d'une facture libre : tout le reste, taux par taux.
select lives_ok($$ select public.artisan_issue_credit_note('e2299000-0000-4000-8000-0000000000b3',
  'e2299000-0000-4000-8000-0000000000c1', 4000, 'Plaque reprise') $$, 'avoir partiel sur la facture libre');
select lives_ok($$ select public.artisan_issue_credit_note('e2299000-0000-4000-8000-0000000000b4',
  'e2299000-0000-4000-8000-0000000000c1', null, 'Annulation') $$, 'avoir du reste');
select results_eq(
  $$ select sum(total_ht_cents), sum(total_tva_cents), sum(total_ttc_cents) from public.invoices
     where credited_invoice_id = 'e2299000-0000-4000-8000-0000000000c1' $$,
  $$ values (11500::numeric, 1400::numeric, 12900::numeric) $$, 'les avoirs annulent exactement la facture');
select throws_ok($$ select public.artisan_issue_credit_note(gen_random_uuid(), 'e2299000-0000-4000-8000-0000000000c1', null, 'Encore') $$,
  '22023', 'Cette facture est déjà entièrement annulée', 'rien de plus à annuler');
select is((select array_agg(substr(numero, 9) order by numero)::text from public.invoices where kind = 'avoir'),
  '{0001,0002,0003,0004,0005}', 'avoirs numérotés à la suite, sans trou');

-- Facture libre réglée tout de suite.
select lives_ok(format($$ select public.artisan_issue_free_invoice('e2299000-0000-4000-8000-0000000000c2', %L, 'Petit dépannage',
  '[{"designation":"Déplacement","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":4000,"vatRateBp":2000}]'::jsonb,
  null, '{"method":"especes","receivedOn":"%s"}'::jsonb) $$, current_setting('test.client2'), current_date),
  'facture libre déjà réglée en espèces');
select results_eq($$ select paid_on, payment_method, due_on from public.invoices where id = 'e2299000-0000-4000-8000-0000000000c2' $$,
  $$ values (current_date, 'especes'::text, null::date) $$, 'réglée, sans échéance');

-- ---------- Garde-fous ----------
select is((select count(*)::int from public.credit_note_number_counters), 0, 'compteurs d''avoirs : équipe MENAO seulement');
select throws_ok($$ insert into public.invoices (artisan_id, kind, numero, issued_on, total_ht_cents, total_tva_cents,
  total_ttc_cents, vat_breakdown, document) values ('e2294000-0000-4000-8000-000000000001', 'libre', 'FAC-2026-9999',
  current_date, 0, 0, 0, '[]', '{}') $$, '42501', null, 'aucune écriture directe');
reset role;
select throws_ok($$ insert into public.invoices (artisan_id, kind, numero, issued_on, total_ht_cents, total_tva_cents,
  total_ttc_cents, vat_breakdown, document) values ('e2294000-0000-4000-8000-000000000001', 'libre', 'FAC-2026-9999',
  current_date, 0, 0, 0, '[]', '{}') $$, '23514', null, 'facture libre sans client refusée');
select throws_ok($$ insert into public.invoices (artisan_id, client_id, kind, numero, issued_on, total_ht_cents, total_tva_cents,
  total_ttc_cents, vat_breakdown, document) values ('e2294000-0000-4000-8000-000000000001', current_setting('test.client2')::uuid,
  'libre', 'AV-2026-9999', current_date, 0, 0, 0, '[]', '{}') $$, '23514', null, 'numéro AV- réservé aux avoirs');

select * from finish();
rollback;
