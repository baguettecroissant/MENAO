-- Lot 111 · C1 (F-286, ADR 0481) : règlements notés par l'entreprise (virement, chèque, espèces,
-- carte hors MENAO) et réception notée pour un chantier du carnet. Un règlement noté est un
-- paiement payé sans Stripe : facture et étape du chantier comme après un paiement par carte.
-- Données fictives (e228…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2282000-0000-4000-8000-000000000001', 'regl228.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2282000-0000-4000-8000-000000000002', 'regl228.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2284000-0000-4000-8000-000000000001', 'e2282000-0000-4000-8000-000000000001', 'valide', '00000002700003',
   'RENOVATION 228', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2284000-0000-4000-8000-000000000002', 'e2282000-0000-4000-8000-000000000002', 'valide', '00000001900000',
   'AUTRE 228', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2284000-0000-4000-8000-000000000001', 'decennale', 'e2284000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-228', 'Assurances Exemple', 'France métropolitaine', 'valide');

-- Chantier du carnet : devis de 1 000 € HT à 10 % (1 100 € TTC), acompte 30 %, démarrage 20 %.
select pg_temp.connecter('e2282000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple","email":"helene228@example.test"}')::text, true);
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
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = 'e2284000/signe.pdf' where id = current_setting('test.devis')::uuid;
set local role authenticated;

select throws_ok(format($$ select public.artisan_record_settlement(gen_random_uuid(), %L, 'solde', 'virement', current_date) $$,
  current_setting('test.chantier')), '22023', 'Le solde se note une fois la réception des travaux faite',
  'pas de solde avant la réception');
select throws_ok(format($$ select public.artisan_record_settlement(gen_random_uuid(), %L, 'acompte', 'bitcoin', current_date) $$,
  current_setting('test.chantier')), '22023', 'Moyen de règlement inconnu', 'moyens connus seulement');
select throws_ok(format($$ select public.artisan_record_settlement(gen_random_uuid(), %L, 'acompte', 'stripe', current_date) $$,
  current_setting('test.chantier')), '22023', 'Moyen de règlement inconnu', 'Stripe ne se note pas à la main');
select throws_ok(format($$ select public.artisan_record_settlement(gen_random_uuid(), %L, 'acompte', 'cheque', (now() at time zone 'Europe/Paris')::date + 1) $$,
  current_setting('test.chantier')), '22023', 'Date de réception invalide (pas dans le futur, moins d''un an)',
  'pas de date future');

-- Un paiement par carte ouvert par le client il y a moins de 24 h : on attend.
reset role;
insert into public.payments (id, quote_id, chantier_id, artisan_id, kind, amount_cents, stripe_account_id,
  stripe_checkout_session_id)
values ('e2289000-0000-4000-8000-000000000001', current_setting('test.devis')::uuid,
  current_setting('test.chantier')::uuid, 'e2284000-0000-4000-8000-000000000001', 'acompte', 33000,
  'acct_228', 'cs_test_228');
set local role authenticated;
select throws_ok(format($$ select public.artisan_record_settlement(gen_random_uuid(), %L, 'acompte', 'cheque', current_date) $$,
  current_setting('test.chantier')), '22023', 'Le client a ouvert le paiement par carte il y a moins de 24 h : réessayez plus tard',
  'paiement par carte récent : pas de double paiement');
reset role;
alter table public.payments disable trigger payments_set_updated_at;
update public.payments set updated_at = now() - interval '25 hours' where id = 'e2289000-0000-4000-8000-000000000001';
alter table public.payments enable trigger payments_set_updated_at;

-- Un autre artisan ne note rien.
select pg_temp.connecter('e2282000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select throws_ok(format($$ select public.artisan_record_settlement(gen_random_uuid(), %L, 'acompte', 'cheque', current_date) $$,
  current_setting('test.chantier')), '42501', 'Chantier introuvable', 'réservé à l''entreprise du chantier');
select pg_temp.connecter('e2282000-0000-4000-8000-000000000001', 'artisan');

-- ---------- Acompte par chèque ----------
select set_config('test.acompte', public.artisan_record_settlement('e2289000-0000-4000-8000-0000000000a1',
  current_setting('test.chantier')::uuid, 'acompte', 'cheque', current_date - 2, '  Chèque n° 1234567  ')::text, true);
select results_eq(
  $$ select kind::text, status::text, amount_cents, method, reference, stripe_account_id, (paid_at at time zone 'Europe/Paris')::date
     from public.payments where id = 'e2289000-0000-4000-8000-0000000000a1' $$,
  $$ values ('acompte'::text, 'paye'::text, 33000::bigint, 'cheque'::text, 'Chèque n° 1234567'::text, null::text, current_date - 2) $$,
  'acompte payé par chèque, au montant de l''échéancier, à la date reçue');
select is((select status::text from public.payments where id = 'e2289000-0000-4000-8000-000000000001'), 'annule',
  'l''ancien paiement par carte expiré est annulé');
select is((select status::text from public.chantiers where id = current_setting('test.chantier')::uuid), 'acompte_paye',
  'le chantier avance comme après un paiement par carte');
select results_eq(
  $$ select i.kind::text, i.total_ttc_cents, i.document #>> '{invoice,payment,method}', i.document #>> '{invoice,paid_on}'
     from public.invoices i where i.payment_id = 'e2289000-0000-4000-8000-0000000000a1' $$,
  $$ values ('acompte'::text, 33000::bigint, 'cheque'::text, (current_date - 2)::text) $$,
  'facture d''acompte émise, avec le moyen de règlement');
