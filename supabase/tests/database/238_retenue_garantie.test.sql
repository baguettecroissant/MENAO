-- Lot 114 (F-299, ADR 0492) : retenue de garantie. Option du devis (1 à 5 %, ou caution), retenue
-- figée sur la situation et le solde (jamais sur l'acompte), total exact, somme due nette, argent du
-- chantier, date de réception saisie, alertes J-30 et jour J une seule fois, « Réclamer » (e-mail
-- avec le lien), réserve du client (bloque, artisan prévenu), « Réserve levée », paiement par
-- carte sans nouvelle facture, droits de chaque rôle. Données fictives (e238…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2381000-0000-4000-8000-000000000001', 'rg238.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie"}'),
  ('e2382000-0000-4000-8000-000000000001', 'rg238.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2382000-0000-4000-8000-000000000002', 'rg238.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}'),
  ('e2382000-0000-4000-8000-000000000003', 'rg238.chef@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Chef"}');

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
  ('e2384000-0000-4000-8000-000000000001', 'e2382000-0000-4000-8000-000000000001', 'valide', '00000002700037',
   'PLATRERIE 238', 'LB Exemple', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'acct_e238', true),
  ('e2384000-0000-4000-8000-000000000002', 'e2382000-0000-4000-8000-000000000002', 'valide', '00000001900000',
   'AUTRE 238', null, '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, 'acct_e238b', true);
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2384000-0000-4000-8000-000000000001', 'e2382000-0000-4000-8000-000000000003', 'chef',
   'e2382000-0000-4000-8000-000000000001');
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2384000-0000-4000-8000-000000000001', 'decennale', 'e2384000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-238', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2384000-0000-4000-8000-000000000001', 'premium', 'cus_e238', 'sub_e238', 'active');

-- ---------- Devis de 6 600 € TTC (deux parties), option « Retenue de garantie » ----------
select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple","email":"helene238@example.test"}')::text, true);
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Rénovation du séjour')::text, true);
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"autre","designation":"Cloisons","section":"Cloisons","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":300000,"vatRateBp":1000},
  {"type":"autre","designation":"Peinture","section":"Peinture","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":300000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select is((select retention_mode from public.quotes where id = current_setting('test.devis')::uuid), null,
  'option éteinte par défaut');
select throws_ok(format($$ select public.artisan_set_quote_retention(%L, 'retenue', 6) $$, current_setting('test.devis')),
  '22023', 'Retenue de garantie : de 1 à 5 %', 'plafond de 5 %');
select throws_ok(format($$ select public.artisan_set_quote_retention(%L, 'autre', null) $$, current_setting('test.devis')),
  '22023', 'Retenue de garantie invalide', 'mode inconnu refusé');
select lives_ok(format($$ select public.artisan_set_quote_retention(%L, 'caution', 5) $$, current_setting('test.devis')),
  'caution bancaire');
select results_eq(format($$ select retention_mode, retention_percent from public.quotes where id = %L $$, current_setting('test.devis')),
  $$ values ('caution'::text, null::smallint) $$, 'caution : aucun taux');
select lives_ok(format($$ select public.artisan_set_quote_retention(%L, null, null) $$, current_setting('test.devis')),
  'option retirée');
select lives_ok(format($$ select public.artisan_set_quote_retention(%L, 'retenue', 5) $$, current_setting('test.devis')),
  'retenue de 5 %');
reset role;
select is(app.quote_live_document(current_setting('test.devis')::uuid) #> '{quote,retention}',
  '{"mode": "retenue", "percent": 5, "amount_cents": 33000}'::jsonb, 'devis : retenue annoncée (330 €)');
set local role authenticated;
select pg_temp.connecter('e2382000-0000-4000-8000-000000000003', 'artisan');
select throws_ok(format($$ select public.artisan_set_quote_retention(%L, 'retenue', 5) $$, current_setting('test.devis')),
  '42501', 'Brouillon introuvable', 'le chef d''équipe ne change pas l''option');
select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.devis'), current_date + 10),
  'devis envoyé (acompte 30 %)');
