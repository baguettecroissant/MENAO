-- Nom prononcé de l'entreprise pour la secrétaire (F-279, ADR 0475) : réglage par le patron et le
-- chef d'équipe (un utilisateur de chaque rôle), gardé quand l'argument est absent, retiré quand il
-- est vide, lu dans le contexte de l'appel ; lectures selon le rôle. Données fictives (identifiants
-- c225…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2250000-0000-4000-8000-000000000001', 'nom225.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2250000-0000-4000-8000-000000000002', 'nom225.chef@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2250000-0000-4000-8000-000000000003', 'nom225.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2250000-0000-4000-8000-000000000004', 'nom225.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2250000-0000-4000-8000-000000000005', 'nom225.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2251000-0000-4000-8000-000000000001', 'c2250000-0000-4000-8000-000000000001', 'valide', 'PATRON 225', 'Plâtrerie & Clim 225', 'communes'),
  ('c2251000-0000-4000-8000-000000000004', 'c2250000-0000-4000-8000-000000000004', 'valide', 'AUTRE 225', null, 'communes');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c2251000-0000-4000-8000-000000000001', 'c2250000-0000-4000-8000-000000000002', 'chef', 'c2250000-0000-4000-8000-000000000001'),
  ('c2251000-0000-4000-8000-000000000001', 'c2250000-0000-4000-8000-000000000003', 'ouvrier', 'c2250000-0000-4000-8000-000000000001');

-- ---------- Structure ----------
select has_column('public', 'secretary_settings', 'spoken_name', 'colonne spoken_name');
select ok((select relrowsecurity from pg_class where oid = 'public.secretary_settings'::regclass),
  'RLS toujours activée sur secretary_settings');
select is(public.voice_secretary_context('c2251000-0000-4000-8000-000000000001') ->> 'nom_prononce', null,
  'sans réglage : aucun nom prononcé dans le contexte');

-- ---------- Patron ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2250000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select lives_ok(
  $$ select public.save_secretary_settings(null, true, 60, null, null, null, null, null, null, null, null,
       '  Marketti   Plâtrerie et Clim ') $$,
  'patron : enregistre le nom prononcé');
select is((select spoken_name from public.secretary_settings
  where artisan_id = 'c2251000-0000-4000-8000-000000000001'),
  'Marketti Plâtrerie et Clim', 'nom prononcé nettoyé et enregistré');
select lives_ok($$ select public.save_secretary_settings(null, true, 90, 'Pas le dimanche', 'lucie') $$,
  'appel sans le nom prononcé : toujours accepté');
select is((select spoken_name from public.secretary_settings
  where artisan_id = 'c2251000-0000-4000-8000-000000000001'),
  'Marketti Plâtrerie et Clim', 'nom prononcé gardé quand l''argument est absent');
select throws_ok(
  $$ select public.save_secretary_settings(null, true, 60, null, null, null, null, null, null, null, null,
       repeat('a', 81)) $$,
  '22023', 'Le nom prononcé est trop long (80 caractères au plus).', 'nom prononcé trop long : refusé');
reset role;
select is(public.voice_secretary_context('c2251000-0000-4000-8000-000000000001') ->> 'nom_prononce',
  'Marketti Plâtrerie et Clim', 'contexte de l''appel : nom prononcé');
select is(public.voice_secretary_context('c2251000-0000-4000-8000-000000000001') ->> 'entreprise',
  'Plâtrerie & Clim 225', 'contexte de l''appel : nom affiché inchangé (SMS, fiche)');
select throws_ok(
  $$ update public.secretary_settings set spoken_name = '' where artisan_id = 'c2251000-0000-4000-8000-000000000001' $$,
  '23514', null, 'nom prononcé vide en base : refusé');

-- ---------- Chef d'équipe : retire le nom prononcé ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2250000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select lives_ok(
  $$ select public.save_secretary_settings(null, true, 60, null, null, null, null, null, null, null, null, '') $$,
  'chef d''équipe : retire le nom prononcé');
select is((select spoken_name from public.secretary_settings
  where artisan_id = 'c2251000-0000-4000-8000-000000000001'), null, 'nom prononcé retiré');

-- ---------- Ouvrier, autre artisan, particulier, visiteur ----------
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2250000-0000-4000-8000-000000000003',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok(
  $$ select public.save_secretary_settings(null, true, 60, null, null, null, null, null, null, null, null, 'Allô') $$,
  '42501', null, 'ouvrier : nom prononcé refusé');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2250000-0000-4000-8000-000000000004',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.secretary_settings
  where artisan_id = 'c2251000-0000-4000-8000-000000000001'), 0, 'autre artisan : réglages invisibles');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2250000-0000-4000-8000-000000000005',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select throws_ok(
  $$ select public.save_secretary_settings(null, true, 60, null, null, null, null, null, null, null, null, 'Allô') $$,
  '42501', null, 'particulier : réglages refusés');
select throws_ok($$ select public.voice_secretary_context('c2251000-0000-4000-8000-000000000001') $$,
  '42501', null, 'particulier : contexte de l''appel réservé au serveur');
reset role;
set local role anon;
select is((select count(*)::int from public.secretary_settings), 0, 'visiteur : aucun réglage');
reset role;

select * from finish();
rollback;
