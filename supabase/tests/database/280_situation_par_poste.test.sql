-- F-416 (ADR 0585) : facture de situation poste par poste. Mêmes montants que @menao/core
-- (test/situation-lines.test.ts). Données fictives (e280…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2802000-0000-4000-8000-000000000001', 'sit280.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}');
create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2804000-0000-4000-8000-000000000001', 'e2802000-0000-4000-8000-000000000001', 'valide', '00000002800001',
   'PLAQUISTE 280', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2804000-0000-4000-8000-000000000001', 'decennale', 'e2804000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-280', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2804000-0000-4000-8000-000000000001', 'premium', 'cus_e280', 'sub_e280', 'active');

-- Deux lots, une option et un poste compris à 0 € ; retenue de garantie de 5 %, acompte de 30 %.
select pg_temp.connecter('e2802000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select ok(public.situation_by_line(), 'la base accepte le poste par poste');
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Inès","last_name":"Exemple","email":"ines280@example.test"}')::text, true);
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Groupe scolaire fictif')::text, true);
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"autre","designation":"4.1 Cloison 72/48","section":"LOT 04","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":333333,"vatRateBp":2000},
  {"type":"autre","designation":"4.2 Doublage","section":"LOT 04","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":111117,"vatRateBp":2000},
  {"type":"autre","designation":"6.1 Sol PVC","section":"LOT 06","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":77777,"vatRateBp":2000},
  {"type":"autre","designation":"6.2 Plinthes","section":"LOT 06","isOption":true,"quantityMilli":1000,"unit":"forfait","unitPriceHtCents":50000,"vatRateBp":2000},
  {"type":"autre","designation":"6.3 Nettoyage compris","section":"LOT 06","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":0,"vatRateBp":2000}
]$j$::jsonb)::text, true);
select lives_ok(format($$ select public.artisan_set_quote_retention(%L, 'retenue', 5) $$, current_setting('test.devis')),
  'retenue de garantie de 5 %');
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2, false, 0)', current_setting('test.devis'), current_date + 10),
  'devis envoyé (acompte 30 %)');
reset role;
select public.transition_chantier(current_setting('test.chantier')::uuid, 'devis_signe', '{}');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = 'e2804000/signe.pdf' where id = current_setting('test.devis')::uuid;
select is((select total_ttc_cents from public.quotes where id = current_setting('test.devis')::uuid), 626672::bigint, 'devis de 6 266,72 € TTC');
set local role authenticated;
select lives_ok(format($$ select public.artisan_record_settlement('e2809000-0000-4000-8000-0000000000a1', %L, 'acompte', 'cheque', current_date) $$,
  current_setting('test.chantier')), 'acompte reçu');
reset role;
select is((select amount_cents::bigint from public.payments where quote_id = current_setting('test.devis')::uuid), 188001::bigint, 'acompte de 1 880,01 €, arrondi à l''unité inférieure');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'date_confirmee', '{}');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'demarrage', '{}');
set local role authenticated;

-- ---------- Refus ----------
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"ligne:4": 10}') $$,
  current_setting('test.chantier')), '22023', 'Partie inconnue dans l''avancement', 'une option n''avance pas');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"ligne:9": 10}') $$,
  current_setting('test.chantier')), '22023', 'Partie inconnue dans l''avancement', 'poste inconnu');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"ligne:1": 101}') $$,
  current_setting('test.chantier')), '22023', 'Avancement invalide : un pourcentage entier de 0 à 100', '101 % refusé');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"ligne:1": 0}') $$,
  current_setting('test.chantier')), '22023', 'Aucun avancement depuis la situation précédente', 'rien de fait');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"ligne:1": 100, "ligne:2": 100, "ligne:3": 100}') $$,
  current_setting('test.chantier')), '22023', 'Le dernier pourcentage se facture avec le solde, à la réception',
  'tout fait : c''est le solde, sans attendre le poste à 0 €');

-- ---------- Situation n° 1 : trois avancements différents ----------
select lives_ok(format($$ select public.artisan_issue_situation('e2809000-0000-4000-8000-0000000000c1', %L,
  '{"ligne:1": 33, "ligne:2": 67, "ligne:3": 1}') $$, current_setting('test.chantier')), 'situation n° 1');
