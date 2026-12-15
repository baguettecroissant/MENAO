-- F-297 (finitions du lot 112 F2, ADR 0490) : l'artisan et son chef d'équipe sont prévenus quand
-- l'acompte d'un avenant est payé (par carte ou noté), sans montant ; la relance d'un acompte
-- d'avenant porte le numéro de l'avenant ; « argent du chantier » (chantier_money_summary) sur le
-- scénario relevé sur staging (avenants, situation, avoir de trop-perçu), droits de chaque rôle.
-- Données fictives (e236…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2361000-0000-4000-8000-000000000001', 'avenant236.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie","last_name":"Exemple"}'),
  ('e2362000-0000-4000-8000-000000000001', 'avenant236.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2362000-0000-4000-8000-000000000003', 'avenant236.chef@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Chef"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id, assujetti_tva) values
  ('e2364000-0000-4000-8000-000000000001', 'e2362000-0000-4000-8000-000000000001', 'valide', '00000002700029',
   'RENOVATION 236', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'acct_e236', true);
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2364000-0000-4000-8000-000000000001', 'e2362000-0000-4000-8000-000000000003', 'chef',
   'e2362000-0000-4000-8000-000000000001');
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2364000-0000-4000-8000-000000000001', 'decennale', 'e2364000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-236', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2364000-0000-4000-8000-000000000001', 'premium', 'cus_e236', 'sub_e236', 'active');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2365000-0000-4000-8000-000000000001', 'e2361000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Refaire la salle de bains.', 'Salle de bains', 'carreleur', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2366000-0000-4000-8000-000000000001', 'e2365000-0000-4000-8000-000000000001',
   'e2364000-0000-4000-8000-000000000001', 'e2361000-0000-4000-8000-000000000001', '+33612345678');

-- Devis de 4 000 € TTC, acompte 30 % payé par carte, travaux commencés.
select pg_temp.connecter('e2362000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.chantier',
  public.artisan_fix_appointment('e2366000-0000-4000-8000-000000000001', current_date + 2, '10:00')::text, true);
set local role authenticated;
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"main_oeuvre","designation":"Salle de bains","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":333333,"vatRateBp":2000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 5)', current_setting('test.devis'), current_date + 10),
  'devis envoyé (acompte 30 %)');
reset role;
select public.transition_chantier(current_setting('test.chantier')::uuid, 'devis_signe');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = artisan_id || '/signe.pdf'
where id = current_setting('test.devis')::uuid;
select pg_temp.connecter('e2361000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select public.particulier_start_deposit(current_setting('test.devis')::uuid);
reset role;
set local role service_role;
select is(public.record_payment(current_setting('test.devis')::uuid, 'acompte', 'acct_e236', 'cs_e236a', 'pi_e236a', 120000, 'paye'),
  'paye', 'acompte du devis payé par carte');
reset role;
select public.transition_chantier(current_setting('test.chantier')::uuid, 'date_confirmee', '{}');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'demarrage', '{}');

-- Deux avenants avec acompte de 30 % (110 € TTC chacun : 33 € à la signature), signés.
select pg_temp.connecter('e2362000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.plus', '[{"direction":"plus","type":"materiel","designation":"Meuble vasque","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":10000,"vatRateBp":1000}]', true);
select set_config('test.av1', public.artisan_save_amendment(null, current_setting('test.chantier')::uuid,
  current_setting('test.plus')::jsonb, 0, null, null, 'acompte', 30)::text, true);
select is((public.artisan_send_amendment(current_setting('test.av1')::uuid) ->> 'number')::int, 1, 'avenant n° 1 envoyé');
select set_config('test.av2', public.artisan_save_amendment(null, current_setting('test.chantier')::uuid,
  current_setting('test.plus')::jsonb, 0, null, null, 'acompte', 30)::text, true);
select is((public.artisan_send_amendment(current_setting('test.av2')::uuid) ->> 'number')::int, 2, 'avenant n° 2 envoyé');
select pg_temp.connecter('e2361000-0000-4000-8000-000000000001', 'particulier');
select set_config('test.sig1', public.particulier_start_amendment_signature(current_setting('test.av1')::uuid,
  '{"document":true,"cgu_prestataire":true}')::text, true);
