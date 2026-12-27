-- Assistante sur le terrain (F-431, ADR 0599) : dépense notée puis annulée, équipe d'un chantier
-- changée puis remise, avec les droits de la personne. Données fictives (e287…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2870000-0000-4000-8000-000000000001', 'terrain287.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2870000-0000-4000-8000-000000000002', 'terrain287.chef@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2870000-0000-4000-8000-000000000003', 'terrain287.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2870000-0000-4000-8000-000000000004', 'terrain287.ouvrier2@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2870000-0000-4000-8000-000000000005', 'terrain287.autre@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2871000-0000-4000-8000-000000000001', 'e2870000-0000-4000-8000-000000000001', 'valide', 'TERRAIN 287', 'communes', true),
  ('e2871000-0000-4000-8000-000000000002', 'e2870000-0000-4000-8000-000000000005', 'valide', 'AUTRE 287', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2871000-0000-4000-8000-000000000001', 'entreprise', 'cus_e287a', 'sub_e287a', 'active'),
  ('e2871000-0000-4000-8000-000000000002', 'premium', 'cus_e287b', 'sub_e287b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2871000-0000-4000-8000-000000000001', 'e2870000-0000-4000-8000-000000000002', 'chef', 'e2870000-0000-4000-8000-000000000001'),
  ('e2871000-0000-4000-8000-000000000001', 'e2870000-0000-4000-8000-000000000003', 'ouvrier', 'e2870000-0000-4000-8000-000000000001'),
  ('e2871000-0000-4000-8000-000000000001', 'e2870000-0000-4000-8000-000000000004', 'ouvrier', 'e2870000-0000-4000-8000-000000000001');
insert into public.clients (id, artisan_id, kind, last_name) values
  ('e2872000-0000-4000-8000-000000000001', 'e2871000-0000-4000-8000-000000000001', 'particulier', 'Client 287'),
  ('e2872000-0000-4000-8000-000000000002', 'e2871000-0000-4000-8000-000000000002', 'particulier', 'Autre 287');
insert into public.chantiers (id, artisan_id, client_id, origin, title) values
  ('e2874000-0000-4000-8000-000000000001', 'e2871000-0000-4000-8000-000000000001', 'e2872000-0000-4000-8000-000000000001', 'client', 'Chantier 287'),
  ('e2874000-0000-4000-8000-000000000002', 'e2871000-0000-4000-8000-000000000002', 'e2872000-0000-4000-8000-000000000002', 'client', 'Autre 287');
insert into public.chantier_assignments (chantier_id, user_id, assigned_by) values
  ('e2874000-0000-4000-8000-000000000001', 'e2870000-0000-4000-8000-000000000003', 'e2870000-0000-4000-8000-000000000001');

create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;
-- Geste préparé par la fonction serveur, comme le fait artisan-agent.
create function pg_temp.geste(p_kind text, p_args jsonb, uid uuid) returns uuid
language sql security definer as $$
  with m as (
    insert into public.assistant_messages (user_id, artisan_id, role, status, content)
    values (uid, 'e2871000-0000-4000-8000-000000000001', 'assistante', 'terminee', 'Réponse')
    returning id, user_id, artisan_id
  )
  insert into public.assistant_actions (message_id, user_id, artisan_id, kind, args, view)
  select m.id, m.user_id, m.artisan_id, p_kind, p_args, '{"titre":"essai"}' from m
  returning id
$$;
create function pg_temp.equipe() returns uuid[] language sql security definer as $$
  select app.chantier_team_ids('e2874000-0000-4000-8000-000000000001')
$$;
create temp table g (cle text primary key, id uuid);
grant all on g to authenticated;

set local role authenticated;

-- 1. Dépense : notée avec les droits du patron, annulée tant qu'aucune pièce n'y est jointe.
select pg_temp.connecter('e2870000-0000-4000-8000-000000000001');
insert into g select 'gasoil', pg_temp.geste('depense', jsonb_build_object('depense', jsonb_build_object(
  'title', 'Gasoil', 'category', 'carburant', 'kind', 'ticket', 'issued_on', '2027-01-12', 'paid_on', '2027-01-12',
  'total_ht_cents', 4500, 'total_tva_cents', 0, 'origin', 'lecture_ia')), 'e2870000-0000-4000-8000-000000000001');
select is(public.assistant_run_action((select id from g where cle = 'gasoil')),
  '{"status": "faite", "reversible": true}'::jsonb, 'dépense notée, annulable');
select results_eq($$ select title, category::text, total_ttc_cents, origin::text, paid_on from public.expenses $$,
  $$ values ('Gasoil'::text, 'carburant'::text, 4500::bigint, 'manuelle'::text, '2027-01-12'::date) $$,
  'dépense dans « Mes dépenses », saisie à la main');
select is(public.assistant_run_action((select id from g where cle = 'gasoil')) ->> 'status', 'faite', 'deux touchers');
select is((select count(*)::int from public.expenses), 1, 'une seule dépense');
select lives_ok($$ select public.assistant_undo_action((select id from g where cle = 'gasoil')) $$, 'annulée');
select is((select count(*)::int from public.expenses), 0, 'la dépense est retirée');

insert into g select 'tubes', pg_temp.geste('depense', jsonb_build_object(
  'chantier_id', 'e2874000-0000-4000-8000-000000000001',
  'depense', jsonb_build_object('title', 'Tubes', 'kind', 'ticket', 'issued_on', '2027-01-12',
    'chantier_id', 'e2874000-0000-4000-8000-000000000001', 'total_ht_cents', 19200, 'total_tva_cents', 3840)),
  'e2870000-0000-4000-8000-000000000001');
select public.assistant_run_action((select id from g where cle = 'tubes'));
select is((select chantier_id from public.expenses), 'e2874000-0000-4000-8000-000000000001'::uuid, 'rangée sur son chantier');
reset role;
update public.expenses set document_path = 'e2871000-0000-4000-8000-000000000001/ticket.jpg', document_mime = 'image/jpeg'
where artisan_id = 'e2871000-0000-4000-8000-000000000001';
set local role authenticated;
select throws_ok($$ select public.assistant_undo_action((select id from g where cle = 'tubes')) $$, '22023', null,
  'ticket joint depuis : la dépense ne disparaît pas');

insert into g select 'ailleurs', pg_temp.geste('depense', jsonb_build_object('depense', jsonb_build_object(
  'title', 'Tubes', 'kind', 'ticket', 'issued_on', '2027-01-12', 'chantier_id', 'e2874000-0000-4000-8000-000000000002',
  'total_ht_cents', 100, 'total_tva_cents', 0)), 'e2870000-0000-4000-8000-000000000001');
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'ailleurs')) $$, '22023', null,
  'chantier d''une autre entreprise : refusé');

