-- Option « plans de l'architecte » de Premium (F-492, ADR 0653) : activée par la direction seule,
-- journalisée ; 5 plans par mois avec l'option, 10 en Ultimate, refus sinon. Données fictives (e309…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3090000-0000-4000-8000-000000000001', 'o309.premium@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3090000-0000-4000-8000-000000000002', 'o309.base@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3090000-0000-4000-8000-000000000003', 'o309.ultimate@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3090000-0000-4000-8000-000000000004', 'o309.admin@example.test', false, now(), '{"role":"admin"}', '{}'),
  ('e3090000-0000-4000-8000-000000000005', 'o309.support@example.test', false, now(), '{"role":"support"}', '{}'),
  ('e3090000-0000-4000-8000-000000000006', 'o309.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e3091000-0000-4000-8000-000000000001', 'e3090000-0000-4000-8000-000000000001', 'valide', 'PREMIUM 309', 'communes', true),
  ('e3091000-0000-4000-8000-000000000002', 'e3090000-0000-4000-8000-000000000002', 'valide', 'BASE 309', 'communes', true),
  ('e3091000-0000-4000-8000-000000000003', 'e3090000-0000-4000-8000-000000000003', 'valide', 'ULTIMATE 309', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e3091000-0000-4000-8000-000000000001', 'premium', 'cus_e309a', 'sub_e309a', 'active'),
  ('e3091000-0000-4000-8000-000000000002', 'base', 'cus_e309b', 'sub_e309b', 'active'),
  ('e3091000-0000-4000-8000-000000000003', 'entreprise', 'cus_e309c', 'sub_e309c', 'active');

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

-- ---------- Ce que disent les formules ----------
select is((select (limites #>> '{agents,plans_mois}')::int from public.plans where code = 'entreprise'), 10, 'Ultimate : 10 plans par mois');
select is((select (limites #>> '{agents,plans_option_mois}')::int from public.plans where code = 'premium'), 5, 'Premium : 5 plans par mois avec l''option');
select is((select (limites #>> '{agents,appels_offres}')::boolean from public.plans where code = 'premium'), false, 'Premium sans l''option : non compris');
select is(
  (select valeurs ->> 'premium' from public.plan_features where libelle = 'DPGF créé depuis un plan'),
  'En option · 5 plans par mois', 'comparatif : le nombre avec l''option');
select ok(
  (select points::text like '%En option%5 plans par mois%' and points::text not like '%sur les plans fournis · à venir%'
   from public.plans where code = 'premium'), 'carte Premium : l''option n''est plus « à venir »');

-- ---------- Avant l'option ----------
set local role authenticated;
select pg_temp.connecter('e3090000-0000-4000-8000-000000000001', 'artisan', 'aal1');
select throws_ok($$ select public.artisan_plan_reading_quota() $$, '42501',
  'Les appels d''offres sont inclus dans Ultimate, et en option avec Premium.', 'Premium sans l''option : refusé, et dit pourquoi');
select is((public.my_ai_agents() #>> '{agents,appels_offres}')::boolean, false, 'Premium sans l''option : outil fermé');

-- ---------- Qui peut l'activer ----------
select throws_ok($$ select public.admin_set_artisan_option('e3091000-0000-4000-8000-000000000001', 'plans', true) $$,
  '42501', null, 'l''artisan n''active pas son option');
select throws_ok($$ insert into public.artisan_options (artisan_id, option) values ('e3091000-0000-4000-8000-000000000001', 'plans') $$,
  '42501', null, 'écriture directe refusée');
select pg_temp.connecter('e3090000-0000-4000-8000-000000000005', 'support');
select throws_ok($$ select public.admin_set_artisan_option('e3091000-0000-4000-8000-000000000001', 'plans', true) $$,
  '42501', null, 'relation clients : refusé, même avec le droit d''agir sur les artisans');
select pg_temp.connecter('e3090000-0000-4000-8000-000000000004', 'admin', 'aal1');
select throws_ok($$ select public.admin_set_artisan_option('e3091000-0000-4000-8000-000000000001', 'plans', true) $$,
  '42501', null, 'direction sans double authentification : refusé');

select pg_temp.connecter('e3090000-0000-4000-8000-000000000004', 'admin');
select throws_ok($$ select public.admin_set_artisan_option('e3091000-0000-4000-8000-000000000002', 'plans', true) $$,
  '22023', 'Cette option s''ajoute à la formule Premium.', 'Base : pas d''option');
select throws_ok($$ select public.admin_set_artisan_option('e3091000-0000-4000-8000-000000000003', 'plans', true) $$,
  '22023', null, 'Ultimate : déjà compris');
select throws_ok($$ select public.admin_set_artisan_option('e3091000-0000-4000-8000-000000000001', 'autre', true) $$,
  '22023', null, 'option inconnue');
select lives_ok($$ select public.admin_set_artisan_option('e3091000-0000-4000-8000-000000000001', 'plans', true) $$, 'direction : activée');
select lives_ok($$ select public.admin_set_artisan_option('e3091000-0000-4000-8000-000000000001', 'plans', true) $$, 'activée deux fois : sans effet');
reset role;
select is(
  (select count(*)::int from public.audit_logs where action = 'artisan.option' and target_id::text = 'e3091000-0000-4000-8000-000000000001'),
  1, 'une seule trace au journal');

-- ---------- Avec l'option ----------
set local role authenticated;
select pg_temp.connecter('e3090000-0000-4000-8000-000000000001', 'artisan', 'aal1');
select is((public.my_ai_agents() #>> '{agents,appels_offres}')::boolean, true, 'outil ouvert');
select is(public.artisan_plan_reading_quota(), '{"used": 0, "limit": 5}'::jsonb, '5 plans par mois');
select lives_ok($$ select public.artisan_create_plan_tender('Maison 309',
  '[{"path":"e3091000-0000-4000-8000-000000000001/0b6f3c4e-1d2a-4b5c-8d9e-0f1a2b3c9601.jpg","name":"niveau.jpg"}]'::jsonb,
  array['plaquiste']) $$, 'il dépose un plan');
select lives_ok($$ select public.artisan_record_plan_reading((select id from public.tenders where name = 'Maison 309')) $$, 'lecture comptée');
select is((public.artisan_plan_reading_quota() ->> 'used')::int, 1, 'une lecture ce mois-ci');
select is((select count(*)::int from public.artisan_options), 0, 'l''artisan ne lit pas la ligne de l''équipe');

-- Les autres entreprises ne changent pas.
select pg_temp.connecter('e3090000-0000-4000-8000-000000000003', 'artisan', 'aal1');
select is((public.artisan_plan_reading_quota() ->> 'limit')::int, 10, 'Ultimate garde 10');
select pg_temp.connecter('e3090000-0000-4000-8000-000000000002', 'artisan', 'aal1');
select throws_ok($$ select public.artisan_plan_reading_quota() $$, '42501', null, 'Base : refusé');

-- ---------- Qui lit la ligne ----------
select pg_temp.connecter('e3090000-0000-4000-8000-000000000005', 'support');
select is((select count(*)::int from public.artisan_options where artisan_id = 'e3091000-0000-4000-8000-000000000001'), 1, 'relation clients : elle la voit');
select pg_temp.connecter('e3090000-0000-4000-8000-000000000006', 'particulier', 'aal1');
select is((select count(*)::int from public.artisan_options), 0, 'particulier : rien');
reset role;
set local role anon;
select throws_ok($$ select * from public.artisan_options $$, '42501', null, 'visiteur : refusé');
reset role;

-- ---------- Changement de formule : l'option suit la formule ----------
update public.subscriptions set plan_code = 'entreprise' where artisan_id = 'e3091000-0000-4000-8000-000000000001';
select is((app.plan_reading_quota('e3091000-0000-4000-8000-000000000001') ->> 'limit')::int, 10, 'passé en Ultimate : 10, sans cumul');
update public.subscriptions set plan_code = 'base' where artisan_id = 'e3091000-0000-4000-8000-000000000001';
select is(coalesce((app.artisan_agents('e3091000-0000-4000-8000-000000000001') #>> '{agents,appels_offres}')::boolean, false), false, 'revenu en Base : l''option ne donne rien');
update public.subscriptions set plan_code = 'premium' where artisan_id = 'e3091000-0000-4000-8000-000000000001';

-- ---------- Option coupée ----------
set local role authenticated;
select pg_temp.connecter('e3090000-0000-4000-8000-000000000004', 'admin');
select lives_ok($$ select public.admin_set_artisan_option('e3091000-0000-4000-8000-000000000001', 'plans', false) $$, 'direction : coupée');
select pg_temp.connecter('e3090000-0000-4000-8000-000000000001', 'artisan', 'aal1');
select throws_ok($$ select public.artisan_plan_reading_quota() $$, '42501', null, 'option coupée : refusé');
reset role;
select is((select count(*)::int from public.tenders where name = 'Maison 309'), 1, 'ses dossiers restent enregistrés');

select * from finish();
rollback;
