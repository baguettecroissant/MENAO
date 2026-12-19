-- F-322 : « Appareils connectés » de Mon compte : chacun ne voit et ne ferme que ses sessions.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('d6100000-0000-4000-8000-000000000001', 'appareils.a@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('d6100000-0000-4000-8000-000000000002', 'appareils.b@example.test', false, now(), '{}', '{}');
insert into auth.sessions (id, user_id, created_at, updated_at, user_agent) values
  ('d6200000-0000-4000-8000-000000000001', 'd6100000-0000-4000-8000-000000000001', now() - interval '2 days', now(), 'iPhone'),
  ('d6200000-0000-4000-8000-000000000002', 'd6100000-0000-4000-8000-000000000001', now() - interval '3 days', now() - interval '1 day', 'Mac Chrome'),
  ('d6200000-0000-4000-8000-000000000003', 'd6100000-0000-4000-8000-000000000002', now(), now(), 'Android');

create function pg_temp.connecter(uid uuid, sid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'session_id', sid
  )::text, true);
$$;

select pg_temp.connecter('d6100000-0000-4000-8000-000000000001', 'd6200000-0000-4000-8000-000000000001');
set local role authenticated;
select results_eq(
  $$ select id::text, user_agent, current from public.my_sessions() $$,
  $$ values ('d6200000-0000-4000-8000-000000000001', 'iPhone', true),
            ('d6200000-0000-4000-8000-000000000002', 'Mac Chrome', false) $$,
  'ses sessions seulement, la plus récente d''abord, celle-ci marquée');
select throws_ok($$ select public.revoke_my_session('d6200000-0000-4000-8000-000000000003') $$,
  '42501', 'Appareil introuvable', 'la session d''un autre compte ne se ferme pas');
select throws_ok($$ select public.revoke_my_session('d6200000-0000-4000-8000-000000000001') $$,
  '22023', null, 'cet appareil : par « Me déconnecter »');
select lives_ok($$ select public.revoke_my_session('d6200000-0000-4000-8000-000000000002') $$,
  'autre appareil fermé');
select is((select count(*)::int from public.my_sessions()), 1, 'il ne reste que cet appareil');
reset role;
select is((select count(*)::int from auth.sessions where user_id = 'd6100000-0000-4000-8000-000000000002'), 1,
  'les sessions de l''autre compte sont intactes');

set local role anon;
select throws_ok($$ select * from public.my_sessions() $$, '42501', null, 'visiteur : refusé');
reset role;

select * from finish();
rollback;
