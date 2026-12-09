-- F-261 (ADR 0457) : compte bloqué refusé avant chaque requête de l'API, réponse de l'équipe avec
-- son texte, effacement d'un compte particulier à sa demande (règles, anonymisation, chantiers
-- gardés, fichiers à retirer, trace anonymisée lisible par l'équipe seule). Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('ef100000-0000-4000-8000-000000000001', 'efface205.client@example.test', false, now(), '{}', '{"first_name":"Camille"}'),
  ('ef100000-0000-4000-8000-000000000002', 'efface205.autre@example.test', false, now(), '{}', '{}'),
  ('ef100000-0000-4000-8000-000000000003', 'efface205.bloque@example.test', false, now(), '{}', '{}'),
  ('ef200000-0000-4000-8000-000000000001', 'efface205.artisan@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('ef300000-0000-4000-8000-000000000001', 'efface205.admin@example.test', false, now(), '{"role":"admin"}', '{}'),
  ('ef300000-0000-4000-8000-000000000002', 'efface205.support@example.test', false, now(), '{"role":"support"}', '{}');
update public.profiles set first_name = 'Camille', last_name = 'Exemple', phone = '+33639980205'
where user_id = 'ef100000-0000-4000-8000-000000000001';
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode) values
  ('ef210000-0000-4000-8000-000000000001', 'ef200000-0000-4000-8000-000000000001', 'valide', 'PLATRE 205', 'communes');

-- Le client : un projet devenu chantier (avec un avis) et un projet sans suite.
insert into public.projects (id, user_id, description, trade_code, ville_code_insee, ville_nom) values
  ('ef400000-0000-4000-8000-000000000001', 'ef100000-0000-4000-8000-000000000001', 'Cloison', 'plaquiste', '06088', 'Nice'),
  ('ef400000-0000-4000-8000-000000000002', 'ef100000-0000-4000-8000-000000000001', 'Peinture', 'peintre', '06088', 'Nice');
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('ef500000-0000-4000-8000-000000000001', 'ef400000-0000-4000-8000-000000000001', 'ef210000-0000-4000-8000-000000000001',
   'ef100000-0000-4000-8000-000000000001', '+33639980205', 'acceptee'),
  ('ef500000-0000-4000-8000-000000000002', 'ef400000-0000-4000-8000-000000000002', 'ef210000-0000-4000-8000-000000000001',
   'ef100000-0000-4000-8000-000000000001', '+33639980205', 'envoyee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('ef600000-0000-4000-8000-000000000001', 'ef400000-0000-4000-8000-000000000001', 'ef500000-0000-4000-8000-000000000001',
   'ef210000-0000-4000-8000-000000000001', 'ef100000-0000-4000-8000-000000000001', 'Cloison du bureau');
insert into public.reviews (chantier_id, artisan_id, particulier_id, author_name, quality, delays, communication,
  value_for_money, score, comment, experience_on) values
  ('ef600000-0000-4000-8000-000000000001', 'ef210000-0000-4000-8000-000000000001', 'ef100000-0000-4000-8000-000000000001',
   'Camille E.', 90, 90, 90, 'excellent', 90,
   'Travail soigné et dans les temps, artisan à l''écoute et de bon conseil.', current_date);
insert into storage.objects (bucket_id, name) values
  ('avatars', 'ef100000-0000-4000-8000-000000000001/portrait.jpg'),
  ('project-photos', 'ef400000-0000-4000-8000-000000000001/cloison.jpg'),
  ('project-photos', 'ef400000-0000-4000-8000-000000000002/salon.jpg');

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

-- ---------- 1. Compte bloqué : refusé avant chaque requête de l'API ----------
update auth.users set banned_until = now() + interval '100 years'
where id = 'ef100000-0000-4000-8000-000000000003';
select pg_temp.connecter('ef100000-0000-4000-8000-000000000003', 'particulier');
set local role authenticated;
select throws_ok($$ select app.check_request() $$, 'PT403', 'Accès bloqué',
  'compte bloqué : jeton encore valide refusé');
reset role;
select pg_temp.connecter('ef100000-0000-4000-8000-000000000002', 'particulier');
set local role authenticated;
select lives_ok($$ select app.check_request() $$, 'compte actif : accepté');
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select lives_ok($$ select app.check_request() $$, 'visiteur : accepté');
reset role;

-- ---------- 2. Demande de suppression, puis réponse de l'équipe avec son texte ----------
select pg_temp.connecter('ef100000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select lives_ok($$ select public.request_account_deletion('Merci d''effacer mes données.') $$,
  'le client demande la suppression');
reset role;

select pg_temp.connecter('ef300000-0000-4000-8000-000000000001', 'admin', 'aal2');
set local role authenticated;
select lives_ok(
  $$ select public.add_ticket_message(
       (select id from public.tickets where user_id = 'ef100000-0000-4000-8000-000000000001'
          and type = 'suppression_compte'),
       'Votre compte est supprimé.') $$,
  'l''équipe répond');
reset role;
select is(
  (select data ->> 'message' from public.notifications
   where user_id = 'ef100000-0000-4000-8000-000000000001' and type = 'reponse_support'),
  'Votre compte est supprimé.',
  'la réponse part avec son texte (e-mail)');

-- ---------- 3. Effacement : règles ----------
select pg_temp.connecter('ef100000-0000-4000-8000-000000000002', 'particulier');
set local role authenticated;
select throws_ok($$ select public.admin_erase_account('ef100000-0000-4000-8000-000000000001') $$,
  '42501', null, 'particulier : refusé');
