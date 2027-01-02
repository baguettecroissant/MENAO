-- Questions écrites à l'assistante (F-511, ADR 0670) : une limite par formule, partagée par toute
-- l'entreprise ; les questions parlées ont leurs minutes. Données fictives (e316…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3160000-0000-4000-8000-000000000001', 'questions316.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3160000-0000-4000-8000-000000000002', 'questions316.chef@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3160000-0000-4000-8000-000000000003', 'questions316.base@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3160000-0000-4000-8000-000000000004', 'questions316.equipe@example.test', false, now(), '{"role":"admin"}', '{}'),
  ('e3160000-0000-4000-8000-000000000005', 'questions316.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e3161000-0000-4000-8000-000000000001', 'e3160000-0000-4000-8000-000000000001', 'valide', 'QUESTIONS 316', 'communes', true),
  ('e3161000-0000-4000-8000-000000000003', 'e3160000-0000-4000-8000-000000000003', 'valide', 'BASE 316', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e3161000-0000-4000-8000-000000000001', 'premium', 'cus_e316a', 'sub_e316a', 'trialing'),
  ('e3161000-0000-4000-8000-000000000003', 'base', 'cus_e316b', 'sub_e316b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e3161000-0000-4000-8000-000000000001', 'e3160000-0000-4000-8000-000000000002', 'chef', 'e3160000-0000-4000-8000-000000000001');

create function pg_temp.connecter(uid uuid, p_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal2',
    'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;
create function pg_temp.fini(p_status text default 'terminee') returns void language sql security definer as $$
  update public.assistant_messages set status = p_status where status = 'en_cours' and artisan_id::text like 'e3161000%'
$$;
create function pg_temp.utiliser(p_artisan uuid, p_user uuid, p_questions int) returns void language sql security definer as $$
  insert into public.assistant_usage (artisan_id, user_id, month, questions)
  values (p_artisan, p_user, app.paris_month(now()), p_questions)
  on conflict (artisan_id, month, user_id) do update set questions = excluded.questions
$$;

-- 1. Les limites décidées, les mêmes dans le comparatif.
select results_eq(
  $$ select code, (limites #>> '{agents,assistante_questions}')::int from public.plans where code in ('base', 'premium', 'entreprise') order by ordre $$,
  $$ values ('base'::text, 300), ('premium', 800), ('entreprise', 2000) $$,
  '300, 800 et 2 000 questions par mois');
select is(
  (select jsonb_object_agg(e.key, replace(e.value, ' ', '')::int) from public.plan_features f, jsonb_each_text(f.valeurs) e
   where f.libelle = 'Questions écrites à Manon par mois'),
  (select jsonb_object_agg(code, (limites #>> '{agents,assistante_questions}')::int) from public.plans where code <> 'logiciel'),
  'le comparatif annonce les limites appliquées');
select is((select count(*)::int from public.platform_settings where key = 'assistante_questions_mois'), 0,
  'plus de limite commune à toutes les formules');

-- 2. Un seul compteur pour l'entreprise, essai compris.
set local role authenticated;
select pg_temp.connecter('e3160000-0000-4000-8000-000000000001');
select is(public.assistant_ask('Qu''est-ce que j''ai demain ?') -> 'questions',
  '{"incluses": 800, "utilisees": 1, "restantes": 799}'::jsonb, 'la question du patron compte');
select pg_temp.fini();
select pg_temp.connecter('e3160000-0000-4000-8000-000000000002');
select is(public.assistant_ask('Où est le chantier ?') -> 'questions' -> 'utilisees', '2'::jsonb,
  'celle du chef d''équipe s''ajoute à la sienne');
select pg_temp.fini();
select is(public.my_assistant_thread() -> 'questions' -> 'restantes', '798'::jsonb, 'la discussion sait ce qu''il reste');
select is(public.my_ai_agents() -> 'questions', '{"incluses": 800, "utilisees": 2, "restantes": 798}'::jsonb,
  '« Ma formule » aussi');

-- 3. À la limite, plus personne de l'entreprise ; une autre entreprise n'est pas touchée.
select pg_temp.utiliser('e3161000-0000-4000-8000-000000000001', 'e3160000-0000-4000-8000-000000000001', 799);
select throws_ok($$ select public.assistant_ask('Encore ?') $$, '53400', null, 'limite atteinte par le patron : le chef s''arrête aussi');
select pg_temp.connecter('e3160000-0000-4000-8000-000000000003');
select is(public.assistant_ask('Bonjour') -> 'questions', '{"incluses": 300, "utilisees": 1, "restantes": 299}'::jsonb,
  'Base : ses 300 questions à elle');
-- Une réponse qui échoue ne compte pas.
select pg_temp.fini('echec');
select is(public.my_ai_agents() -> 'questions' -> 'utilisees', '0'::jsonb, 'réponse échouée : rendue');

-- 4. Parler : ses minutes, pas ses questions ; sans minutes, c'est une question comme une autre.
select pg_temp.connecter('e3160000-0000-4000-8000-000000000001');
select ok(public.assistant_ask('Je te raconte ma visite', null, true) ? 'reponse_id', 'questions épuisées : on peut encore lui parler');
select is(public.my_ai_agents() -> 'questions' -> 'utilisees', '800'::jsonb, 'une question parlée ne compte pas');
select pg_temp.fini('echec');
select is(public.my_ai_agents() -> 'questions' -> 'utilisees', '800'::jsonb, 'et n''est donc pas rendue si elle échoue');
reset role;
insert into public.assistant_voice_usage (artisan_id, month, seconds)
  values ('e3161000-0000-4000-8000-000000000001', app.paris_month(now()), 200 * 60);
set local role authenticated;
select throws_ok($$ select public.assistant_ask('Et maintenant ?', null, true) $$, '53400', null, 'minutes épuisées : la limite des questions revient');
select pg_temp.connecter('e3160000-0000-4000-8000-000000000003');
select is(public.assistant_ask('Je te parle', null, true) -> 'questions' -> 'utilisees', '1'::jsonb, 'Base n''a pas de voix : la question compte');
select pg_temp.fini();

-- 5. Le compteur repart avec le mois.
reset role;
update public.assistant_usage set month = (month - interval '1 month')::date where artisan_id = 'e3161000-0000-4000-8000-000000000001';
set local role authenticated;
select pg_temp.connecter('e3160000-0000-4000-8000-000000000002');
select is(public.assistant_ask('Nouveau mois') -> 'questions' -> 'utilisees', '1'::jsonb, 'le mois suivant repart de zéro');
select pg_temp.fini();

-- 6. Droits : compteur fermé, suivi réservé à l'équipe, client refusé.
select throws_ok($$ select count(*) from public.assistant_usage $$, '42501', null, 'compteur fermé aux comptes');
select throws_ok($$ select * from public.admin_assistant_usage() $$, '42501', null, 'suivi refusé à un artisan');
select pg_temp.connecter('e3160000-0000-4000-8000-000000000005', 'particulier');
select throws_ok($$ select public.assistant_ask('Bonjour') $$, '42501', null, 'réservée aux artisans');
select pg_temp.connecter('e3160000-0000-4000-8000-000000000004', 'admin');
select results_eq(
  $$ select entreprise, formule, questions, incluses, secondes_voix, cout_cents, eleve from public.admin_assistant_usage() where artisan_id::text like 'e3161000%' order by entreprise $$,
  $$ values ('BASE 316'::text, 'base'::text, 1, 300, 0, 3, false), ('QUESTIONS 316', 'premium', 1, 800, 12000, 1403, false) $$,
  'l''équipe voit l''usage de chaque entreprise et son coût estimé');
reset role;

-- 7. L'équipe est prévenue une fois par mois, au-delà de 30 €.
create function pg_temp.prevenus() returns int language sql as $$
  select count(*)::int from public.notifications
  where type = 'equipe_cout_assistante' and user_id = 'e3160000-0000-4000-8000-000000000004'
    and data::text like '%QUESTIONS 316%'
$$;
select app.send_assistant_cost_alerts();
select is(pg_temp.prevenus(), 0, 'sous le seuil : aucun message');
-- 533 questions et 200 minutes : 29,99 € ; une de plus passe le seuil.
update public.assistant_usage set questions = 533
  where artisan_id = 'e3161000-0000-4000-8000-000000000001' and month = app.paris_month(now());
select is((select eleve from app.assistant_costs(app.paris_month(now())) where artisan_id = 'e3161000-0000-4000-8000-000000000001'),
  false, '29,99 € : pas encore');
update public.assistant_usage set questions = 534
  where artisan_id = 'e3161000-0000-4000-8000-000000000001' and month = app.paris_month(now());
select app.send_assistant_cost_alerts();
select is(pg_temp.prevenus(), 1, 'seuil passé : l''équipe est prévenue');
select app.send_assistant_cost_alerts();
select is(pg_temp.prevenus(), 1, 'pas une seconde fois dans le mois');
select is((select count(*)::int from public.notifications where type = 'equipe_cout_assistante' and user_id = 'e3160000-0000-4000-8000-000000000001'),
  0, 'l''artisan ne reçoit pas ce message');
select is((select relrowsecurity from pg_class where oid = 'public.assistant_cost_alerts'::regclass), true, 'RLS activée sur les alertes');
select ok(not has_table_privilege('authenticated', 'public.assistant_cost_alerts', 'select'), 'alertes fermées aux comptes');
select is((select count(*)::int from cron.job where jobname = 'menao-cout-assistante'), 1, 'vérification prévue chaque matin');
select is((select relrowsecurity from pg_class where oid = 'public.assistant_usage'::regclass), true, 'RLS activée sur le compteur');

select * from finish();
rollback;
