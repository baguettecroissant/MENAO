-- F-244 : « Être prévenu à l'ouverture », inscription par un visiteur, droits de chaque rôle.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('d7300000-0000-4000-8000-000000000001', 'alerte.client@example.test', false, now(), '{}', '{"first_name":"Camille"}'),
  ('d7300000-0000-4000-8000-000000000002', 'alerte.admin@example.test', false, now(), '{"role":"admin"}', '{"first_name":"Alex"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated',
    -- Un administrateur lit avec la double authentification (app.is_admin).
    'aal', case when app_role = 'admin' then 'aal2' else 'aal1' end, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

select ok((select relrowsecurity from pg_class where oid = 'public.launch_alerts'::regclass),
  'RLS activée sur launch_alerts');

-- Visiteur sans compte.
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select lives_ok($$ select public.subscribe_launch_alert('Visiteur@Example.test', true, null, null) $$,
  'visiteur : inscription par e-mail avec accord');
select lives_ok($$ select public.subscribe_launch_alert('visiteur@example.test', true, null, null) $$,
  'même adresse : aucune erreur, aucun doublon');
select lives_ok($$ select public.subscribe_launch_alert(null, false, 'ExponentPushToken[abc123]', 'ios') $$,
  'visiteur : inscription par notification');
select throws_ok($$ select public.subscribe_launch_alert('autre@example.test', false, null, null) $$,
  '22023', null, 'adresse sans accord : refusée');
select throws_ok($$ select public.subscribe_launch_alert(null, false, null, null) $$,
  '22023', null, 'ni adresse ni notification : refusé');
select throws_ok($$ select public.subscribe_launch_alert(null, false, 'pas-un-jeton', 'android') $$,
  '23514', null, 'jeton mal formé : refusé');
select throws_ok($$ select * from public.launch_alerts $$, '42501', null,
  'visiteur : aucune lecture');
reset role;

-- Client connecté : peut s'inscrire, ne lit rien.
select pg_temp.connecter('d7300000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select lives_ok($$ select public.subscribe_launch_alert(null, false, 'ExponentPushToken[abc123]', 'android') $$,
  'client : même jeton, plateforme mise à jour');
select is((select count(*)::int from public.launch_alerts), 0, 'client : aucune ligne visible');
reset role;

-- Administrateur : lecture.
select pg_temp.connecter('d7300000-0000-4000-8000-000000000002', 'admin');
set local role authenticated;
select results_eq(
  $$ select coalesce(email::text, platform::text) from public.launch_alerts order by created_at, email nulls last $$,
  $$ values ('visiteur@example.test'), ('android') $$,
  'admin : une adresse (en minuscules) et un appareil, sans doublon');
reset role;

select * from finish();
rollback;
