-- Inscription jamais confirmée (F-345, ADR 0529) : un compte créé avec une mauvaise adresse ne tient
-- plus l'entreprise ; il s'efface quand le SIRET est repris, ou quand la même adresse recommence. Un
-- compte confirmé, connecté, invité ou déjà envoyé garde la sienne. Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.connecter(uid uuid, app_role text default 'particulier') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal2', 'is_anonymous', false,
    'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
-- Même enregistrement que Supabase Auth à l'inscription par e-mail (mot de passe : « essai-267 »).
create function pg_temp.inscrire(p_id uuid, p_email text, p_siret text, p_envoye timestamptz default now())
returns void language sql as $$
  insert into auth.users (id, email, encrypted_password, is_anonymous, confirmation_sent_at, raw_app_meta_data, raw_user_meta_data)
  values (p_id, p_email, extensions.crypt('essai-267', extensions.gen_salt('bf', 4)), false, p_envoye,
    '{"provider":"email","providers":["email"]}',
    jsonb_build_object('account_type', 'artisan', 'first_name', 'Camille', 'last_name', 'Exemple',
      'phone', '+33639980267', 'siret', p_siret,
      'legal', '{"cgu":"v1","confidentialite":"v1","cgv_artisan":"v1"}'::jsonb,
      'signup', '{"trade_codes":["plombier"],"partner_code":"lea-267"}'::jsonb));
$$;

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2670000-0000-4000-8000-000000000001', 'c267.lea@example.test', false, now(), '{"role":"commercial"}', '{}');
insert into public.commercials (id, user_id, code, nom, status) values
  ('c2671000-0000-4000-8000-000000000001', 'c2670000-0000-4000-8000-000000000001', 'lea-267', 'Léa Exemple', 'actif');

-- ---------- Adresse mal tapée, puis corrigée ----------
select pg_temp.inscrire('c2670000-0000-4000-8000-000000000011', 'c267.faute@example.test', '00000267000016');
select is((select siret from public.artisans where user_id = 'c2670000-0000-4000-8000-000000000011'),
  '00000267000016', 'première inscription : fiche en brouillon avec son SIRET');
set local role anon;
select is(public.siret_registered('00000267000016'), false, 'adresse jamais confirmée : l''entreprise reste libre');
reset role;
select lives_ok($$ select pg_temp.inscrire('c2670000-0000-4000-8000-000000000012', 'c267.juste@example.test', '00000267000016') $$,
  'même entreprise, adresse corrigée : inscription acceptée');
select is((select siret from public.artisans where user_id = 'c2670000-0000-4000-8000-000000000012'),
  '00000267000016', 'l''entreprise passe au nouveau compte');
select ok(not exists (select 1 from auth.users where id = 'c2670000-0000-4000-8000-000000000011')
  and not exists (select 1 from public.profiles where user_id = 'c2670000-0000-4000-8000-000000000011')
  and not exists (select 1 from public.legal_acceptances where user_id = 'c2670000-0000-4000-8000-000000000011'),
  'le compte jamais confirmé est effacé avec ce qu''il contenait');
select is((select count(*)::int from public.commercial_attributions where commercial_id = 'c2671000-0000-4000-8000-000000000001'),
  1, 'le conseiller garde une seule inscription, celle du nouveau compte');

-- ---------- Adresse confirmée : l'entreprise est tenue ----------
update auth.users set email_confirmed_at = now() where id = 'c2670000-0000-4000-8000-000000000012';
set local role anon;
select is(public.siret_registered('00000267000016'), true, 'adresse confirmée : entreprise déjà inscrite');
reset role;
select pg_temp.inscrire('c2670000-0000-4000-8000-000000000013', 'c267.autre@example.test', '00000267000016');
select results_eq(
  $$ select user_id, siret from public.artisans
     where user_id in ('c2670000-0000-4000-8000-000000000012', 'c2670000-0000-4000-8000-000000000013') order by 1 $$,
  $$ values ('c2670000-0000-4000-8000-000000000012'::uuid, '00000267000016'::text),
            ('c2670000-0000-4000-8000-000000000013'::uuid, null) $$,
  'un compte confirmé garde son entreprise, l''autre fiche est créée sans SIRET');

