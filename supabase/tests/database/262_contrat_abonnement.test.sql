-- F-337 (ADR 0520) : contrat d'abonnement de l'artisan. Droits de chaque rôle, un seul contrat à
-- signer à la fois, preuve exigée avant la signature, signature enregistrée une seule fois.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('26202620-0000-4000-8000-000000000001', 'contrat.a1@example.test', '{}', '{"account_type":"artisan","siret":"00026210200018"}'),
  ('26202620-0000-4000-8000-000000000002', 'contrat.a2@example.test', '{}', '{"account_type":"artisan","siret":"00026220100018"}'),
  ('26202620-0000-4000-8000-000000000003', 'contrat.part@example.test', '{}', '{}'),
  ('26202620-0000-4000-8000-000000000004', 'contrat.sup@example.test', '{"role":"support"}', '{}'),
  ('26202620-0000-4000-8000-000000000005', 'contrat.adm@example.test', '{"role":"admin"}', '{}');

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
create function pg_temp.artisan(uid uuid) returns uuid language sql as $$
  select id from public.artisans where user_id = uid;
$$;

insert into public.subscription_contract_templates (version, titre, corps) values
  ('essai-262', 'Contrat fictif', '{"blocks":[{"k":"p","t":"Texte fictif."}],"annexes":[]}');
select throws_ok(
  $$ insert into public.subscription_contract_templates (version, titre, corps) values ('vide', 'Vide', '{}') $$,
  '23514', null, 'un modèle sans texte est refusé');
update public.subscription_contract_templates set active = false where active;
update public.subscription_contract_templates set active = true where version = 'essai-262';
select throws_ok(
  $$ insert into public.subscription_contract_templates (version, titre, corps, active)
     values ('essai-262-b', 'Autre', '{"blocks":[]}', true) $$,
  '23505', null, 'un seul modèle en vigueur');

insert into public.subscription_contracts
  (id, artisan_id, user_id, template_version, plan_code, conditions, entreprise) values
  ('26200000-0000-4000-8000-000000000001', pg_temp.artisan('26202620-0000-4000-8000-000000000001'),
   '26202620-0000-4000-8000-000000000001', 'essai-262', 'base', '{}', '{}'),
  ('26200000-0000-4000-8000-000000000002', pg_temp.artisan('26202620-0000-4000-8000-000000000002'),
   '26202620-0000-4000-8000-000000000002', 'essai-262', 'premium', '{}', '{}');
select throws_ok(
  $$ insert into public.subscription_contracts (artisan_id, user_id, template_version, plan_code, conditions, entreprise)
     values (pg_temp.artisan('26202620-0000-4000-8000-000000000001'), '26202620-0000-4000-8000-000000000001',
       'essai-262', 'premium', '{}', '{}') $$,
  '23505', null, 'un seul contrat à signer à la fois');
select throws_ok(
  $$ update public.subscription_contracts set status = 'en_attente' where id = '26200000-0000-4000-8000-000000000001' $$,
  '23514', null, 'pas de signature sans la case d''engagement');

-- ---------- Droits ----------
set local role authenticated;
select pg_temp.connecter('26202620-0000-4000-8000-000000000001', null);
select results_eq($$ select id from public.subscription_contracts $$,
  $$ values ('26200000-0000-4000-8000-000000000001'::uuid) $$, 'l''artisan ne lit que ses contrats');
select isnt_empty($$ select 1 from public.subscription_contract_templates where version = 'essai-262' $$,
  'l''artisan lit le texte du contrat');
select throws_ok(
  $$ update public.subscription_contracts set status = 'signe' $$, '42501', null,
  'l''artisan ne modifie pas son contrat');
select throws_ok(
  $$ select public.record_subscription_contract_signature('26200000-0000-4000-8000-000000000001', now(), 'x', null) $$,
  '42501', null, 'l''artisan n''enregistre pas sa signature lui-même');
select pg_temp.connecter('26202620-0000-4000-8000-000000000003', 'particulier');
select is_empty($$ select 1 from public.subscription_contracts $$, 'un particulier ne lit aucun contrat');
select is_empty($$ select 1 from public.subscription_contract_templates $$, 'ni le texte du contrat');
select pg_temp.connecter('26202620-0000-4000-8000-000000000004', 'marketing', 'aal2');
select is_empty($$ select 1 from public.subscription_contracts $$, 'le marketing ne lit pas les contrats');
select pg_temp.connecter('26202620-0000-4000-8000-000000000005', 'admin', 'aal2');
select ok((select count(*) from public.subscription_contracts) >= 2, 'l''administration lit tous les contrats');
reset role;
set local role anon;
select throws_ok($$ select 1 from public.subscription_contracts $$, '42501', null, 'aucun accès sans compte');
select throws_ok($$ select 1 from public.subscription_contract_templates $$, '42501', null, 'ni au texte');
reset role;

-- ---------- Signature ----------
select is(
  public.record_subscription_contract_signature('26200000-0000-4000-8000-000000000001', now(), 'a/b.pdf', null),
  'remplace', 'un brouillon ne peut pas être signé');
update public.subscription_contracts
set status = 'en_attente', engagement_le = now(), engagement_texte = 'Je m''engage.', signing_url = 'https://exemple.test/s'
where id = '26200000-0000-4000-8000-000000000001';
select is(
  public.record_subscription_contract_signature('26200000-0000-4000-8000-000000000001', now(), 'a/b.pdf', 'a/p.pdf'),
  'signe', 'signature enregistrée');
select is(
  public.record_subscription_contract_signature('26200000-0000-4000-8000-000000000001', now(), 'a/c.pdf', null),
  'deja_signe', 'une seule fois');
select results_eq(
  $$ select status, signed_pdf_path, proof_path, signing_url from public.subscription_contracts
     where id = '26200000-0000-4000-8000-000000000001' $$,
  $$ values ('signe', 'a/b.pdf', 'a/p.pdf', null::text) $$, 'contrat signé et preuve gardés, lien effacé');

-- Nouveau contrat signé : l'ancien est remplacé.
insert into public.subscription_contracts
  (id, artisan_id, user_id, template_version, plan_code, conditions, entreprise, status, engagement_le) values
  ('26200000-0000-4000-8000-000000000003', pg_temp.artisan('26202620-0000-4000-8000-000000000001'),
   '26202620-0000-4000-8000-000000000001', 'essai-262', 'premium', '{}', '{}', 'en_attente', now());
select is(
  public.record_subscription_contract_signature('26200000-0000-4000-8000-000000000003', now(), 'a/d.pdf', null),
  'signe', 'second contrat signé');
select is((select status from public.subscription_contracts where id = '26200000-0000-4000-8000-000000000001'),
  'remplace', 'le précédent est remplacé');
select throws_ok(
  $$ select public.record_subscription_contract_signature('26200000-0000-4000-8000-0000000000ff', now(), 'x', null) $$,
  '22023', null, 'contrat inconnu refusé');

select * from finish();
rollback;
