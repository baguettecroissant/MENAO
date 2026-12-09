-- Espace pro en mode appli, lot R1 (F-206, ADR 0405) : tout le compte en un seul appel, limité à
-- l'entreprise de l'utilisateur ; charte à signer par le patron seulement. Données fictives (c192…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('c1920000-0000-4000-8000-000000000001', 'contexte192.patron@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Lou"}'),
  ('c1920000-0000-4000-8000-000000000003', 'contexte192.ouvrier@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c1920000-0000-4000-8000-000000000005', 'contexte192.client@example.test', false, now(), now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c1921000-0000-4000-8000-000000000001', 'c1920000-0000-4000-8000-000000000001', 'valide', 'PATRON 192', 'Élec 192', 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c1921000-0000-4000-8000-000000000001', 'entreprise', 'cus_c192', 'sub_c192', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c1921000-0000-4000-8000-000000000001', 'c1920000-0000-4000-8000-000000000003', 'ouvrier', 'c1920000-0000-4000-8000-000000000001');
insert into public.artisan_absences (artisan_id, starts_on, ends_on, label) values
  ('c1921000-0000-4000-8000-000000000001', current_date + 3, current_date + 4, 'Congés'),
  ('c1921000-0000-4000-8000-000000000001', current_date - 10, current_date - 9, 'Passée');

select pg_temp.connecter('c1920000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is(public.pro_space_context('V0', 'B0') -> 'equipe' ->> 'role', 'patron', 'patron : sa place');
select is(public.pro_space_context('V0', 'B0') -> 'artisan' ->> 'status', 'valide', 'patron : sa fiche');
select is((public.pro_space_context('V0', 'B0') ->> 'charte')::boolean, false, 'charte de cette version pas signée');
select is(jsonb_array_length(public.pro_space_context('V0', 'B0') -> 'absences'), 1, 'absences à venir seulement');
select is(public.pro_space_context('V0', 'B0') -> 'abonnement' ->> 'status', 'active', 'abonnement');
-- Fiche retirée du site public par l'équipe (F-269, ADR 0465) : l'espace pro le sait.
select is((public.pro_space_context('V0', 'B0') -> 'artisan' ->> 'masque_public')::boolean, false,
  'fiche visible du site public');
reset role;
update public.artisans set masque_public = true where id = 'c1921000-0000-4000-8000-000000000001';
select pg_temp.connecter('c1920000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((public.pro_space_context('V0', 'B0') -> 'artisan' ->> 'masque_public')::boolean, true,
  'fiche masquée du site public');
reset role;

insert into public.artisan_charter_acceptances (artisan_id, version, rules_count, signer_name, company, siret, signature_path, engagement_version)
values ('c1921000-0000-4000-8000-000000000001', 'V0', 25, 'Lou Exemple', 'PATRON 192', '00000019200001', 'M 10 10 L 200 80 L 400 40', 'B0');
select pg_temp.connecter('c1920000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((public.pro_space_context('V0', 'B0') ->> 'charte')::boolean, true, 'charte signée');
reset role;

select pg_temp.connecter('c1920000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select is(public.pro_space_context('V9', 'B9') -> 'equipe' ->> 'role', 'ouvrier', 'membre : sa place');
select is((public.pro_space_context('V9', 'B9') ->> 'charte')::boolean, true, 'membre : rien à signer');
select is(public.pro_space_context('V9', 'B9') -> 'artisan' ->> 'id', 'c1921000-0000-4000-8000-000000000001',
  'membre : la fiche de son entreprise');
reset role;

select pg_temp.connecter('c1920000-0000-4000-8000-000000000005', 'particulier');
set local role authenticated;
select ok(public.pro_space_context('V0', 'B0') is null, 'particulier : rien');
reset role;

select * from finish();
rollback;
