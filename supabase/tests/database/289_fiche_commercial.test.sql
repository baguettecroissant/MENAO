-- Page profil d'un commercial (F-445, ADR 0608) : lue sans compte, seulement ce qui est sur sa
-- carte, jamais pour un commercial suspendu ; téléphone saisi par un admin en double
-- authentification et journalisé sans le numéro. Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2890000-0000-4000-8000-000000000001', 'fic289.admin@example.test', false, now(), '{"role":"admin"}', '{}'),
  ('c2890000-0000-4000-8000-000000000002', 'fic289.julien@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c2890000-0000-4000-8000-000000000003', 'fic289.sami@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c2890000-0000-4000-8000-000000000004', 'fic289.artisan@example.test', false, now(), '{"role":"artisan"}', '{}');
update public.profiles set first_name = 'Julien', last_name = 'Le Modèle'
  where user_id = 'c2890000-0000-4000-8000-000000000002';
insert into public.commercials (id, user_id, code, nom) values
  ('c2891000-0000-4000-8000-000000000001', 'c2890000-0000-4000-8000-000000000002', 'fic289-julien', 'Julien Le Modèle'),
  ('c2891000-0000-4000-8000-000000000002', 'c2890000-0000-4000-8000-000000000003', 'fic289-sami', 'Sami Exemple');

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

-- ---------- Téléphone : réservé aux admins (session aal2) ----------
select pg_temp.connecter('c2890000-0000-4000-8000-000000000002', 'commercial');
set local role authenticated;
select throws_ok(
  $$ select public.admin_set_commercial_phone('c2891000-0000-4000-8000-000000000002', '+33639980001') $$,
  '42501', null, 'commercial : ne change pas le téléphone d''un collègue');
reset role;
select pg_temp.connecter('c2890000-0000-4000-8000-000000000004', 'artisan');
set local role authenticated;
select throws_ok(
  $$ select public.admin_set_commercial_phone('c2891000-0000-4000-8000-000000000001', '+33639980001') $$,
  '42501', null, 'artisan : refusé');
reset role;
select pg_temp.connecter('c2890000-0000-4000-8000-000000000001', 'admin', 'aal1');
set local role authenticated;
select throws_ok(
  $$ select public.admin_set_commercial_phone('c2891000-0000-4000-8000-000000000001', '+33639980001') $$,
  '42501', null, 'admin sans double authentification : refusé');
reset role;

select pg_temp.connecter('c2890000-0000-4000-8000-000000000001', 'admin');
set local role authenticated;
select throws_ok(
  $$ select public.admin_set_commercial_phone('c2891000-0000-4000-8000-000000000001', '06 39 98 00 01') $$,
  '22023', 'Numéro de téléphone invalide.', 'numéro hors format international : refusé');
select throws_ok(
  $$ select public.admin_set_commercial_phone('c2891000-0000-4000-8000-0000000000ff', '+33639980001') $$,
  '22023', 'Commercial introuvable.', 'commercial inconnu : refusé');
select lives_ok(
  $$ select public.admin_set_commercial_phone('c2891000-0000-4000-8000-000000000001', ' +33639980001 ') $$,
  'admin : téléphone enregistré');
reset role;
select is(
  (select phone from public.profiles where user_id = 'c2890000-0000-4000-8000-000000000002'),
  '+33639980001', 'téléphone gardé dans le profil');
select is(
  (select phone from public.profiles where user_id = 'c2890000-0000-4000-8000-000000000003'),
  null, 'profil d''un autre commercial inchangé');
select ok(
  exists (select 1 from public.audit_logs where action = 'commercial.telephone'
    and target_id::text = 'c2891000-0000-4000-8000-000000000001'),
  'changement journalisé');
select ok(
  not exists (select 1 from public.audit_logs l where l.action = 'commercial.telephone'
    and l::text like '%39980001%'),
  'numéro absent du journal');

-- ---------- Page publique : sans compte ----------
-- `emploi` : la fonction imprimée, « Agent commercial » ou « Conseiller MENAO » (ADR 0645).
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is(
  public.commercial_card(' FIC289-Julien ')::jsonb,
  '{"code":"fic289-julien","nom":"Julien Le Modèle","first_name":"Julien","last_name":"Le Modèle",
    "phone":"+33639980001","email":"fic289.julien@example.test","emploi":"independant","direction":false}'::jsonb,
  'visiteur : seulement ce qui est imprimé sur la carte');
select is(public.commercial_card('fic289-inconnu')::jsonb, null, 'code inconnu : rien');
select is(public.commercial_card(null)::jsonb, null, 'sans code : rien');
select throws_ok($$ select * from public.commercials $$, '42501', null,
  'visiteur : table des commerciaux fermée');
select throws_ok(
  $$ select public.admin_set_commercial_phone('c2891000-0000-4000-8000-000000000001', '+33639980001') $$,
  '42501', null, 'visiteur : téléphone non modifiable');
reset role;

-- ---------- Téléphone effacé, commercial suspendu ----------
select pg_temp.connecter('c2890000-0000-4000-8000-000000000001', 'admin');
set local role authenticated;
select lives_ok(
  $$ select public.admin_set_commercial_phone('c2891000-0000-4000-8000-000000000001', '') $$,
  'admin : téléphone effacé');
reset role;
select is(public.commercial_card('fic289-julien') ->> 'phone', null, 'téléphone effacé : absent de la page');
update public.commercials set status = 'suspendu' where id = 'c2891000-0000-4000-8000-000000000001';
select is(public.commercial_card('fic289-julien')::jsonb, null, 'commercial suspendu : plus de page');

select * from finish();
rollback;
