-- Lot 122, facture électronique lot E « envoi aux clients pros » (F-317, ADR 0506) : factures à
-- envoyer (client avec SIREN, depuis la liaison, 5 tentatives au plus), « Encaissée » à renvoyer,
-- client sans plateforme déclaré avec les particuliers, mention sous les factures, copie par
-- e-mail, droits (patron, ouvrier, autre entreprise, équipe MENAO). Données fictives (e252…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2522000-0000-4000-8000-000000000001', 'em252.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2522000-0000-4000-8000-000000000002', 'em252.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}'),
  ('e2522000-0000-4000-8000-000000000003', 'em252.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Léo"}'),
  ('e2522000-0000-4000-8000-000000000004', 'em252.equipe@example.test', false, now(), '{"role":"admin"}', '{"first_name":"Equipe"}');

create function pg_temp.connecter(uid uuid, app_role text, niveau text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', niveau, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, assujetti_tva, regime_tva) values
  ('e2524000-0000-4000-8000-000000000001', 'e2522000-0000-4000-8000-000000000001', 'valide', '00000002700011',
   'PLATRERIE 252', '1000', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'reel_simplifie'),
  ('e2524000-0000-4000-8000-000000000002', 'e2522000-0000-4000-8000-000000000002', 'valide', '00000001900018',
   'AUTRE 252', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, 'reel_normal');
insert into public.artisan_members (artisan_id, user_id, role) values
  ('e2524000-0000-4000-8000-000000000001', 'e2522000-0000-4000-8000-000000000003', 'ouvrier');

insert into public.einvoice_connections (artisan_id, env, status, company_id, company_number, company_name,
  connected_at, ereporting_by, ereporting_since) values
  ('e2524000-0000-4000-8000-000000000001', 'sandbox', 'reliee', 301, '000000027', 'PLATRERIE 252',
   '2027-09-01 08:00+02', 'menao', '2027-09-01');

insert into public.clients (id, artisan_id, kind, first_name, last_name, company_name, siren) values
  ('e2525000-0000-4000-8000-000000000001', 'e2524000-0000-4000-8000-000000000001', 'pro', null, null, 'SOCIETE 252', '123456789'),
  ('e2525000-0000-4000-8000-000000000002', 'e2524000-0000-4000-8000-000000000001', 'particulier', 'Ana', 'Test', null, null);

insert into public.invoices (id, artisan_id, client_id, kind, numero, issued_on, total_ht_cents, total_tva_cents,
  total_ttc_cents, vat_breakdown, document, paid_on, payment_method) values
  -- Client pro, depuis la liaison : à envoyer
  ('e2526000-0000-4000-8000-000000000001', 'e2524000-0000-4000-8000-000000000001', 'e2525000-0000-4000-8000-000000000001',
   'libre', 'FAC-2027-9101', '2027-09-03', 100000, 10000, 110000,
   '[{"rateBp":1000,"baseHtCents":100000,"tvaCents":10000}]',
   '{"client":{"company":"SOCIETE 252","siren":"123 456 789"}}', null, null),
  -- Client pro, avant la liaison : jamais
  ('e2526000-0000-4000-8000-000000000002', 'e2524000-0000-4000-8000-000000000001', 'e2525000-0000-4000-8000-000000000001',
   'libre', 'FAC-2027-9102', '2027-08-20', 20000, 4000, 24000,
   '[{"rateBp":2000,"baseHtCents":20000,"tvaCents":4000}]',
   '{"client":{"company":"SOCIETE 252","siren":"123456789"}}', null, null),
  -- Particulier : lot D, jamais ici
  ('e2526000-0000-4000-8000-000000000003', 'e2524000-0000-4000-8000-000000000001', 'e2525000-0000-4000-8000-000000000002',
   'libre', 'FAC-2027-9103', '2027-09-04', 5000, 500, 5500,
   '[{"rateBp":1000,"baseHtCents":5000,"tvaCents":500}]', '{"client":{"first_name":"Ana"}}', null, null),
  -- Client pro, déjà envoyé et payé : « Encaissée » à renvoyer
  ('e2526000-0000-4000-8000-000000000004', 'e2524000-0000-4000-8000-000000000001', 'e2525000-0000-4000-8000-000000000001',
   'libre', 'FAC-2027-9104', '2027-09-05', 30000, 3000, 33000,
   '[{"rateBp":1000,"baseHtCents":30000,"tvaCents":3000}]',
   '{"client":{"company":"SOCIETE 252","siren":"123456789"}}', '2027-09-20', 'virement'),
  -- Client pro sans plateforme : déclaré avec les particuliers
  ('e2526000-0000-4000-8000-000000000005', 'e2524000-0000-4000-8000-000000000001', 'e2525000-0000-4000-8000-000000000001',
   'libre', 'FAC-2027-9105', '2027-09-06', 10000, 1000, 11000,
   '[{"rateBp":1000,"baseHtCents":10000,"tvaCents":1000}]',
   '{"client":{"company":"SOCIETE 252","siren":"123456789"}}', null, null);

insert into public.einvoice_emissions (invoice_id, artisan_id, state, platform_invoice_id, recipient, attempts, sent_at) values
  ('e2526000-0000-4000-8000-000000000004', 'e2524000-0000-4000-8000-000000000001', 'approuvee', 9104,
   '0225:123456789', 1, now()),
  ('e2526000-0000-4000-8000-000000000005', 'e2524000-0000-4000-8000-000000000001', 'sans_plateforme', null,
   null, 1, null);

-- ---------- 1. Relève (clé de service) ----------
select is(app.invoice_client_siren('{"client":{"siren":"123 456 789"}}'), '123456789', 'SIREN sans espaces');
select is(app.invoice_client_siren('{"client":{"siren":"12345"}}'), null, 'SIREN incomplet : pas un client pro');
select is((select string_agg(invoice_id::text, ',') from public.einvoice_outbox(
  'e2524000-0000-4000-8000-000000000001', '2027-09-01')),
  'e2526000-0000-4000-8000-000000000001', 'à envoyer : client pro depuis la liaison, pas encore parti');
insert into public.einvoice_emissions (invoice_id, artisan_id, state, attempts, last_error) values
  ('e2526000-0000-4000-8000-000000000001', 'e2524000-0000-4000-8000-000000000001', 'en_correction', 5, 'BR-FR-CO-09');
select is((select count(*)::int from public.einvoice_outbox('e2524000-0000-4000-8000-000000000001', '2027-09-01')),
  0, '5 tentatives : laissée à l''équipe');
select is((select row(invoice_id, platform_invoice_id, paid_on)::text
  from public.einvoice_cash_items('e2524000-0000-4000-8000-000000000001')),
  row('e2526000-0000-4000-8000-000000000004'::uuid, 9104::bigint, '2027-09-20'::date)::text,
  'payée, au réel : « Encaissée » à renvoyer');
select ok(app.invoice_is_b2c((select i from public.invoices i where id = 'e2526000-0000-4000-8000-000000000005')),
  'sans plateforme : déclarée avec les particuliers');
select ok(not app.invoice_is_b2c((select i from public.invoices i where id = 'e2526000-0000-4000-8000-000000000004')),
  'envoyée : pas déclarée');
select ok(app.invoice_goes_electronic('e2526000-0000-4000-8000-000000000004'), 'copie par e-mail : facture envoyée');
select ok(not app.invoice_goes_electronic('e2526000-0000-4000-8000-000000000005'), 'sans plateforme : pas une copie');
select ok(not app.invoice_goes_electronic('e2526000-0000-4000-8000-000000000003'), 'particulier : pas une copie');
select throws_ok($$ insert into public.einvoice_emissions (invoice_id, artisan_id, state)
  values ('e2526000-0000-4000-8000-000000000003', 'e2524000-0000-4000-8000-000000000001', 'envoyee') $$,
  '23514', null, 'état inconnu refusé');

-- ---------- 2. Le patron ----------
select pg_temp.connecter('e2522000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.einvoice_emissions), 3, 'le patron lit les envois de son entreprise');
select is((public.my_invoice_ereporting() -> 'emissions' -> 'e2526000-0000-4000-8000-000000000004' ->> 'state'),
  'approuvee', 'mention : approuvée');
select is((public.my_invoice_ereporting() -> 'emissions' -> 'e2526000-0000-4000-8000-000000000001' ->> 'state'),
  'en_correction', 'mention : en correction');
select is((public.my_invoice_ereporting() -> 'emissions' -> 'e2526000-0000-4000-8000-000000000002'), null,
  'avant la liaison : aucune mention');
select is((public.my_invoice_ereporting() -> 'invoices' -> 'e2526000-0000-4000-8000-000000000005' ->> 'pro'),
  'false', 'sans plateforme : mention des ventes aux particuliers');
select throws_ok($$ select * from public.einvoice_outbox('e2524000-0000-4000-8000-000000000001', '2027-09-01') $$,
  '42501', null, 'factures à envoyer : clé de service seulement');
select throws_ok($$ select * from public.einvoice_cash_items('e2524000-0000-4000-8000-000000000001') $$,
  '42501', null, '« Encaissée » : clé de service seulement');
select throws_ok($$ update public.einvoice_emissions set state = 'encaissee' $$, '42501', null, 'aucune écriture directe');
select throws_ok($$ select * from public.admin_einvoice_emissions() $$, '42501', 'acces_refuse', 'vue de l''équipe interdite');
select throws_ok($$ select public.admin_einvoice_retry('e2526000-0000-4000-8000-000000000001') $$,
  '42501', 'acces_refuse', 'renvoi réservé à l''équipe');
reset role;

-- ---------- 3. Les autres ----------
select pg_temp.connecter('e2522000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.einvoice_emissions), 0, 'l''ouvrier ne lit pas les envois');
reset role;

select pg_temp.connecter('e2522000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.einvoice_emissions), 0, 'rien de l''autre entreprise');
select is((public.my_invoice_ereporting() -> 'emissions'), '{}'::jsonb, 'ni par la fonction');
reset role;

set local role anon;
select throws_ok($$ select * from public.einvoice_emissions $$, '42501', null, 'anonyme : refusé');
reset role;

-- ---------- 4. L'équipe MENAO ----------
select pg_temp.connecter('e2522000-0000-4000-8000-000000000004', 'admin', 'aal2');
set local role authenticated;
select is((select string_agg(numero, ',' order by numero) from public.admin_einvoice_emissions()),
  'FAC-2027-9101', 'l''équipe voit l''envoi bloqué');
select lives_ok($$ select public.admin_einvoice_retry('e2526000-0000-4000-8000-000000000001') $$, 'et le renvoie');
select throws_ok($$ select public.admin_einvoice_retry('e2526000-0000-4000-8000-000000000004') $$,
  'P0001', 'non_renvoyable', 'une facture déjà déposée ne se renvoie pas');
reset role;
select is((select row(state, attempts)::text from public.einvoice_emissions
  where invoice_id = 'e2526000-0000-4000-8000-000000000001'), row('a_envoyer', 0)::text, 'repart à zéro');
select is((select count(*)::int from public.einvoice_outbox('e2524000-0000-4000-8000-000000000001', '2027-09-01')),
  1, 'de nouveau à envoyer');

select * from finish();
rollback;
