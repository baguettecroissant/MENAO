-- Lot 6 du test de A à Z (F-267, ADR 0463) : chantiers d'un membre depuis « Mon équipe »,
-- message de contact indésirable, litige journalisé, « Concerne » du journal d'audit.
-- Données fictives (c208…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2080000-0000-4000-8000-000000000001', 'lot208.patron@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c2080000-0000-4000-8000-000000000002', 'lot208.chef@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c2080000-0000-4000-8000-000000000003', 'lot208.ouvrier@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c2080000-0000-4000-8000-000000000005', 'lot208.client@example.test', false, now(), now(), '{"role":"particulier"}', '{"first_name":"Client","last_name":"Lot208"}'),
  ('c2080000-0000-4000-8000-000000000006', 'lot208.autre@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('c2080000-0000-4000-8000-000000000007', 'lot208.support@example.test', false, now(), now(), '{"role":"support"}', '{}'),
  ('c2080000-0000-4000-8000-000000000008', 'lot208.admin@example.test', false, now(), now(), '{"role":"admin"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2081000-0000-4000-8000-000000000001', 'c2080000-0000-4000-8000-000000000001', 'valide', 'PATRON 208', 'Plomberie 208', 'communes'),
  ('c2081000-0000-4000-8000-000000000006', 'c2080000-0000-4000-8000-000000000006', 'valide', 'AUTRE 208', null, 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2081000-0000-4000-8000-000000000001', 'entreprise', 'cus_c208', 'sub_c208', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c2081000-0000-4000-8000-000000000001', 'c2080000-0000-4000-8000-000000000002', 'chef', 'c2080000-0000-4000-8000-000000000001'),
  ('c2081000-0000-4000-8000-000000000001', 'c2080000-0000-4000-8000-000000000003', 'ouvrier', 'c2080000-0000-4000-8000-000000000001');

-- Trois chantiers de l'entreprise : deux en cours, un clôturé.
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at)
select ('c2082000-0000-4000-8000-00000000000' || n)::uuid, 'c2080000-0000-4000-8000-000000000005', 'criteres_valides',
  'Projet 208-' || n, 'plombier', '06004', 'Antibes', now()
from generate_series(1, 3) n;
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status)
select ('c2083000-0000-4000-8000-00000000000' || n)::uuid, ('c2082000-0000-4000-8000-00000000000' || n)::uuid,
  'c2081000-0000-4000-8000-000000000001', 'c2080000-0000-4000-8000-000000000005', '+33600002080', 'acceptee'
from generate_series(1, 3) n;
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title)
select ('c2084000-0000-4000-8000-00000000000' || n)::uuid, ('c2082000-0000-4000-8000-00000000000' || n)::uuid,
  ('c2083000-0000-4000-8000-00000000000' || n)::uuid, 'c2081000-0000-4000-8000-000000000001',
  'c2080000-0000-4000-8000-000000000005', 'Chantier 208-' || n
from generate_series(1, 3) n;
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'en_cours' where artisan_id = 'c2081000-0000-4000-8000-000000000001';
update public.chantiers set status = 'cloture' where id = 'c2084000-0000-4000-8000-000000000003';
select set_config('menao.transition_chantier', '', true);

-- Un litige sur le premier chantier, un message de la page Contact (démarchage).
insert into public.tickets (id, type, user_id, contact_email, subject, message, chantier_id, category) values
  ('c2085000-0000-4000-8000-000000000001', 'litige', 'c2080000-0000-4000-8000-000000000005',
   'lot208.client@example.test', 'Litige 208', 'Travaux non conformes.',
   'c2084000-0000-4000-8000-000000000001', 'malfacon');
insert into public.tickets (id, type, user_id, contact_email, subject, message) values
  ('c2085000-0000-4000-8000-000000000002', 'contact', null, 'vendeur@example.test', 'Offre SEO 208',
   'Boostez votre référencement.');

-- ---------- Patron : chantiers d'un membre depuis « Mon équipe » ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2080000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is(jsonb_array_length(public.team_member_chantiers('c2080000-0000-4000-8000-000000000003')), 2,
  'patron : chantiers ouverts proposés pour l''ouvrier (sans le chantier clôturé)');
select lives_ok($$ select public.set_team_member_chantiers('c2080000-0000-4000-8000-000000000003',
  array['c2084000-0000-4000-8000-000000000001', 'c2084000-0000-4000-8000-000000000002']::uuid[]) $$,
  'patron : attribue deux chantiers à l''ouvrier');
select is((select count(*)::int from jsonb_array_elements(public.team_member_chantiers('c2080000-0000-4000-8000-000000000003')) c
  where (c ->> 'affecte')::boolean), 2, 'les deux chantiers sont cochés');
select lives_ok($$ select public.set_team_member_chantiers('c2080000-0000-4000-8000-000000000003',
  array['c2084000-0000-4000-8000-000000000002']::uuid[]) $$, 'patron : retire le premier chantier');
select throws_ok($$ select public.set_team_member_chantiers('c2080000-0000-4000-8000-000000000003',
  array['c2084000-0000-4000-8000-000000000003']::uuid[]) $$, '22023', 'Chantier introuvable',
  'pas d''attribution sur un chantier clôturé');
select throws_ok($$ select public.team_member_chantiers('c2080000-0000-4000-8000-000000000006') $$, '42501', null,
  'patron : pas les chantiers d''une personne hors de l''équipe');
