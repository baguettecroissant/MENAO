-- Photos, vidéos et documents dans la discussion (F-466, ADR 0629) : lecture par la seule personne,
-- ticket rangé avec sa dépense, photos rangées dans un chantier, fichiers sans usage notés.
-- Données fictives (e296…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2960000-0000-4000-8000-000000000001', 'fichiers296.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2960000-0000-4000-8000-000000000002', 'fichiers296.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2960000-0000-4000-8000-000000000003', 'fichiers296.autre@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2961000-0000-4000-8000-000000000001', 'e2960000-0000-4000-8000-000000000001', 'valide', 'FICHIERS 296', 'communes', true),
  ('e2961000-0000-4000-8000-000000000002', 'e2960000-0000-4000-8000-000000000003', 'valide', 'AUTRE 296', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2961000-0000-4000-8000-000000000001', 'entreprise', 'cus_e296a', 'sub_e296a', 'active'),
  ('e2961000-0000-4000-8000-000000000002', 'premium', 'cus_e296b', 'sub_e296b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2961000-0000-4000-8000-000000000001', 'e2960000-0000-4000-8000-000000000002', 'ouvrier', 'e2960000-0000-4000-8000-000000000001');
insert into public.clients (id, artisan_id, kind, last_name) values
  ('e2962000-0000-4000-8000-000000000001', 'e2961000-0000-4000-8000-000000000001', 'particulier', 'Client 296'),
  ('e2962000-0000-4000-8000-000000000002', 'e2961000-0000-4000-8000-000000000002', 'particulier', 'Autre 296');
set local session_replication_role = replica;
insert into public.chantiers (id, artisan_id, client_id, origin, title, status) values
  ('e2964000-0000-4000-8000-000000000001', 'e2961000-0000-4000-8000-000000000001', 'e2962000-0000-4000-8000-000000000001', 'client', 'Avec visite 296', 'rdv_planifie'),
  ('e2964000-0000-4000-8000-000000000002', 'e2961000-0000-4000-8000-000000000002', 'e2962000-0000-4000-8000-000000000002', 'client', 'Autre 296', 'rdv_planifie'),
  ('e2964000-0000-4000-8000-000000000003', 'e2961000-0000-4000-8000-000000000001', 'e2962000-0000-4000-8000-000000000001', 'client', 'Sans visite 296', 'rdv_planifie'),
  ('e2964000-0000-4000-8000-000000000004', 'e2961000-0000-4000-8000-000000000001', 'e2962000-0000-4000-8000-000000000001', 'client', 'En cours 296', 'en_cours');
set local session_replication_role = origin;
insert into public.appointments (chantier_id, starts_at, status) values
  ('e2964000-0000-4000-8000-000000000001', now() + interval '1 day', 'planifie');
insert into public.assistant_messages (id, user_id, artisan_id, role, content) values
  ('e2965000-0000-4000-8000-000000000001', 'e2960000-0000-4000-8000-000000000001', 'e2961000-0000-4000-8000-000000000001', 'artisan', 'Voici deux photos');
insert into public.assistant_files (id, message_id, user_id, artisan_id, position, kind, name, path, mime) values
  ('e2966000-0000-4000-8000-000000000002', 'e2965000-0000-4000-8000-000000000001', 'e2960000-0000-4000-8000-000000000001', 'e2961000-0000-4000-8000-000000000001', 2, 'document', 'plan.pdf', 'e2960000-0000-4000-8000-000000000001/b.pdf', 'application/pdf'),
  ('e2966000-0000-4000-8000-000000000001', 'e2965000-0000-4000-8000-000000000001', 'e2960000-0000-4000-8000-000000000001', 'e2961000-0000-4000-8000-000000000001', 1, 'photo', 'Photo', 'e2960000-0000-4000-8000-000000000001/a.jpg', 'image/jpeg');
insert into storage.objects (bucket_id, name) values
  ('assistant-files', 'e2960000-0000-4000-8000-000000000001/a.jpg'),
  ('assistant-files', 'e2960000-0000-4000-8000-000000000001/b.pdf');

create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;
-- Geste préparé par la fonction serveur, comme le fait artisan-agent.
create function pg_temp.geste(p_kind text, p_args jsonb) returns uuid
language sql security definer as $$
  with m as (
    insert into public.assistant_messages (user_id, artisan_id, role, status, content)
    values ('e2960000-0000-4000-8000-000000000001', 'e2961000-0000-4000-8000-000000000001', 'assistante', 'terminee', 'Réponse')
    returning id, user_id, artisan_id
  )
  insert into public.assistant_actions (message_id, user_id, artisan_id, kind, args, view)
  select m.id, m.user_id, m.artisan_id, p_kind, p_args, '{"titre":"essai"}' from m
  returning id
$$;
create function pg_temp.corbeille() returns text[] language sql security definer as $$
  select coalesce(array_agg(bucket || ':' || path order by path), '{}') from public.assistant_trash
$$;
create temp table g (cle text primary key, id uuid);
grant all on g to authenticated;

set local role authenticated;

-- 1. Lecture : la personne, et elle seule.
select pg_temp.connecter('e2960000-0000-4000-8000-000000000001');
select is(public.my_assistant_thread() ->> 'joindre', 'true', 'les écrans savent qu''on peut joindre un fichier');
select is(jsonb_path_query_array(public.my_assistant_thread(), '$.messages[*].fichiers[*].name'),
  '["Photo", "plan.pdf"]'::jsonb, 'le fil rend les pièces, dans l''ordre');
select is((select count(*)::int from public.assistant_files), 2, 'le patron voit ses pièces');
select is((select count(*)::int from storage.objects where bucket_id = 'assistant-files'), 2, 'et ses fichiers');
select throws_ok($$ insert into public.assistant_files (message_id, user_id, artisan_id, position, kind, name, path, mime)
  values ('e2965000-0000-4000-8000-000000000001', 'e2960000-0000-4000-8000-000000000001', 'e2961000-0000-4000-8000-000000000001', 3, 'photo', 'x', 'x', 'image/jpeg') $$,
  '42501', null, 'aucune écriture directe');
select throws_ok($$ select * from public.assistant_trash $$, '42501', null, 'corbeille fermée');
select pg_temp.connecter('e2960000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.assistant_files), 0, 'l''ouvrier ne voit pas les pièces du patron');
select is((select count(*)::int from storage.objects where bucket_id = 'assistant-files'), 0, 'ni ses fichiers');
select pg_temp.connecter('e2960000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.assistant_files), 0, 'une autre entreprise non plus');
select is((select count(*)::int from storage.objects where bucket_id = 'assistant-files'), 0, 'ni les fichiers');

-- 2. Ticket : la dépense garde sa pièce et ses lignes ; annulée, sa copie part à la corbeille.
select pg_temp.connecter('e2960000-0000-4000-8000-000000000001');
insert into g select 'ticket', pg_temp.geste('depense', '{"depense": {"title": "Tubes", "kind": "ticket", "issued_on": "2027-01-12",
  "paid_on": "2027-01-12", "total_ht_cents": 10000, "total_tva_cents": 2000},
  "lignes": [{"designation": "Tube cuivre", "quantity_milli": 2000, "unit": "u", "unit_price_ht_cents": 5000, "total_ht_cents": 10000}],
  "pieces": [{"bucket": "expense-documents", "path": "e2961000-0000-4000-8000-000000000001/ticket/a.jpg", "mime": "image/jpeg"}]}');
select is(public.assistant_run_action((select id from g where cle = 'ticket')),
  '{"status": "faite", "reversible": true}'::jsonb, 'ticket noté, annulable');
select results_eq($$ select e.title, e.origin::text, e.document_path, e.document_mime, l.designation
    from public.expenses e join public.expense_lines l on l.expense_id = e.id $$,
  $$ values ('Tubes'::text, 'lecture_ia'::text, 'e2961000-0000-4000-8000-000000000001/ticket/a.jpg'::text, 'image/jpeg'::text, 'Tube cuivre'::text) $$,
  'la dépense garde le ticket et ses lignes');
select lives_ok($$ select public.assistant_undo_action((select id from g where cle = 'ticket')) $$, 'annulée malgré sa pièce');
select is((select count(*)::int from public.expenses), 0, 'dépense retirée');
select is(pg_temp.corbeille(), array['expense-documents:e2961000-0000-4000-8000-000000000001/ticket/a.jpg'], 'copie à effacer');
insert into g select 'volee', pg_temp.geste('depense', '{"depense": {"title": "x", "issued_on": "2027-01-12", "total_ht_cents": 1, "total_tva_cents": 0},
  "pieces": [{"bucket": "expense-documents", "path": "e2961000-0000-4000-8000-000000000002/a.jpg", "mime": "image/jpeg"}]}');
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'volee')) $$, '22023', 'Pièce introuvable',
  'jamais la pièce d''une autre entreprise');

