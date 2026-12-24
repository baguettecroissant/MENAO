-- Lot 111 · C2b (F-288, ADR 0483) : factures de situation. Avancement cumulé par partie du devis
-- signé, acomptes repris au prorata, solde qui déduit les situations. Données fictives (e230…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2302000-0000-4000-8000-000000000001', 'sit230.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2302000-0000-4000-8000-000000000002', 'sit230.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2304000-0000-4000-8000-000000000001', 'e2302000-0000-4000-8000-000000000001', 'valide', '00000002700011',
   'PLAQUISTE 230', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2304000-0000-4000-8000-000000000002', 'e2302000-0000-4000-8000-000000000002', 'valide', '00000001900018',
   'AUTRE 230', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2304000-0000-4000-8000-000000000001', 'decennale', 'e2304000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-230', 'Assurances Exemple', 'France métropolitaine', 'valide');

-- Devis de la maquette : quatre parties à 10 % (22 080 € HT, 24 288 € TTC), une option, acompte 30 %.
select pg_temp.connecter('e2302000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Inès","last_name":"Exemple","email":"ines230@example.test"}')::text, true);
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Doublage de 6 appartements')::text, true);
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"autre","designation":"Cloisons","section":"Cloisons","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":960000,"vatRateBp":1000},
  {"type":"autre","designation":"Doublage","section":"Doublage","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":720000,"vatRateBp":1000},
  {"type":"autre","designation":"Faux plafonds","section":"Faux plafonds","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":360000,"vatRateBp":1000},
  {"type":"autre","designation":"Finitions","section":"Finitions","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":168000,"vatRateBp":1000},
  {"type":"autre","designation":"Corniches","section":"Finitions","isOption":true,"quantityMilli":1000,"unit":"forfait","unitPriceHtCents":90000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2, false, 0)', current_setting('test.devis'), current_date + 10),
  'devis envoyé (acompte 30 %)');
reset role;
select public.transition_chantier(current_setting('test.chantier')::uuid, 'devis_signe', '{}');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = 'e2304000/signe.pdf' where id = current_setting('test.devis')::uuid;
select is((select total_ttc_cents from public.quotes where id = current_setting('test.devis')::uuid), 2428800::bigint,
  'devis de 24 288 € TTC, option hors total');
set local role authenticated;

-- ---------- Formule et état du chantier ----------
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"Cloisons": 50}') $$,
  current_setting('test.chantier')), '42501', 'Cette fonction est comprise dans les formules Premium et Ultimate.',
  'formule Base : pas de situation');
reset role;
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2304000-0000-4000-8000-000000000001', 'premium', 'cus_e230', 'sub_e230', 'active');
set local role authenticated;
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"Cloisons": 50}') $$,
  current_setting('test.chantier')), '22023', 'Une situation se fait pendant les travaux, avant la réception',
  'pas avant le début des travaux');

select lives_ok(format($$ select public.artisan_record_settlement('e2309000-0000-4000-8000-0000000000a1', %L, 'acompte', 'cheque', current_date) $$,
  current_setting('test.chantier')), 'acompte de 7 286,40 € reçu par chèque');
reset role;
select public.transition_chantier(current_setting('test.chantier')::uuid, 'date_confirmee', '{}');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'demarrage', '{}');
set local role authenticated;

-- ---------- Situation n° 1 ----------
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"Toiture": 10}') $$,
  current_setting('test.chantier')), '22023', 'Partie inconnue dans l''avancement', 'partie inconnue');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"Cloisons": 120}') $$,
  current_setting('test.chantier')), '22023', 'Avancement invalide : un pourcentage entier de 0 à 100', '120 % refusé');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"Cloisons": 12.5}') $$,
  current_setting('test.chantier')), '22023', 'Avancement invalide : un pourcentage entier de 0 à 100', 'pourcentage entier');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{}') $$,
  current_setting('test.chantier')), '22023', 'Aucun avancement depuis la situation précédente', 'rien de nouveau');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L,
  '{"Cloisons": 100, "Doublage": 100, "Faux plafonds": 100, "Finitions": 100}') $$,
  current_setting('test.chantier')), '22023', 'Le dernier pourcentage se facture avec le solde, à la réception',
  'pas de situation à 100 % partout');

select set_config('test.s1', public.artisan_issue_situation('e2309000-0000-4000-8000-0000000000c1',
  current_setting('test.chantier')::uuid, '{"Cloisons": 50, "Doublage": 25}')::text, true);
