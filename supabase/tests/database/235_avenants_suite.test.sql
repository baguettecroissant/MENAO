-- Lot 112 F2 (F-296, ADR 0489) : suite de l'avenant. Acompte d'avenant (brouillon, envoi, paiement
-- par carte ou noté, facture), situations avec avenants signés, trop-perçu (avoir émis à la
-- signature, solde à 0, remboursement par carte ou noté), droits de chaque rôle.
-- Données fictives (e235…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2351000-0000-4000-8000-000000000001', 'avenant235.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie","last_name":"Exemple"}'),
  ('e2352000-0000-4000-8000-000000000001', 'avenant235.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2352000-0000-4000-8000-000000000002', 'avenant235.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}'),
  ('e2352000-0000-4000-8000-000000000003', 'avenant235.chef@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Chef"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id, assujetti_tva) values
  ('e2354000-0000-4000-8000-000000000001', 'e2352000-0000-4000-8000-000000000001', 'valide', '00000002700029',
   'RENOVATION 235', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'acct_e235', true),
  ('e2354000-0000-4000-8000-000000000002', 'e2352000-0000-4000-8000-000000000002', 'valide', '00000001900026',
   'AUTRE 235', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, 'acct_e235_autre', true);
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2354000-0000-4000-8000-000000000001', 'e2352000-0000-4000-8000-000000000003', 'chef',
   'e2352000-0000-4000-8000-000000000001');
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2354000-0000-4000-8000-000000000001', 'decennale', 'e2354000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-235', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2354000-0000-4000-8000-000000000001', 'premium', 'cus_e235', 'sub_e235', 'active');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2355000-0000-4000-8000-000000000001', 'e2351000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Refaire la salle de bains.', 'Salle de bains', 'carreleur', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2356000-0000-4000-8000-000000000001', 'e2355000-0000-4000-8000-000000000001',
   'e2354000-0000-4000-8000-000000000001', 'e2351000-0000-4000-8000-000000000001', '+33612345678');

-- =============================================================================================
-- Chantier 1 (particulier venu par MENAO) : devis de 3 333,33 € HT à 20 % (4 000 € TTC), acompte 30 %
-- payé par carte.
-- =============================================================================================
select pg_temp.connecter('e2352000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.chantier',
  public.artisan_fix_appointment('e2356000-0000-4000-8000-000000000001', current_date + 2, '10:00')::text, true);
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
select pg_temp.connecter('e2351000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select public.particulier_start_deposit(current_setting('test.devis')::uuid);
reset role;
set local role service_role;
select is(public.record_payment(current_setting('test.devis')::uuid, 'acompte', 'acct_e235', 'cs_e235a', 'pi_e235a', 120000, 'paye'),
  'paye', 'acompte du devis payé par carte (ancienne forme de l''appel)');
reset role;
update public.payments set paid_at = now() - interval '1 day' where stripe_payment_intent_id = 'pi_e235a';
select public.transition_chantier(current_setting('test.chantier')::uuid, 'date_confirmee', '{}');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'demarrage', '{}');
select is(app.quote_balance(current_setting('test.devis')::uuid), 280000::bigint, 'reste : 4 000 € − 1 200 €');

-- ---------- Brouillon : paiement de l'avenant ----------
select pg_temp.connecter('e2352000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.plus', '[{"direction":"plus","type":"materiel","designation":"Meuble vasque","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":10000,"vatRateBp":1000}]', true);
select throws_ok(format($$ select public.artisan_save_amendment(null, %L, %L, 0, null, null, 'acompte', 0) $$,
  current_setting('test.chantier'), current_setting('test.plus')), '22023',
  'Acompte de l''avenant : un pourcentage entier de 1 à 99', 'acompte : 1 à 99 %');
select throws_ok(format($$ select public.artisan_save_amendment(null, %L, %L, 0, null, null, 'carte', null) $$,
  current_setting('test.chantier'), current_setting('test.plus')), '22023',
  'Paiement de l''avenant invalide', 'mode inconnu refusé');
select set_config('test.av1', public.artisan_save_amendment(null, current_setting('test.chantier')::uuid,
  current_setting('test.plus')::jsonb, 0, null, null, 'acompte', 25)::text, true);
