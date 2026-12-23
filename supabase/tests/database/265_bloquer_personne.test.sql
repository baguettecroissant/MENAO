-- Bloquer une personne (F-344, ADR 0527) : plus aucun message dans les deux sens, dans toutes les
-- conversations des deux parties ; plus de nouvelle demande ; l'artisan n'est plus proposé ; la
-- personne bloquée ne voit pas qui l'a bloquée. Données fictives (c265…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2650000-0000-4000-8000-000000000001', 'bloc265.patron@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('c2650000-0000-4000-8000-000000000002', 'bloc265.chef@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Chloé"}'),
  ('c2650000-0000-4000-8000-000000000003', 'bloc265.ouvrier@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Oscar"}'),
  ('c2650000-0000-4000-8000-000000000004', 'bloc265.autre@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Alba"}'),
  ('c2650000-0000-4000-8000-000000000005', 'bloc265.client@example.test', false, now(), now(), '{"role":"particulier"}', '{"first_name":"Claire"}'),
  ('c2650000-0000-4000-8000-000000000006', 'bloc265.client2@example.test', false, now(), now(), '{"role":"particulier"}', '{"first_name":"Denis"}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode, connect_charges_enabled) values
  ('c2651000-0000-4000-8000-000000000001', 'c2650000-0000-4000-8000-000000000001', 'valide', 'PATRON 265', 'Plomberie 265', 'communes', true),
  ('c2651000-0000-4000-8000-000000000002', 'c2650000-0000-4000-8000-000000000004', 'valide', 'AUTRE 265', 'Sanitaire 265', 'communes', true);
insert into public.artisan_zones (artisan_id, code_insee, nom) values
  ('c2651000-0000-4000-8000-000000000001', '06004', 'Antibes'),
  ('c2651000-0000-4000-8000-000000000002', '06004', 'Antibes');
insert into public.artisan_trades (artisan_id, trade_code) values
  ('c2651000-0000-4000-8000-000000000001', 'plombier'),
  ('c2651000-0000-4000-8000-000000000002', 'plombier');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2651000-0000-4000-8000-000000000001', 'entreprise', 'cus_c265', 'sub_c265', 'active'),
  ('c2651000-0000-4000-8000-000000000002', 'base', 'cus_c265b', 'sub_c265b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c2651000-0000-4000-8000-000000000001', 'c2650000-0000-4000-8000-000000000002', 'chef', 'c2650000-0000-4000-8000-000000000001'),
  ('c2651000-0000-4000-8000-000000000001', 'c2650000-0000-4000-8000-000000000003', 'ouvrier', 'c2650000-0000-4000-8000-000000000001');

-- Claire : deux chantiers avec la même entreprise, et un projet sans demande. Denis : un chantier.
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at) values
  ('c2652000-0000-4000-8000-000000000001', 'c2650000-0000-4000-8000-000000000005', 'criteres_valides', 'Projet 265 A', 'plombier', '06004', 'Antibes', now()),
  ('c2652000-0000-4000-8000-000000000002', 'c2650000-0000-4000-8000-000000000005', 'criteres_valides', 'Projet 265 B', 'plombier', '06004', 'Antibes', now()),
  ('c2652000-0000-4000-8000-000000000003', 'c2650000-0000-4000-8000-000000000005', 'criteres_valides', 'Projet 265 C', 'plombier', '06004', 'Antibes', now()),
  ('c2652000-0000-4000-8000-000000000004', 'c2650000-0000-4000-8000-000000000006', 'criteres_valides', 'Projet 265 D', 'plombier', '06004', 'Antibes', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('c2653000-0000-4000-8000-000000000001', 'c2652000-0000-4000-8000-000000000001', 'c2651000-0000-4000-8000-000000000001',
   'c2650000-0000-4000-8000-000000000005', '+33600002651', 'acceptee'),
  ('c2653000-0000-4000-8000-000000000002', 'c2652000-0000-4000-8000-000000000002', 'c2651000-0000-4000-8000-000000000001',
   'c2650000-0000-4000-8000-000000000005', '+33600002651', 'acceptee'),
  ('c2653000-0000-4000-8000-000000000004', 'c2652000-0000-4000-8000-000000000004', 'c2651000-0000-4000-8000-000000000001',
   'c2650000-0000-4000-8000-000000000006', '+33600002652', 'acceptee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('c2654000-0000-4000-8000-000000000001', 'c2652000-0000-4000-8000-000000000001', 'c2653000-0000-4000-8000-000000000001',
   'c2651000-0000-4000-8000-000000000001', 'c2650000-0000-4000-8000-000000000005', 'Chantier 265 A'),
  ('c2654000-0000-4000-8000-000000000002', 'c2652000-0000-4000-8000-000000000002', 'c2653000-0000-4000-8000-000000000002',
   'c2651000-0000-4000-8000-000000000001', 'c2650000-0000-4000-8000-000000000005', 'Chantier 265 B'),
  ('c2654000-0000-4000-8000-000000000004', 'c2652000-0000-4000-8000-000000000004', 'c2653000-0000-4000-8000-000000000004',
   'c2651000-0000-4000-8000-000000000001', 'c2650000-0000-4000-8000-000000000006', 'Chantier 265 D');
insert into public.chantier_assignments (chantier_id, user_id, assigned_by) values
  ('c2654000-0000-4000-8000-000000000001', 'c2650000-0000-4000-8000-000000000003', 'c2650000-0000-4000-8000-000000000001');
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'en_cours' where artisan_id = 'c2651000-0000-4000-8000-000000000001';
select set_config('menao.transition_chantier', '', true);

create function pg_temp.connecter(n int, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', 'c2650000-0000-4000-8000-00000000000' || n, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
create function pg_temp.etat(n int) returns text language sql as $$
  select concat_ws(',', s.blocked, s.blocked_by_me, s.can_block)
  from public.conversation_block_state(('c2654000-0000-4000-8000-00000000000' || n)::uuid) s
$$;
create function pg_temp.proposes() returns text[] language sql as $$
  select coalesce(array_agg(right(m.artisan_id::text, 1) order by m.artisan_id), '{}')
  from public.match_artisans('c2652000-0000-4000-8000-000000000003', 20) m
  where m.artisan_id in ('c2651000-0000-4000-8000-000000000001', 'c2651000-0000-4000-8000-000000000002')
$$;

-- ---------- Table et fonctions : droits ----------
select ok((select relrowsecurity from pg_class where oid = 'public.conversation_blocks'::regclass), 'conversation_blocks : RLS activée');
select ok(not has_table_privilege('authenticated', 'public.conversation_blocks', 'insert, update, delete'),
  'conversation_blocks : pas d''écriture directe');
select ok(not has_table_privilege('anon', 'public.conversation_blocks', 'select'), 'conversation_blocks : rien pour les visiteurs');
select ok(not has_function_privilege('anon', 'public.set_conversation_block(uuid, boolean)', 'execute'), 'visiteur : ne bloque pas');
select ok(not has_function_privilege('anon', 'public.conversation_block_state(uuid)', 'execute'), 'visiteur : aucun état');
select ok(not has_function_privilege('authenticated', 'app.parties_blocked(uuid, uuid)', 'execute'),
  'le blocage entre deux personnes ne se demande pas');

-- ---------- Avant le blocage ----------
set local role authenticated;
select pg_temp.connecter(5, 'particulier');
select is(pg_temp.etat(1), 'f,f,t', 'client : rien n''est bloqué, il peut bloquer');
select is(pg_temp.proposes(), array['1', '2'], 'client : les deux artisans sont proposés');
select lives_ok($$ select public.send_message('c2654000-0000-4000-8000-000000000001', 'Bonjour') $$, 'client : écrit');
select lives_ok($$ select public.send_message('c2654000-0000-4000-8000-000000000002', 'Bonjour') $$, 'client : écrit sur l''autre chantier');
select pg_temp.connecter(1, 'artisan');
select lives_ok($$ select public.propose_conversation_slots('c2654000-0000-4000-8000-000000000001',
  array[date_trunc('hour', now()) + interval '2 days']) $$, 'patron : propose un créneau');

-- ---------- Qui peut bloquer ----------
select pg_temp.connecter(6, 'particulier');
select throws_ok($$ select public.set_conversation_block('c2654000-0000-4000-8000-000000000001', true) $$,
  '42501', null, 'autre client : ne bloque pas la conversation d''un autre');
select is(pg_temp.etat(1), null, 'autre client : aucun état');
select pg_temp.connecter(4, 'artisan');
select throws_ok($$ select public.set_conversation_block('c2654000-0000-4000-8000-000000000001', true) $$,
  '42501', null, 'autre entreprise : ne bloque pas');
select pg_temp.connecter(3, 'artisan');
select is(pg_temp.etat(1), 'f,f,f', 'ouvrier : ne peut pas bloquer');
select throws_ok($$ select public.set_conversation_block('c2654000-0000-4000-8000-000000000001', true) $$,
  '42501', null, 'ouvrier : blocage réservé au patron et au chef');

-- ---------- Le client bloque l'entreprise ----------
select pg_temp.connecter(5, 'particulier');
select lives_ok($$ select public.set_conversation_block('c2654000-0000-4000-8000-000000000001', true) $$, 'client : bloque');
select lives_ok($$ select public.set_conversation_block('c2654000-0000-4000-8000-000000000002', true) $$,
  'client : bloquer deux fois ne change rien');
select is((select count(*)::int from public.conversation_blocks), 1, 'client : lit son seul blocage');
select is(pg_temp.etat(1), 't,t,t', 'client : voit qu''il a bloqué');
select is(pg_temp.etat(2), 't,t,t', 'client : bloqué dans toutes leurs conversations');
select throws_ok($$ select public.send_message('c2654000-0000-4000-8000-000000000001', 'Encore') $$,
  '22023', 'Vous ne pouvez plus écrire dans cette conversation', 'client : n''écrit plus non plus');
select throws_ok($$ select public.choose_conversation_slot(
  (select message_id from public.chantier_messages('c2654000-0000-4000-8000-000000000001') where kind = 'creneaux'),
  date_trunc('hour', now()) + interval '2 days') $$, '22023', 'Vous ne pouvez plus écrire dans cette conversation',
  'client : ne choisit plus de créneau dans le fil');
select is((select bool_and(closed and blocked_by_me) from public.my_conversations()), true,
  'client : ses deux conversations sont marquées bloquées');
select is((select count(*)::int from public.chantier_messages('c2654000-0000-4000-8000-000000000001')), 2,
  'client : relit les messages échangés');
select is(pg_temp.proposes(), array['2'], 'client : l''artisan bloqué n''est plus proposé');

-- ---------- L'entreprise bloquée : aucun message, aucune trace du blocage ----------
select pg_temp.connecter(1, 'artisan');
select is((select count(*)::int from public.conversation_blocks), 0, 'patron : ne voit pas le blocage du client');
select is(pg_temp.etat(1), 't,f,t', 'patron : ne peut plus écrire, sans avoir bloqué');
select is((select closed::text || blocked_by_me::text from public.my_conversations()
  where chantier_id = 'c2654000-0000-4000-8000-000000000002'), 'truefalse', 'patron : conversation fermée, sans plus');
select throws_ok($$ select public.send_message('c2654000-0000-4000-8000-000000000001', 'Allô') $$,
  '22023', 'Vous ne pouvez plus écrire dans cette conversation', 'patron : message refusé');
select throws_ok($$ select public.send_message('c2654000-0000-4000-8000-000000000002', 'Allô') $$,
  '22023', null, 'patron : refusé aussi sur l''autre chantier');
select throws_ok($$ select public.request_photos_in_conversation('c2654000-0000-4000-8000-000000000001', 'Une photo ?') $$,
  '22023', null, 'patron : demande de photos refusée');
select throws_ok($$ select public.propose_conversation_slots('c2654000-0000-4000-8000-000000000001',
  array[now() + interval '3 days']) $$, '22023', null, 'patron : créneaux refusés');
select throws_ok($$ select public.artisan_add_chantier_message('c2654000-0000-4000-8000-000000000001', 'Répondez-moi') $$,
  '22023', null, 'patron : pas de message par le journal du chantier');
select lives_ok($$ select public.send_internal_note('c2654000-0000-4000-8000-000000000001', 'Voir par téléphone') $$,
  'patron : les notes internes restent possibles');
select lives_ok($$ select public.set_conversation_block('c2654000-0000-4000-8000-000000000001', false) $$,
  'patron : débloquer ne touche que son propre côté');
select is(pg_temp.etat(1), 't,f,t', 'patron : ne lève pas le blocage du client');
select lives_ok($$ select public.send_message('c2654000-0000-4000-8000-000000000004', 'Bonjour Denis') $$,
  'patron : écrit toujours à ses autres clients');
select pg_temp.connecter(3, 'artisan');
select throws_ok($$ select public.send_message('c2654000-0000-4000-8000-000000000001', 'Allô') $$,
  '22023', null, 'ouvrier : message refusé, le blocage vaut pour toute l''entreprise');
reset role;

-- Pièces jointes, vocal et photo du suivi (process-upload).
select is(public.record_message_attachment('c2654000-0000-4000-8000-000000000001', 'c2650000-0000-4000-8000-000000000001',
  'photo', 'c2654000-0000-4000-8000-000000000001/p.jpg'), 'locked', 'patron : pièce jointe refusée');
select is(public.record_message_voice('c2654000-0000-4000-8000-000000000001', 'c2650000-0000-4000-8000-000000000005',
  'c2654000-0000-4000-8000-000000000001/v.m4a', 12), 'locked', 'client : vocal refusé');
select is(public.record_message_attachment('c2654000-0000-4000-8000-000000000001', 'c2650000-0000-4000-8000-000000000003',
  'photo', 'c2654000-0000-4000-8000-000000000001/o.jpg'), 'locked', 'ouvrier attribué : pièce jointe refusée');
select is(public.record_message_attachment('c2654000-0000-4000-8000-000000000004', 'c2650000-0000-4000-8000-000000000003',
  'photo', 'c2654000-0000-4000-8000-000000000004/o.jpg'), 'forbidden', 'ouvrier non attribué : aucune pièce jointe');
select is(public.record_message_voice('c2654000-0000-4000-8000-000000000004', 'c2650000-0000-4000-8000-000000000003',
  'c2654000-0000-4000-8000-000000000004/o.m4a', 12), 'forbidden', 'ouvrier non attribué : aucun vocal');
select is(public.record_chantier_photo('c2654000-0000-4000-8000-000000000001', 'c2650000-0000-4000-8000-000000000001',
  'c2654000-0000-4000-8000-000000000001/s.jpg'), 'ok', 'patron : la photo du suivi passe, le chantier continue');
select throws_ok($$ insert into public.messages (chantier_id, author_id, kind, body)
  values ('c2654000-0000-4000-8000-000000000002', 'c2650000-0000-4000-8000-000000000001', 'texte', 'Direct') $$,
  '22023', null, 'verrou : même une écriture directe est refusée');

-- Lecture et modération des anciens messages : inchangées.
select lives_ok($$ update public.messages set read_at = now(), hidden_at = null
  where chantier_id = 'c2654000-0000-4000-8000-000000000001' $$, 'anciens messages : lus et modérés comme avant');

-- ---------- Nouvelle demande ----------
select set_config('request.jwt.claims', '', true);
select throws_ok($$ insert into public.requests (project_id, artisan_id, particulier_id, contact_phone)
  values ('c2652000-0000-4000-8000-000000000003', 'c2651000-0000-4000-8000-000000000001',
  'c2650000-0000-4000-8000-000000000005', '+33600002651') $$, '22023',
  'Vous avez bloqué cet artisan : débloquez-le dans vos messages pour lui envoyer une demande', 'demande à un artisan bloqué : refusée');
select lives_ok($$ insert into public.requests (project_id, artisan_id, particulier_id, contact_phone)
  values ('c2652000-0000-4000-8000-000000000003', 'c2651000-0000-4000-8000-000000000002',
  'c2650000-0000-4000-8000-000000000005', '+33600002651') $$, 'demande à un autre artisan : envoyée');

-- ---------- Déblocage ----------
set local role authenticated;
select pg_temp.connecter(5, 'particulier');
select lives_ok($$ select public.set_conversation_block('c2654000-0000-4000-8000-000000000002', false) $$, 'client : débloque');
select is(pg_temp.etat(1), 'f,f,t', 'client : plus rien n''est bloqué');
select lives_ok($$ select public.send_message('c2654000-0000-4000-8000-000000000001', 'De retour') $$, 'client : écrit de nouveau');
select is(pg_temp.proposes(), array['1', '2'], 'client : l''artisan est de nouveau proposé');

-- ---------- L'entreprise bloque le client : le chef le peut, le patron le voit ----------
select pg_temp.connecter(2, 'artisan');
select lives_ok($$ select public.set_conversation_block('c2654000-0000-4000-8000-000000000001', true) $$, 'chef : bloque le client');
select pg_temp.connecter(1, 'artisan');
select is((select count(*)::int from public.conversation_blocks), 1, 'patron : lit le blocage de l''entreprise');
select is(pg_temp.etat(1), 't,t,t', 'patron : l''entreprise a bloqué ce client');
select lives_ok($$ select public.artisan_add_chantier_message('c2654000-0000-4000-8000-000000000001', 'Chape coulée') $$,
  'patron : tient toujours le journal du chantier');
select pg_temp.connecter(3, 'artisan');
select is((select count(*)::int from public.conversation_blocks), 0, 'ouvrier : ne lit pas les blocages');
select is(pg_temp.etat(1), 't,t,f', 'ouvrier : sait que l''entreprise a bloqué, sans pouvoir débloquer');
select throws_ok($$ select public.set_conversation_block('c2654000-0000-4000-8000-000000000001', false) $$,
  '42501', null, 'ouvrier : ne débloque pas');
select pg_temp.connecter(5, 'particulier');
select is((select count(*)::int from public.conversation_blocks), 0, 'client : ne voit pas le blocage de l''entreprise');
select is(pg_temp.etat(1), 't,f,t', 'client : ne peut plus écrire');
select throws_ok($$ select public.send_message('c2654000-0000-4000-8000-000000000001', 'Allô') $$,
  '22023', null, 'client : message refusé');
select is(pg_temp.proposes(), array['2'], 'client : l''entreprise qui l''a bloqué n''est plus proposée');
reset role;
select set_config('request.jwt.claims', '', true);
select throws_ok($$ insert into public.requests (project_id, artisan_id, particulier_id, contact_phone)
  values ('c2652000-0000-4000-8000-000000000003', 'c2651000-0000-4000-8000-000000000001',
  'c2650000-0000-4000-8000-000000000005', '+33600002651') $$, '22023',
  'Cet artisan n''est pas disponible pour votre demande', 'demande à une entreprise qui a bloqué : refusée, sans le dire');

select * from finish();
rollback;
