-- Messagerie riche (F-331, ADR 0514) : vocaux, notes internes, créneaux et demandes de photos dans
-- le fil, réponses toutes faites, recherche. Données fictives (c259…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2590000-0000-4000-8000-000000000001', 'msg259.patron@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('c2590000-0000-4000-8000-000000000002', 'msg259.chef@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Chloé"}'),
  ('c2590000-0000-4000-8000-000000000005', 'msg259.client@example.test', false, now(), now(), '{"role":"particulier"}', '{"first_name":"Claire"}'),
  ('c2590000-0000-4000-8000-000000000009', 'msg259.autre@example.test', false, now(), now(), '{"role":"particulier"}', '{"first_name":"Alex"}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2591000-0000-4000-8000-000000000001', 'c2590000-0000-4000-8000-000000000001', 'valide', 'PATRON 259', 'Plomberie 259', 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2591000-0000-4000-8000-000000000001', 'entreprise', 'cus_c259', 'sub_c259', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c2591000-0000-4000-8000-000000000001', 'c2590000-0000-4000-8000-000000000002', 'chef', 'c2590000-0000-4000-8000-000000000001');
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at) values
  ('c2592000-0000-4000-8000-000000000001', 'c2590000-0000-4000-8000-000000000005', 'criteres_valides', 'Projet 259',
   'plombier', '06004', 'Antibes', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('c2593000-0000-4000-8000-000000000001', 'c2592000-0000-4000-8000-000000000001', 'c2591000-0000-4000-8000-000000000001',
   'c2590000-0000-4000-8000-000000000005', '+33600002590', 'acceptee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('c2594000-0000-4000-8000-000000000001', 'c2592000-0000-4000-8000-000000000001', 'c2593000-0000-4000-8000-000000000001',
   'c2591000-0000-4000-8000-000000000001', 'c2590000-0000-4000-8000-000000000005', 'Chantier 259');
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'rdv_planifie' where id = 'c2594000-0000-4000-8000-000000000001';
select set_config('menao.transition_chantier', '', true);

-- ---------- Tables : RLS ----------
select ok((select relrowsecurity from pg_class where oid = 'public.chantier_notes'::regclass), 'chantier_notes : RLS activée');
select ok((select relrowsecurity from pg_class where oid = 'public.message_templates'::regclass), 'message_templates : RLS activée');
select ok(not has_table_privilege('authenticated', 'public.chantier_notes', 'insert'), 'chantier_notes : pas d''écriture directe');
select ok(not has_table_privilege('authenticated', 'public.message_templates', 'update'), 'message_templates : pas d''écriture directe');
select ok(not has_table_privilege('anon', 'public.chantier_notes', 'select'), 'chantier_notes : rien pour les visiteurs');

-- ---------- Le chef : note interne, demande de photos ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2590000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select lives_ok($$ select public.send_internal_note('c2594000-0000-4000-8000-000000000001', 'Prévoir le joint de 40, café offert') $$,
  'chef : note interne');
select lives_ok($$ select public.request_photos_in_conversation('c2594000-0000-4000-8000-000000000001', 'La fuite de près, puis de loin') $$,
  'chef : demande de photos');
select is((select count(*)::int from public.chantier_messages('c2594000-0000-4000-8000-000000000001') where kind = 'note'), 1,
  'chef : la note est dans son fil');
select is((select count(*)::int from public.chantier_notes), 1, 'chef : lit la note en direct');
select is((select count(*)::int from public.search_my_messages('CAFE')), 1, 'chef : recherche sans accents ni majuscules');
select is((select kind::text from public.search_my_messages('joint')), 'note', 'chef : la note sort dans la recherche');
select is((select count(*)::int from public.search_my_messages('j')), 0, 'recherche : 2 caractères au moins');

-- ---------- Le client : ni la note ni sa trace ----------
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2590000-0000-4000-8000-000000000005',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select is((select count(*)::int from public.chantier_notes), 0, 'client : aucune note en direct');
select is((select count(*)::int from public.chantier_messages('c2594000-0000-4000-8000-000000000001') where kind = 'note'), 0,
  'client : aucune note dans le fil');
select is((select count(*)::int from public.chantier_messages('c2594000-0000-4000-8000-000000000001')), 1,
  'client : voit la demande de photos');
select is((select count(*)::int from public.search_my_messages('joint')), 0, 'client : la note ne sort pas dans la recherche');
select is((select count(*)::int from public.search_my_messages('fuite')), 1, 'client : retrouve la demande de photos');
select is(public.my_unread_messages(), 1, 'client : la demande compte, pas la note');
select throws_ok($$ select public.send_internal_note('c2594000-0000-4000-8000-000000000001', 'Essai') $$,
  '42501', null, 'client : pas de note interne');
select throws_ok($$ select public.propose_conversation_slots('c2594000-0000-4000-8000-000000000001',
  array[now() + interval '2 days']) $$, '42501', null, 'client : ne propose pas de créneaux');
reset role;
select ok(not exists (select 1 from public.notifications where user_id = 'c2590000-0000-4000-8000-000000000005'
  and data ->> 'messages' = '2'), 'client : la note n''est pas notifiée');

-- ---------- Créneaux : le patron propose, le client choisit ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2590000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok($$ select public.propose_conversation_slots('c2594000-0000-4000-8000-000000000001', array[now()]) $$,
  '22023', null, 'patron : créneau passé refusé');
select throws_ok($$ select public.propose_conversation_slots('c2594000-0000-4000-8000-000000000001',
  array[now() + interval '1 day', now() + interval '2 days', now() + interval '3 days', now() + interval '4 days']) $$,
  '22023', null, 'patron : 3 créneaux au plus');
select lives_ok($$ select public.propose_conversation_slots('c2594000-0000-4000-8000-000000000001',
  array[date_trunc('hour', now()) + interval '2 days', date_trunc('hour', now()) + interval '3 days'], 'Ça vous va ?') $$,
  'patron : 2 créneaux');
select lives_ok($$ select public.propose_conversation_slots('c2594000-0000-4000-8000-000000000001',
  array[date_trunc('hour', now()) + interval '4 days', date_trunc('hour', now()) + interval '5 days']) $$,
  'patron : nouvelle proposition');
select is((select array_agg(slot_state order by created_at) from public.chantier_messages('c2594000-0000-4000-8000-000000000001')
  where kind = 'creneaux'), array['remplace', 'ouvert'], 'patron : la première proposition est remplacée');

select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2590000-0000-4000-8000-000000000005',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select throws_ok($$ select public.choose_conversation_slot(
  (select message_id from public.chantier_messages('c2594000-0000-4000-8000-000000000001') where slot_state = 'remplace'),
  date_trunc('hour', now()) + interval '2 days') $$, '22023', null, 'client : proposition remplacée refusée');
