-- Lot 121, facture électronique lot D « ventes aux particuliers » (F-315, ADR 0505) : choix du
-- déclarant par le patron seul, éléments à transmettre (ventes, encaissements, avoirs ; clients pros
-- exclus ; rien avant la date de départ ; jamais deux fois), mention sous les factures, vue de
-- l'équipe MENAO. Données fictives (e251…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2512000-0000-4000-8000-000000000001', 'er251.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2512000-0000-4000-8000-000000000002', 'er251.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}'),
  ('e2512000-0000-4000-8000-000000000003', 'er251.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Léo"}'),
  ('e2512000-0000-4000-8000-000000000004', 'er251.equipe@example.test', false, now(), '{"role":"admin"}', '{"first_name":"Equipe"}'),
  ('e2512000-0000-4000-8000-000000000005', 'er251.client@example.test', false, now(), '{"role":"particulier"}', '{"first_name":"Ana"}');

create function pg_temp.connecter(uid uuid, app_role text, niveau text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', niveau, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, assujetti_tva, regime_tva) values
  ('e2514000-0000-4000-8000-000000000001', 'e2512000-0000-4000-8000-000000000001', 'valide', '00000002700011',
   'PLATRERIE 251', '1000', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'reel_simplifie'),
  ('e2514000-0000-4000-8000-000000000002', 'e2512000-0000-4000-8000-000000000002', 'valide', '00000001900018',
   'AUTRE 251', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, 'reel_normal');
insert into public.artisan_members (artisan_id, user_id, role) values
  ('e2514000-0000-4000-8000-000000000001', 'e2512000-0000-4000-8000-000000000003', 'ouvrier');

insert into public.einvoice_connections (artisan_id, env, status, company_id, company_number, company_name) values
  ('e2514000-0000-4000-8000-000000000001', 'sandbox', 'reliee', 201, '000000027', 'PLATRERIE 251'),
  ('e2514000-0000-4000-8000-000000000002', 'sandbox', 'deliee', 202, '000000019', 'AUTRE 251');

insert into public.clients (id, artisan_id, kind, first_name, last_name, company_name, siren) values
  ('e2515000-0000-4000-8000-000000000001', 'e2514000-0000-4000-8000-000000000001', 'particulier', 'Ana', 'Test', null, null),
  ('e2515000-0000-4000-8000-000000000002', 'e2514000-0000-4000-8000-000000000001', 'pro', null, null, 'SOCIETE 251', '123456789');

-- Factures libres (le document figé porte le client, et le SIREN pour un client pro).
insert into public.invoices (id, artisan_id, client_id, kind, numero, issued_on, total_ht_cents, total_tva_cents,
  total_ttc_cents, vat_breakdown, document, paid_on, payment_method) values
  -- Particulier, travaux, réglée par virement
  ('e2516000-0000-4000-8000-000000000001', 'e2514000-0000-4000-8000-000000000001', 'e2515000-0000-4000-8000-000000000001',
   'libre', 'FAC-2027-9001', '2027-09-03', 100000, 10000, 110000,
   '[{"rateBp":1000,"baseHtCents":100000,"tvaCents":10000}]', '{"client":{"first_name":"Ana"}}', '2027-09-10', 'virement'),
  -- Particulier, fournitures seules, réglée : vente sans encaissement à déclarer
  ('e2516000-0000-4000-8000-000000000002', 'e2514000-0000-4000-8000-000000000001', 'e2515000-0000-4000-8000-000000000001',
   'libre', 'FAC-2027-9002', '2027-09-04', 5000, 1000, 6000,
   '[{"rateBp":2000,"baseHtCents":5000,"tvaCents":1000}]',
   '{"client":{"first_name":"Ana"},"lines":[{"type":"materiel"}]}', '2027-09-05', 'cheque'),
  -- Client pro : lot E, jamais ici
  ('e2516000-0000-4000-8000-000000000003', 'e2514000-0000-4000-8000-000000000001', 'e2515000-0000-4000-8000-000000000002',
   'libre', 'FAC-2027-9003', '2027-09-05', 20000, 4000, 24000,
   '[{"rateBp":2000,"baseHtCents":20000,"tvaCents":4000}]', '{"client":{"company":"SOCIETE 251","siren":"123456789"}}', null, null),
  -- Avant la date de départ
  ('e2516000-0000-4000-8000-000000000004', 'e2514000-0000-4000-8000-000000000001', 'e2515000-0000-4000-8000-000000000001',
   'libre', 'FAC-2027-9004', '2027-08-20', 1000, 100, 1100,
   '[{"rateBp":1000,"baseHtCents":1000,"tvaCents":100}]', '{"client":{"first_name":"Ana"}}', null, null);
-- Avoir sur la première facture
insert into public.invoices (id, artisan_id, client_id, kind, numero, issued_on, total_ht_cents, total_tva_cents,
  total_ttc_cents, vat_breakdown, document, credited_invoice_id, reason) values
  ('e2516000-0000-4000-8000-000000000005', 'e2514000-0000-4000-8000-000000000001', 'e2515000-0000-4000-8000-000000000001',
   'avoir', 'AV-2027-9001', '2027-09-12', 10000, 1000, 11000,
   '[{"rateBp":1000,"baseHtCents":10000,"tvaCents":1000}]', '{"client":{"first_name":"Ana"}}',
   'e2516000-0000-4000-8000-000000000001', 'Geste commercial');

-- ---------- 1. Éléments à transmettre (clé de service) ----------
create temp table er as
  select * from public.ereporting_items('e2514000-0000-4000-8000-000000000001', '2027-09-01', true);
select is((select count(*)::int from er), 4, 'trois ventes et un encaissement');
select is((select string_agg(external_id, ',' order by external_id) from er where kind = 'transaction'),
  'tx-e2516000-0000-4000-8000-000000000001,tx-e2516000-0000-4000-8000-000000000002,tx-e2516000-0000-4000-8000-000000000005',
  'ventes aux particuliers, avoir compris ; client pro et facture antérieure exclus');
select is((select sign from er where external_id = 'tx-e2516000-0000-4000-8000-000000000005'), -1, 'avoir : vente négative');
select is((select category from er where external_id = 'tx-e2516000-0000-4000-8000-000000000002'), 'biens',
  'fournitures seules : livraison de biens');
select is((select row(report_date, amount_cents)::text from er where kind = 'payment'),
  row('2027-09-10'::date, 110000::bigint)::text, 'encaissement des travaux, à la date du règlement');
select is((select count(*)::int from public.ereporting_items('e2514000-0000-4000-8000-000000000001', '2027-09-01', false)
  where kind = 'payment'), 0, 'option sur les débits ou franchise : pas d''encaissement');
select is((select count(*)::int from public.ereporting_items('e2514000-0000-4000-8000-000000000001', '2027-09-11', true)),
  1, 'rien avant la date de départ');

-- Transmis une fois : plus jamais ; refusé 5 fois : laissé à l'équipe.
insert into public.einvoice_reports (artisan_id, external_id, kind, invoice_id, report_date, platform_id, data_status, sent_at, attempts) values
  ('e2514000-0000-4000-8000-000000000001', 'tx-e2516000-0000-4000-8000-000000000001', 'transaction',
   'e2516000-0000-4000-8000-000000000001', '2027-09-03', 9001, 'pending', now(), 1);
insert into public.einvoice_reports (artisan_id, external_id, kind, invoice_id, report_date, attempts, last_error) values
  ('e2514000-0000-4000-8000-000000000001', 'tx-e2516000-0000-4000-8000-000000000002', 'transaction',
   'e2516000-0000-4000-8000-000000000002', '2027-09-04', 5, 'requete');
select is((select count(*)::int from public.ereporting_items('e2514000-0000-4000-8000-000000000001', '2027-09-01', true)),
  2, 'déjà transmis ou trop refusé : écarté');
select throws_ok($$ insert into public.einvoice_reports (artisan_id, external_id, kind, report_date)
  values ('e2514000-0000-4000-8000-000000000001', 'facture-1', 'transaction', '2027-09-01') $$,
  '23514', null, 'identifiant au format attendu');

-- ---------- 2. Le patron ----------
select pg_temp.connecter('e2512000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((public.my_einvoice_connection() ->> 'ereporting_by'), null, 'pas encore répondu');
select is(public.artisan_set_ereporting('menao') ->> 'ereporting_by', 'menao', 'MENAO déclare');
select ok((public.my_einvoice_connection() ->> 'ereporting_since') is not null, 'depuis aujourd''hui');
select throws_ok($$ select public.artisan_set_ereporting('banque') $$, '22023', 'choix_invalide', 'choix inconnu refusé');
select is((select count(*)::int from public.einvoice_reports), 2, 'le patron lit les éléments de son entreprise');
select is((public.my_invoice_ereporting() -> 'invoices' -> 'e2516000-0000-4000-8000-000000000001' ->> 'status'),
  'pending', 'mention : transmise');
select is((public.my_invoice_ereporting() -> 'invoices' -> 'e2516000-0000-4000-8000-000000000002' ->> 'status'),
  'echec', 'mention : en correction');
select is((public.my_invoice_ereporting() -> 'invoices' -> 'e2516000-0000-4000-8000-000000000003' ->> 'pro'),
  'true', 'mention : client pro');
select is((public.my_einvoice_connection() ->> 'reports_in_correction')::int, 1, 'un élément en correction');
select throws_ok($$ select * from public.ereporting_items('e2514000-0000-4000-8000-000000000001', '2027-09-01', true) $$,
  '42501', null, 'éléments à transmettre : clé de service seulement');
select throws_ok($$ insert into public.einvoice_reports (artisan_id, external_id, kind, report_date)
  values ('e2514000-0000-4000-8000-000000000001', 'tx-e2516000-0000-4000-8000-000000000004', 'transaction', '2027-09-01') $$,
  '42501', null, 'aucune écriture directe');
select throws_ok($$ select * from public.admin_einvoice_connections() $$, '42501', 'acces_refuse', 'vue de l''équipe interdite');
select is(public.artisan_set_ereporting('autre') ->> 'ereporting_by', 'autre', 'un autre déclare');
select is((public.my_invoice_ereporting() -> 'invoices'), '{}'::jsonb, 'plus de mention');
reset role;
select is((select ereporting_since from public.einvoice_connections
  where artisan_id = 'e2514000-0000-4000-8000-000000000001'), null, 'date de départ effacée');

-- ---------- 3. Les autres ----------
select pg_temp.connecter('e2512000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select throws_ok($$ select public.artisan_set_ereporting('menao') $$, '22023', 'non_reliee', 'entreprise déliée : rien à choisir');
select is((select count(*)::int from public.einvoice_reports), 0, 'rien de l''autre entreprise');
reset role;

select pg_temp.connecter('e2512000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select throws_ok($$ select public.artisan_set_ereporting('menao') $$, '42501', 'acces_refuse', 'l''ouvrier ne choisit pas');
select is((select count(*)::int from public.einvoice_reports), 0, 'ni ne lit les éléments');
reset role;

select pg_temp.connecter('e2512000-0000-4000-8000-000000000005', 'particulier');
set local role authenticated;
select is((select count(*)::int from public.einvoice_reports), 0, 'le particulier ne voit rien');
select is(public.my_invoice_ereporting(), null, 'ni par la fonction');
reset role;

set local role anon;
select throws_ok($$ select * from public.einvoice_reports $$, '42501', null, 'anonyme : refusé');
reset role;

-- ---------- 4. L'équipe MENAO ----------
select pg_temp.connecter('e2512000-0000-4000-8000-000000000004', 'admin', 'aal2');
set local role authenticated;
select is((select row(reports_sent, reports_failed)::text from public.admin_einvoice_connections()
  where artisan_id = 'e2514000-0000-4000-8000-000000000001'), row(1::bigint, 1::bigint)::text,
  'l''équipe voit les éléments transmis et en correction');
select is((select count(*)::int from public.einvoice_reports
  where artisan_id = 'e2514000-0000-4000-8000-000000000001'), 2, 'et les lit');
reset role;

select * from finish();
rollback;