select set_config('test.sig2', public.particulier_start_amendment_signature(current_setting('test.av2')::uuid,
  '{"document":true,"cgu_prestataire":true}')::text, true);
reset role;
select is(public.record_amendment_signature((current_setting('test.sig1')::jsonb ->> 'request_id')::uuid, now() - interval '1 hour',
  'e2364000/avenant-1-signe.pdf', 'e2364000/avenant-1-preuve.pdf'), 'signe', 'avenant n° 1 signé');
select is(public.record_amendment_signature((current_setting('test.sig2')::jsonb ->> 'request_id')::uuid, now(),
  'e2364000/avenant-2-signe.pdf', 'e2364000/avenant-2-preuve.pdf'), 'signe', 'avenant n° 2 signé');

-- ---------- Relance : numéro de l'avenant (le plus ancien encore dû) ----------
select ok(app.remind_payment('e2364000-0000-4000-8000-000000000001', current_setting('test.chantier')::uuid,
  'acompte_avenant', 'manuel', null, now()), 'relance de l''acompte d''avenant envoyée');
select results_eq(
  $$ select data ->> 'tranche', (data ->> 'avenant')::int, (data ->> 'montant')::bigint from public.notifications
     where user_id = 'e2361000-0000-4000-8000-000000000001' and type = 'paiement_relance' $$,
  $$ values ('acompte_avenant'::text, 1, 3300::bigint) $$,
  'relance au particulier : acompte de l''avenant n° 1');

-- ---------- Acompte de l'avenant n° 1 payé par carte ----------
set local role service_role;
select is(public.record_payment(current_setting('test.devis')::uuid, 'acompte_avenant', 'acct_e236', 'cs_e236v', 'pi_e236v', 3300, 'paye',
  current_setting('test.av1')::uuid), 'paye', 'acompte de l''avenant n° 1 payé par carte');
select is(public.record_payment(current_setting('test.devis')::uuid, 'acompte_avenant', 'acct_e236', 'cs_e236v', 'pi_e236v', 3300, 'paye',
  current_setting('test.av1')::uuid), 'deja_paye', 'paiement rejoué');
reset role;
select results_eq(
  $$ select data ->> 'destinataire', (data ->> 'avenant')::int, data ->> 'amendment_id', data ->> 'client',
       data ->> 'facture' = (select i.numero from public.invoices i join public.payments p on p.id = i.payment_id
                             where p.stripe_payment_intent_id = 'pi_e236v'),
       data ? 'montant', data ? 'moyen'
     from public.notifications
     where user_id = 'e2362000-0000-4000-8000-000000000001' and type = 'acompte_avenant_paye' $$,
  $$ values ('artisan'::text, 1, current_setting('test.av1'), 'Lucie'::text, true, false, false) $$,
  'artisan prévenu une seule fois : avenant n° 1, facture, sans montant');
select is((select count(*)::int from public.notifications
  where user_id = 'e2362000-0000-4000-8000-000000000003' and type = 'acompte_avenant_paye'), 1,
  'chef d''équipe : copie de la notification');
select is((select count(*)::int from public.notifications
  where user_id = 'e2361000-0000-4000-8000-000000000001' and type = 'acompte_avenant_paye'), 0,
  'particulier : rien de plus (reçu Stripe et facture)');

-- ---------- Acompte de l'avenant n° 2 noté par le patron (virement) ----------
select pg_temp.connecter('e2362000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((public.artisan_record_settlement('e2369000-0000-4000-8000-0000000000a1', current_setting('test.chantier')::uuid,
  'acompte_avenant', 'virement', current_date, null, current_setting('test.av2')::uuid) ->> 'amount_cents')::bigint,
  3300::bigint, 'acompte de l''avenant n° 2 noté');
select is((select count(*)::int from public.notifications where type::text = 'acompte_avenant_paye'), 2,
  'patron : voit ses deux notifications (RLS)');
