-- F-339 (ADR 0522) : le texte du contrat se lit dans l'inscription de démonstration (commerciaux
-- actifs, équipe), jamais les contrats des artisans ; rien ne s'y écrit.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('26402640-0000-4000-8000-000000000001', 'demo.artisan@example.test', '{}', '{"account_type":"artisan","siret":"00026210200018"}'),
  ('26402640-0000-4000-8000-000000000002', 'demo.commercial@example.test', '{"role":"commercial"}', '{}'),
  ('26402640-0000-4000-8000-000000000003', 'demo.suspendu@example.test', '{"role":"commercial"}', '{}'),
  ('26402640-0000-4000-8000-000000000004', 'demo.support@example.test', '{"role":"support"}', '{}'),
  ('26402640-0000-4000-8000-000000000005', 'demo.admin@example.test', '{"role":"admin"}', '{}'),
  ('26402640-0000-4000-8000-000000000006', 'demo.particulier@example.test', '{}', '{}');
insert into public.commercials (id, user_id, code, nom, status) values
  ('26402641-0000-4000-8000-000000000001', '26402640-0000-4000-8000-000000000002', 'actif-264', 'Alix Exemple', 'actif'),
  ('26402641-0000-4000-8000-000000000002', '26402640-0000-4000-8000-000000000003', 'suspendu-264', 'Sacha Exemple', 'suspendu');

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.subscription_contract_templates (version, titre, corps) values
  ('essai-264', 'Contrat fictif', '{"blocks":[{"k":"p","t":"Texte fictif."}],"annexes":[]}');
insert into public.subscription_contracts
  (artisan_id, user_id, template_version, plan_code, conditions, entreprise)
select id, user_id, 'essai-264', 'premium', '{}', '{}' from public.artisans
where user_id = '26402640-0000-4000-8000-000000000001';

set local role authenticated;
select pg_temp.connecter('26402640-0000-4000-8000-000000000001', 'artisan');
select isnt_empty($$ select 1 from public.subscription_contract_templates where version = 'essai-264' $$,
  'l''artisan lit toujours le texte du contrat');
select pg_temp.connecter('26402640-0000-4000-8000-000000000002', 'commercial');
select isnt_empty($$ select 1 from public.subscription_contract_templates where version = 'essai-264' $$,
  'un commercial actif lit le texte du contrat');
select is_empty($$ select 1 from public.subscription_contracts $$,
  'mais aucun contrat d''artisan');
select throws_ok(
  $$ update public.subscription_contract_templates set titre = 'Autre' $$, '42501', null,
  'il ne modifie pas le texte');
select throws_ok(
  $$ insert into public.subscription_contract_templates (version, titre, corps)
     values ('essai-264-b', 'Autre', '{"blocks":[]}') $$, '42501', null,
  'il n''en ajoute pas');
select pg_temp.connecter('26402640-0000-4000-8000-000000000003', 'commercial');
select is_empty($$ select 1 from public.subscription_contract_templates $$,
  'un commercial suspendu ne lit pas le texte');
select pg_temp.connecter('26402640-0000-4000-8000-000000000004', 'support', 'aal2');
select isnt_empty($$ select 1 from public.subscription_contract_templates where version = 'essai-264' $$,
  'le support lit le texte du contrat');
select pg_temp.connecter('26402640-0000-4000-8000-000000000004', 'marketing', 'aal2');
select is_empty($$ select 1 from public.subscription_contracts $$,
  'le marketing ne lit aucun contrat d''artisan');
select pg_temp.connecter('26402640-0000-4000-8000-000000000004', 'support', 'aal2');
select ok(jsonb_array_length(public.grade_scale() -> 'levels') > 0,
  'le support lit le barème du grade');
select pg_temp.connecter('26402640-0000-4000-8000-000000000005', 'admin', 'aal2');
select isnt_empty($$ select 1 from public.subscription_contract_templates where version = 'essai-264' $$,
  'l''administration lit le texte du contrat');
select pg_temp.connecter('26402640-0000-4000-8000-000000000006', 'particulier');
select is_empty($$ select 1 from public.subscription_contract_templates $$,
  'un particulier ne lit pas le texte');
select throws_ok($$ select public.grade_scale() $$, '42501', null,
  'ni le barème du grade');
reset role;
set local role anon;
select throws_ok($$ select 1 from public.subscription_contract_templates $$, '42501', null,
  'aucun accès sans compte');
reset role;

select * from finish();
rollback;