select throws_ok($$ select public.choose_conversation_slot(
  (select message_id from public.chantier_messages('c2594000-0000-4000-8000-000000000001') where slot_state = 'ouvert'),
  date_trunc('hour', now()) + interval '6 days') $$, '22023', null, 'client : créneau non proposé refusé');
select lives_ok($$ select public.choose_conversation_slot(
  (select message_id from public.chantier_messages('c2594000-0000-4000-8000-000000000001') where slot_state = 'ouvert'),
  date_trunc('hour', now()) + interval '5 days') $$, 'client : choisit un créneau');
select is((select chosen_slot from public.chantier_messages('c2594000-0000-4000-8000-000000000001') where slot_state = 'choisi'),
  date_trunc('hour', now()) + interval '5 days', 'client : le créneau choisi est noté');

select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2590000-0000-4000-8000-000000000009',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select is((select count(*)::int from public.chantier_messages('c2594000-0000-4000-8000-000000000001')), 0,
  'autre client : rien');
reset role;
select is((select starts_at from public.appointments where chantier_id = 'c2594000-0000-4000-8000-000000000001'
  and status = 'planifie'), date_trunc('hour', now()) + interval '5 days', 'la visite entre dans l''agenda');
select ok(exists (select 1 from public.notifications where user_id = 'c2590000-0000-4000-8000-000000000001'
  and type = 'creneau_choisi'), 'patron : prévenu du créneau choisi');

-- ---------- Vocal (process-upload) ----------
select is(public.record_message_voice('c2594000-0000-4000-8000-000000000001', 'c2590000-0000-4000-8000-000000000005',
  'c2594000-0000-4000-8000-000000000001/v.m4a', 24), 'ok', 'client : vocal enregistré');
select is(public.record_message_voice('c2594000-0000-4000-8000-000000000001', 'c2590000-0000-4000-8000-000000000005',
  'c2594000-0000-4000-8000-000000000001/w.m4a', 121), 'invalid', 'vocal : 2 minutes au plus');
select is(public.record_message_voice('c2594000-0000-4000-8000-000000000001', 'c2590000-0000-4000-8000-000000000009',
  'c2594000-0000-4000-8000-000000000001/x.m4a', 10), 'forbidden', 'vocal : autre client refusé');
select ok(not has_function_privilege('authenticated', 'public.record_message_voice(uuid, uuid, text, integer)', 'execute'),
  'vocal : réservé à process-upload');
select throws_ok($$ insert into public.messages (chantier_id, author_id, kind, storage_path)
  values ('c2594000-0000-4000-8000-000000000001', 'c2590000-0000-4000-8000-000000000005', 'vocal',
  'c2594000-0000-4000-8000-000000000001/y.m4a') $$, '23514', null, 'vocal : durée obligatoire');
select throws_ok($$ insert into public.messages (chantier_id, author_id, kind, body)
  values ('c2594000-0000-4000-8000-000000000001', 'c2590000-0000-4000-8000-000000000005', 'note', 'x') $$,
  '23514', null, 'messages : jamais de note interne');

-- ---------- Réponses toutes faites ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2590000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is(public.my_message_templates(), null, 'chef : réponses de départ tant que rien n''est enregistré');
select throws_ok($$ select public.save_message_templates('[{"title":"A","body":"B"}]') $$, '42501', null,
  'chef : ne gère pas les réponses');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2590000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok($$ select public.save_message_templates('[{"title":"","body":"B"}]') $$, '22023', null,
  'patron : titre obligatoire');
select lives_ok($$ select public.save_message_templates('[{"title":" Merci ","body":"Merci {prénom} !"}]') $$,
  'patron : enregistre');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2590000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is(public.my_message_templates(), '[{"title":"Merci","body":"Merci {prénom} !"}]'::jsonb, 'chef : lit les réponses de l''entreprise');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2590000-0000-4000-8000-000000000005',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select is(public.my_message_templates(), null, 'client : aucune réponse toute faite');
select is((select count(*)::int from public.message_templates), 0, 'client : rien en direct');
reset role;

select * from finish();
rollback;