-- ---------- Jamais confirmé, mais plus un simple essai : intouchable ----------
select pg_temp.inscrire('c2670000-0000-4000-8000-000000000021', 'c267.connecte@example.test', '00000267100014');
update auth.users set last_sign_in_at = now() where id = 'c2670000-0000-4000-8000-000000000021';
select pg_temp.inscrire('c2670000-0000-4000-8000-000000000022', 'c267.invite@example.test', '00000267200012');
update auth.users set invited_at = now() where id = 'c2670000-0000-4000-8000-000000000022';
select pg_temp.inscrire('c2670000-0000-4000-8000-000000000023', 'c267.envoye@example.test', '00000267300010');
update public.artisans set status = 'en_verification' where user_id = 'c2670000-0000-4000-8000-000000000023';
select results_eq(
  $$ select public.siret_registered(s) from unnest(array['00000267100014', '00000267200012', '00000267300010']) as s $$,
  $$ values (true), (true), (true) $$,
  'déjà connecté, invité ou dossier envoyé : l''entreprise reste tenue');

-- ---------- Reprise par Google ou Apple, puis depuis un dossier ----------
select pg_temp.inscrire('c2670000-0000-4000-8000-000000000031', 'c267.faute2@example.test', '00000267400018');
insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2670000-0000-4000-8000-000000000032', 'c267.google@example.test', false, now(),
   '{"provider":"google","providers":["google"]}', '{"full_name":"Lou Exemple"}');
select pg_temp.connecter('c2670000-0000-4000-8000-000000000032');
set local role authenticated;
select lives_ok(
  $$ select public.complete_artisan_oauth_signup('Lou', 'Exemple', '+33639980267', false,
       '{"cgu":"v1","confidentialite":"v1","cgv_artisan":"v1"}', '00000267400018', '{}') $$,
  'Google après une adresse mal tapée : compte finalisé');
reset role;
select is((select siret from public.artisans where user_id = 'c2670000-0000-4000-8000-000000000032'),
  '00000267400018', 'l''entreprise passe au compte Google');
select ok(not exists (select 1 from auth.users where id = 'c2670000-0000-4000-8000-000000000031'),
  'le compte jamais confirmé est effacé');

select pg_temp.inscrire('c2670000-0000-4000-8000-000000000033', 'c267.faute3@example.test', '00000267500015');
select pg_temp.connecter('c2670000-0000-4000-8000-000000000032');
set local role authenticated;
select lives_ok(
  $$ update public.artisans set siret = '00000267500015' where user_id = 'c2670000-0000-4000-8000-000000000032' $$,
  'dossier : entreprise changée pour celle d''un compte jamais confirmé');
select throws_ok(
  $$ update public.artisans set siret = '00000267000016' where user_id = 'c2670000-0000-4000-8000-000000000032' $$,
  '23505', null, 'dossier : l''entreprise d''un compte confirmé reste refusée');
reset role;
select results_eq(
  $$ select user_id from public.artisans where siret = '00000267500015' $$,
  $$ values ('c2670000-0000-4000-8000-000000000032'::uuid) $$, 'une seule fiche porte ce SIRET');

-- ---------- Même adresse, saisie corrigée ----------
select pg_temp.inscrire('c2670000-0000-4000-8000-000000000041', 'c267.recommence@example.test', '00000267600013', now() - interval '2 minutes');
select pg_temp.inscrire('c2670000-0000-4000-8000-000000000042', 'c267.tropvite@example.test', '00000267700011', now() - interval '20 seconds');
select pg_temp.inscrire('c2670000-0000-4000-8000-000000000043', 'c267.demain@example.test', null, now() - interval '1 day');
-- Un compte sans mot de passe et un compte de particulier, jamais confirmés.
insert into auth.users (id, email, is_anonymous, confirmation_sent_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2670000-0000-4000-8000-000000000044', 'c267.sansmdp@example.test', false, now() - interval '2 minutes',
   '{"provider":"email","providers":["email"]}', '{"account_type":"artisan"}'),
  ('c2670000-0000-4000-8000-000000000045', 'c267.particulier@example.test', false, now() - interval '1 day',
   '{"provider":"email","providers":["email"]}', '{"first_name":"Camille"}');

set local role anon;
select lives_ok($$ select public.restart_signup('c267.recommence@example.test', 'autre-mot-de-passe') $$,
  'code encore valable, mauvais mot de passe : aucune réponse');
select lives_ok($$ select public.restart_signup('c267.recommence@example.test', null) $$,
  'code encore valable, sans mot de passe : aucune réponse');
select lives_ok($$ select public.restart_signup('c267.sansmdp@example.test', 'essai-267') $$,
  'compte sans mot de passe : aucune réponse, aucune erreur');
