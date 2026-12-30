-- Lot 115 B (F-301, ADR 0494) : rentabilité du chantier. Devis signé HT, avenants signés (plus-value
-- et moins-value ; un avenant seulement envoyé ne compte pas), dépenses HT rattachées (une dépense
-- « à classer » ne compte pas), achats prévus au devis (hors main d'œuvre), et droits : le patron
-- seul ; chef d'équipe, ouvrier, particulier, équipe MENAO et autre entreprise n'obtiennent rien.
-- Formule (ADR 0643) : Premium et Ultimate ; en Base ou sans formule, aucune ligne.
-- Données fictives (e239…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2391000-0000-4000-8000-000000000001', 'rc239.particulier@example.test', false, now(), '{"role":"particulier"}', '{"first_name":"Lucie"}'),
  ('e2391000-0000-4000-8000-000000000002', 'rc239.equipe@example.test', false, now(), '{"role":"admin"}', '{"first_name":"Equipe"}'),
  ('e2392000-0000-4000-8000-000000000001', 'rc239.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2392000-0000-4000-8000-000000000002', 'rc239.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}'),
  ('e2392000-0000-4000-8000-000000000003', 'rc239.chef@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Chef"}'),
  ('e2392000-0000-4000-8000-000000000004', 'rc239.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Ouvrier"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, nom_commercial, forme_juridique_code,
  adresse_ligne, adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id,
  assujetti_tva) values
  ('e2394000-0000-4000-8000-000000000001', 'e2392000-0000-4000-8000-000000000001', 'valide', '00000002700037',
   'PLATRERIE 239', 'LB Exemple', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'acct_e239', true),
  ('e2394000-0000-4000-8000-000000000002', 'e2392000-0000-4000-8000-000000000002', 'valide', '00000001900000',
   'AUTRE 239', null, '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, 'acct_e239b', true);
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2394000-0000-4000-8000-000000000001', 'e2392000-0000-4000-8000-000000000003', 'chef',
   'e2392000-0000-4000-8000-000000000001'),
  ('e2394000-0000-4000-8000-000000000001', 'e2392000-0000-4000-8000-000000000004', 'ouvrier',
   'e2392000-0000-4000-8000-000000000001');
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2394000-0000-4000-8000-000000000001', 'decennale', 'e2394000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-239', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2394000-0000-4000-8000-000000000001', 'premium', 'cus_e239', 'sub_e239', 'active');

-- ---------- Devis de 3 000 € HT : 1 000 € de fournitures, 2 000 € de main d'œuvre ----------
select pg_temp.connecter('e2392000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple","email":"helene239@example.test"}')::text, true);
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Rénovation du séjour')::text, true);
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"materiel","designation":"Plaques de plâtre","quantityMilli":10000,"unit":"u","unitPriceHtCents":10000,"vatRateBp":1000},
  {"type":"main_oeuvre","designation":"Pose","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":200000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select is((select count(*)::int from public.artisan_chantier_profits()), 0,
  'sans devis signé : aucune ligne');
reset role;

-- Coûts privés du devis : 60 € l'unité de plaques (600 €), 1 500 € de main d'œuvre (non comptée).
insert into public.quote_line_costs (quote_id, position, unit_cost_cents)
select l.quote_id, l.position, case l.type when 'materiel' then 6000 else 150000 end
from public.quote_lines l where l.quote_id = current_setting('test.devis')::uuid;

select pg_temp.connecter('e2392000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.devis'), current_date + 10),
  'devis envoyé');
reset role;
select public.transition_chantier(current_setting('test.chantier')::uuid, 'devis_signe', '{}');
update public.quotes set status = 'signe', signed_at = now() - interval '1 day', signed_pdf_path = 'e2394000/signe.pdf'
where id = current_setting('test.devis')::uuid;

select pg_temp.connecter('e2392000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select results_eq(
  $$ select chantier_id, signed_ht_cents, expenses_ht_cents, expense_count, planned_purchases_cents
     from public.artisan_chantier_profits() $$,
  format($$ values (%L::uuid, 300000::bigint, 0::bigint, 0, 60000::bigint) $$, current_setting('test.chantier')),
  'devis signé, sans dépense : 3 000 € HT, achats prévus 600 € (main d''œuvre non comptée)');
reset role;

-- ---------- Dépenses : deux sur le chantier, une « à classer », une d'une autre entreprise ----------
insert into public.expenses (artisan_id, chantier_id, title, issued_on, total_ht_cents, total_tva_cents) values
  ('e2394000-0000-4000-8000-000000000001', current_setting('test.chantier')::uuid, 'Plaques', current_date, 50000, 10000),
  ('e2394000-0000-4000-8000-000000000001', current_setting('test.chantier')::uuid, 'Visserie', current_date, 12050, 2410),
  ('e2394000-0000-4000-8000-000000000001', null, 'Carburant', current_date, 9999, 2000),
  ('e2394000-0000-4000-8000-000000000002', null, 'Autre entreprise', current_date, 77700, 0);