reset role;
select results_eq(
  $$ select (data ->> 'avenant')::int, data ->> 'moyen', data ? 'montant' from public.notifications
     where user_id = 'e2362000-0000-4000-8000-000000000001' and type = 'acompte_avenant_paye'
       and data ->> 'amendment_id' = current_setting('test.av2') $$,
  $$ values (2, 'virement'::text, false) $$, 'règlement noté : avenant n° 2, moyen indiqué');
select is((select count(*)::int from public.notifications
  where type = 'acompte_avenant_paye' and data ->> 'chantier_id' = current_setting('test.chantier')), 4,
  'quatre notifications en tout (patron et chef, deux avenants)');

-- Plus rien à relancer pour les acomptes d'avenant.
select ok(not app.remind_payment('e2364000-0000-4000-8000-000000000001', current_setting('test.chantier')::uuid,
  'acompte_avenant', 'manuel', null, now()), 'plus d''acompte d''avenant à relancer');


-- =============================================================================================
-- Argent du chantier : scénario relevé sur staging. Devis de 3 760 € HT à 10 % (4 136 € TTC),
-- acompte 30 % payé ; avenant n° 1 de +680 € HT (748 € TTC) avec acompte 30 % (224,40 €) noté ;
-- situation n° 1 à 50 % (devis et avenant) ; avenant n° 2 de −2 000 € HT (−2 200 € TTC), au solde
-- → avoir de trop-perçu sur la situation non réglée. Reste au solde : 0.
-- =============================================================================================
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2365000-0000-4000-8000-000000000002', 'e2361000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Refaire le séjour.', 'Séjour', 'carreleur', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2366000-0000-4000-8000-000000000002', 'e2365000-0000-4000-8000-000000000002',
   'e2364000-0000-4000-8000-000000000001', 'e2361000-0000-4000-8000-000000000001', '+33612345678');
select pg_temp.connecter('e2362000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.ch2',
  public.artisan_fix_appointment('e2366000-0000-4000-8000-000000000002', current_date + 2, '10:00')::text, true);
set local role authenticated;
select set_config('test.devis2', public.artisan_save_quote_draft(current_setting('test.ch2')::uuid, $j$[
  {"type":"main_oeuvre","designation":"Séjour","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":376000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 5)', current_setting('test.devis2'), current_date + 10),
  'devis de 4 136 € envoyé (acompte 30 %)');
reset role;
select public.transition_chantier(current_setting('test.ch2')::uuid, 'devis_signe');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = artisan_id || '/signe2.pdf'
where id = current_setting('test.devis2')::uuid;
-- Coordonnées de l'entreprise figées dans le devis, différentes de celles du compte (comme sur
-- staging) : toutes les factures du chantier, avoirs compris, doivent les reprendre.
update public.quotes
set document = jsonb_set(jsonb_set(document, '{issuer,email}', '"devis236.entreprise@example.test"'),
  '{issuer,phone}', '"+33400000236"')
where id = current_setting('test.devis2')::uuid;
select pg_temp.connecter('e2361000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select public.particulier_start_deposit(current_setting('test.devis2')::uuid);
reset role;
set local role service_role;
select is(public.record_payment(current_setting('test.devis2')::uuid, 'acompte', 'acct_e236', 'cs_e236b', 'pi_e236b', 124080, 'paye'),
  'paye', 'acompte de 1 240,80 € payé');
reset role;
select public.transition_chantier(current_setting('test.ch2')::uuid, 'date_confirmee', '{}');
select public.transition_chantier(current_setting('test.ch2')::uuid, 'demarrage', '{}');

select pg_temp.connecter('e2362000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.b1', public.artisan_save_amendment(null, current_setting('test.ch2')::uuid,
  '[{"direction":"plus","type":"materiel","designation":"Faux plafond","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":68000,"vatRateBp":1000}]',
  0, null, null, 'acompte', 30)::text, true);
select is((public.artisan_send_amendment(current_setting('test.b1')::uuid) ->> 'number')::int, 1, 'avenant n° 1 (+748 €) envoyé');
select pg_temp.connecter('e2361000-0000-4000-8000-000000000001', 'particulier');
select set_config('test.sigb1', public.particulier_start_amendment_signature(current_setting('test.b1')::uuid,
  '{"document":true,"cgu_prestataire":true}')::text, true);
reset role;
select is(public.record_amendment_signature((current_setting('test.sigb1')::jsonb ->> 'request_id')::uuid, now(),
  'e2364000/b1-signe.pdf', 'e2364000/b1-preuve.pdf'), 'signe', 'avenant n° 1 signé');
select pg_temp.connecter('e2362000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((public.artisan_record_settlement('e2369000-0000-4000-8000-0000000000b1', current_setting('test.ch2')::uuid,
  'acompte_avenant', 'virement', current_date, null, current_setting('test.b1')::uuid) ->> 'amount_cents')::bigint,
  22440::bigint, 'acompte de l''avenant n° 1 noté (224,40 €)');
