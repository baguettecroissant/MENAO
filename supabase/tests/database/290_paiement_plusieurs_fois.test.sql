-- F-447 (ADR 0609) : paiement en 2, 3 ou 4 fois (Alma). Éteint par défaut ; l'artisan l'active
-- (patron ou responsable) si sa formule le comprend et si Alma l'a accepté ; le client le voit ; le
-- rôle service seul le relit au moment de payer. Données fictives (f290…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('f2901000-0000-4000-8000-000000000001', 'fois290.client@example.test', false, now(), '{}', '{"first_name":"Lucie"}'),
  ('f2902000-0000-4000-8000-000000000001', 'fois290.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('f2902000-0000-4000-8000-000000000002', 'fois290.base@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}'),
  ('f2902000-0000-4000-8000-000000000003', 'fois290.chef@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Chef"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, nom_commercial, forme_juridique_code,
  adresse_ligne, adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id,
  assujetti_tva) values
  ('f2904000-0000-4000-8000-000000000001', 'f2902000-0000-4000-8000-000000000001', 'valide', '00000002700037',
   'PLOMBERIE 290', 'JF Exemple', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'acct_f290', true),
  ('f2904000-0000-4000-8000-000000000002', 'f2902000-0000-4000-8000-000000000002', 'valide', '00000001900000',
   'BASE 290', null, '1000', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, 'acct_f290b', true);
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('f2904000-0000-4000-8000-000000000001', 'f2902000-0000-4000-8000-000000000003', 'chef',
   'f2902000-0000-4000-8000-000000000001');
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('f2904000-0000-4000-8000-000000000001', 'decennale', 'f2904000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-290', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('f2904000-0000-4000-8000-000000000001', 'premium', 'cus_f290', 'sub_f290', 'active'),
  ('f2904000-0000-4000-8000-000000000002', 'base', 'cus_f290b', 'sub_f290b', 'active');

-- ---------- Formules ----------
select is(
  (select jsonb_object_agg(code, limites #> '{agents,paiement_fois}') from public.plans
   where code in ('base', 'premium', 'entreprise')),
  '{"base": false, "premium": true, "entreprise": true}'::jsonb, 'Premium et Ultimate seulement');

-- ---------- Éteint par défaut, et tant qu'Alma n'a pas accepté ----------
select pg_temp.connecter('f2902000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is(public.artisan_installments(),
  '{"formule": true, "individuel": false, "compte": true, "alma": null, "actif": false}'::jsonb,
  'patron : éteint par défaut, Alma pas encore demandé');
select throws_ok($$ select public.artisan_set_installments(true) $$, '22023',
  'Alma n''a pas encore accepté votre entreprise.', 'pas avant l''accord d''Alma');
select lives_ok($$ select public.artisan_set_installments(false) $$, 'l''éteindre est toujours possible');
select throws_ok($$ select public.artisan_set_installments(null) $$, '22023', 'Réglage invalide.', 'valeur vide refusée');
reset role;

select throws_ok($$ update public.artisans set connect_alma_status = 'autre'
  where id = 'f2904000-0000-4000-8000-000000000001' $$, '23514', null, 'réponse d''Alma inconnue refusée');
update public.artisans set connect_alma_status = 'active' where id in
  ('f2904000-0000-4000-8000-000000000001', 'f2904000-0000-4000-8000-000000000002');

-- L'artisan ne peut pas s'accorder lui-même l'accord d'Alma.
select pg_temp.connecter('f2902000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ update public.artisans set connect_alma_status = 'active'
  where id = 'f2904000-0000-4000-8000-000000000001' $$, '42501', null, 'colonne fermée à l''artisan');
select ok(not app_open.v, 'accord d''Alma sans choix de l''artisan : fermé')
  from (select (public.artisan_installments() ->> 'actif')::boolean as v) app_open;

-- ---------- Formule Base : jamais ----------
select pg_temp.connecter('f2902000-0000-4000-8000-000000000002', 'artisan');
select is(public.artisan_installments() -> 'formule', 'false'::jsonb, 'Base : pas compris');
select is(public.artisan_installments() -> 'individuel', 'true'::jsonb, 'entreprise individuelle signalée');
select throws_ok($$ select public.artisan_set_installments(true) $$, '22023',
  'Le paiement en plusieurs fois est compris dans les formules Premium et Ultimate.', 'Base : refusé');

-- ---------- Le client n'a pas ce réglage ----------
select pg_temp.connecter('f2901000-0000-4000-8000-000000000001', 'particulier');
select is(public.artisan_installments(), null, 'particulier : rien');
select throws_ok($$ select public.artisan_set_installments(true) $$, '42501', 'Réservé à l''entreprise',
  'particulier : refusé');
select throws_ok($$ select public.installments_open_for_quote(gen_random_uuid()) $$, '42501', null,
  'contrôle du paiement réservé au rôle service');
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok($$ select public.artisan_installments() $$, '42501', null, 'visiteur : refusé');
select throws_ok($$ select public.installments_open_for_quote(gen_random_uuid()) $$, '42501', null, 'visiteur : refusé');
reset role;

-- Même forcé dans la table, le choix ne suffit pas sans la formule.
insert into public.artisan_pricing_settings (artisan_id, installments_enabled)
values ('f2904000-0000-4000-8000-000000000002', true)
on conflict (artisan_id) do update set installments_enabled = true;
select is(app.installments_open('f2904000-0000-4000-8000-000000000002'), false, 'Base forcée : fermé au paiement');
select is(app.installments_open('f2904000-0000-4000-8000-000000000001'), false, 'Premium pas activé : fermé');
set local role service_role;
select is(public.installments_open_for_quote(gen_random_uuid()), false, 'devis inconnu : fermé');
reset role;

-- ---------- Chantier du carnet : devis signé, acompte dû ----------
select pg_temp.connecter('f2902000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple","email":"helene290@example.test"}')::text, true);
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Salle de bains')::text, true);
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"autre","designation":"Salle de bains","section":"Plomberie","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":300000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.devis'), current_date + 10),
  'devis envoyé (acompte 30 %)');
reset role;
select is(app.chantier_pay_view(current_setting('test.chantier')::uuid) -> 'installments', 'false'::jsonb,
  'client : rien tant que l''artisan ne l''a pas activé');

-- ---------- Le responsable l'active, le client le voit, le paiement le relit ----------
select pg_temp.connecter('f2902000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select is(public.artisan_set_installments(true) -> 'actif', 'true'::jsonb, 'chef d''équipe : activé');
reset role;
select is(app.chantier_pay_view(current_setting('test.chantier')::uuid) -> 'installments', 'true'::jsonb,
  'client : proposé');
set local role service_role;
select is(public.installments_open_for_quote(current_setting('test.devis')::uuid), true, 'ouvert au moment de payer');
reset role;

-- ---------- Client professionnel : Alma ne finance que les particuliers ----------
update public.clients set kind = 'pro', company_name = 'SCI Exemple', siren = '000000026'
where id = current_setting('test.client')::uuid;
select is(app.chantier_pay_view(current_setting('test.chantier')::uuid) -> 'installments', 'false'::jsonb,
  'client professionnel : pas proposé');
set local role service_role;
select is(public.installments_open_for_quote(current_setting('test.devis')::uuid), false,
  'client professionnel : refusé au moment de payer');
reset role;
update public.clients set kind = 'particulier', company_name = null, siren = null
where id = current_setting('test.client')::uuid;

-- ---------- Tout ce qui le referme ----------
update public.artisans set connect_alma_status = 'inactive' where id = 'f2904000-0000-4000-8000-000000000001';
select is(app.installments_open('f2904000-0000-4000-8000-000000000001'), false, 'Alma retire son accord : fermé');
update public.artisans set connect_alma_status = 'active', connect_charges_enabled = false
where id = 'f2904000-0000-4000-8000-000000000001';
select is(app.installments_open('f2904000-0000-4000-8000-000000000001'), false, 'paiements coupés : fermé');
update public.artisans set connect_charges_enabled = true where id = 'f2904000-0000-4000-8000-000000000001';
select is(app.installments_open('f2904000-0000-4000-8000-000000000001'), true, 'rétabli : ouvert');
update public.subscriptions set plan_code = 'base' where artisan_id = 'f2904000-0000-4000-8000-000000000001';
select is(app.installments_open('f2904000-0000-4000-8000-000000000001'), false, 'passage en Base : fermé');

select * from finish();
rollback;
