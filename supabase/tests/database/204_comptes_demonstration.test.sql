-- Comptes de démonstration (F-260, ADR 0456) : une fiche retirée du site public reste proposée aux
-- seules sessions de démonstration, et seulement si l'artisan est lui-même un compte de démonstration.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2040000-0000-4000-8000-000000000001', 'demo204.artisan@example.test', false, now(), '{"role":"artisan","demo":true}', '{}'),
  ('c2040000-0000-4000-8000-000000000002', 'reel204.artisan@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2040000-0000-4000-8000-000000000003', 'demo204.client@example.test', false, now(), '{"role":"particulier","demo":true}', '{}'),
  ('c2040000-0000-4000-8000-000000000004', 'reel204.client@example.test', false, now(), '{"role":"particulier"}', '{}');

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id, assujetti_tva,
  masque_public)
values
  ('c2041000-0000-4000-8000-000000000001', 'c2040000-0000-4000-8000-000000000001', 'valide',
   '00000020400008', 'ARTISAN DEMO', '5710', '1 RUE DE LA PAIX', '06000', 'NICE', 'communes', true,
   'acct_demo_204', true, true),
  ('c2041000-0000-4000-8000-000000000002', 'c2040000-0000-4000-8000-000000000002', 'valide',
   '00000020400016', 'ARTISAN MASQUE', '5710', '2 RUE DE LA PAIX', '06000', 'NICE', 'communes', true,
   'acct_reel_204', true, true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status, trial_end)
values
  ('c2041000-0000-4000-8000-000000000001', 'base', 'cus_demo_204', 'sub_demo_204', 'trialing', now() + interval '30 days'),
  ('c2041000-0000-4000-8000-000000000002', 'base', 'cus_reel_204', 'sub_reel_204', 'trialing', now() + interval '30 days');

-- ---------- Comptes ----------
select ok(app.is_demo_account('c2040000-0000-4000-8000-000000000001'), 'artisan de démonstration reconnu');
select ok(not app.is_demo_account('c2040000-0000-4000-8000-000000000002'), 'artisan ordinaire non reconnu');
select ok(not app.is_demo_account('c2040000-0000-4000-8000-0000000000ff'), 'compte inconnu : non');

-- ---------- Sans session (pages publiques, tâches planifiées) ----------
select ok(not app.is_demo_session(), 'sans jeton : pas de session de démonstration');
select ok(not app.artisan_is_visible('c2041000-0000-4000-8000-000000000001'),
  'sans session : fiche de démonstration retirée invisible');

-- ---------- Session ordinaire ----------
select set_config('request.jwt.claims', jsonb_build_object(
  'sub', 'c2040000-0000-4000-8000-000000000004', 'role', 'authenticated', 'aal', 'aal1',
  'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select ok(not app.is_demo_session(), 'particulier ordinaire : pas de session de démonstration');
select ok(not app.artisan_is_visible('c2041000-0000-4000-8000-000000000001'),
  'particulier ordinaire : fiche de démonstration invisible');

-- ---------- Un drapeau dans user_metadata ne compte pas ----------
select set_config('request.jwt.claims', jsonb_build_object(
  'sub', 'c2040000-0000-4000-8000-000000000004', 'role', 'authenticated', 'aal', 'aal1',
  'app_metadata', jsonb_build_object('role', 'particulier'),
  'user_metadata', jsonb_build_object('demo', true))::text, true);
select ok(not app.is_demo_session(), 'user_metadata.demo ignoré');

-- ---------- Session de démonstration ----------
select set_config('request.jwt.claims', jsonb_build_object(
  'sub', 'c2040000-0000-4000-8000-000000000003', 'role', 'authenticated', 'aal', 'aal1',
  'app_metadata', jsonb_build_object('role', 'particulier', 'demo', true))::text, true);
select ok(app.is_demo_session(), 'session de démonstration reconnue');
select ok(app.artisan_is_visible('c2041000-0000-4000-8000-000000000001'),
  'session de démonstration : fiche de démonstration retirée visible');
select ok(not app.artisan_is_visible('c2041000-0000-4000-8000-000000000002'),
  'session de démonstration : fiche ordinaire retirée toujours invisible');

-- ---------- Les autres conditions restent exigées ----------
update public.artisans set connect_charges_enabled = false where id = 'c2041000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', jsonb_build_object(
  'sub', 'c2040000-0000-4000-8000-000000000003', 'role', 'authenticated', 'aal', 'aal1',
  'app_metadata', jsonb_build_object('role', 'particulier', 'demo', true))::text, true);
select ok(not app.artisan_is_visible('c2041000-0000-4000-8000-000000000001'),
  'session de démonstration : paiements non activés, invisible');

-- ---------- Droits ----------
select ok(not has_function_privilege('anon', 'app.is_demo_account(uuid)', 'execute'),
  'anon ne lit pas le drapeau des comptes');

select * from finish();
rollback;
