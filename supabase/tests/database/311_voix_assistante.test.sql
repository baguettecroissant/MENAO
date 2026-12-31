-- La voix de l'assistante (F-494, ADR 0655) : droits par formule, compteur du mois à part de celui des
-- appels, accès de chaque rôle. Données fictives (e311…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3110000-0000-4000-8000-000000000001', 'voix311.premium@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3110000-0000-4000-8000-000000000002', 'voix311.base@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3110000-0000-4000-8000-000000000003', 'voix311.ultimate@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3110000-0000-4000-8000-000000000004', 'voix311.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode) values
  ('e3111000-0000-4000-8000-000000000001', 'e3110000-0000-4000-8000-000000000001', 'valide', 'PREMIUM 311', 'communes'),
  ('e3111000-0000-4000-8000-000000000002', 'e3110000-0000-4000-8000-000000000002', 'valide', 'BASE 311', 'communes'),
  ('e3111000-0000-4000-8000-000000000003', 'e3110000-0000-4000-8000-000000000003', 'valide', 'ULTIMATE 311', 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e3111000-0000-4000-8000-000000000001', 'premium', 'cus_e311a', 'sub_e311a', 'active'),
  ('e3111000-0000-4000-8000-000000000002', 'base', 'cus_e311b', 'sub_e311b', 'active'),
  ('e3111000-0000-4000-8000-000000000003', 'entreprise', 'cus_e311c', 'sub_e311c', 'active');
insert into public.secretary_settings (artisan_id, voice) values ('e3111000-0000-4000-8000-000000000001', 'marcel');

create function pg_temp.connecter(uid uuid, p_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;

-- ---------- La fonction du serveur ----------
set local role service_role;
select is(public.assistant_voice_state('e3111000-0000-4000-8000-000000000001'),
  '{"incluses": 12000, "utilisees": 0, "restantes": 12000, "voix": "marcel"}'::jsonb, 'Premium : 200 minutes, et la voix choisie');
select is((public.assistant_voice_state('e3111000-0000-4000-8000-000000000002') ->> 'incluses')::int, 0, 'Base : pas de voix');
select is(public.assistant_voice_state('e3111000-0000-4000-8000-000000000002') ->> 'voix', null, 'aucun choix : la voix par défaut du site');
select is((public.assistant_voice_state('e3111000-0000-4000-8000-000000000003') ->> 'incluses')::int, 30000, 'Ultimate : 500 minutes');

select public.assistant_voice_spend('e3111000-0000-4000-8000-000000000001', 12);
select public.assistant_voice_spend('e3111000-0000-4000-8000-000000000001', 30);
select is((public.assistant_voice_state('e3111000-0000-4000-8000-000000000001') ->> 'utilisees')::int, 42, 'les secondes s''ajoutent');
select is((public.voice_artisan_agents('e3111000-0000-4000-8000-000000000001') ->> 'secondes_restantes')::int, 12000,
  'les minutes des appels ne bougent pas');
select public.assistant_voice_spend('e3111000-0000-4000-8000-000000000001', 20000);
select is((public.assistant_voice_state('e3111000-0000-4000-8000-000000000001') ->> 'restantes')::int, 0, 'épuisées : jamais moins que zéro');
reset role;

-- Le mois d'avant ne compte plus.
update public.assistant_voice_usage set month = (month - interval '1 month')::date
where artisan_id = 'e3111000-0000-4000-8000-000000000001';
select is((public.assistant_voice_state('e3111000-0000-4000-8000-000000000001') ->> 'restantes')::int, 12000, 'nouveau mois : tout revient');

-- ---------- Chacun chez soi ----------
set local role authenticated;
select pg_temp.connecter('e3110000-0000-4000-8000-000000000001', 'artisan');
select is((public.my_ai_agents() #>> '{assistante,incluses}')::int, 12000, 'l''artisan voit ses minutes');
select is(public.my_ai_agents() -> 'appels', '[]'::jsonb, 'et toujours ses appels');
select is((select count(*)::int from public.assistant_voice_usage), 1, 'il lit son compteur');
select throws_ok($$ insert into public.assistant_voice_usage values ('e3111000-0000-4000-8000-000000000001', '2027-03-01', 0) $$,
  '42501', null, 'il ne l''écrit pas');
select throws_ok($$ select public.assistant_voice_spend('e3111000-0000-4000-8000-000000000001', 1) $$, '42501', null, 'dépense : serveur seul');
select throws_ok($$ select public.assistant_voice_state('e3111000-0000-4000-8000-000000000001') $$, '42501', null, 'état : serveur seul');
select pg_temp.connecter('e3110000-0000-4000-8000-000000000002', 'artisan');
select is((select count(*)::int from public.assistant_voice_usage), 0, 'un autre artisan ne voit rien');
select pg_temp.connecter('e3110000-0000-4000-8000-000000000004', 'particulier');
select is((select count(*)::int from public.assistant_voice_usage), 0, 'un particulier ne voit rien');
select is(public.my_ai_agents(), null, 'un particulier n''a pas de minutes');
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.assistant_voice_usage $$, '42501', null, 'visiteur : fermé');
reset role;

select * from finish();
rollback;