select lives_ok(format($$ select public.artisan_issue_situation('e2369000-0000-4000-8000-0000000000c1', %L, %L) $$,
  current_setting('test.ch2'), jsonb_build_object('', 50, 'avenant:' || current_setting('test.b1'), 50)),
  'situation n° 1 : devis et avenant à 50 %');
select set_config('test.b2', public.artisan_save_amendment(null, current_setting('test.ch2')::uuid,
  '[{"direction":"moins","type":"autre","designation":"Cloison retirée","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":200000,"vatRateBp":1000}]',
  0)::text, true);
select is((public.artisan_send_amendment(current_setting('test.b2')::uuid) ->> 'number')::int, 2, 'avenant n° 2 (−2 200 €) envoyé');
select pg_temp.connecter('e2361000-0000-4000-8000-000000000001', 'particulier');
select set_config('test.sigb2', public.particulier_start_amendment_signature(current_setting('test.b2')::uuid,
  '{"document":true,"cgu_prestataire":true}')::text, true);
reset role;
select is(public.record_amendment_signature((current_setting('test.sigb2')::jsonb ->> 'request_id')::uuid, now(),
  'e2364000/b2-signe.pdf', 'e2364000/b2-preuve.pdf'), 'signe', 'avenant n° 2 signé');
select results_eq(
  $$ select kind::text, total_ttc_cents, refund_status from public.invoices
     where quote_id = current_setting('test.devis2')::uuid and kind in ('situation', 'avoir') order by kind $$,
  $$ values ('avoir'::text, 49060::bigint, null::text), ('situation'::text, 170940::bigint, null::text) $$,
  'situation de 1 709,40 €, avoir de 490,60 € sur la situation non réglée (rien à rembourser)');

-- Patron : même résultat que l'écran (@menao/core).
select pg_temp.connecter('e2362000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.sum', public.chantier_money_summary(current_setting('test.ch2')::uuid)::text, true);
select results_eq(
  $$ select (x ->> 'quote_total_cents')::bigint, (x ->> 'amendments_total_cents')::bigint, (x ->> 'total_cents')::bigint,
       (x ->> 'amendment_count')::int, (x ->> 'collected_cents')::bigint, (x ->> 'balance_cents')::bigint, x ->> 'status'
     from (select current_setting('test.sum')::jsonb as x) s $$,
  $$ values (413600::bigint, -145200::bigint, 268400::bigint, 2, 146520::bigint, 0::bigint, 'en_cours'::text) $$,
  'devis 4 136 €, avenants −1 452 €, total 2 684 €, encaissé 1 465,20 €, reste au solde 0 €');
select results_eq(
  $$ select (a ->> 'number')::int, (a ->> 'total_ttc_cents')::bigint, (a ->> 'deposit_cents')::bigint
     from jsonb_array_elements(current_setting('test.sum')::jsonb -> 'amendments') a $$,
  $$ values (1, 74800::bigint, 22440::bigint), (2, -220000::bigint, 0::bigint) $$,
  'avenants signés et leur acompte');