-- Travaux faits 6 600 € HT, acompte repris au prorata (× 0,7) : 4 620 € HT, 462 € de TVA.
select results_eq(
  $$ select kind::text, numero ~ '^FAC-[0-9]{4}-[0-9]{4,}$', total_ht_cents, total_tva_cents, total_ttc_cents,
       due_on = (now() at time zone 'Europe/Paris')::date + 30, paid_on is null, (document #>> '{situation,number}')::int,
       (document #>> '{situation,work_ht_cents}')::bigint, (document #>> '{situation,work_percent}')::int
     from public.invoices where id = 'e2309000-0000-4000-8000-0000000000c1' $$,
  $$ values ('situation'::text, true, 462000::bigint, 46200::bigint, 508200::bigint, true, true, 1, 660000::bigint, 29) $$,
  'situation n° 1 : 5 082 € TTC, à régler sous 30 jours');
select is((select jsonb_array_length(document #> '{situation,rows}') from public.invoices where id = 'e2309000-0000-4000-8000-0000000000c1'),
  4, 'une ligne par partie, option exclue');
select is(public.artisan_issue_situation('e2309000-0000-4000-8000-0000000000c1', current_setting('test.chantier')::uuid,
  '{"Cloisons": 90}'), current_setting('test.s1')::jsonb, 'second envoi : rien de plus (idempotent)');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"Cloisons": 40}') $$,
  current_setting('test.chantier')), '22023', 'L''avancement ne peut pas baisser (faites un avoir)', 'pas de baisse');

reset role;
select is(app.quote_balance(current_setting('test.devis')::uuid), 1191960::bigint,
  'reste au solde : total − acompte − situation');
select is((select (m ->> 'montant_cents')::bigint from jsonb_array_elements(app.money_open_items('e2304000-0000-4000-8000-000000000001')) m
  where m ->> 'tranche' = 'situation'), 508200::bigint, 'à encaisser : la situation');
select ok((select not (m ? 'chantier_id') and m ->> 'situation_chantier_id' = current_setting('test.chantier')
    and m ->> 'client' = 'Inès Exemple'
  from jsonb_array_elements(app.money_open_items('e2304000-0000-4000-8000-000000000001')) m
  where m ->> 'tranche' = 'situation'), 'à encaisser : chantier à part, client nommé');
insert into public.payment_reminder_settings (artisan_id, auto) values ('e2304000-0000-4000-8000-000000000001', true);
select lives_ok($$ select app.send_auto_payment_reminders(now() + interval '40 days') $$,
  'relances automatiques : situation ignorée sans erreur');

-- ---------- Règlement, situation n° 2, avoir ----------
set local role authenticated;
select lives_ok($$ select public.artisan_settle_invoice('e2309000-0000-4000-8000-0000000000c1', 'virement', current_date, 'VIR 230') $$,
  'situation n° 1 réglée par virement');
reset role;
select ok((app.money_month('e2304000-0000-4000-8000-000000000001', current_date) ->> 'encaisse_cents')::bigint
  = 728640 + 508200, 'encaissé du mois : acompte et situation');
set local role authenticated;

select set_config('test.s2', public.artisan_issue_situation('e2309000-0000-4000-8000-0000000000c2',
  current_setting('test.chantier')::uuid, '{"Cloisons": 100, "Doublage": 75, "Faux plafonds": 40}')::text, true);
-- Maquette : 9 840 € HT de travaux sur la période, × 0,7 (acompte repris).
select results_eq(
  $$ select total_ht_cents, total_tva_cents, total_ttc_cents, (document #>> '{situation,number}')::int
     from public.invoices where id = 'e2309000-0000-4000-8000-0000000000c2' $$,
  $$ values (688800::bigint, 68880::bigint, 757680::bigint, 2) $$,
  'situation n° 2 : seulement la différence');

select lives_ok($$ select public.artisan_issue_credit_note('e2309000-0000-4000-8000-0000000000d1',
  'e2309000-0000-4000-8000-0000000000c2', 11000, 'Plafond refait à nos frais') $$, 'avoir partiel sur la situation n° 2');
reset role;
select is(app.quote_balance(current_setting('test.devis')::uuid), 434280::bigint,
  'l''avoir sur une situation ne change pas le solde');
select is((select (m ->> 'montant_cents')::bigint from jsonb_array_elements(app.money_open_items('e2304000-0000-4000-8000-000000000001')) m
  where m ->> 'invoice_id' = 'e2309000-0000-4000-8000-0000000000c2'), 746680::bigint,
  'à encaisser : situation n° 2 moins l''avoir');

-- ---------- Réception et solde ----------
set local role authenticated;
select lives_ok(format('select public.artisan_declare_finished(%L)', current_setting('test.chantier')), 'travaux terminés');
select is(public.artisan_record_reception(current_setting('test.chantier')::uuid, current_date),
  'receptionne'::public.chantier_status, 'réception notée');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"Finitions": 50}') $$,
  current_setting('test.chantier')), '22023', 'Une situation se fait pendant les travaux, avant la réception',
  'plus de situation après la réception');
select set_config('test.solde', (public.artisan_record_settlement('e2309000-0000-4000-8000-0000000000a3',
  current_setting('test.chantier')::uuid, 'solde', 'virement', current_date) ->> 'invoice_id'), true);
select results_eq(
  $$ select kind::text, total_ht_cents, total_tva_cents, total_ttc_cents, jsonb_array_length(document -> 'deposits')
     from public.invoices where id = current_setting('test.solde')::uuid $$,
  $$ values ('solde'::text, 394800::bigint, 39480::bigint, 434280::bigint, 3) $$,
  'facture de solde : acompte et deux situations déduits, pas l''avoir sur situation');

-- ---------- Garde-fous ----------
select pg_temp.connecter('e2302000-0000-4000-8000-000000000002', 'artisan');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"Cloisons": 50}') $$,
  current_setting('test.chantier')), '42501', null, 'un autre artisan ne fait pas de situation');
select is((select count(*)::int from public.invoices where kind = 'situation'), 0, 'ni ne voit les situations');
reset role;
select throws_ok($$ insert into public.invoices (artisan_id, kind, numero, issued_on, total_ht_cents, total_tva_cents,
    total_ttc_cents, vat_breakdown, document)
  values ('e2304000-0000-4000-8000-000000000001', 'situation', 'FAC-2026-9999', current_date, 1, 0, 1, '[]', '{}') $$,
  '23514', null, 'une situation est toujours rattachée au devis et au chantier');

select * from finish();
rollback;