-- ---------- Avenants : + 500 € signé, − 200 € signé, + 999 € seulement envoyé ----------
insert into public.quote_amendments (quote_id, chantier_id, artisan_id, number, status, plus_ht_cents, moins_ht_cents,
  total_ht_cents, total_tva_cents, total_ttc_cents, document, sent_at, signed_at) values
  (current_setting('test.devis')::uuid, current_setting('test.chantier')::uuid, 'e2394000-0000-4000-8000-000000000001',
   1, 'signe', 50000, 0, 50000, 5000, 55000, '{}', now(), now()),
  (current_setting('test.devis')::uuid, current_setting('test.chantier')::uuid, 'e2394000-0000-4000-8000-000000000001',
   2, 'signe', 0, 20000, -20000, -2000, -22000, '{}', now(), now()),
  (current_setting('test.devis')::uuid, current_setting('test.chantier')::uuid, 'e2394000-0000-4000-8000-000000000001',
   3, 'envoye', 99900, 0, 99900, 9990, 109890, '{}', now(), null);

select pg_temp.connecter('e2392000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select results_eq(
  $$ select chantier_id, signed_ht_cents, expenses_ht_cents, expense_count, planned_purchases_cents
     from public.artisan_chantier_profits() $$,
  format($$ values (%L::uuid, 330000::bigint, 62050::bigint, 2, 60000::bigint) $$, current_setting('test.chantier')),
  'patron : devis + avenants signés (3 300 € HT), 2 dépenses du chantier (620,50 € HT)');
select is((select count(*)::int from public.artisan_chantier_profits(current_setting('test.chantier')::uuid)), 1,
  'patron : un chantier demandé');
select is((select count(*)::int from public.artisan_chantier_profits(gen_random_uuid())), 0,
  'patron : chantier inconnu, aucune ligne');

-- ---------- Droits : personne d'autre ----------
select pg_temp.connecter('e2392000-0000-4000-8000-000000000003', 'artisan');
select is((select count(*)::int from public.artisan_chantier_profits()), 0, 'chef d''équipe : rien');
select is((select count(*)::int from public.artisan_chantier_profits(current_setting('test.chantier')::uuid)), 0,
  'chef d''équipe : rien, même en nommant le chantier');
select pg_temp.connecter('e2392000-0000-4000-8000-000000000004', 'artisan');
select is((select count(*)::int from public.artisan_chantier_profits(current_setting('test.chantier')::uuid)), 0,
  'ouvrier : rien');
select pg_temp.connecter('e2391000-0000-4000-8000-000000000001', 'particulier');
select is((select count(*)::int from public.artisan_chantier_profits(current_setting('test.chantier')::uuid)), 0,
  'particulier : rien');
select pg_temp.connecter('e2391000-0000-4000-8000-000000000002', 'admin');
select is((select count(*)::int from public.artisan_chantier_profits(current_setting('test.chantier')::uuid)), 0,
  'équipe MENAO : rien');
select pg_temp.connecter('e2392000-0000-4000-8000-000000000002', 'artisan');
select is((select count(*)::int from public.artisan_chantier_profits(current_setting('test.chantier')::uuid)), 0,
  'autre entreprise : rien');
reset role;

select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok('select * from public.artisan_chantier_profits()', '42501', null, 'visiteur : fonction fermée');
reset role;

-- ---------- Formule : marge en Premium et Ultimate, dépenses dans toutes (ADR 0643) ----------
update public.subscriptions set plan_code = 'base' where artisan_id = 'e2394000-0000-4000-8000-000000000001';
select pg_temp.connecter('e2392000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.artisan_chantier_profits()), 0, 'formule Base : aucune marge');
select is((select count(*)::int from public.artisan_chantier_profits(current_setting('test.chantier')::uuid)), 0,
  'formule Base : rien, même en nommant le chantier');
select is((select count(*)::int from public.expenses where chantier_id = current_setting('test.chantier')::uuid), 2,
  'formule Base : les dépenses du chantier restent lisibles');
reset role;
update public.subscriptions set plan_code = 'entreprise' where artisan_id = 'e2394000-0000-4000-8000-000000000001';
select pg_temp.connecter('e2392000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.artisan_chantier_profits()), 1, 'formule Ultimate : la marge revient');
reset role;
update public.subscriptions set status = 'canceled' where artisan_id = 'e2394000-0000-4000-8000-000000000001';
select pg_temp.connecter('e2392000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.artisan_chantier_profits()), 0, 'formule terminée : aucune marge');
reset role;
update public.subscriptions set plan_code = 'premium', status = 'active'
where artisan_id = 'e2394000-0000-4000-8000-000000000001';

-- ---------- Chantier annulé : hors de la liste ----------
select public.transition_chantier(current_setting('test.chantier')::uuid, 'annulation');
select pg_temp.connecter('e2392000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.artisan_chantier_profits()), 0, 'chantier annulé : hors de la liste');
reset role;

select * from finish();
rollback;
