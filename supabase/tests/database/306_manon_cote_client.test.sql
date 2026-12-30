-- Manon répond au client (F-488, ADR 0649) : éteinte d'origine, chacun chez soi. Données fictives (e306…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3060000-0000-4000-8000-000000000001', 'client306.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3060000-0000-4000-8000-000000000002', 'client306.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3060000-0000-4000-8000-000000000003', 'client306.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3060000-0000-4000-8000-000000000004', 'client306.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e3060000-0000-4000-8000-000000000005', 'client306.voisin@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e3061000-0000-4000-8000-000000000001', 'e3060000-0000-4000-8000-000000000001', 'valide', 'CLIENT 306', 'communes', true),
  ('e3061000-0000-4000-8000-000000000002', 'e3060000-0000-4000-8000-000000000002', 'valide', 'AUTRE 306', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e3061000-0000-4000-8000-000000000001', 'premium', 'cus_e306a', 'sub_e306a', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e3061000-0000-4000-8000-000000000001', 'e3060000-0000-4000-8000-000000000003', 'ouvrier', 'e3060000-0000-4000-8000-000000000001');
insert into public.projects (id, user_id, trade_code, description) values
  ('e3063000-0000-4000-8000-000000000001', 'e3060000-0000-4000-8000-000000000004', (select code from public.trades where active order by sort_order limit 1), 'Refaire la salle de bain, essai 306');
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e3062000-0000-4000-8000-000000000001', 'e3063000-0000-4000-8000-000000000001', 'e3061000-0000-4000-8000-000000000001', 'e3060000-0000-4000-8000-000000000004', '+33612345678');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title, ville_nom) values
  ('e3064000-0000-4000-8000-000000000001', 'e3063000-0000-4000-8000-000000000001', 'e3062000-0000-4000-8000-000000000001',
   'e3061000-0000-4000-8000-000000000001', 'e3060000-0000-4000-8000-000000000004', 'Bain 306', 'Nice');