select results_eq(
  $$ select i ->> 'kind', (i ->> 'total_ttc_cents')::bigint, (i ->> 'situation_number')::int,
       (i ->> 'credited_invoice_id') = (select j ->> 'id' from jsonb_array_elements(current_setting('test.sum')::jsonb -> 'invoices') j
                                        where j ->> 'kind' = 'situation')
     from jsonb_array_elements(current_setting('test.sum')::jsonb -> 'invoices') i order by i ->> 'kind' $$,
  $$ values ('acompte'::text, 124080::bigint, null::int, null::boolean), ('acompte_avenant', 22440, null, null),
       ('avoir', 49060, null, true), ('situation', 170940, 1, null) $$,
  'factures du devis : acompte, acompte d''avenant, situation n° 1 et son avoir');
-- Chef d'équipe : droit « argent ».
select pg_temp.connecter('e2362000-0000-4000-8000-000000000003', 'artisan');
select is((public.chantier_money_summary(current_setting('test.ch2')::uuid) ->> 'balance_cents')::bigint, 0::bigint,
  'chef d''équipe : lit l''argent du chantier');
-- Particulier du chantier.
select pg_temp.connecter('e2361000-0000-4000-8000-000000000001', 'particulier');
select is((public.chantier_money_summary(current_setting('test.ch2')::uuid) ->> 'total_cents')::bigint, 268400::bigint,
  'particulier : lit l''argent de son chantier');
-- Ouvrier, autre compte, anonyme : refusés.
reset role;
insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2362000-0000-4000-8000-000000000004', 'avenant236.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Ouvrier"}'),
  ('e2361000-0000-4000-8000-000000000002', 'avenant236.autre@example.test', false, now(), '{}', '{"first_name":"Autre"}');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2364000-0000-4000-8000-000000000001', 'e2362000-0000-4000-8000-000000000004', 'ouvrier',
   'e2362000-0000-4000-8000-000000000001');
set local role authenticated;
select pg_temp.connecter('e2362000-0000-4000-8000-000000000004', 'artisan');
select throws_ok(format('select public.chantier_money_summary(%L)', current_setting('test.ch2')), '42501',
  'Chantier introuvable', 'ouvrier : pas d''accès à l''argent');
select pg_temp.connecter('e2361000-0000-4000-8000-000000000002', 'particulier');
select throws_ok(format('select public.chantier_money_summary(%L)', current_setting('test.ch2')), '42501',
  'Chantier introuvable', 'autre particulier : refusé');
reset role;
set local role anon;
select throws_ok(format('select public.chantier_money_summary(%L)', current_setting('test.ch2')), '42501',
  null, 'anonyme : refusé');
select is(public.client_chantier_money_summary(repeat('0', 64)), null, 'lien client inconnu : rien');
reset role;

-- Émetteur : l'avoir de trop-perçu et la situation qu'il crédite ont les mêmes coordonnées, celles
-- de l'entreprise figées dans le devis (et non celles du compte).
select results_eq(
  $$ select kind::text, document -> 'issuer' ->> 'email', document -> 'issuer' ->> 'phone' from public.invoices
     where quote_id = current_setting('test.devis2')::uuid and kind in ('situation', 'avoir') order by kind $$,
  $$ values ('avoir'::text, 'devis236.entreprise@example.test'::text, '+33400000236'::text),
            ('situation'::text, 'devis236.entreprise@example.test'::text, '+33400000236'::text) $$,
  'avoir de trop-perçu : coordonnées de l''entreprise, comme la situation');
-- Avoir saisi par l'artisan (lot 111 C2a) sur la situation : même émetteur.
select pg_temp.connecter('e2362000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format('select public.artisan_issue_credit_note(%L, %L, 1000, %L)',
  'e2367000-0000-4000-8000-000000000001',
  (select id from public.invoices where quote_id = current_setting('test.devis2')::uuid and kind = 'situation'),
  'Geste commercial'), 'avoir saisi sur la situation');
reset role;
select is(
  (select document -> 'issuer' ->> 'email' from public.invoices where id = 'e2367000-0000-4000-8000-000000000001'),
  'devis236.entreprise@example.test', 'avoir saisi : coordonnées de l''entreprise, comme la facture créditée');

select * from finish();
rollback;