select results_eq(
  $$ select total_ht_cents, total_tva_cents, retention_cents, (document #>> '{situation,work_ht_cents}')::bigint,
       (document #>> '{situation,work_percent}')::int
     from public.invoices where id = 'e2809000-0000-4000-8000-0000000000c1' $$,
  $$ values (129658::bigint, 25932::bigint, 11114::bigint, 185226::bigint, 35) $$,
  'mêmes montants que le calcul du site, retenue comprise');
select is((select document #> '{situation,progress}' from public.invoices where id = 'e2809000-0000-4000-8000-0000000000c1'),
  '{"LOT 04": 41, "LOT 06": 1, "ligne:1": 33, "ligne:2": 67, "ligne:3": 1}'::jsonb,
  'avancement de chaque poste, et moyenne de chaque partie');
select results_eq(
  $$ select x ->> 'designation', (x ->> 'ht_cents')::bigint, (x ->> 'percent')::int, (x ->> 'work_ht_cents')::bigint, (x ->> 'previous_ht_cents')::bigint
     from public.invoices i, jsonb_array_elements(i.document #> '{situation,lines}') with ordinality t(x, n)
     where i.id = 'e2809000-0000-4000-8000-0000000000c1' order by n $$,
  $$ values ('4.1 Cloison 72/48'::text, 333333::bigint, 33, 110000::bigint, 0::bigint),
       ('4.2 Doublage', 111117, 67, 74448, 0), ('6.1 Sol PVC', 77777, 1, 778, 0) $$,
  'tableau joint : marché, avancement, fait ; ni option ni poste à 0 €');
select is((select sum((r ->> 'period_ht_cents')::bigint) from public.invoices i, jsonb_array_elements(i.document #> '{situation,rows}') r
  where i.id = 'e2809000-0000-4000-8000-0000000000c1')::bigint, 185226::bigint, 'les parties font le total des postes');

-- ---------- Situation n° 2 : partie avancée d'un bloc (application déjà installée) ----------
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"ligne:2": 60}') $$,
  current_setting('test.chantier')), '22023', 'L''avancement ne peut pas baisser (faites un avoir)', 'un poste ne recule pas');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"LOT 04": 41, "LOT 06": 1}') $$,
  current_setting('test.chantier')), '22023', 'Aucun avancement depuis la situation précédente', 'moyenne inchangée : rien de fait');
select lives_ok(format($$ select public.artisan_issue_situation('e2809000-0000-4000-8000-0000000000c2', %L,
  '{"LOT 04": 50, "LOT 06": 1}') $$, current_setting('test.chantier')), 'situation n° 2');
select results_eq(
  $$ select total_ht_cents, total_tva_cents, retention_cents, document #> '{situation,progress}'
     from public.invoices where id = 'e2809000-0000-4000-8000-0000000000c2' $$,
  $$ values (39667::bigint, 7933::bigint, 3400::bigint,
       '{"LOT 04": 54, "LOT 06": 1, "ligne:1": 50, "ligne:2": 67, "ligne:3": 1}'::jsonb) $$,
  'le poste en retard rattrape, l''autre ne recule pas');

-- ---------- Situation n° 3, puis reste au solde ----------
select lives_ok(format($$ select public.artisan_issue_situation('e2809000-0000-4000-8000-0000000000c3', %L,
  '{"ligne:1": 100, "ligne:2": 100, "ligne:3": 40}') $$, current_setting('test.chantier')), 'situation n° 3');
select results_eq(
  $$ select total_ht_cents, total_tva_cents, retention_cents, (document #>> '{situation,lines,0,previous_ht_cents}')::bigint
     from public.invoices where id = 'e2809000-0000-4000-8000-0000000000c3' $$,
  $$ values (163568::bigint, 32714::bigint, 14020::bigint, 166667::bigint) $$,
  'seulement la différence, avec le déjà facturé de chaque poste');
reset role;
select is(app.quote_balance(current_setting('test.devis')::uuid),
  626672 - 188001 - (select sum(total_ttc_cents) from public.invoices where quote_id = current_setting('test.devis')::uuid and kind = 'situation')::bigint,
  'reste au solde : total − acompte − situations');

-- ---------- Droits ----------
select is(has_function_privilege('anon', 'public.situation_by_line()', 'execute'), false, 'rien pour un visiteur');
select is(has_function_privilege('authenticated', 'app.situation_done(bigint, integer, boolean)', 'execute'), false, 'calcul interne');

select * from finish();
rollback;
