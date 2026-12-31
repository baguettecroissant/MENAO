-- « Mon solde » (F-498, ADR 0658) : client et chantier d'un paiement Stripe, réglage « Me prévenir »,
-- alertes de virement une seule fois, droits de chaque rôle. Données fictives (e312…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3121000-0000-4000-8000-000000000001', 'solde312.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie"}'),
  ('e3122000-0000-4000-8000-000000000001', 'solde312.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e3122000-0000-4000-8000-000000000002', 'solde312.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}'),
  ('e3122000-0000-4000-8000-000000000003', 'solde312.chef@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Chef"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code,
  adresse_ligne, adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id) values
  ('e3124000-0000-4000-8000-000000000001', 'e3122000-0000-4000-8000-000000000001', 'valide', '00031200900004',
   'PLOMBERIE 312', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'acct_e312'),
  ('e3124000-0000-4000-8000-000000000002', 'e3122000-0000-4000-8000-000000000002', 'valide', '00031201700007',
   'AUTRE 312', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, 'acct_e312b');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e3124000-0000-4000-8000-000000000001', 'e3122000-0000-4000-8000-000000000003', 'chef',
   'e3122000-0000-4000-8000-000000000001');

-- ---------- droits ----------
select ok(not has_function_privilege('authenticated', 'public.connect_known_payments(uuid, text[])', 'execute'),
  'paiements reconnus : service seulement');
select ok(not has_function_privilege('authenticated',
  'public.record_payout_alert(text, text, text, bigint, date, text, text)', 'execute'), 'alerte : service seulement');
select ok(not has_function_privilege('anon', 'public.set_payout_alerts(boolean)', 'execute'), 'réglage : jamais anonyme');
select ok(not has_function_privilege('anon', 'public.my_payout_alerts()', 'execute'), 'lecture : jamais anonyme');

-- ---------- alertes ----------
select is(public.record_payout_alert('acct_inconnu', 'parti', 'po_1', 100, '2027-01-04'), 'inconnu', 'compte inconnu');
select is(public.record_payout_alert('acct_e312', 'parti', 'po_1', 165430, '2027-01-04', '4417'), 'notifie', 'virement parti');
select is(public.record_payout_alert('acct_e312', 'parti', 'po_1', 165430, '2027-01-04', '4417'), 'deja', 'une seule fois');
select is(public.record_payout_alert('acct_e312', 'arrive', 'po_1', 165430, '2027-01-04', '4417'), 'notifie', 'puis arrivé');
select results_eq(
  $$ select type::text, data ->> 'montant', data ->> 'compte' from public.notifications
     where user_id = 'e3122000-0000-4000-8000-000000000001' order by 1 $$,
  $$ values ('virement_arrive', '165430', '4417'), ('virement_parti', '165430', '4417') $$, 'deux alertes au patron');
select is((select count(*)::int from public.notifications where user_id = 'e3122000-0000-4000-8000-000000000003'), 0,
  'rien au chef d''équipe');
select throws_ok($$ select public.record_payout_alert('acct_e312', 'perdu', 'po_1', 1, '2027-01-04') $$,
  '22023', 'Alerte de virement incomplète', 'étape inconnue refusée');
select ok(not app.email_wanted('e3122000-0000-4000-8000-000000000001', 'virement_parti'), 'parti : pas d''e-mail');
select ok(not app.email_wanted('e3122000-0000-4000-8000-000000000001', 'virement_arrive'), 'arrivé : pas d''e-mail');
select ok(app.email_wanted('e3122000-0000-4000-8000-000000000001', 'virement_refuse'), 'refusé : e-mail');
select ok(not app.email_wanted('e3122000-0000-4000-8000-000000000001', 'factures_electroniques_recues'),
  'les types déjà sans e-mail le restent');

