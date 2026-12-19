-- Messagerie fiable (F-330, ADR 0513) : « lu » propre à chaque personne de l'équipe, historique
-- par pages, la cloche ne compte plus les messages. Données fictives (c258…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2580000-0000-4000-8000-000000000001', 'msg258.patron@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('c2580000-0000-4000-8000-000000000002', 'msg258.chef@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Chloé"}'),
  ('c2580000-0000-4000-8000-000000000005', 'msg258.client@example.test', false, now(), now(), '{"role":"particulier"}', '{"first_name":"Claire"}'),
  ('c2580000-0000-4000-8000-000000000009', 'msg258.autre@example.test', false, now(), now(), '{"role":"particulier"}', '{"first_name":"Alex"}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2581000-0000-4000-8000-000000000001', 'c2580000-0000-4000-8000-000000000001', 'valide', 'PATRON 258', 'Plomberie 258', 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2581000-0000-4000-8000-000000000001', 'entreprise', 'cus_c258', 'sub_c258', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c2581000-0000-4000-8000-000000000001', 'c2580000-0000-4000-8000-000000000002', 'chef', 'c2580000-0000-4000-8000-000000000001');
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at) values
  ('c2582000-0000-4000-8000-000000000001', 'c2580000-0000-4000-8000-000000000005', 'criteres_valides', 'Projet 258',
   'plombier', '06004', 'Antibes', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('c2583000-0000-4000-8000-000000000001', 'c2582000-0000-4000-8000-000000000001', 'c2581000-0000-4000-8000-000000000001',
   'c2580000-0000-4000-8000-000000000005', '+33600002580', 'acceptee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('c2584000-0000-4000-8000-000000000001', 'c2582000-0000-4000-8000-000000000001', 'c2583000-0000-4000-8000-000000000001',
   'c2581000-0000-4000-8000-000000000001', 'c2580000-0000-4000-8000-000000000005', 'Chantier 258');
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'en_cours' where id = 'c2584000-0000-4000-8000-000000000001';
select set_config('menao.transition_chantier', '', true);

-- ---------- Table des lectures : RLS ----------
select ok((select relrowsecurity from pg_class where oid = 'public.message_reads'::regclass), 'message_reads : RLS activée');
select ok(not has_table_privilege('authenticated', 'public.message_reads', 'insert'), 'message_reads : pas d''écriture directe');
select ok(not has_table_privilege('anon', 'public.message_reads', 'select'), 'message_reads : rien pour les visiteurs');

-- ---------- Le client écrit ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2580000-0000-4000-8000-000000000005',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select lives_ok($$ select public.send_message('c2584000-0000-4000-8000-000000000001', 'Bonjour') $$, 'client : message');
reset role;

-- ---------- Le chef lit : le patron, lui, ne l'a pas encore lu ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2580000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is(public.my_unread_messages(), 1, 'chef : un message non lu');
select is(public.mark_conversation_read('c2584000-0000-4000-8000-000000000001'), 1, 'chef : marque lu');
select is(public.my_unread_messages(), 0, 'chef : plus rien de non lu');
select is((select unread from public.my_conversations() where chantier_id = 'c2584000-0000-4000-8000-000000000001'), 0,
  'chef : conversation lue');
select is((select count(*)::int from public.message_reads), 1, 'chef : voit sa seule lecture');

select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2580000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is(public.my_unread_messages(), 1, 'patron : le message reste non lu pour lui');
select is((select unread from public.my_conversations() where chantier_id = 'c2584000-0000-4000-8000-000000000001'), 1,
  'patron : conversation avec un non lu');
select is((select count(*)::int from public.message_reads), 0, 'patron : ne voit pas la lecture du chef');
select throws_ok($$ insert into public.message_reads (chantier_id, user_id)
  values ('c2584000-0000-4000-8000-000000000001', 'c2580000-0000-4000-8000-000000000001') $$,
  '42501', null, 'patron : pas d''écriture directe');

-- ---------- La cloche ne compte pas les messages ; la conversation lue les marque lus ----------
reset role;
update public.notifications set status = 'envoyee', attempts = 1
where user_id = 'c2580000-0000-4000-8000-000000000001' and type = 'nouveaux_messages';
select ok(exists (select 1 from public.notifications where user_id = 'c2580000-0000-4000-8000-000000000001'
  and type = 'nouveaux_messages' and read_at is null), 'patron : notification du message envoyée, non lue');
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2580000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is(public.my_unread_notifications(), 0, 'patron : la cloche ne compte pas le message');
select is(public.mark_conversation_read('c2584000-0000-4000-8000-000000000001'), 0,
  'patron : rien de neuf à marquer pour le client (déjà lu par le chef)');
select is(public.my_unread_messages(), 0, 'patron : lu à son tour');
reset role;
select ok(not exists (select 1 from public.notifications where user_id = 'c2580000-0000-4000-8000-000000000001'
  and type = 'nouveaux_messages' and read_at is null), 'patron : notification du message marquée lue');

-- ---------- Historique par pages ----------
insert into public.messages (chantier_id, author_id, kind, body, created_at) values
  ('c2584000-0000-4000-8000-000000000001', 'c2580000-0000-4000-8000-000000000005', 'texte', 'P1', now() + interval '1 minute'),
  ('c2584000-0000-4000-8000-000000000001', 'c2580000-0000-4000-8000-000000000001', 'texte', 'P2', now() + interval '2 minutes'),
  ('c2584000-0000-4000-8000-000000000001', 'c2580000-0000-4000-8000-000000000005', 'texte', 'P3', now() + interval '3 minutes');
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2580000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.chantier_messages('c2584000-0000-4000-8000-000000000001')), 4,
  'sans limite : tout le fil');
select is((select array_agg(body order by created_at) from public.chantier_messages(
  'c2584000-0000-4000-8000-000000000001', null, 2)), array['P2', 'P3'], 'limite : les plus récents, dans l''ordre');
select is((select array_agg(body order by created_at) from public.chantier_messages(
  'c2584000-0000-4000-8000-000000000001', now() + interval '2 minutes', 2)), array['Bonjour', 'P1'],
  'page précédente : avant la borne');
select is(public.my_unread_messages(), 2, 'patron : deux nouveaux messages du client');

select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2580000-0000-4000-8000-000000000009',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select is((select count(*)::int from public.chantier_messages('c2584000-0000-4000-8000-000000000001', null, 10)), 0,
  'autre compte : aucun message');
select throws_ok($$ select public.mark_conversation_read('c2584000-0000-4000-8000-000000000001') $$,
  '42501', null, 'autre compte : conversation introuvable');

select * from finish();
rollback;