select is(current_setting('test.acompte')::jsonb ->> 'numero',
  (select numero from public.invoices where payment_id = 'e2289000-0000-4000-8000-0000000000a1'), 'numéro rendu à l''écran');
select is(public.artisan_record_settlement('e2289000-0000-4000-8000-0000000000a1', current_setting('test.chantier')::uuid,
  'acompte', 'cheque', current_date - 2), current_setting('test.acompte')::jsonb, 'second envoi : rien de plus (idempotent)');
select is((select count(*)::int from public.invoices where chantier_id = current_setting('test.chantier')::uuid), 1,
  'une seule facture');
select throws_ok(format($$ select public.artisan_record_settlement(gen_random_uuid(), %L, 'acompte', 'virement', current_date) $$,
  current_setting('test.chantier')), '22023', 'L''acompte se note juste après la signature du devis', 'pas deux acomptes');
select results_eq(
  $$ select event::text, details ->> 'moyen' from public.chantier_events
     where chantier_id = current_setting('test.chantier')::uuid and event = 'acompte_paye' $$,
  $$ values ('acompte_paye'::text, 'cheque'::text) $$, 'transition journalisée avec le moyen');

-- ---------- Démarrage en espèces, réception notée, solde par virement ----------
reset role;
select public.transition_chantier(current_setting('test.chantier')::uuid, 'date_confirmee', '{}');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'demarrage', '{}');
set local role authenticated;
select lives_ok(format($$ select public.artisan_record_settlement('e2289000-0000-4000-8000-0000000000a2', %L, 'demarrage', 'especes', current_date) $$,
  current_setting('test.chantier')), 'paiement au démarrage en espèces');
select is((select amount_cents from public.payments where id = 'e2289000-0000-4000-8000-0000000000a2'), 22000::bigint,
  'montant du démarrage');
select throws_ok(format($$ select public.artisan_record_reception(%L, current_date) $$, current_setting('test.chantier')),
  '22023', 'La réception se note une fois les travaux déclarés terminés', 'réception après la fin des travaux');
select lives_ok(format('select public.artisan_declare_finished(%L)', current_setting('test.chantier')), 'travaux terminés');
select is(public.artisan_record_reception(current_setting('test.chantier')::uuid, current_date, 'Joint de la fenêtre'),
  'reserves_a_lever'::public.chantier_status, 'réception avec réserves notée');
select is(public.artisan_record_reception(current_setting('test.chantier')::uuid, current_date),
  'receptionne'::public.chantier_status, 'réserves levées notées');
select set_config('test.solde', public.artisan_record_settlement('e2289000-0000-4000-8000-0000000000a3',
  current_setting('test.chantier')::uuid, 'solde', 'virement', current_date)::text, true);
select results_eq(
  $$ select amount_cents, method from public.payments where id = 'e2289000-0000-4000-8000-0000000000a3' $$,
  $$ values (55000::bigint, 'virement'::text) $$, 'solde = total − acompte − démarrage');
select results_eq(
  $$ select kind::text, total_ttc_cents, jsonb_array_length(document -> 'deposits') from public.invoices
     where payment_id = 'e2289000-0000-4000-8000-0000000000a3' $$,
  $$ values ('solde'::text, 55000::bigint, 2) $$, 'facture de solde, acomptes déduits');
select is((select status::text from public.chantiers where id = current_setting('test.chantier')::uuid), 'cloture',
  'chantier clôturé');
select is((select sum(total_ttc_cents) from public.invoices where chantier_id = current_setting('test.chantier')::uuid),
  110000::numeric, 'les trois factures font le total du devis');

-- ---------- Garde-fous ----------
reset role;
select throws_ok($$ insert into public.payments (quote_id, chantier_id, artisan_id, kind, amount_cents, method, status, paid_at)
  values (current_setting('test.devis')::uuid, current_setting('test.chantier')::uuid,
    'e2284000-0000-4000-8000-000000000001', 'acompte', 100, 'stripe', 'paye', now()) $$,
  '23514', null, 'un paiement Stripe a un compte Stripe');
select throws_ok($$ insert into public.payments (quote_id, chantier_id, artisan_id, kind, amount_cents, method, status)
  values (current_setting('test.devis')::uuid, current_setting('test.chantier')::uuid,
    'e2284000-0000-4000-8000-000000000001', 'acompte', 100, 'cheque', 'en_attente') $$,
  '23514', null, 'un règlement noté est toujours payé');
select pg_temp.connecter('e2282000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ insert into public.payments (quote_id, chantier_id, artisan_id, kind, amount_cents, method, status, paid_at)
  values (current_setting('test.devis')::uuid, current_setting('test.chantier')::uuid,
    'e2284000-0000-4000-8000-000000000001', 'acompte', 100, 'cheque', 'paye', now()) $$,
  '42501', null, 'pas d''écriture directe des paiements');
select is((select count(*)::int from public.payments where method <> 'stripe'), 3, 'l''entreprise voit ses règlements');
select pg_temp.connecter('e2282000-0000-4000-8000-000000000002', 'artisan');
select is((select count(*)::int from public.payments), 0, 'un autre artisan ne voit rien');
select throws_ok(format($$ select public.artisan_record_reception(%L, current_date) $$, current_setting('test.chantier')),
  '42501', 'Chantier introuvable', 'ni ne note la réception');

select * from finish();
rollback;
