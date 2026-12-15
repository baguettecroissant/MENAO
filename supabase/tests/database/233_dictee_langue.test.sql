-- Dictée multilingue (F-292, ADR 0485) : langue de la dictée réglée par l'entreprise (patron ou
-- chef d'équipe), automatique par défaut, seulement parmi les langues proposées ; lecture par
-- l'entreprise seule. Données fictives (identifiants c233…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2330000-0000-4000-8000-000000000001', 'dictee233.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2330000-0000-4000-8000-000000000002', 'dictee233.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2330000-0000-4000-8000-000000000003', 'dictee233.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('c2331000-0000-4000-8000-000000000001', 'c2330000-0000-4000-8000-000000000001', 'valide', 'PATRON 233', 'communes', true),
  ('c2331000-0000-4000-8000-000000000002', 'c2330000-0000-4000-8000-000000000002', 'valide', 'AUTRE 233', 'communes', true);

select has_column('public', 'artisan_pricing_settings', 'dictation_language', 'colonne de la langue');

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2330000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select lives_ok($$ select public.artisan_set_dictation_language('pt') $$, 'patron : portugais');
select is((select dictation_language from public.artisan_pricing_settings
           where artisan_id = 'c2331000-0000-4000-8000-000000000001'), 'pt', 'langue enregistrée');
select throws_ok($$ select public.artisan_set_dictation_language('ro') $$, '22023', 'Langue non proposée.',
  'langue hors liste refusée');
select throws_ok($$ update public.artisan_pricing_settings set dictation_language = 'xx'
                    where artisan_id = 'c2331000-0000-4000-8000-000000000001' $$, '23514', null,
  'écriture directe : même contrôle');
select lives_ok($$ select public.artisan_set_dictation_language(null) $$, 'retour à l''automatique');
select is((select dictation_language from public.artisan_pricing_settings
           where artisan_id = 'c2331000-0000-4000-8000-000000000001'), null, 'automatique = null');
select lives_ok($$ select public.artisan_set_dictation_language('  ') $$, 'texte vide = automatique');
select lives_ok($$ select public.artisan_set_dictation_language('es') $$, 'patron : espagnol');

-- Autre entreprise : ne voit pas le réglage, ne le change pas.
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2330000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.artisan_pricing_settings
           where artisan_id = 'c2331000-0000-4000-8000-000000000001'), 0, 'autre entreprise : rien de visible');
select lives_ok($$ select public.artisan_set_dictation_language('it') $$, 'autre entreprise : son propre réglage');

-- Particulier : refusé.
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2330000-0000-4000-8000-000000000003',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select throws_ok($$ select public.artisan_set_dictation_language('fr') $$, '42501', null, 'particulier refusé');
reset role;

select is((select dictation_language from public.artisan_pricing_settings
           where artisan_id = 'c2331000-0000-4000-8000-000000000001'), 'es', 'réglage du patron intact');
select is((select dictation_language from public.artisan_pricing_settings
           where artisan_id = 'c2331000-0000-4000-8000-000000000002'), 'it', 'réglage de l''autre entreprise');

set local role anon;
select throws_ok($$ select public.artisan_set_dictation_language('fr') $$, '42501', null, 'anonyme refusé');
reset role;

select * from finish();
rollback;
