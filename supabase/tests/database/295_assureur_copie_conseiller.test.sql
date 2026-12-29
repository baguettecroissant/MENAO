-- Conseiller en copie du message à l'assureur (F-463, ADR 0626). Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2950000-0000-4000-8000-000000000001', 'com295.conseiller@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c2950000-0000-4000-8000-000000000002', 'com295.suivi@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2950000-0000-4000-8000-000000000003', 'com295.seul@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2950000-0000-4000-8000-000000000004', 'com295.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.commercials (id, user_id, code, nom, status) values
  ('c2951000-0000-4000-8000-000000000001', 'c2950000-0000-4000-8000-000000000001', 'conseil-295', 'Camille Exemple', 'actif');
insert into public.artisans (id, user_id, status) values
  ('c2952000-0000-4000-8000-000000000001', 'c2950000-0000-4000-8000-000000000002', 'brouillon'),
  ('c2952000-0000-4000-8000-000000000002', 'c2950000-0000-4000-8000-000000000003', 'brouillon');
insert into public.commercial_attributions (artisan_id, commercial_id) values
  ('c2952000-0000-4000-8000-000000000001', 'c2951000-0000-4000-8000-000000000001');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal2', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

select pg_temp.connecter('c2950000-0000-4000-8000-000000000002', 'artisan_en_attente');
set local role authenticated;
select results_eq($$ select nom, email from public.my_signup_advisor() $$,
  $$ values ('Camille Exemple'::text, 'com295.conseiller@example.test'::text) $$, 'artisan inscrit avec un conseiller : le sien');
reset role;

select pg_temp.connecter('c2950000-0000-4000-8000-000000000003', 'artisan_en_attente');
set local role authenticated;
select is_empty($$ select * from public.my_signup_advisor() $$, 'artisan venu seul : personne');
reset role;

select pg_temp.connecter('c2950000-0000-4000-8000-000000000004', 'particulier');
set local role authenticated;
select is_empty($$ select * from public.my_signup_advisor() $$, 'particulier : personne');
reset role;

select pg_temp.connecter('c2950000-0000-4000-8000-000000000001', 'commercial');
set local role authenticated;
select is((select nom from public.my_signup_advisor()), 'Camille Exemple', 'démonstration : le conseiller se voit lui-même');
reset role;

update public.commercials set status = 'suspendu' where id = 'c2951000-0000-4000-8000-000000000001';
select pg_temp.connecter('c2950000-0000-4000-8000-000000000002', 'artisan_en_attente');
set local role authenticated;
select is_empty($$ select * from public.my_signup_advisor() $$, 'conseiller suspendu : plus en copie');
reset role;

set local role anon;
select throws_ok($$ select * from public.my_signup_advisor() $$, '42501', null, 'visiteur : refusé');
reset role;

select * from finish();
rollback;