select is((select document #>> '{quote,retention,amount_cents}' from public.quotes where id = current_setting('test.devis')::uuid),
  '33000', 'retenue figée dans le devis envoyé');
select set_config('test.lien', public.artisan_quote_link(current_setting('test.devis')::uuid), true);
reset role;

select public.transition_chantier(current_setting('test.chantier')::uuid, 'devis_signe', '{}');
update public.quotes set status = 'signe', signed_at = now() - interval '1 day', signed_pdf_path = 'e2384000/signe.pdf'
where id = current_setting('test.devis')::uuid;

-- ---------- Acompte : jamais retenu ----------
select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format($$ select public.artisan_record_settlement(gen_random_uuid(), %L, 'acompte', 'virement', current_date, null) $$,
  current_setting('test.chantier')), 'acompte noté (1 980 €)');
reset role;
select results_eq(
  $$ select i.retention_cents, i.document #> '{invoice,retention}' from public.invoices i
     join public.payments p on p.id = i.payment_id where p.chantier_id = current_setting('test.chantier')::uuid $$,
  $$ values (0::bigint, null::jsonb) $$, 'facture d''acompte : rien de retenu');

-- ---------- Situation n° 1 à 40 % : 5 % des travaux facturés (2 640 €) = 132 € ----------
select public.transition_chantier(current_setting('test.chantier')::uuid, 'date_confirmee', '{}');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'demarrage', '{}');
select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format($$ select public.artisan_issue_situation('e2389000-0000-4000-8000-0000000000c1', %L,
  '{"Cloisons": 40, "Peinture": 40}') $$, current_setting('test.chantier')), 'situation n° 1 émise');
reset role;
select set_config('test.sit', 'e2389000-0000-4000-8000-0000000000c1', true);
select results_eq(
  $$ select total_ttc_cents, retention_cents, document #> '{invoice,retention}' from public.invoices
     where id = current_setting('test.sit')::uuid $$,
  $$ values (184800::bigint, 13200::bigint,
       '{"mode": "retenue", "cents": 13200, "final": false, "percent": 5, "cumulative_cents": 13200}'::jsonb) $$,
  'situation : la facture garde son total (1 848 €), 132 € retenus, cumul figé');
select is(app.situation_work_ttc_cents(current_setting('test.devis')::uuid, '{"Cloisons": 40, "Peinture": 40}'),
  264000::bigint, 'travaux TTC facturés à date : 2 640 €');
select results_eq(
  $$ select (x ->> 'montant_cents')::bigint from jsonb_array_elements(app.money_open_items('e2384000-0000-4000-8000-000000000001')) x
     where x ->> 'tranche' = 'situation' $$,
  $$ values (171600::bigint) $$, 'à encaisser : le net à payer (1 716 €)');
select is((select (data ->> 'montant')::bigint from public.notifications
  where client_id = current_setting('test.client')::uuid and data ->> 'moment' = 'facture'), 171600::bigint,
  'e-mail de la situation : le net à payer');
set local role anon;
select pg_temp.anonyme();
select results_eq(
  $$ select v #>> '{due,tranche}', (v #>> '{due,montant_cents}')::bigint, v #>> '{retention,state}',
       (v #>> '{retention,retained_cents}')::bigint, (v #>> '{retention,total_cents}')::bigint
     from (select public.client_link_payment(current_setting('test.lien')) as v) x $$,
  $$ values ('situation'::text, 171600::bigint, 'en_cours'::text, 13200::bigint, 33000::bigint) $$,
  'lien : la situation nette, la retenue à part (132 € retenus, 330 € au total)');
select throws_ok(format('select public.client_report_retention_reserve(%L, %L)', current_setting('test.lien'), 'ok'),
  '22023', null, 'réserve trop courte refusée');
reset role;
select is((select percent from public.chantier_retentions where chantier_id = current_setting('test.chantier')::uuid),
  5::smallint, 'suivi de la retenue créé avec la première retenue');

select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format($$ select public.artisan_settle_invoice(%L, 'virement', current_date, null) $$, current_setting('test.sit')),
  'situation réglée (net)');