select pg_temp.connecter('e2870000-0000-4000-8000-000000000002');
insert into g select 'chef', pg_temp.geste('depense', jsonb_build_object('depense', jsonb_build_object(
  'title', 'Gasoil', 'issued_on', '2027-01-12', 'total_ht_cents', 100, 'total_tva_cents', 0)), 'e2870000-0000-4000-8000-000000000002');
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'chef')) $$, '42501',
  'Les dépenses sont au patron, une fois l''entreprise vérifiée', 'chef d''équipe : pas d''argent');

-- 2. Équipe : le chef d'équipe compose le chantier, l'ajouté est prévenu, tout se remet.
insert into g select 'equipe', pg_temp.geste('equipe', jsonb_build_object(
  'chantier_id', 'e2874000-0000-4000-8000-000000000001',
  'ajouter', jsonb_build_array('e2870000-0000-4000-8000-000000000004'),
  'retirer', jsonb_build_array('e2870000-0000-4000-8000-000000000003')), 'e2870000-0000-4000-8000-000000000002');
select is(public.assistant_run_action((select id from g where cle = 'equipe')),
  '{"status": "faite", "reversible": true}'::jsonb, 'équipe changée, annulable');
select is(pg_temp.equipe(), array['e2870000-0000-4000-8000-000000000004']::uuid[], 'l''un ajouté, l''autre retiré');
reset role;
select ok(exists (select 1 from public.notifications
  where user_id = 'e2870000-0000-4000-8000-000000000004' and type = 'chantier_attribue'), 'l''ajouté est prévenu');
set local role authenticated;
select lives_ok($$ select public.assistant_undo_action((select id from g where cle = 'equipe')) $$, 'équipe remise');
select is(pg_temp.equipe(), array['e2870000-0000-4000-8000-000000000003']::uuid[], 'comme avant');

insert into g select 'change', pg_temp.geste('equipe', jsonb_build_object(
  'chantier_id', 'e2874000-0000-4000-8000-000000000001',
  'ajouter', jsonb_build_array('e2870000-0000-4000-8000-000000000004'), 'retirer', '[]'::jsonb), 'e2870000-0000-4000-8000-000000000002');
select public.assistant_run_action((select id from g where cle = 'change'));
select public.set_chantier_team('e2874000-0000-4000-8000-000000000001', '{}');
select throws_ok($$ select public.assistant_undo_action((select id from g where cle = 'change')) $$, '22023', null,
  'équipe changée à la main depuis : on n''y touche plus');

insert into g select 'inconnu', pg_temp.geste('equipe', jsonb_build_object(
  'chantier_id', 'e2874000-0000-4000-8000-000000000001',
  'ajouter', jsonb_build_array('e2870000-0000-4000-8000-000000000005'), 'retirer', '[]'::jsonb), 'e2870000-0000-4000-8000-000000000002');
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'inconnu')) $$, '22023', null,
  'personne d''une autre entreprise : refusée');
insert into g select 'voisin', pg_temp.geste('equipe', jsonb_build_object(
  'chantier_id', 'e2874000-0000-4000-8000-000000000002', 'ajouter', '[]'::jsonb, 'retirer', '[]'::jsonb), 'e2870000-0000-4000-8000-000000000002');
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'voisin')) $$, '42501', null,
  'chantier d''une autre entreprise : refusé');
select pg_temp.connecter('e2870000-0000-4000-8000-000000000003');
insert into g select 'ouvrier', pg_temp.geste('equipe', jsonb_build_object(
  'chantier_id', 'e2874000-0000-4000-8000-000000000001', 'ajouter', '[]'::jsonb, 'retirer', '[]'::jsonb), 'e2870000-0000-4000-8000-000000000003');
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'ouvrier')) $$, '42501', null,
  'un ouvrier ne compose pas l''équipe');

-- 3. Les gestes d'avant passent toujours, et rien n'est ouvert de plus.
insert into g select 'note', pg_temp.geste('retenir', '{"texte":"Pas de rendez-vous le vendredi"}', 'e2870000-0000-4000-8000-000000000003');
select is(public.assistant_run_action((select id from g where cle = 'note')) ->> 'status', 'faite', 'geste d''avant : fait');
select lives_ok($$ select public.assistant_undo_action((select id from g where cle = 'note')) $$, 'et annulé');
reset role;
select is(has_function_privilege('authenticated', f, 'execute'), false, f || ' : fermée')
from unnest(array['app.assistant_run(text, jsonb)', 'app.assistant_undo(text, jsonb)', 'app.assistant_run_first(text, jsonb)',
  'app.assistant_undo_first(text, jsonb)', 'app.chantier_team_ids(uuid)']) f;

select * from finish();
rollback;
