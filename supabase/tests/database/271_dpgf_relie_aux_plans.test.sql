-- DPGF relié aux plans du même projet (F-387, ADR 0556) : même entreprise, bon genre de dossier,
-- un relevé pour plusieurs DPGF, et lien retiré avec le relevé. Données fictives (e271…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2710000-0000-4000-8000-000000000001', 'lien271.entreprise@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2710000-0000-4000-8000-000000000002', 'lien271.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2710000-0000-4000-8000-000000000003', 'lien271.base@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2711000-0000-4000-8000-000000000001', 'e2710000-0000-4000-8000-000000000001', 'valide', 'LIEN 271', 'communes', true),
  ('e2711000-0000-4000-8000-000000000002', 'e2710000-0000-4000-8000-000000000002', 'valide', 'AUTRE 271', 'communes', true),
  ('e2711000-0000-4000-8000-000000000003', 'e2710000-0000-4000-8000-000000000003', 'valide', 'BASE 271', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2711000-0000-4000-8000-000000000001', 'entreprise', 'cus_e271a', 'sub_e271a', 'active'),
  ('e2711000-0000-4000-8000-000000000002', 'entreprise', 'cus_e271b', 'sub_e271b', 'active'),
  ('e2711000-0000-4000-8000-000000000003', 'base', 'cus_e271c', 'sub_e271c', 'active');

insert into public.tenders (id, artisan_id, name, source_kind) values
  ('e2712000-0000-4000-8000-000000000001', 'e2711000-0000-4000-8000-000000000001', 'DPGF sols 271', 'xlsx'),
  ('e2712000-0000-4000-8000-000000000002', 'e2711000-0000-4000-8000-000000000001', 'DPGF peinture 271', 'pdf'),
  ('e2712000-0000-4000-8000-000000000003', 'e2711000-0000-4000-8000-000000000001', 'Plans 271', 'plan'),
  ('e2712000-0000-4000-8000-000000000004', 'e2711000-0000-4000-8000-000000000002', 'Plans voisins 271', 'plan'),
  ('e2712000-0000-4000-8000-000000000005', 'e2711000-0000-4000-8000-000000000003', 'DPGF base 271', 'xlsx');

create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;

set local role authenticated;
select pg_temp.connecter('e2710000-0000-4000-8000-000000000001');

select lives_ok($$ select public.artisan_link_tender_plans(
  'e2712000-0000-4000-8000-000000000001', 'e2712000-0000-4000-8000-000000000003') $$,
  'un DPGF Excel est relié aux plans');
select lives_ok($$ select public.artisan_link_tender_plans(
  'e2712000-0000-4000-8000-000000000002', 'e2712000-0000-4000-8000-000000000003') $$,
  'le même relevé sert à un second DPGF');
select is((select count(*)::integer from public.tenders
  where plan_tender_id = 'e2712000-0000-4000-8000-000000000003'), 2, 'deux DPGF reliés');

select throws_ok($$ select public.artisan_link_tender_plans(
  'e2712000-0000-4000-8000-000000000001', 'e2712000-0000-4000-8000-000000000002') $$,
  '22023', null, 'un DPGF ne tient pas lieu de plans');
select throws_ok($$ select public.artisan_link_tender_plans(
  'e2712000-0000-4000-8000-000000000003', 'e2712000-0000-4000-8000-000000000003') $$,
  '22023', null, 'un relevé de plans ne se relie pas à lui-même');
select throws_ok($$ select public.artisan_link_tender_plans(
  'e2712000-0000-4000-8000-000000000001', 'e2712000-0000-4000-8000-000000000004') $$,
  '22023', null, 'les plans d''une autre entreprise sont refusés');
select is((select plan_tender_id from public.tenders where id = 'e2712000-0000-4000-8000-000000000001'),
  'e2712000-0000-4000-8000-000000000003'::uuid, 'un refus ne change pas le lien');

-- Écriture directe sans effet (RLS, aucune politique d'écriture) : seulement par la fonction.
update public.tenders set plan_tender_id = null where id = 'e2712000-0000-4000-8000-000000000001';
select is((select plan_tender_id from public.tenders where id = 'e2712000-0000-4000-8000-000000000001'),
  'e2712000-0000-4000-8000-000000000003'::uuid, 'pas d''écriture directe du lien');

select lives_ok($$ select public.artisan_link_tender_plans('e2712000-0000-4000-8000-000000000002') $$,
  'le lien se retire');
select is((select plan_tender_id from public.tenders where id = 'e2712000-0000-4000-8000-000000000002'),
  null, 'plus de plans reliés');

-- Une autre entreprise ne touche pas à ce dossier.
select pg_temp.connecter('e2710000-0000-4000-8000-000000000002');
select throws_ok($$ select public.artisan_link_tender_plans(
  'e2712000-0000-4000-8000-000000000001', 'e2712000-0000-4000-8000-000000000004') $$,
  '22023', null, 'dossier d''une autre entreprise : introuvable');

-- Formule sans appels d'offres.
select pg_temp.connecter('e2710000-0000-4000-8000-000000000003');
select throws_ok($$ select public.artisan_link_tender_plans('e2712000-0000-4000-8000-000000000005') $$,
  '42501', null, 'formule Base : refusé');

-- Relevé supprimé : le DPGF reste, sans plans.
select pg_temp.connecter('e2710000-0000-4000-8000-000000000001');
select lives_ok($$ select public.artisan_delete_tender('e2712000-0000-4000-8000-000000000003') $$,
  'le relevé des plans se supprime');
select is((select count(*)::integer from public.tenders
  where id = 'e2712000-0000-4000-8000-000000000001' and plan_tender_id is null), 1,
  'le DPGF reste, sans lien');
reset role;

select ok(not has_function_privilege('anon', 'public.artisan_link_tender_plans(uuid, uuid)', 'execute'),
  'lien fermé aux visiteurs');

select * from finish();
rollback;