select lives_ok(format($$ select public.artisan_save_amendment(%L, %L, %L, 0, null, null, 'acompte', 30) $$,
  current_setting('test.av1'), current_setting('test.chantier'), current_setting('test.plus')), 'acompte changé à 30 %');
select lives_ok(format($$ select public.artisan_save_amendment(%L, %L, %L, 0) $$,
  current_setting('test.av1'), current_setting('test.chantier'), current_setting('test.plus')),
  'sans mode de paiement : inchangé');
select results_eq(
  $$ select payment_mode::text, deposit_percent::int,
       (public.amendment_document(current_setting('test.av1')::uuid) #>> '{amendment,deposit_cents}')::bigint,
       (public.amendment_document(current_setting('test.av1')::uuid) #>> '{amendment,to_balance_cents}')::bigint
     from public.quote_amendments where id = current_setting('test.av1')::uuid $$,
  $$ values ('acompte'::text, 30, 3300::bigint, 7700::bigint) $$,
  'acompte de 30 % sur 110 € TTC : 33 € à la signature, 77 € au solde');

-- Chef d'équipe : il règle le paiement de son brouillon, comme le reste.
select pg_temp.connecter('e2352000-0000-4000-8000-000000000003', 'artisan');
select set_config('test.av_chef', public.artisan_save_amendment(null, current_setting('test.chantier')::uuid,
  current_setting('test.plus')::jsonb, 0, null, null, 'acompte', 40)::text, true);
select is((select deposit_percent::int from public.quote_amendments where id = current_setting('test.av_chef')::uuid), 40,
  'chef : acompte réglé sur son brouillon');
select throws_ok(format($$ select public.artisan_start_refund(%L) $$, gen_random_uuid()), '42501',
  'Réservé au responsable de l''entreprise', 'chef : pas de remboursement');

-- ---------- Envoi, signature : paiement de l'acompte en attente ----------
select pg_temp.connecter('e2352000-0000-4000-8000-000000000001', 'artisan');
select lives_ok(format('select public.artisan_delete_amendment(%L)', current_setting('test.av_chef')), 'brouillon du chef supprimé');
select is((public.artisan_send_amendment(current_setting('test.av1')::uuid) ->> 'number')::int, 1, 'avenant n° 1 envoyé');
select results_eq(
  $$ select document #>> '{amendment,payment}', (document #>> '{amendment,deposit_cents}')::bigint
     from public.quote_amendments where id = current_setting('test.av1')::uuid $$,
  $$ values ('acompte'::text, 3300::bigint) $$, 'document figé : acompte à la signature');
select pg_temp.connecter('e2351000-0000-4000-8000-000000000001', 'particulier');
select set_config('test.sig1', public.particulier_start_amendment_signature(current_setting('test.av1')::uuid,
  '{"document":true,"cgu_prestataire":true}')::text, true);
select throws_ok(format('select public.particulier_start_amendment_deposit(%L)', current_setting('test.av1')), '22023',
  'L''acompte se paie une fois l''avenant signé', 'pas d''acompte avant la signature');
reset role;
select is(public.record_amendment_signature((current_setting('test.sig1')::jsonb ->> 'request_id')::uuid, now(),
  'e2354000/avenant-1-signe.pdf', 'e2354000/avenant-1-preuve.pdf'), 'signe', 'avenant n° 1 signé');
select is(public.record_amendment_signature((current_setting('test.sig1')::jsonb ->> 'request_id')::uuid, now(),
  'e2354000/avenant-1-signe.pdf', 'e2354000/avenant-1-preuve.pdf'), 'deja_signe', 'signature rejouée');
select results_eq(
  $$ select kind::text, amount_cents, status::text, stripe_account_id from public.payments
     where amendment_id = current_setting('test.av1')::uuid $$,
  $$ values ('acompte_avenant'::text, 3300::bigint, 'en_attente'::text, 'acct_e235'::text) $$,
  'à la signature : un seul paiement de l''acompte, en attente');
select is(app.quote_balance(current_setting('test.devis')::uuid), 291000::bigint, 'reste : + 110 € de l''avenant');
select is((select (m ->> 'montant_cents')::bigint from jsonb_array_elements(app.money_open_items('e2354000-0000-4000-8000-000000000001')) m
  where m ->> 'tranche' = 'acompte_avenant'), 3300::bigint, 'à encaisser : l''acompte de l''avenant');
select is((select notifications.data ->> 'acompte_pourcent' from public.notifications
  where user_id = 'e2352000-0000-4000-8000-000000000001' and type::text = 'avenant_signe'), '30',
  'artisan prévenu : acompte demandé');

-- ---------- Paiement de l'acompte par le particulier ----------
select pg_temp.connecter('e2351000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select results_eq(
  $$ select x #>> '{deposit,status}', (x #>> '{deposit,amount_cents}')::bigint, (x #>> '{deposit,can_pay}')::boolean
     from (select public.amendment_document(current_setting('test.av1')::uuid) -> 'state' as x) s $$,
  $$ values ('a_payer'::text, 3300::bigint, true) $$, 'particulier : acompte à payer');
select set_config('test.start', public.particulier_start_amendment_deposit(current_setting('test.av1')::uuid)::text, true);
select results_eq(
  $$ select (x ->> 'amount_cents')::bigint, x ->> 'stripe_account_id', (x ->> 'avenant')::int, x ->> 'quote_id'
     from (select current_setting('test.start')::jsonb as x) s $$,
  $$ values (3300::bigint, 'acct_e235'::text, 1, current_setting('test.devis')) $$, 'paiement préparé pour Stripe');
select is((select count(*)::int from public.payments where kind::text = 'acompte_avenant'), 1,
  'particulier : voit le paiement de l''acompte (un seul)');
select pg_temp.connecter('e2352000-0000-4000-8000-000000000002', 'artisan');
select throws_ok(format('select public.particulier_start_amendment_deposit(%L)', current_setting('test.av1')), '42501',
  'Avenant introuvable', 'un autre compte ne paie pas cet acompte');
select is((select count(*)::int from public.payments), 0, 'autre entreprise : aucun paiement visible');
reset role;
set local role service_role;
select is(public.record_payment(current_setting('test.devis')::uuid, 'acompte_avenant', 'acct_e235', 'cs_e235v', 'pi_e235v', 3300, 'paye'),
  'inconnu', 'sans l''avenant, le paiement n''est pas retrouvé');
select is(public.record_payment(current_setting('test.devis')::uuid, 'acompte_avenant', 'acct_e235', 'cs_e235v', 'pi_e235v', 3300, 'paye',
  current_setting('test.av1')::uuid), 'paye', 'acompte de l''avenant payé par carte');
select is(public.record_payment(current_setting('test.devis')::uuid, 'acompte_avenant', 'acct_e235', 'cs_e235v', 'pi_e235v', 3300, 'paye',
  current_setting('test.av1')::uuid), 'deja_paye', 'paiement rejoué');
reset role;
select results_eq(
  $$ select kind::text, amendment_id::text, total_ht_cents, total_tva_cents, total_ttc_cents, vat_breakdown,
       (document #>> '{amendment,number}')::int, numero ~ '^FAC-'
     from public.invoices where payment_id = (select id from public.payments where stripe_payment_intent_id = 'pi_e235v') $$,
  $$ values ('acompte_avenant'::text, current_setting('test.av1'), 3000::bigint, 300::bigint, 3300::bigint,
       '[{"rateBp":1000,"baseHtCents":3000,"tvaCents":300}]'::jsonb, 1, true) $$,
  'facture d''acompte de l''avenant : TVA au taux de l''avenant');
select results_eq(
  $$ select status::text, (select count(*)::int from public.chantier_events e
       where e.chantier_id = current_setting('test.chantier')::uuid and e.details ->> 'payment_id' is not null
         and (e.details ->> 'payment_id')::uuid = (select id from public.payments where stripe_payment_intent_id = 'pi_e235v'))
     from public.chantiers where id = current_setting('test.chantier')::uuid $$,
  $$ values ('en_cours'::text, 0) $$, 'le chantier ne change pas d''état, rien au journal');
select is(app.quote_balance(current_setting('test.devis')::uuid), 287700::bigint, 'reste : acompte de l''avenant déduit une fois');
select is((select count(*)::int from jsonb_array_elements(app.money_open_items('e2354000-0000-4000-8000-000000000001')) m
  where m ->> 'tranche' = 'acompte_avenant'), 0, 'à encaisser : plus d''acompte d''avenant');
select pg_temp.connecter('e2351000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select is(public.amendment_document(current_setting('test.av1')::uuid) #>> '{state,deposit,status}', 'paye', 'particulier : acompte payé');
select throws_ok(format('select public.particulier_start_amendment_deposit(%L)', current_setting('test.av1')), '22023',
  'L''acompte de cet avenant est déjà payé', 'pas deux fois');

-- ---------- Situation avec l'avenant (même calcul que @menao/core) ----------
select pg_temp.connecter('e2352000-0000-4000-8000-000000000001', 'artisan');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, '{"avenant:00000000-0000-4000-8000-000000000000": 10}') $$,
  current_setting('test.chantier')), '22023', 'Partie inconnue dans l''avancement', 'avenant inconnu refusé');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, %L) $$,
  current_setting('test.chantier'), jsonb_build_object('', 100, 'avenant:' || current_setting('test.av1'), 100)),
  '22023', 'Le dernier pourcentage se facture avec le solde, à la réception', 'devis et avenant à 100 % : au solde');