reset role;
select is((select array_agg(chantier_id)::text from public.chantier_assignments
  where user_id = 'c2080000-0000-4000-8000-000000000003'), '{c2084000-0000-4000-8000-000000000002}',
  'attributions enregistrées');
select is((select count(distinct data ->> 'chantier_id')::int from public.notifications
  where user_id = 'c2080000-0000-4000-8000-000000000003' and type = 'chantier_attribue'), 2,
  'l''ouvrier est prévenu de chaque nouveau chantier');
select is((select count(*)::int from public.audit_logs
  where action = 'equipe_artisan.chantiers' and target_id = 'c2080000-0000-4000-8000-000000000003'), 2,
  'chaque attribution est journalisée');

-- ---------- Ouvrier et autre entreprise : pas d'attribution ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2080000-0000-4000-8000-000000000003',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok($$ select public.team_member_chantiers('c2080000-0000-4000-8000-000000000003') $$, '42501', null,
  'ouvrier : pas de liste d''attribution');
select throws_ok($$ select public.set_team_member_chantiers('c2080000-0000-4000-8000-000000000003',
  array['c2084000-0000-4000-8000-000000000001']::uuid[]) $$, '42501', null, 'ouvrier : ne s''attribue rien');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2080000-0000-4000-8000-000000000006',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select throws_ok($$ select public.set_team_member_chantiers('c2080000-0000-4000-8000-000000000003', '{}'::uuid[]) $$,
  '42501', null, 'autre entreprise : refusé');

-- ---------- Chef d'équipe : attribue aussi ----------
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2080000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select lives_ok($$ select public.set_team_member_chantiers('c2080000-0000-4000-8000-000000000003',
  array['c2084000-0000-4000-8000-000000000002']::uuid[]) $$, 'chef : attribue les chantiers d''un ouvrier');

-- ---------- Particulier : ni indésirable ni litige ----------
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2080000-0000-4000-8000-000000000005',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select throws_ok($$ select public.staff_mark_ticket_junk('c2085000-0000-4000-8000-000000000002') $$, '42501', null,
  'particulier : ne classe pas un message');

-- ---------- Support : indésirable, prise en charge et réponse au litige ----------
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2080000-0000-4000-8000-000000000007',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'support'))::text, true);
select lives_ok($$ select public.staff_mark_ticket_junk('c2085000-0000-4000-8000-000000000002') $$,
  'support : classe un démarchage en indésirable');
select throws_ok($$ select public.staff_mark_ticket_junk('c2085000-0000-4000-8000-000000000001') $$, '22023', null,
  'seuls les messages de la page Contact se classent en indésirable');
select lives_ok($$ select public.staff_take_ticket('c2085000-0000-4000-8000-000000000001') $$,
  'support : prend le litige en charge');
select lives_ok($$ select public.staff_take_ticket('c2085000-0000-4000-8000-000000000001', false) $$,
  'support : rend la main');
reset role;
select is((select status::text || ' ' || (junk_at is not null)::text from public.tickets
  where id = 'c2085000-0000-4000-8000-000000000002'), 'resolu true', 'message indésirable clos et marqué');
-- Réponse de l'équipe dans le fil du litige.
insert into public.ticket_messages (ticket_id, author_id, from_staff, body) values
  ('c2085000-0000-4000-8000-000000000001', 'c2080000-0000-4000-8000-000000000007', true, 'Bonjour Client,');
insert into public.ticket_messages (ticket_id, author_id, from_staff, body) values
  ('c2085000-0000-4000-8000-000000000001', 'c2080000-0000-4000-8000-000000000005', false, 'Merci.');
select results_eq(
  $$ select action from public.audit_logs where target_id = 'c2085000-0000-4000-8000-000000000001'
     order by created_at, action $$,
  $$ values ('litige.pris_en_charge'), ('litige.rendu'), ('litige.reponse') $$,
  'prise en charge, retour et réponse de l''équipe journalisés (pas le message du déclarant)');

-- Conversation consultée : le chantier est visé directement.
insert into public.audit_logs (actor_id, action, target_type, target_id, data) values
  ('c2080000-0000-4000-8000-000000000008', 'conversation.consultee', 'chantier',
   'c2084000-0000-4000-8000-000000000001', '{}');

-- ---------- Admin : journal ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c2080000-0000-4000-8000-000000000008',
  'role', 'authenticated', 'aal', 'aal2', 'app_metadata', jsonb_build_object('role', 'admin'))::text, true);
select results_eq(
  $$ select action, cible, lien_type, lien_id::text from public.admin_audit_log('litiges', 'Chantier 208-1') $$,
  $$ values ('conversation.consultee', 'Chantier 208-1', 'chantier', 'c2084000-0000-4000-8000-000000000001') $$,
  '« Concerne » : le chantier de la conversation consultée, rangée dans Litiges');
select is((select count(*)::int from public.admin_audit_log('litiges', 'Litige 208')), 3,
  'filtre Litiges : prise en charge, retour et réponse');
select results_eq(
  $$ select categorie, cible from public.admin_audit_log('moderation', 'Offre SEO 208') $$,
  $$ values ('moderation', 'Offre SEO 208') $$,
  'message indésirable : modération, avec son objet');
reset role;

select * from finish();
rollback;