reset role;
select pg_temp.connecter('ef300000-0000-4000-8000-000000000001', 'admin', 'aal1');
set local role authenticated;
select throws_ok($$ select public.admin_erase_account('ef100000-0000-4000-8000-000000000001') $$,
  '42501', null, 'admin sans double authentification : refusé');
reset role;

select pg_temp.connecter('ef300000-0000-4000-8000-000000000001', 'admin', 'aal2');
set local role authenticated;
select throws_ok($$ select public.admin_erase_account('ef200000-0000-4000-8000-000000000001') $$,
  '22023', null, 'compte pro : refusé');
select throws_ok($$ select public.admin_erase_account('ef100000-0000-4000-8000-000000000002') $$,
  '22023', 'Aucune demande de suppression pour ce compte.', 'sans demande : refusé');
select throws_ok($$ select public.admin_erase_account('ef100000-0000-4000-8000-000000000001') $$,
  '22023', 'Un e-mail part encore à cette personne : réessayez dans une minute.',
  'réponse pas encore partie : refusé');
reset role;
update public.notifications set status = 'envoyee'
where user_id = 'ef100000-0000-4000-8000-000000000001' and type = 'reponse_support';

-- ---------- 4. Effacement ----------
select pg_temp.connecter('ef300000-0000-4000-8000-000000000001', 'admin', 'aal2');
set local role authenticated;
select set_config('test.effacement',
  public.admin_erase_account('ef100000-0000-4000-8000-000000000001')::text, true);
select throws_ok($$ select public.admin_erase_account('ef100000-0000-4000-8000-000000000001') $$,
  '22023', 'Ce compte est déjà effacé.', 'deux fois : refusé');
reset role;

select is((current_setting('test.effacement')::jsonb ->> 'chantiers')::int, 1, 'un chantier gardé');
select set_eq(
  $$ select f ->> 'bucket' as bucket, f ->> 'name' as name
     from jsonb_array_elements(current_setting('test.effacement')::jsonb -> 'files') f $$,
  $$ values ('avatars', 'ef100000-0000-4000-8000-000000000001/portrait.jpg'),
            ('project-photos', 'ef400000-0000-4000-8000-000000000002/salon.jpg') $$,
  'fichiers à retirer : photo de profil et photos du projet sans suite (pas celles du chantier)');
select ok(
  (select email = 'efface-ef100000-0000-4000-8000-000000000001@menao.invalid'
          and banned_until > now() + interval '99 years' and raw_user_meta_data = '{}'::jsonb
          and raw_app_meta_data ? 'erased_at' and raw_app_meta_data ->> 'role' = 'particulier'
   from auth.users where id = 'ef100000-0000-4000-8000-000000000001'),
  'compte : adresse remplacée, connexion bloquée, métadonnées vidées, rôle gardé');
select is_empty(
  $$ select 1 from auth.identities where user_id = 'ef100000-0000-4000-8000-000000000001' $$,
  'identités de connexion supprimées');
select results_eq(
  $$ select first_name, last_name, phone from public.profiles
     where user_id = 'ef100000-0000-4000-8000-000000000001' $$,
  $$ values ('Compte'::text, 'effacé'::text, null::text) $$,
  'profil anonymisé');
select results_eq(
  $$ select id from public.projects where user_id = 'ef100000-0000-4000-8000-000000000001' $$,
  $$ values ('ef400000-0000-4000-8000-000000000001'::uuid) $$,
  'projet du chantier gardé, projet sans suite supprimé');
select ok(exists (select 1 from public.chantiers where id = 'ef600000-0000-4000-8000-000000000001'),
  'chantier gardé (pièces de l''artisan)');
select is((select author_name from public.reviews where chantier_id = 'ef600000-0000-4000-8000-000000000001'),
  'Client MENAO', 'avis gardé sans le nom');
select is_empty(
  $$ select 1 from public.notifications where user_id = 'ef100000-0000-4000-8000-000000000001' $$,
  'notifications supprimées');
select results_eq(
  $$ select status::text, message, contact_email from public.tickets
     where user_id = 'ef100000-0000-4000-8000-000000000001' and type = 'suppression_compte' $$,
  $$ values ('resolu'::text, null::text, 'efface-ef100000-0000-4000-8000-000000000001@menao.invalid'::text) $$,
  'demande close, sans son texte ni l''adresse');
select ok(
  exists (select 1 from public.audit_logs
          where action = 'compte.efface' and target_id = 'ef100000-0000-4000-8000-000000000001'),
  'effacement journalisé');

-- ---------- 5. Trace anonymisée : lue par l'équipe seule, jamais écrite directement ----------
select is((select count(*)::int from public.account_erasures where chantiers_kept = 1
           and erased_by = 'ef300000-0000-4000-8000-000000000001'
           and requested_at = (select created_at from public.tickets
                               where user_id = 'ef100000-0000-4000-8000-000000000001'
                                 and type = 'suppression_compte')), 1,
  'trace : date de la demande, chantiers gardés, auteur');
select pg_temp.connecter('ef300000-0000-4000-8000-000000000002', 'support', 'aal2');
set local role authenticated;
select isnt_empty($$ select 1 from public.account_erasures $$, 'support : lit la trace');
reset role;
select pg_temp.connecter('ef100000-0000-4000-8000-000000000002', 'particulier');
set local role authenticated;
select is_empty($$ select 1 from public.account_erasures $$, 'particulier : rien');
select throws_ok(
  $$ insert into public.account_erasures (requested_at) values (now()) $$,
  '42501', null, 'écriture directe refusée');
reset role;

select * from finish();
rollback;