create function pg_temp.connecter(uid uuid, p_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;

-- 1. Éteinte tant que l'artisan ne dit rien.
select pg_temp.connecter('e3060000-0000-4000-8000-000000000004', 'particulier');
set local role authenticated;
select is(public.chantier_assistant('e3064000-0000-4000-8000-000000000001'), null, 'éteinte d''origine');
select is(public.chantier_question_start('e3064000-0000-4000-8000-000000000001'), 'ferme', 'aucune question tant qu''elle est éteinte');
select throws_ok($$ select public.set_assistant_clients(true) $$, '42501', null, 'un client ne l''allume pas');
reset role;
select pg_temp.connecter('e3060000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select throws_ok($$ select public.set_assistant_clients(true) $$, '42501', null, 'un ouvrier non plus');
reset role;
select pg_temp.connecter('e3060000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok($$ select public.set_assistant_clients(true) $$, 'le patron l''allume');
select throws_ok($$ select public.set_assistant_clients(null) $$, '22023', null, 'ni oui ni non : refusé');
reset role;
select is(app.assistant_settings_of('e3060000-0000-4000-8000-000000000001') ->> 'clients', 'true', 'réglage relu');

-- 2. Le client voit l'assistante ; les autres, rien.
select pg_temp.connecter('e3060000-0000-4000-8000-000000000004', 'particulier');
set local role authenticated;
select is(public.chantier_assistant('e3064000-0000-4000-8000-000000000001') ->> 'entreprise', 'CLIENT 306', 'au nom de l''entreprise');
select is(public.chantier_question_start('e3064000-0000-4000-8000-000000000001'), 'ok', 'il peut demander');
reset role;
update public.subscriptions set status = 'canceled' where artisan_id = 'e3061000-0000-4000-8000-000000000001';
select is(public.chantier_question_start('e3064000-0000-4000-8000-000000000001'), 'ferme', 'abonnement fini : elle s''arrête');
update public.subscriptions set status = 'active' where artisan_id = 'e3061000-0000-4000-8000-000000000001';
set local role authenticated;
select throws_ok($$ select public.chantier_question_save('e3064000-0000-4000-8000-000000000001', 'e3060000-0000-4000-8000-000000000004', 'Quand ?', 'Demain') $$,
  '42501', null, 'personne n''écrit une réponse à sa place');
select throws_ok($$ insert into public.chantier_questions (chantier_id, artisan_id, user_id, question)
  values ('e3064000-0000-4000-8000-000000000001', 'e3061000-0000-4000-8000-000000000001', 'e3060000-0000-4000-8000-000000000004', 'Quand ?') $$,
  '42501', null, 'ni directement dans la table');
reset role;
select pg_temp.connecter('e3060000-0000-4000-8000-000000000005', 'particulier');
set local role authenticated;
select is(public.chantier_assistant('e3064000-0000-4000-8000-000000000001'), null, 'un autre client ne la voit pas');
select is(public.chantier_question_start('e3064000-0000-4000-8000-000000000001'), 'ferme', 'ni ne demande');
reset role;

-- 3. Les échanges gardés, et la question transmise dans la conversation.
select isnt(public.chantier_question_save('e3064000-0000-4000-8000-000000000001', 'e3060000-0000-4000-8000-000000000004', ' Quand ? ', 'Mardi.'), null, 'réponse gardée');
select isnt(public.chantier_question_save('e3064000-0000-4000-8000-000000000001', 'e3060000-0000-4000-8000-000000000004', 'Et la peinture ?', ''), null, 'question sans réponse gardée');
select is(public.chantier_question_save('e3064000-0000-4000-8000-000000000001', 'e3060000-0000-4000-8000-000000000005', 'Quand ?', 'Mardi.'), null, 'rien pour un autre client');
select is((select count(*)::int from public.chantier_questions where chantier_id = 'e3064000-0000-4000-8000-000000000001' and reponse is null), 1, 'une question attend l''artisan');
select pg_temp.connecter('e3060000-0000-4000-8000-000000000004', 'particulier');
set local role authenticated;
select is(jsonb_array_length(public.chantier_assistant('e3064000-0000-4000-8000-000000000001') -> 'questions'), 2, 'il relit ses échanges');
select lives_ok($$ select public.chantier_question_forward((select id from public.chantier_questions where reponse is null)) $$, 'il la transmet');
select lives_ok($$ select public.chantier_question_forward((select id from public.chantier_questions where reponse is null)) $$, 'deux touchers, un seul message');
reset role;
select is((select count(*)::int from public.messages where chantier_id = 'e3064000-0000-4000-8000-000000000001' and body = 'Et la peinture ?'
  and author_id = 'e3060000-0000-4000-8000-000000000004'), 1, 'écrite par le client, une fois');
select pg_temp.connecter('e3060000-0000-4000-8000-000000000005', 'particulier');
set local role authenticated;
select is((select count(*)::int from public.chantier_questions), 0, 'un autre client ne lit rien');
reset role;
select pg_temp.connecter('e3060000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.chantier_questions), 2, 'le patron relit ce qui a été répondu');
reset role;
select pg_temp.connecter('e3060000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.chantier_questions), 0, 'un autre artisan, non');
reset role;
select pg_temp.connecter('e3060000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.chantier_questions), 0, 'ni un ouvrier : on y parle d''argent');
reset role;

-- 4. Quinze questions par jour et par chantier.
select pg_temp.connecter('e3060000-0000-4000-8000-000000000004', 'particulier');
set local role authenticated;
select is((select string_agg(public.chantier_question_start('e3064000-0000-4000-8000-000000000001'), '') from generate_series(1, 14)), repeat('ok', 14), 'quinze en tout');
select is(public.chantier_question_start('e3064000-0000-4000-8000-000000000001'), 'limite', 'puis elle s''arrête');
reset role;
select * from finish();
rollback;