-- ---------- « Me prévenir » ----------
select pg_temp.connecter('e3122000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select is(public.my_payout_alerts(), null, 'le chef d''équipe ne lit pas le réglage');
select throws_ok($$ select public.set_payout_alerts(false) $$, '42501', 'Réservé au responsable de l''entreprise',
  'le chef d''équipe ne le change pas');
select pg_temp.connecter('e3121000-0000-4000-8000-000000000001', 'particulier');
select throws_ok($$ select public.set_payout_alerts(false) $$, '42501', null, 'ni un particulier');
select pg_temp.connecter('e3122000-0000-4000-8000-000000000001', 'artisan');
select is(public.my_payout_alerts(), true, 'allumé par défaut');
select lives_ok($$ select public.set_notification_preferences(true, false) $$, 'autres préférences posées');
select lives_ok($$ select public.set_payout_alerts(false) $$, 'le patron coupe');
select is(public.my_payout_alerts(), false, 'coupé');
reset role;
select is((select notification_preferences #>> '{email,rappels}' from public.profiles
  where user_id = 'e3122000-0000-4000-8000-000000000001'), 'false', 'les autres préférences sont gardées');
select is(public.record_payout_alert('acct_e312', 'parti', 'po_2', 100, '2027-01-05'), 'coupee', 'coupé : rien');
select is(public.record_payout_alert('acct_e312', 'refuse', 'po_2', 100, '2027-01-05', '4417', 'compte'), 'notifie',
  'un refus est toujours signalé');

-- ---------- client et chantier d'un paiement ----------
select set_config('request.jwt.claims', '', true);
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at) values
  ('e3126000-0000-4000-8000-000000000001', 'e3121000-0000-4000-8000-000000000001', 'criteres_valides',
   'Projet 312', 'plombier', '06004', 'Antibes', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('e3127000-0000-4000-8000-000000000001', 'e3126000-0000-4000-8000-000000000001', 'e3124000-0000-4000-8000-000000000001',
   'e3121000-0000-4000-8000-000000000001', '+33600003120', 'acceptee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('e3128000-0000-4000-8000-000000000001', 'e3126000-0000-4000-8000-000000000001', 'e3127000-0000-4000-8000-000000000001',
   'e3124000-0000-4000-8000-000000000001', 'e3121000-0000-4000-8000-000000000001', 'Chauffe-eau');
insert into public.quotes (id, chantier_id, artisan_id, version, status, numero, total_ht_cents, total_tva_cents,
  total_ttc_cents, sent_at, valid_until, start_date, duration_days, payment_schedule, document, signed_at, signed_pdf_path) values
  ('e3129000-0000-4000-8000-000000000001', 'e3128000-0000-4000-8000-000000000001', 'e3124000-0000-4000-8000-000000000001',
   1, 'signe', 'DEVIS-2026-0312', 100000, 0, 100000, now(), current_date + 20, current_date + 30, 5,
   '[{"percent":30,"trigger":"signature","amount_cents":30000},{"percent":70,"trigger":"reception","amount_cents":70000}]',
   '{}', now(), 'e312/devis.pdf');
insert into public.payments (quote_id, chantier_id, artisan_id, kind, amount_cents, status, stripe_account_id,
  stripe_payment_intent_id, paid_at) values
  ('e3129000-0000-4000-8000-000000000001', 'e3128000-0000-4000-8000-000000000001', 'e3124000-0000-4000-8000-000000000001',
   'acompte', 30000, 'paye', 'acct_e312', 'pi_e312', '2026-12-29 23:30:00+00');
select results_eq(
  $$ select payment_intent, client, titre, tranche, montant, paye_le
     from public.connect_known_payments('e3124000-0000-4000-8000-000000000001', array['pi_e312', 'pi_x']) $$,
  $$ values ('pi_e312', 'Lucie', 'Chauffe-eau', 'acompte', 30000::bigint, '2026-12-30'::date) $$,
  'client, chantier, tranche et jour à Paris');
select is((select count(*)::int from public.connect_known_payments('e3124000-0000-4000-8000-000000000001', array['pi_x'])), 0,
  'paiement inconnu : rien');
select is((select count(*)::int from public.connect_known_payments('e3124000-0000-4000-8000-000000000001')), 1,
  'sans liste : les derniers paiements reçus');
select is((select count(*)::int from public.connect_known_payments('e3124000-0000-4000-8000-000000000002', array['pi_e312'])), 0,
  'jamais ceux d''un autre artisan');

select * from finish();
rollback;