select lives_ok(format($$ select public.artisan_issue_situation('e2359000-0000-4000-8000-0000000000c1', %L, %L) $$,
  current_setting('test.chantier'), jsonb_build_object('', 60, 'avenant:' || current_setting('test.av1'), 50)),
  'situation : devis à 60 %, avenant à 50 %');
-- Devis : 3 333,33 × 60 % × 0,7 = 1 400 € HT à 20 % ; avenant : 100 € × 50 % × (110 − 33) ÷ 110 = 35 € HT à 10 %.
select results_eq(
  $$ select total_ht_cents, total_tva_cents, total_ttc_cents, vat_breakdown,
       (document #>> '{situation,work_ht_cents}')::bigint, (document #>> '{situation,work_percent}')::int,
       (document #>> '{situation,amendments,0,number}')::int, (document #>> '{situation,amendments,0,percent}')::int,
       (document #>> '{situation,amendments,0,period_ht_cents}')::bigint,
       (document #>> '{situation,amendments,0,deposit_ttc_cents}')::bigint,
       (document #>> '{situation,amendment_deposits_ttc_cents}')::bigint
     from public.invoices where id = 'e2359000-0000-4000-8000-0000000000c1' $$,
  $$ values (143500::bigint, 28350::bigint, 171850::bigint,
       '[{"rateBp":1000,"baseHtCents":3500,"tvaCents":350},{"rateBp":2000,"baseHtCents":140000,"tvaCents":28000}]'::jsonb,
       205000::bigint, 59, 1, 50, 5000::bigint, 3300::bigint, 3300::bigint) $$,
  'situation n° 1 avec la partie de l''avenant');
select throws_ok(format($$ select public.artisan_issue_situation(gen_random_uuid(), %L, %L) $$,
  current_setting('test.chantier'), jsonb_build_object('avenant:' || current_setting('test.av1'), 40)),
  '22023', 'L''avancement ne peut pas baisser (faites un avoir)', 'avenant : pas de baisse');
select lives_ok($$ select public.artisan_settle_invoice('e2359000-0000-4000-8000-0000000000c1', 'virement', current_date) $$,
  'situation réglée');
reset role;
select is(app.quote_balance(current_setting('test.devis')::uuid), 115850::bigint, 'reste : 2 877 € − 1 718,50 €');

-- ---------- Trop-perçu, remboursement par carte ----------
select pg_temp.connecter('e2352000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.av2', public.artisan_save_amendment(null, current_setting('test.chantier')::uuid,
  '[{"direction":"moins","type":"autre","designation":"Douche retirée","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":179875,"vatRateBp":2000}]',
  0)::text, true);
select is((public.artisan_send_amendment(current_setting('test.av2')::uuid) ->> 'number')::int, 2,
  'moins-value plus grande que le reste : envoyée (plus de refus)');
select pg_temp.connecter('e2351000-0000-4000-8000-000000000001', 'particulier');
select set_config('test.sig2', public.particulier_start_amendment_signature(current_setting('test.av2')::uuid,
  '{"document":true,"cgu_prestataire":true}')::text, true);
reset role;
select is(public.record_amendment_signature((current_setting('test.sig2')::jsonb ->> 'request_id')::uuid, now(),
  'e2354000/avenant-2-signe.pdf', 'e2354000/avenant-2-preuve.pdf'), 'signe', 'avenant n° 2 signé');
select results_eq(
  $$ select count(*)::int, sum(total_ttc_cents)::bigint, min(credited_invoice_id::text), min(refund_status),
       min(vat_breakdown::text)
     from public.invoices where amendment_id = current_setting('test.av2')::uuid and kind = 'avoir' $$,
  $$ values (1, 100000::bigint, 'e2359000-0000-4000-8000-0000000000c1'::text, 'a_rembourser'::text,
       '[{"rateBp": 2000, "tvaCents": 16667, "baseHtCents": 83333}]'::text) $$,
  'avoir de 1 000 € (−2 158,50 € TTC − reste 1 158,50 €) sur la situation, à rembourser');
select is(app.quote_balance(current_setting('test.devis')::uuid), 0::bigint, 'reste : 0, jamais négatif');
select is(app.issue_overpayment_credit_notes(current_setting('test.av2')::uuid), 0, 'un seul avoir par avenant');
select ok((select data ->> 'avoir_numero' ~ '^AV-[0-9]{4}-[0-9]{4,}$' from public.notifications
  where user_id = 'e2352000-0000-4000-8000-000000000001' and type::text = 'avenant_signe'
    and (data ->> 'avenant')::int = 2), 'notification de la signature : numéro de l''avoir');
select set_config('test.avoir1', (select id::text from public.invoices
  where amendment_id = current_setting('test.av2')::uuid and kind = 'avoir'), true);

select pg_temp.connecter('e2351000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select results_eq(
  $$ select (x #>> '{refund,amount_cents}')::bigint, x #>> '{refund,status}', (x #>> '{refund,can_refund_by_card}')::boolean,
       jsonb_array_length(x -> 'credit_notes')
     from (select public.amendment_document(current_setting('test.av2')::uuid) -> 'state' as x) s $$,
  $$ values (100000::bigint, 'a_rembourser'::text, true, 1) $$, 'particulier : l''entreprise lui doit 1 000 €');
select ok(public.invoice_document(current_setting('test.avoir1')::uuid) #>> '{invoice,reason}'
  = 'Trop-perçu après l''avenant n° 2', 'particulier : l''avoir');

select pg_temp.connecter('e2352000-0000-4000-8000-000000000002', 'artisan');
select throws_ok(format($$ select public.artisan_start_refund(%L) $$, current_setting('test.avoir1')), '42501',
  'Avoir introuvable', 'autre entreprise : rien');
select throws_ok(format($$ select public.artisan_record_refund(%L, 'virement') $$, current_setting('test.avoir1')), '42501',
  'Avoir introuvable', 'autre entreprise : pas de remboursement noté');
select pg_temp.connecter('e2352000-0000-4000-8000-000000000001', 'artisan');
select is((public.my_money_overview() -> 'a_rembourser') -> 0 ->> 'invoice_id', current_setting('test.avoir1'),
  'Argent : à rembourser');
select is(public.artisan_start_refund(current_setting('test.avoir1')::uuid) -> 'refunds',
  '[{"amount_cents": 3300, "payment_intent_id": "pi_e235v"}, {"amount_cents": 96700, "payment_intent_id": "pi_e235a"}]'::jsonb,
  'remboursement par carte : du paiement le plus récent au plus ancien');
select ok(not has_function_privilege('authenticated', 'public.record_refund(uuid, jsonb)', 'execute'),
  'remboursement enregistré : service seulement');
reset role;
set local role service_role;
select throws_ok(format($$ select public.record_refund(%L, '[{"payment_intent_id":"pi_e235v","refund_id":"re_e235v","amount_cents":3300}]') $$,
  current_setting('test.avoir1')), '22023', 'Le remboursement ne correspond pas à l''avoir', 'montant vérifié');
select is(public.record_refund(current_setting('test.avoir1')::uuid,
  '[{"payment_intent_id":"pi_e235v","refund_id":"re_e235v","amount_cents":3300},{"payment_intent_id":"pi_e235a","refund_id":"re_e235a","amount_cents":96700}]'),
  'rembourse', 'remboursé par carte');
select is(public.record_refund(current_setting('test.avoir1')::uuid, '[]'), 'deja_rembourse', 'idempotent');
reset role;
select results_eq(
  $$ select refund_status, refund_method, refunded_on = (now() at time zone 'Europe/Paris')::date, jsonb_array_length(stripe_refunds)
     from public.invoices where id = current_setting('test.avoir1')::uuid $$,
  $$ values ('rembourse'::text, 'stripe'::text, true, 2) $$, 'avoir remboursé');
select pg_temp.connecter('e2352000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok(format($$ select public.artisan_start_refund(%L) $$, current_setting('test.avoir1')), '22023',
  'Ce trop-perçu est déjà remboursé', 'pas deux fois');
select is(jsonb_array_length(public.my_money_overview() -> 'a_rembourser'), 0, 'Argent : plus rien à rembourser');

-- =============================================================================================
-- Chantier 2 (client du carnet) : scénario de la maquette. Reste 1 120 € ; avenant −1 637,90 € TTC ;
-- avoir de 517,90 € ; solde 0 ; remboursement noté.
-- =============================================================================================
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple","email":"helene235@example.test"}')::text, true);
select set_config('test.chantier_c', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Cuisine')::text, true);
select set_config('test.devis_c', public.artisan_save_quote_draft(current_setting('test.chantier_c')::uuid, $j$[
  {"type":"autre","designation":"Cuisine","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":333333,"vatRateBp":2000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2, false, 0)', current_setting('test.devis_c'), current_date + 10),
  'devis du carnet envoyé');
select set_config('test.jeton', public.artisan_quote_link(current_setting('test.devis_c')::uuid), true);
reset role;
select public.transition_chantier(current_setting('test.chantier_c')::uuid, 'devis_signe');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = artisan_id || '/signe.pdf'
where id = current_setting('test.devis_c')::uuid;
set local role authenticated;
select lives_ok(format($$ select public.artisan_record_settlement('e2359000-0000-4000-8000-0000000000a1', %L, 'acompte', 'cheque', current_date) $$,
  current_setting('test.chantier_c')), 'acompte de 1 200 € reçu par chèque');
reset role;
select public.transition_chantier(current_setting('test.chantier_c')::uuid, 'date_confirmee', '{}');
select public.transition_chantier(current_setting('test.chantier_c')::uuid, 'demarrage', '{}');
set local role authenticated;
select lives_ok(format($$ select public.artisan_issue_situation('e2359000-0000-4000-8000-0000000000c2', %L, '{"": 60}') $$,
  current_setting('test.chantier_c')), 'situation à 60 %');
select is((select total_ttc_cents from public.invoices where id = 'e2359000-0000-4000-8000-0000000000c2'), 168000::bigint,
  'situation de 1 680 € TTC');
select lives_ok($$ select public.artisan_settle_invoice('e2359000-0000-4000-8000-0000000000c2', 'cheque', current_date) $$,
  'situation réglée');
reset role;
select is(app.quote_balance(current_setting('test.devis_c')::uuid), 112000::bigint, 'reste à facturer : 1 120,00 €');

set local role authenticated;
select set_config('test.av_m', public.artisan_save_amendment(null, current_setting('test.chantier_c')::uuid,
  '[{"direction":"moins","type":"autre","designation":"Plan de travail retiré","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":136492,"vatRateBp":2000}]',
  0, null, null, 'acompte', 30)::text, true);
select is((select total_ttc_cents from public.quote_amendments where id = current_setting('test.av_m')::uuid), -163790::bigint,
  'avenant de −1 637,90 € TTC (brouillon : acompte permis)');
select lives_ok(format('select public.artisan_send_amendment(%L)', current_setting('test.av_m')), 'avenant envoyé');
select results_eq(
  $$ select payment_mode::text, deposit_percent, document #>> '{amendment,payment}', (document #>> '{amendment,deposit_cents}')::bigint
     from public.quote_amendments where id = current_setting('test.av_m')::uuid $$,
  $$ values ('solde'::text, null::smallint, 'solde'::text, 0::bigint) $$,
  'moins-value : jamais d''acompte (repassée au solde à l''envoi)');
set local role anon;
select set_config('test.sig_m', public.client_start_amendment_signature(current_setting('test.jeton'),
  current_setting('test.av_m')::uuid, '{"document":true,"cgu_prestataire":true}')::text, true);
reset role;
select is(public.record_amendment_signature((current_setting('test.sig_m')::jsonb ->> 'request_id')::uuid, now(),
  'e2354000/c-signe.pdf', 'e2354000/c-preuve.pdf'), 'signe', 'avenant du carnet signé');
select results_eq(
  $$ select count(*)::int, sum(total_ttc_cents)::bigint, min(numero) ~ '^AV-[0-9]{4}-[0-9]{4,}$', min(reason),
       min(credited_invoice_id::text), min(refund_status), min(vat_breakdown::text), min(payment_id::text)
     from public.invoices where amendment_id = current_setting('test.av_m')::uuid $$,
  $$ values (1, 51790::bigint, true, 'Trop-perçu après l''avenant n° 1'::text, 'e2359000-0000-4000-8000-0000000000c2'::text,
       'a_rembourser'::text, '[{"rateBp": 2000, "tvaCents": 8632, "baseHtCents": 43158}]'::text, null::text) $$,
  'avoir de trop-perçu de 517,90 €');
select is(app.quote_balance(current_setting('test.devis_c')::uuid), 0::bigint, 'solde : 0');
select ok((select data ->> 'avoir_numero' is not null from public.notifications
  where client_id = current_setting('test.client')::uuid and data ->> 'moment' = 'avenant_signe'),
  'e-mail de l''avenant signé : l''avoir est mentionné');
set local role anon;
select results_eq(
  $$ select (x #>> '{refund,amount_cents}')::bigint, x #>> '{refund,status}', (x #>> '{refund,can_refund_by_card}')::boolean
     from (select public.client_amendment_document(current_setting('test.jeton'), current_setting('test.av_m')::uuid) -> 'state' as x) s $$,
  $$ values (51790::bigint, 'a_rembourser'::text, false) $$, 'client du carnet : l''entreprise lui doit 517,90 €');
select is(public.client_amendments(current_setting('test.jeton')) -> 0 #>> '{refund,amount_cents}', '51790',
  'liste des avenants du lien : trop-perçu');
select ok(not has_function_privilege('anon', 'public.particulier_start_amendment_deposit(uuid)', 'execute'),
  'anonyme : pas de paiement d''acompte');
select ok(not has_function_privilege('anon', 'public.artisan_record_refund(uuid, text, date)', 'execute'),
  'anonyme : pas de remboursement');
reset role;
select set_config('test.avoir_c', (select id::text from public.invoices where amendment_id = current_setting('test.av_m')::uuid), true);

select pg_temp.connecter('e2352000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok(format($$ select public.artisan_start_refund(%L) $$, current_setting('test.avoir_c')), '22023',
  'Les paiements par carte ne couvrent pas ce remboursement : notez-le (virement, chèque…)', 'pas de carte : remboursement noté');
select throws_ok(format($$ select public.artisan_record_refund(%L, 'bitcoin') $$, current_setting('test.avoir_c')), '22023',
  'Moyen de remboursement inconnu', 'moyen vérifié');
select throws_ok(format($$ select public.artisan_record_refund(%L, 'virement', %L) $$, current_setting('test.avoir_c'), (now() at time zone 'Europe/Paris')::date + 1),
  '22023', 'La date du remboursement ne peut pas être dans le futur', 'pas dans le futur');
select pg_temp.connecter('e2352000-0000-4000-8000-000000000003', 'artisan');
select throws_ok(format($$ select public.artisan_record_refund(%L, 'virement') $$, current_setting('test.avoir_c')), '42501',
  'Réservé au responsable de l''entreprise', 'chef : pas de remboursement noté');
select pg_temp.connecter('e2352000-0000-4000-8000-000000000001', 'artisan');
select is(public.artisan_record_refund(current_setting('test.avoir_c')::uuid, 'virement', current_date) ->> 'refund_status',
  'rembourse', 'remboursement noté par virement');
select is(public.artisan_record_refund(current_setting('test.avoir_c')::uuid, 'cheque') ->> 'refund_method',
  'virement', 'idempotent : déjà remboursé');
set local role anon;
select is(public.client_amendment_document(current_setting('test.jeton'), current_setting('test.av_m')::uuid) #>> '{state,refund,status}',
  'rembourse', 'client du carnet : remboursé');
reset role;

-- ---------- Acompte d'avenant noté, puis solde avec l'avoir de trop-perçu ----------
select pg_temp.connecter('e2352000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.av_p', public.artisan_save_amendment(null, current_setting('test.chantier_c')::uuid,
  '[{"direction":"plus","type":"autre","designation":"Crédence","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":10000,"vatRateBp":2000}]',
  0, null, null, 'acompte', 50)::text, true);
select lives_ok(format('select public.artisan_send_amendment(%L)', current_setting('test.av_p')), 'avenant n° 2 du carnet envoyé');
set local role anon;
select set_config('test.sig_p', public.client_start_amendment_signature(current_setting('test.jeton'),
  current_setting('test.av_p')::uuid, '{"document":true,"cgu_prestataire":true}')::text, true);
reset role;
select is(public.record_amendment_signature((current_setting('test.sig_p')::jsonb ->> 'request_id')::uuid, now(),
  'e2354000/p-signe.pdf', 'e2354000/p-preuve.pdf'), 'signe', 'avenant n° 2 signé (acompte de 50 %)');
select is(app.quote_balance(current_setting('test.devis_c')::uuid), 12000::bigint, 'reste : 120 €');
set local role authenticated;
select throws_ok(format($$ select public.artisan_record_settlement(gen_random_uuid(), %L, 'acompte_avenant', 'cheque', current_date) $$,
  current_setting('test.chantier_c')), '42501', 'Avenant introuvable', 'acompte d''avenant noté : avenant obligatoire');
select is((public.artisan_record_settlement('e2359000-0000-4000-8000-0000000000a2', current_setting('test.chantier_c')::uuid,
  'acompte_avenant', 'cheque', current_date, null, current_setting('test.av_p')::uuid) ->> 'amount_cents')::bigint,
  6000::bigint, 'acompte de l''avenant noté (60 €)');
reset role;
select results_eq(
  $$ select (select count(*)::int from public.payments where amendment_id = current_setting('test.av_p')::uuid and status = 'annule'),
       (select kind::text from public.invoices where payment_id = 'e2359000-0000-4000-8000-0000000000a2'),
       (select vat_breakdown from public.invoices where payment_id = 'e2359000-0000-4000-8000-0000000000a2'),
       (select status::text from public.chantiers where id = current_setting('test.chantier_c')::uuid) $$,
  $$ values (1, 'acompte_avenant'::text, '[{"rateBp":2000,"baseHtCents":5000,"tvaCents":1000}]'::jsonb, 'en_cours'::text) $$,
  'paiement en attente remplacé, facture d''acompte d''avenant, chantier inchangé');
select is(app.quote_balance(current_setting('test.devis_c')::uuid), 6000::bigint, 'reste : 60 €');

set local role authenticated;
select lives_ok(format('select public.artisan_declare_finished(%L)', current_setting('test.chantier_c')), 'travaux terminés');
select is(public.artisan_record_reception(current_setting('test.chantier_c')::uuid, current_date),
  'receptionne'::public.chantier_status, 'réception notée');
select set_config('test.solde', (public.artisan_record_settlement('e2359000-0000-4000-8000-0000000000a3',
  current_setting('test.chantier_c')::uuid, 'solde', 'virement', current_date) ->> 'invoice_id'), true);
reset role;
-- Contrat : 3 333,33 − 1 364,92 + 100 € HT à 20 % ; déjà facturé : acompte, situation, acompte
-- d'avenant, moins l'avoir de trop-perçu (rendu au client).
select results_eq(
  $$ select kind::text, total_ht_cents, total_tva_cents, total_ttc_cents,
       (select (x ->> 'total_ttc_cents')::bigint from jsonb_array_elements(document -> 'deposits') x where x ->> 'kind' = 'avoir')
     from public.invoices where id = current_setting('test.solde')::uuid $$,
  $$ values ('solde'::text, 4999::bigint, 1001::bigint, 6000::bigint, -51790::bigint) $$,
  'facture de solde : acomptes déduits, avoir de trop-perçu rajouté');

select * from finish();
rollback;