reset role;

-- ---------- Réception sans PV, puis le solde complète : 330 € au total ----------
select public.transition_chantier(current_setting('test.chantier')::uuid, 'fin_declaree', '{}');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'pv_sans_reserves', '{}');
select is(app.quote_balance(current_setting('test.devis')::uuid), 277200::bigint, 'reste à facturer : 2 772 €');
select is(app.balance_due_cents(current_setting('test.devis')::uuid), 257400::bigint, 'solde dû : 2 772 − 198 = 2 574 €');
select results_eq(
  $$ select (x ->> 'montant_cents')::bigint from jsonb_array_elements(app.money_open_items('e2384000-0000-4000-8000-000000000001')) x
     where x ->> 'tranche' = 'solde' $$,
  $$ values (257400::bigint) $$, 'à encaisser : le solde net');
select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format($$ select public.artisan_record_settlement(gen_random_uuid(), %L, 'solde', 'virement', current_date, null) $$,
  current_setting('test.chantier')), 'solde noté');
reset role;
select results_eq(
  $$ select i.total_ttc_cents, i.retention_cents, p.amount_cents, (i.document #>> '{invoice,retention,cumulative_cents}')::bigint,
       (i.document #>> '{invoice,retention,final}')::boolean, (i.document #>> '{invoice,retention,base_cents}')::bigint
     from public.invoices i join public.payments p on p.id = i.payment_id
     where p.chantier_id = current_setting('test.chantier')::uuid and p.kind = 'solde' $$,
  $$ values (277200::bigint, 19800::bigint, 257400::bigint, 33000::bigint, true, 660000::bigint) $$,
  'facture de solde : total 2 772 €, complément 198 €, total retenu exactement 330 €');
select is((select status::text from public.chantiers where id = current_setting('test.chantier')::uuid), 'cloture',
  'chantier clôturé');
select is(app.quote_balance(current_setting('test.devis')::uuid), 0::bigint, 'plus rien à facturer');
select results_eq(
  $$ select (s ->> 'collected_cents')::bigint, (s ->> 'balance_cents')::bigint, s #>> '{retention,state}',
       (s #>> '{retention,held_cents}')::bigint, (s #>> '{retention,balance_retention_cents}')::bigint
     from (select app.chantier_money_summary_of(current_setting('test.chantier')::uuid) as s) x $$,
  $$ values (627000::bigint, 0::bigint, 'en_cours'::text, 33000::bigint, 0::bigint) $$,
  'argent du chantier : 6 270 € encaissés, 330 € retenus à part, rien d''impayé');
select is((select count(*)::int from jsonb_array_elements(app.money_open_items('e2384000-0000-4000-8000-000000000001'))), 0,
  'la retenue n''est pas « à encaisser » avant d''être réclamée');
select ok(not app.remind_payment('e2384000-0000-4000-8000-000000000001', current_setting('test.chantier')::uuid,
  'retenue', 'auto', 7::smallint, now()), 'aucune relance de la retenue avant l''échéance');

-- ---------- Date de réception saisie (pas de PV), échéance et alertes ----------
select pg_temp.connecter('e2382000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.chantier_retentions), 1, 'le chef d''équipe voit la retenue');
select throws_ok(format('select public.artisan_set_retention_reception(%L, current_date)', current_setting('test.chantier')),
  '42501', null, 'seul le patron saisit la date');
select pg_temp.connecter('e2382000-0000-4000-8000-000000000002', 'artisan');
select is((select count(*)::int from public.chantier_retentions), 0, 'un autre artisan ne voit rien');
select pg_temp.connecter('e2381000-0000-4000-8000-000000000001', 'particulier');
select is((select count(*)::int from public.chantier_retentions), 0, 'un particulier étranger ne voit rien');
select throws_ok(format('select public.particulier_report_retention_reserve(%L, %L)', current_setting('test.chantier'), 'Porte'),
  '42501', 'Chantier introuvable', 'pas de réserve sur le chantier d''un autre');
select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
select throws_ok(format('select public.artisan_set_retention_reception(%L, (now() at time zone ''Europe/Paris'')::date + 1)', current_setting('test.chantier')),
  '22023', null, 'pas de date dans le futur');
select is(public.artisan_set_retention_reception(current_setting('test.chantier')::uuid, current_date - 10),
  (current_date - 10 + interval '1 year')::date, 'libérable un an après la réception');
select throws_ok(format('select public.artisan_claim_retention(%L)', current_setting('test.chantier')),
  '22023', 'La retenue n''est pas encore libérable', 'pas de réclamation avant l''échéance');
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.chantier_retentions $$, '42501', null, 'suivi : rien pour anon');
reset role;
select is(app.send_retention_alerts(now()), 0, 'échéance lointaine : pas d''alerte');
update public.chantier_retentions set received_on = current_date - 350
where chantier_id = current_setting('test.chantier')::uuid;
select is(app.send_retention_alerts(now()), 1, '30 jours avant : alerte');
select is(app.send_retention_alerts(now()), 0, 'une seule fois');
update public.chantier_retentions set received_on = current_date - 366
where chantier_id = current_setting('test.chantier')::uuid;
select is(app.send_retention_alerts(now()), 1, 'le jour J : alerte');
select is(app.send_retention_alerts(now() + interval '2 days'), 0, 'une seule fois');
select results_eq(
  $$ select data ->> 'moment', (data ->> 'montant')::bigint from public.notifications
     where user_id = 'e2382000-0000-4000-8000-000000000001' and type = 'retenue_echeance' order by created_at, data ->> 'moment' desc $$,
  $$ values ('j30'::text, 33000::bigint), ('jour'::text, 33000::bigint) $$, 'le patron est prévenu à J-30 et le jour J');
select results_eq(
  $$ select count(*)::int, bool_or(data ? 'montant') from public.notifications
     where user_id = 'e2382000-0000-4000-8000-000000000003' and type = 'retenue_echeance' $$,
  $$ values (2, false) $$, 'copie au chef d''équipe, sans montant');
select is((app.recap_pending('e2384000-0000-4000-8000-000000000001') ->> 'retenues')::int, 1,
  'récapitulatif du soir : une retenue à réclamer');

select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select results_eq(
  $$ select x ->> 'chantier', x ->> 'client', (x ->> 'total_cents')::bigint, x ->> 'state'
     from jsonb_array_elements(public.my_money_overview() -> 'retenues') x $$,
  $$ values ('Rénovation du séjour'::text, 'Hélène Exemple'::text, 33000::bigint, 'liberable'::text) $$,
  'Argent : la retenue libérable');

-- ---------- « Réclamer » ----------
select pg_temp.connecter('e2382000-0000-4000-8000-000000000003', 'artisan');
select throws_ok(format('select public.artisan_claim_retention(%L)', current_setting('test.chantier')),
  '42501', null, 'seul le patron réclame');
select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.reclame', public.artisan_claim_retention(current_setting('test.chantier')::uuid)::text, true);
select is(public.artisan_claim_retention(current_setting('test.chantier')::uuid)::text, current_setting('test.reclame'),
  'rejoué : rien de plus');
reset role;
select results_eq(
  $$ select data ->> 'tranche', (data ->> 'montant')::bigint, (data ->> 'lien') ~ '^[0-9a-f]{64}$' from public.notifications
     where client_id = current_setting('test.client')::uuid and data ->> 'moment' = 'retenue' $$,
  $$ values ('retenue'::text, 33000::bigint, true) $$, 'le client reçoit une fois l''e-mail avec le lien pour payer');
select results_eq(
  $$ select x ->> 'tranche', (x ->> 'montant_cents')::bigint from jsonb_array_elements(app.money_open_items('e2384000-0000-4000-8000-000000000001')) x $$,
  $$ values ('retenue'::text, 33000::bigint) $$, 'la retenue réclamée est à encaisser');
set local role anon;
select pg_temp.anonyme();
select results_eq(
  $$ select v #>> '{due,due_key}', (v #>> '{due,montant_cents}')::bigint, v #>> '{retention,state}'
     from (select public.client_link_payment(current_setting('test.lien')) as v) x $$,
  $$ values ('retenue'::text, 33000::bigint, 'reclamee'::text) $$, 'lien : la retenue est la somme due');

-- ---------- Réserve du client : bloque tout ----------
select set_config('test.reserve', public.client_report_retention_reserve(current_setting('test.lien'),
  '  La porte du local technique frotte toujours.  ')::text, true);
select is(public.client_report_retention_reserve(current_setting('test.lien'), 'Autre chose')::text,
  current_setting('test.reserve'), 'une seule réserve à la fois');
select is(public.client_link_payment(current_setting('test.lien')) -> 'due', 'null'::jsonb, 'retenue bloquée : rien à payer');
select throws_ok(format('select public.client_announce_transfer(%L)', current_setting('test.lien')),
  '22023', null, 'pas de virement annoncé pendant la réserve');
reset role;
select results_eq(
  $$ select reserve_text, reserve_source from public.chantier_retentions where chantier_id = current_setting('test.chantier')::uuid $$,
  $$ values ('La porte du local technique frotte toujours.'::text, 'lien'::text) $$, 'réserve enregistrée');
select results_eq(
  $$ select data ->> 'reserve', data ->> 'client' from public.notifications
     where user_id = 'e2382000-0000-4000-8000-000000000001' and type = 'retenue_reserve' $$,
  $$ values ('La porte du local technique frotte toujours.'::text, 'Hélène Exemple'::text) $$, 'le patron est prévenu');
select ok(not app.remind_payment('e2384000-0000-4000-8000-000000000001', current_setting('test.chantier')::uuid,
  'retenue', 'auto', 7::smallint, now()), 'relances arrêtées');
select is(app.send_retention_alerts(now() + interval '5 days'), 0, 'aucune alerte pendant la réserve');
select is((app.chantier_retention_of(current_setting('test.chantier')::uuid) ->> 'state'), 'bloquee', 'état : bloquée');
select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok(format('select public.artisan_claim_retention(%L)', current_setting('test.chantier')),
  '22023', null, 'retenue bloquée : rien à réclamer');
select pg_temp.connecter('e2382000-0000-4000-8000-000000000003', 'artisan');
select throws_ok(format('select public.artisan_lift_retention_reserve(%L)', current_setting('test.chantier')),
  '42501', null, 'seul le patron lève la réserve');

-- ---------- « Réserve levée » : le client est prévenu, la retenue redevient due ----------
select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
select lives_ok(format('select public.artisan_lift_retention_reserve(%L)', current_setting('test.chantier')), 'réserve levée');
reset role;
select is((select count(*)::int from public.notifications where client_id = current_setting('test.client')::uuid
  and data ->> 'moment' = 'reserve_levee'), 1, 'le client est prévenu par e-mail');
select is((app.chantier_retention_of(current_setting('test.chantier')::uuid) ->> 'state'), 'reclamee', 'la retenue redevient due');
select ok(app.remind_payment('e2384000-0000-4000-8000-000000000001', current_setting('test.chantier')::uuid,
  'retenue', 'auto', 7::smallint, now()), 'les relances reprennent');

-- ---------- Paiement par carte depuis le lien : pas de nouvelle facture ----------
set local role service_role;
select set_config('test.start', public.client_start_link_payment(current_setting('test.lien'))::text, true);
select results_eq(
  $$ select s ->> 'kind', (s ->> 'amount_cents')::bigint, s ->> 'stripe_account_id'
     from (select current_setting('test.start')::jsonb as s) x $$,
  $$ values ('retenue'::text, 33000::bigint, 'acct_e238'::text) $$, 'paiement préparé : 330 € sur le compte de l''artisan');
select is(public.record_payment(current_setting('test.devis')::uuid, 'retenue', 'acct_e238', 'cs_e238', 'pi_e238',
  33000, 'paye'), 'paye', 'retenue payée par carte');
reset role;
select is((select count(*)::int from public.invoices i join public.payments p on p.id = i.payment_id
  where p.kind = 'retenue'), 0, 'pas de nouvelle facture');
select is((app.chantier_retention_of(current_setting('test.chantier')::uuid) ->> 'state'), 'payee', 'retenue payée');
select is((app.chantier_money_summary_of(current_setting('test.chantier')::uuid) ->> 'collected_cents')::bigint, 660000::bigint,
  'argent du chantier : tout est encaissé');
select is(app.quote_balance(current_setting('test.devis')::uuid), 0::bigint, 'reste à facturer inchangé');
select is((select count(*)::int from public.notifications where client_id = current_setting('test.client')::uuid
  and data ->> 'moment' = 'recu' and data ->> 'tranche' = 'retenue'), 1, 'reçu par e-mail au client');
select is(jsonb_array_length(app.money_paid_without_invoice('e2384000-0000-4000-8000-000000000001', now() + interval '1 day')), 0,
  'pas « payé sans facture »');
select is(jsonb_array_length(app.money_retentions('e2384000-0000-4000-8000-000000000001')), 0, 'Argent : plus de retenue');
select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok(format($$ select public.artisan_record_settlement(gen_random_uuid(), %L, 'retenue', 'virement', current_date, null) $$,
  current_setting('test.chantier')), '22023', null, 'déjà payée : rien à noter');
set local role anon;
select pg_temp.anonyme();
select throws_ok(format('select public.client_report_retention_reserve(%L, %L)', current_setting('test.lien'), 'Encore la porte'),
  '22023', 'La retenue de garantie est déjà payée', 'plus de réserve après le paiement');
reset role;

-- ---------- Caution bancaire : mention seulement, rien de retenu ----------
select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.chantier2', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Cuisine')::text, true);
select set_config('test.devis2', public.artisan_save_quote_draft(current_setting('test.chantier2')::uuid, $j$[
  {"type":"autre","designation":"Cuisine","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":100000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format($$ select public.artisan_set_quote_retention(%L, 'caution', null) $$, current_setting('test.devis2')),
  'caution bancaire');
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.devis2'), current_date + 10),
  'second devis envoyé');
reset role;
select public.transition_chantier(current_setting('test.chantier2')::uuid, 'devis_signe', '{}');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = 'e2384000/signe2.pdf'
where id = current_setting('test.devis2')::uuid;
select pg_temp.connecter('e2382000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format($$ select public.artisan_record_settlement(gen_random_uuid(), %L, 'acompte', 'virement', current_date, null) $$,
  current_setting('test.chantier2')), 'acompte noté');
reset role;
select results_eq(
  $$ select i.retention_cents, i.document #> '{invoice,retention}' from public.invoices i
     join public.payments p on p.id = i.payment_id where p.chantier_id = current_setting('test.chantier2')::uuid $$,
  $$ values (0::bigint, '{"mode": "caution"}'::jsonb) $$, 'facture : mention de la caution, rien de retenu');
select is(app.chantier_retention_of(current_setting('test.chantier2')::uuid), '{"mode": "caution"}'::jsonb,
  'argent du chantier : caution, aucun suivi');
select is((select count(*)::int from public.chantier_retentions where chantier_id = current_setting('test.chantier2')::uuid), 0,
  'pas de suivi de la caution');

select * from finish();
rollback;
