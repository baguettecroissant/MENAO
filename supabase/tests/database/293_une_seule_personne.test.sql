-- F-459 (ADR 0623) : l'assistant choisi est connu de toute l'entreprise ; seul le patron ou un chef
-- le change, sans toucher aux autres réglages des appels. Données fictives (e293…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2930000-0000-4000-8000-000000000001', 'personne293.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2930000-0000-4000-8000-000000000002', 'personne293.chef@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2930000-0000-4000-8000-000000000003', 'personne293.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2930000-0000-4000-8000-000000000004', 'personne293.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2930000-0000-4000-8000-000000000005', 'personne293.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2931000-0000-4000-8000-000000000001', 'e2930000-0000-4000-8000-000000000001', 'valide', '00000002930006',
   'PERSONNE 293', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2931000-0000-4000-8000-000000000002', 'e2930000-0000-4000-8000-000000000004', 'valide', '00000002930014',
   'AUTRE 293', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2931000-0000-4000-8000-000000000001', 'premium', 'cus_e293a', 'sub_e293a', 'active'),
  ('e2931000-0000-4000-8000-000000000002', 'base', 'cus_e293b', 'sub_e293b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2931000-0000-4000-8000-000000000001', 'e2930000-0000-4000-8000-000000000002', 'chef', 'e2930000-0000-4000-8000-000000000001'),
  ('e2931000-0000-4000-8000-000000000001', 'e2930000-0000-4000-8000-000000000003', 'ouvrier', 'e2930000-0000-4000-8000-000000000001');

create function pg_temp.connecter(uid uuid, p_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;

set local role authenticated;
select pg_temp.connecter('e2930000-0000-4000-8000-000000000001');
select is(public.my_team_context() ->> 'assistant', null, 'aucun choix : la personne par défaut');
select lives_ok($$ select public.save_assistant_voice('alexandre') $$, 'le patron choisit');
select is(public.my_team_context() ->> 'assistant', 'alexandre', 'le patron voit son choix');
select is((select can_book from public.secretary_settings), true, 'les autres réglages gardent leur valeur habituelle');
select throws_ok($$ select public.save_assistant_voice('robot') $$, '22023', null, 'voix inconnue refusée');
select throws_ok($$ select public.save_assistant_voice(null) $$, '22023', null, 'voix vide refusée');

select lives_ok($$ select public.save_secretary_settings('Chez Paul', false, 90, 'Jamais le vendredi') $$, 'réglages des appels');
select pg_temp.connecter('e2930000-0000-4000-8000-000000000002');
select is(public.my_team_context() ->> 'assistant', 'alexandre', 'le chef voit la même personne');
select lives_ok($$ select public.save_assistant_voice('lucie') $$, 'un chef la change');
select results_eq(
  $$ select voice, display_name, can_book, visit_minutes, instructions from public.secretary_settings $$,
  $$ values ('lucie', 'Chez Paul', false, 90::smallint, 'Jamais le vendredi') $$,
  'seule la personne a changé');

select pg_temp.connecter('e2930000-0000-4000-8000-000000000003');
select is(public.my_team_context() ->> 'assistant', 'lucie', 'l''ouvrier parle à la même personne');
select is((select count(*) from public.secretary_settings), 0::bigint, 'sans lire les réglages des appels');
select throws_ok($$ select public.save_assistant_voice('claire') $$, '42501', null, 'un ouvrier ne la change pas');

select pg_temp.connecter('e2930000-0000-4000-8000-000000000004');
select is(public.my_team_context() ->> 'assistant', null, 'une autre entreprise garde la sienne');
select lives_ok($$ select public.save_assistant_voice('marcel') $$, 'formule Base : le choix est possible');
select is(public.my_team_context() ->> 'assistant', 'marcel', 'et il est gardé');

select pg_temp.connecter('e2930000-0000-4000-8000-000000000005', 'particulier');
select throws_ok($$ select public.save_assistant_voice('claire') $$, '42501', null, 'un particulier n''a rien à choisir');

reset role;
update public.artisan_members set suspended_at = now(), suspended_reason = 'places' where user_id = 'e2930000-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.connecter('e2930000-0000-4000-8000-000000000002');
select is(public.my_team_context() ->> 'assistant', null, 'accès suspendu : plus rien');

set local role anon;
select throws_ok($$ select public.save_assistant_voice('claire') $$, '42501', null, 'visiteur refusé');

select * from finish();
rollback;
