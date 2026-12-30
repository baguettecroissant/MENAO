-- Lot 123, facture électronique lot F « les factures de MENAO » (F-319, ADR 0507) : image figée
-- des factures Stripe (interrupteur, paiement noté, rien après l'envoi), factures à envoyer,
-- « Encaissée », factures reçues par Menao France, refus et renvoi par l'admin, facture de MENAO
-- rangée toute seule chez l'artisan relié, droits (artisan, support, admin, anonyme).
-- Données fictives (e253…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2532000-0000-4000-8000-000000000001', 'fm253.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2532000-0000-4000-8000-000000000002', 'fm253.support@example.test', false, now(), '{"role":"support"}', '{"first_name":"Sue"}'),
  ('e2532000-0000-4000-8000-000000000003', 'fm253.admin@example.test', false, now(), '{"role":"admin"}', '{"first_name":"Ada"}'),
  ('e2532000-0000-4000-8000-000000000004', 'fm253.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text, niveau text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', niveau, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, assujetti_tva, stripe_customer_id) values
  ('e2534000-0000-4000-8000-000000000001', 'e2532000-0000-4000-8000-000000000001', 'valide', '00000002700011',
   'PLATRERIE 253', '1000', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'cus_e253'),
  ('e2534000-0000-4000-8000-000000000002', 'e2532000-0000-4000-8000-000000000004', 'valide', '00000001900018',
   'AUTRE 253', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, 'cus_e253b');

insert into public.einvoice_connections (artisan_id, env, status, company_id, company_number, company_name,
  connected_at, directory_identifier) values
  ('e2534000-0000-4000-8000-000000000001', 'sandbox', 'reliee', 302, '000000027', 'PLATRERIE 253',
   '2027-09-01 08:00+02', '0225:000000027');

create function pg_temp.image(p_id text, p_paid text default null, p_kind text default 'facture',
  p_ttc bigint default 42000) returns jsonb language sql as $$
  select jsonb_build_object('stripe_id', p_id, 'kind', p_kind, 'numero', 'MENAO-' || p_id,
    'issued_on', '2027-10-01', 'paid_on', p_paid, 'total_ht_cents', p_ttc * 5 / 6,
    'total_tva_cents', p_ttc - p_ttc * 5 / 6, 'total_ttc_cents', p_ttc,
    'vat_breakdown', jsonb_build_array(jsonb_build_object('rateBp', 2000, 'baseHtCents', p_ttc * 5 / 6,
      'tvaCents', p_ttc - p_ttc * 5 / 6)),
    'lines', '[]'::jsonb, 'title', 'Premium', 'customer', 'cus_e253',
    'credited_stripe_id', case when p_kind = 'avoir' then 'in_e2531' end,
    'pdf_url', 'https://pay.stripe.com/x')
$$;

-- ---------- 1. Webhook Stripe (clé de service) ----------
select is(public.menao_invoice_upsert(pg_temp.image('in_e2531')), 'fermee', 'interrupteur fermé : rien n''est gardé');
select is((select count(*)::int from public.menao_invoices_out), 0, 'aucune facture d''avant l''ouverture');
update public.platform_settings set value = 'true' where key = 'factures_menao_actives';
select is(public.menao_invoice_upsert(pg_temp.image('in_e2531')), 'nouvelle', 'facture finalisée gardée');
select is((select artisan_id from public.menao_invoices_out where stripe_id = 'in_e2531'),
  'e2534000-0000-4000-8000-000000000001'::uuid, 'artisan retrouvé par son client Stripe');
select is(public.menao_invoice_upsert(pg_temp.image('in_e2531', '2027-10-01')), 'maj', 'payée : image remplacée');
select is((select paid_on from public.menao_invoices_out where stripe_id = 'in_e2531'), '2027-10-01'::date,
  'date de paiement notée');
select is(public.menao_invoice_upsert(pg_temp.image('in_e2532', null, 'facture', -100)), 'ignoree',
  'montant négatif : laissé de côté');
select is(public.menao_invoice_upsert(pg_temp.image('cn_e2533', null, 'avoir', 12000)), 'nouvelle', 'avoir gardé');
select throws_ok($$ insert into public.menao_invoices_out (stripe_id, kind, numero, issued_on, total_ht_cents,
  total_tva_cents, total_ttc_cents, snapshot) values ('pi_1', 'facture', 'X', '2027-10-01', 0, 0, 0, '{}') $$,
  '23514', null, 'seuls les identifiants de facture ou d''avoir Stripe');

-- ---------- 2. Relève ----------
select is((select string_agg(stripe_id, ',' order by stripe_id) from public.menao_einvoice_outbox()),
  'cn_e2533,in_e2531', 'à envoyer : facture et avoir');
select is((select buyer ->> 'siren' from public.menao_einvoice_outbox() where stripe_id = 'in_e2531'),
  '000000027', 'acheteur : SIREN de l''artisan');
select is((select buyer_directory from public.menao_einvoice_outbox() where stripe_id = 'in_e2531'),
  '0225:000000027', 'adresse connue par la liaison du lot B');
select is((select credited ->> 'numero' from public.menao_einvoice_outbox() where stripe_id = 'cn_e2533'),
  'MENAO-in_e2531', 'avoir : facture d''origine retrouvée');
update public.menao_invoices_out set state = 'recue', platform_invoice_id = 77001, attempts = 1
where stripe_id = 'in_e2531';
select is((select string_agg(stripe_id, ',') from public.menao_einvoice_outbox()), 'cn_e2533',
  'déposée : plus à envoyer');
select is((select row(platform_invoice_id, paid_on)::text from public.menao_einvoice_cash_items()),
  row(77001::bigint, '2027-10-01'::date)::text, 'payée : « Encaissée » à renvoyer');
select is(public.menao_invoice_upsert(pg_temp.image('in_e2531', '2027-10-02')), 'maj', 'rejouée après l''envoi');
select is((select row(paid_on, (snapshot ->> 'paid_on'))::text from public.menao_invoices_out
  where stripe_id = 'in_e2531'), row('2027-10-01'::date, '2027-10-01')::text, 'déjà partie : image inchangée');

-- ---------- 3. Factures reçues par Menao France ----------
update public.menao_einvoice_account set company_number = '000000002';
create function pg_temp.recevoir(p_id uuid, p_pid text, p_buyer text) returns text language sql as $$
  select public.menao_add_received_invoice(p_id, p_pid, 'facturx', p_id::text || '/original.pdf',
    'application/pdf', p_id::text || '/facture.pdf',
    jsonb_build_object('is_credit_note', false, 'number', 'F-' || p_pid, 'supplier_name', 'Imprimerie 253',
      'supplier_siren', '000000035', 'buyer_siren', p_buyer, 'issued_on', '2027-10-03', 'total_ttc_cents', 31200),
    jsonb_build_object('total_ht_cents', 26000, 'total_tva_cents', 5200))
$$;
select is(pg_temp.recevoir('e2537000-0000-4000-8000-000000000001', '501', '000000002'), 'nouvelle', 'facture reçue');
select is(pg_temp.recevoir('e2537000-0000-4000-8000-000000000002', '501', '000000002'), 'deja', 'rejouée : rien de plus');
select is(pg_temp.recevoir('e2537000-0000-4000-8000-000000000003', '502', '000000099'), 'autre_destinataire',
  'acheteur d''une autre entreprise : écartée');
select is((select row(status, status_to_send)::text from public.menao_invoices_in where platform_invoice_id = '501'),
  row('prise_en_charge', 'recue')::text, 'prise en charge toute seule, statut à renvoyer');
select throws_ok($$ select public.menao_add_received_invoice('e2537000-0000-4000-8000-000000000004', '503', 'facturx',
  'e2537000-0000-4000-8000-000000000001/original.pdf', 'application/pdf',
  'e2537000-0000-4000-8000-000000000001/facture.pdf', '{}', '{}') $$, '22023', 'piece_invalide',
  'chemins : jamais ceux d''une autre facture');

-- ---------- 4. Chez l'artisan relié : la facture de MENAO rangée toute seule ----------
update public.platform_settings set value = 'true' where key = 'factures_electroniques_actives';
select is(public.add_received_einvoice('e2534000-0000-4000-8000-000000000001', 'test', 'm1', 'facturx',
  'e2534000-0000-4000-8000-000000000001/m1/facture.pdf', 'application/pdf',
  'e2534000-0000-4000-8000-000000000001/a-verifier/m1/facture.pdf',
  jsonb_build_object('is_credit_note', false, 'number', 'MENAO-2027-0412', 'supplier_name', 'Menao France',
    'supplier_siren', '000000002', 'buyer_siren', '000000027', 'issued_on', '2027-10-01', 'total_ttc_cents', 42000),
  jsonb_build_object('supplier_name', 'Menao France', 'reference', 'MENAO-2027-0412', 'kind', 'facture',
    'issued_on', '2027-10-01', 'paid', false, 'total_ht_cents', 35000, 'total_tva_cents', 7000,
    'lines', '[]'::jsonb)), 'nouvelle', 'facture de MENAO reçue');
select is((select row(e.category, e.origin, e.paid_on, e.chantier_id)::text from public.expenses e
  where e.artisan_id = 'e2534000-0000-4000-8000-000000000001' and e.reference = 'MENAO-2027-0412'),
  row('abonnements'::public.expense_category, 'facture_electronique'::public.expense_origin,
    '2027-10-01'::date, null::uuid)::text, 'déjà validée : Logiciel et abonnements, payée, sans chantier');
select is((select status from public.received_einvoices where platform_invoice_id = 'm1'), 'validee',
  'registre : validée');
select is((select count(*)::int from public.expense_pieces
  where artisan_id = 'e2534000-0000-4000-8000-000000000001'), 0, 'rien dans « À vérifier »');
select is(public.add_received_einvoice('e2534000-0000-4000-8000-000000000001', 'test', 'm2', 'facturx',
  'e2534000-0000-4000-8000-000000000001/m2/facture.pdf', 'application/pdf',
  'e2534000-0000-4000-8000-000000000001/a-verifier/m2/facture.pdf',
  jsonb_build_object('is_credit_note', false, 'number', 'FA-9', 'supplier_name', 'Négoce',
    'supplier_siren', '000000035', 'buyer_siren', '000000027', 'issued_on', '2027-10-01', 'total_ttc_cents', 1200),
  jsonb_build_object('supplier_name', 'Négoce', 'reference', 'FA-9', 'kind', 'facture',
    'issued_on', '2027-10-01', 'paid', false, 'total_ht_cents', 1000, 'total_tva_cents', 200,
    'lines', '[]'::jsonb)), 'nouvelle', 'facture d''un autre fournisseur');
select is((select count(*)::int from public.expense_pieces
  where artisan_id = 'e2534000-0000-4000-8000-000000000001'), 1, 'elle, reste à vérifier');

-- ---------- 5. Droits ----------
select pg_temp.connecter('e2532000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.menao_invoices_out), 2, 'le patron lit ses factures de MENAO');
select is((select count(*)::int from public.menao_invoices_in), 0, 'ni les factures reçues par MENAO');
select is((select count(*)::int from public.menao_einvoice_account), 0, 'ni le compte de Menao France');
select throws_ok($$ select public.menao_invoice_upsert('{}') $$, '42501', null, 'webhook : clé de service seulement');
select throws_ok($$ select * from public.menao_einvoice_outbox() $$, '42501', null, 'relève : clé de service seulement');
select throws_ok($$ select public.admin_menao_invoice_retry(gen_random_uuid()) $$, '42501', 'acces_refuse',
  'renvoi réservé à l''admin');
reset role;

select pg_temp.connecter('e2532000-0000-4000-8000-000000000004', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.menao_invoices_out), 0, 'rien des factures d''une autre entreprise');
reset role;

set local role anon;
select throws_ok($$ select * from public.menao_invoices_out $$, '42501', null, 'anonyme : refusé');
reset role;

select pg_temp.connecter('e2532000-0000-4000-8000-000000000002', 'comptabilite', 'aal2');
set local role authenticated;
select is((select count(*)::int from public.menao_invoices_out), 2, 'la comptabilité lit les factures envoyées');
select is((select count(*)::int from public.menao_invoices_in), 1, 'et les factures reçues');
reset role;
select pg_temp.connecter('e2532000-0000-4000-8000-000000000002', 'marketing', 'aal2');
set local role authenticated;
select throws_ok($$ select public.admin_menao_invoice_refuse((select id from public.menao_invoices_in limit 1),
  'prix', null) $$, '42501', 'acces_refuse', 'refus réservé à qui tient l''argent');
select throws_ok($$ update public.menao_invoices_out set state = 'encaissee' $$, '42501', null, 'aucune écriture directe');
reset role;

update public.menao_invoices_out set state = 'en_correction', attempts = 5, last_error = 'BR-FR-CO-09'
where stripe_id = 'cn_e2533';
select pg_temp.connecter('e2532000-0000-4000-8000-000000000003', 'admin', 'aal2');
set local role authenticated;
select throws_ok($$ select public.admin_menao_invoice_refuse('e2537000-0000-4000-8000-000000000001', 'nope', null) $$,
  '22023', null, 'refus sans motif connu : refusé');
select lives_ok($$ select public.admin_menao_invoice_refuse('e2537000-0000-4000-8000-000000000001', 'prix',
  'Tarif non conforme au devis') $$, 'l''admin refuse avec un motif');
select lives_ok($$ select public.admin_menao_invoice_retry((select id from public.menao_invoices_out
  where stripe_id = 'cn_e2533')) $$, 'et renvoie une facture corrigée');
select throws_ok($$ select public.admin_menao_invoice_retry((select id from public.menao_invoices_out
  where stripe_id = 'in_e2531')) $$, 'P0001', 'non_renvoyable', 'une facture déposée ne se renvoie pas');
reset role;
select is((select row(status, status_to_send, refusal_reason)::text from public.menao_invoices_in
  where platform_invoice_id = '501'), row('refusee', 'refusee', 'prix')::text, '« Refusée » à renvoyer');
select is((select row(state, attempts)::text from public.menao_invoices_out where stripe_id = 'cn_e2533'),
  row('a_envoyer', 0)::text, 'repart à zéro');
select is((select count(*)::int from public.audit_logs where action like 'factures_menao.%'), 2,
  'gestes de l''admin journalisés');

select * from finish();
rollback;