-- 3. Photos d'un chantier : avec la visite, puis défaites ; refusées ailleurs.
insert into g select 'photos', pg_temp.geste('photos_chantier', '{"chantier_id": "e2964000-0000-4000-8000-000000000001",
  "pieces": [{"bucket": "chantier-photos", "path": "e2964000-0000-4000-8000-000000000001/visite/a.jpg"},
             {"bucket": "chantier-photos", "path": "e2964000-0000-4000-8000-000000000001/visite/b.jpg"}]}');
select is(public.assistant_run_action((select id from g where cle = 'photos')),
  '{"status": "faite", "reversible": true}'::jsonb, 'photos rangées, annulables');
select is((select count(*)::int from public.visit_photos), 2, 'deux photos de visite');
select lives_ok($$ select public.assistant_undo_action((select id from g where cle = 'photos')) $$, 'annulées');
select is((select count(*)::int from public.visit_photos), 0, 'photos retirées');
select is(cardinality(pg_temp.corbeille()), 3, 'leurs copies sont à effacer');
insert into g select 'suivi', pg_temp.geste('photos_chantier', '{"chantier_id": "e2964000-0000-4000-8000-000000000004",
  "pieces": [{"bucket": "chantier-photos", "path": "e2964000-0000-4000-8000-000000000004/a.jpg"}]}');
