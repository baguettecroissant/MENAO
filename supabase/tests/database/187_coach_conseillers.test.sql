-- Coach de poche des conseillers (F-198, lot 87, ADR 0398) : plafonds des appels payants (par jour
-- et par mois), minutes de voix ramenées à la durée réelle, numéro gardé dans le suivi, conseils
-- du lundi, avis, réglages réservés aux admins, cloisonnement. Données fictives (c187…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c1870000-0000-4000-8000-000000000001', 'c187.admin@example.test', false, now(), '{"role":"admin"}', '{}'),
  ('c1870000-0000-4000-8000-000000000002', 'c187.sarah@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c1870000-0000-4000-8000-000000000003', 'c187.ines@example.test', false, now(), '{"role":"commercial"}', '{}');
insert into public.commercials (id, user_id, code, nom, status) values
  ('c1871000-0000-4000-8000-000000000001', 'c1870000-0000-4000-8000-000000000002', 'sarah-187', 'Sarah Exemple', 'actif'),
  ('c1871000-0000-4000-8000-000000000002', 'c1870000-0000-4000-8000-000000000003', 'ines-187', 'Inès Exemple', 'actif');
insert into public.prospects (id, siret, denomination, commune, departement) values
  ('c1872000-0000-4000-8000-000000000001', '00000187100008', 'CHAUFFAGE C187', 'Nice', '06'),
  ('c1872000-0000-4000-8000-000000000002', '00000187200006', 'PLOMBERIE C187', 'Nice', '06');
insert into public.prospect_follows (prospect_id, commercial_id) values
  ('c1872000-0000-4000-8000-000000000002', 'c1871000-0000-4000-8000-000000000002');

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

select ok((select relrowsecurity from pg_class where oid = 'public.commercial_coach_settings'::regclass), 'RLS : réglages');
select ok((select relrowsecurity from pg_class where oid = 'public.commercial_coach_usage'::regclass), 'RLS : journal');
select ok((select relrowsecurity from pg_class where oid = 'public.commercial_weekly_tips'::regclass), 'RLS : conseils');
select ok(not has_function_privilege('authenticated', 'public.coach_reserve(uuid, text, numeric)', 'execute'),
  'réservation : clé serveur seulement');

-- ---------- Plafonds ----------
update public.commercial_coach_settings set phone_searches_day = 2, voice_minutes_day = 10, monthly_budget_cents = 15000;
select is(public.coach_reserve('c1870000-0000-4000-8000-000000000002', 'numero', 1) ->> 'status', 'ok', 'recherche 1');
select is(public.coach_reserve('c1870000-0000-4000-8000-000000000002', 'numero', 1) ->> 'status', 'ok', 'recherche 2');
select is(public.coach_reserve('c1870000-0000-4000-8000-000000000002', 'numero', 1) ->> 'status', 'plafond_jour',
  'plafond du jour atteint');
select is((public.coach_reserve('c1870000-0000-4000-8000-000000000002', 'voix', 8) ->> 'units')::numeric, 8::numeric,
  'voix : 8 minutes réservées');
select is((public.coach_reserve('c1870000-0000-4000-8000-000000000002', 'voix', 10) ->> 'units')::numeric, 2::numeric,
  'voix : il en reste 2 aujourd''hui');
select lives_ok($$ select public.coach_release_voice('c1870000-0000-4000-8000-000000000002',
  (select id from public.commercial_coach_usage where tool = 'voix' and units = 8), 125) $$, 'appel terminé après 2 min 05');
select is((select units from public.commercial_coach_usage where tool = 'voix' order by units desc limit 1), 3::numeric,
  'minutes ramenées à la durée réelle (3)');
select is((select cost_millicents from public.commercial_coach_usage where tool = 'voix' and units = 3), 54000,
  'coût recalculé');
select is(public.coach_reserve('c1870000-0000-4000-8000-000000000099', 'objection', 1) ->> 'status', 'interdit',
  'compte inconnu refusé');
update public.commercial_coach_settings set monthly_budget_cents = 1;
select is(public.coach_reserve('c1870000-0000-4000-8000-000000000003', 'objection', 1) ->> 'status', 'plafond_mois',
  'plafond du mois atteint');
update public.commercial_coach_settings set monthly_budget_cents = 15000;

-- ---------- Numéro gardé, conseils, avis ----------
select pg_temp.connecter('c1870000-0000-4000-8000-000000000002', 'commercial');
set local role authenticated;
select throws_ok($$ select public.commercial_keep_found_phone('c1872000-0000-4000-8000-000000000001', '0493', 'https://x.example') $$,
  '22023', 'Téléphone invalide.', 'numéro invalide refusé');
select lives_ok($$ select public.commercial_keep_found_phone('c1872000-0000-4000-8000-000000000001', '+33493000187',
  'https://chauffage-c187.example/contact') $$, 'numéro gardé');
select is((select phone from public.prospect_follows where prospect_id = 'c1872000-0000-4000-8000-000000000001'),
  '+33493000187', 'numéro dans son suivi');
select throws_ok($$ select public.commercial_keep_found_phone('c1872000-0000-4000-8000-000000000002', '+33493000188',
  'https://x.example') $$, '42501', 'Prospect suivi par un autre conseiller.', 'prospect d''une collègue');
select is((select count(*)::int from public.commercial_coach_usage), 4, 'son journal seulement');
select is(public.commercial_week_review(), null, 'pas encore de bilan');
select throws_ok($$ select public.admin_commercial_coach() $$, '42501', null, 'tableau du coach réservé aux admins');
select throws_ok($$ select public.admin_save_commercial_coach_settings(10, 10, 15000) $$, '42501', null,
  'réglages réservés aux admins');
reset role;

select is((select count(*)::int from public.coach_weekly_inputs(date_trunc('week', now() at time zone 'Europe/Paris')::date)
  where commercial_id = 'c1871000-0000-4000-8000-000000000001'), 1, 'matière des conseils');
select lives_ok($$ select public.coach_save_weekly_tips('c1871000-0000-4000-8000-000000000001',
  date_trunc('week', now() at time zone 'Europe/Paris')::date,
  '[{"title":"Le matin","text":"Vos inscriptions viennent avant 10 h.","source":"Mardi"}]', '{"visites":4}') $$,
  'conseils enregistrés');
select is((select count(*)::int from public.coach_weekly_inputs(date_trunc('week', now() at time zone 'Europe/Paris')::date)
  where commercial_id = 'c1871000-0000-4000-8000-000000000001'), 0, 'pas deux fois la même semaine');

select pg_temp.connecter('c1870000-0000-4000-8000-000000000002', 'commercial');
set local role authenticated;
select is(public.commercial_week_review() -> 'tips' -> 0 ->> 'title', 'Le matin', 'son bilan');
select lives_ok($$ select public.commercial_tips_feedback(true) $$, 'avis donné');
select is(public.commercial_week_review() ->> 'feedback', 'utile', 'avis gardé');
reset role;

select pg_temp.connecter('c1870000-0000-4000-8000-000000000003', 'commercial');
set local role authenticated;
select is(public.commercial_week_review(), null, 'bilan d''une collègue invisible');
select is((select count(*)::int from public.commercial_weekly_tips), 0, 'conseils d''une collègue invisibles');
reset role;

-- ---------- Admin ----------
select pg_temp.connecter('c1870000-0000-4000-8000-000000000001', 'admin');
set local role authenticated;
select is((public.admin_commercial_coach() ->> 'tips_useful')::int, 1, 'bilans jugés utiles');
select is(jsonb_array_length(public.admin_commercial_coach() -> 'tools'), 4, 'quatre outils');
select throws_ok($$ select public.admin_save_commercial_coach_settings(500, 10, 15000) $$, '22023',
  'Réglage hors limites.', 'réglage hors limites');
select lives_ok($$ select public.admin_save_commercial_coach_settings(15, 20, 20000) $$, 'réglages enregistrés');
reset role;
select is((select phone_searches_day from public.commercial_coach_settings), 20, 'réglage gardé');

-- ---------- Demande du lundi ----------
select is(app.request_weekly_tips('2027-02-09 09:00+01'), false, 'mardi : rien');
select is(app.request_weekly_tips('2027-02-08 05:00+01'), false, 'lundi avant 6 h : rien');

select * from finish();
rollback;