reset role;
select is((select count(*)::int from auth.users where id in ('c2670000-0000-4000-8000-000000000041', 'c2670000-0000-4000-8000-000000000044')),
  2, 'l''inscription en cours d''un autre ne s''efface pas sans son mot de passe');

set local role anon;
select lives_ok($$ select public.restart_signup(' C267.Recommence@example.test ', 'essai-267') $$,
  'même adresse, mot de passe déjà tapé : le premier compte est effacé');
select lives_ok($$ select public.restart_signup('c267.demain@example.test', 'nouveau-mot-de-passe') $$,
  'code expiré : effacé, même avec un autre mot de passe');
select lives_ok($$ select public.restart_signup('c267.particulier@example.test', 'essai-267') $$,
  'compte de particulier commencé par erreur : effacé');
select lives_ok($$ select public.restart_signup('c267.tropvite@example.test', 'essai-267') $$,
  'moins d''une minute après l''envoi : rien ne change');
select lives_ok($$ select public.restart_signup('c267.juste@example.test', 'essai-267') $$, 'adresse confirmée : aucune réponse');
select lives_ok($$ select public.restart_signup('c267.connecte@example.test', 'essai-267') $$, 'compte déjà connecté : aucune réponse');
select lives_ok($$ select public.restart_signup('inconnu267@example.test', 'essai-267') $$, 'adresse inconnue : aucune réponse');
select lives_ok($$ select public.restart_signup(null, null) $$, 'sans adresse : aucune réponse');
reset role;
select results_eq(
  $$ select email::text from auth.users where id in (
       'c2670000-0000-4000-8000-000000000041', 'c2670000-0000-4000-8000-000000000042',
       'c2670000-0000-4000-8000-000000000043', 'c2670000-0000-4000-8000-000000000045',
       'c2670000-0000-4000-8000-000000000012', 'c2670000-0000-4000-8000-000000000021') order by 1 $$,
  $$ values ('c267.connecte@example.test'), ('c267.juste@example.test'), ('c267.tropvite@example.test') $$,
  'seuls les comptes jamais confirmés qui pouvaient l''être sont effacés');
select lives_ok($$ select pg_temp.inscrire('c2670000-0000-4000-8000-000000000046', 'c267.particulier@example.test', '00000267600013') $$,
  'même adresse, compte artisan cette fois');
select results_eq(
  $$ select u.id, u.raw_app_meta_data ->> 'role', a.siret
     from auth.users u left join public.artisans a on a.user_id = u.id
     where u.email = 'c267.particulier@example.test' $$,
  $$ values ('c2670000-0000-4000-8000-000000000046'::uuid, 'artisan_en_attente'::text, '00000267600013'::text) $$,
  'un seul compte pour cette adresse : le compte artisan');

-- Mots de passe essayés à la chaîne : bloqué après 10 essais, même avec le bon.
update auth.users set confirmation_sent_at = now() - interval '2 minutes' where id = 'c2670000-0000-4000-8000-000000000046';
set local role anon;
select public.restart_signup('c267.particulier@example.test', 'essai-' || n) from generate_series(1, 10) as n;
select public.restart_signup('c267.particulier@example.test', 'essai-267');
reset role;
select ok(exists (select 1 from auth.users where id = 'c2670000-0000-4000-8000-000000000046'),
  'pas plus de dix mots de passe essayés par heure');

-- ---------- Conseiller : préparer l'inscription d'une entreprise ----------
select pg_temp.connecter('c2670000-0000-4000-8000-000000000001', 'commercial');
set local role authenticated;
select lives_ok($$ select public.commercial_prepare_signup('00000267700011', 'EXEMPLE C267', '{}', 'Camille', 'E', 'c267@example.test', '+33612345678') $$,
  'conseiller : entreprise d''un compte jamais confirmé, préparation acceptée');
select throws_ok($$ select public.commercial_prepare_signup('00000267000016', 'EXEMPLE C267', '{}', 'Camille', 'E', 'c267@example.test', '+33612345678') $$,
  '22023', 'Cette entreprise est déjà inscrite sur MENAO.', 'conseiller : entreprise d''un compte confirmé, refusée');

-- ---------- Droits ----------
select throws_ok($$ select app.never_confirmed_account('c2670000-0000-4000-8000-000000000012') $$, '42501', null,
  'contrôle interne non appelable directement');
select throws_ok($$ select app.siret_in_use('00000267000016') $$, '42501', null, 'contrôle interne non appelable directement');
reset role;

select * from finish();
rollback;