select is(public.assistant_run_action((select id from g where cle = 'suivi')) ->> 'status', 'faite', 'travaux en cours');
select is((select count(*)::int from public.chantier_updates where kind = 'photo'), 1, 'photo au suivi du chantier');
select lives_ok($$ select public.assistant_undo_action((select id from g where cle = 'suivi')) $$, 'annulée');
select is((select count(*)::int from public.chantier_updates), 0, 'suivi remis comme avant');
insert into g select 'sans', pg_temp.geste('photos_chantier', '{"chantier_id": "e2964000-0000-4000-8000-000000000003",
  "pieces": [{"bucket": "chantier-photos", "path": "e2964000-0000-4000-8000-000000000003/visite/a.jpg"}]}');
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'sans')) $$, '22023',
  'Les photos se rangent dans un chantier dès qu''une visite est fixée, et jusqu''à la fin des travaux', 'pas encore de visite');
insert into g select 'autrui', pg_temp.geste('photos_chantier', '{"chantier_id": "e2964000-0000-4000-8000-000000000002",
  "pieces": [{"bucket": "chantier-photos", "path": "e2964000-0000-4000-8000-000000000002/visite/a.jpg"}]}');
select throws_ok($$ select public.assistant_run_action((select id from g where cle = 'autrui')) $$, '42501', 'Chantier introuvable',
  'jamais le chantier d''une autre entreprise');
select lives_ok($$ select public.assistant_drop_action((select id from g where cle = 'sans')) $$, 'geste écarté');
select is(cardinality(pg_temp.corbeille()), 5, 'sa copie est à effacer');

-- 4. Conversation effacée : ses fichiers aussi, et les copies jamais confirmées.
select lives_ok($$ select public.assistant_clear() $$, 'conversation effacée');
select is((select count(*)::int from public.assistant_files), 0, 'plus de pièce');
select ok(pg_temp.corbeille() @> array['assistant-files:e2960000-0000-4000-8000-000000000001/a.jpg',
  'assistant-files:e2960000-0000-4000-8000-000000000001/b.pdf'], 'fichiers à effacer');
select is(cardinality(pg_temp.corbeille()), 9, 'avec les copies des gestes en attente');

select * from finish();
rollback;
