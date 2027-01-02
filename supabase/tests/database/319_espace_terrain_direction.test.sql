-- Espace terrain de la direction (F-516, ADR 0675) : même compte, même rôle, ses lignes seulement.
-- Données fictives (c319…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c3190000-0000-4000-8000-000000000001', 'c319.direction@example.test', false, now(), '{"role":"admin"}', '{}'),
  ('c3190000-0000-4000-8000-000000000002', 'c319.sarah@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c3190000-0000-4000-8000-000000000003', 'c319.marc@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c3190000-0000-4000-8000-000000000004', 'c319.support@example.test', false, now(), '{"role":"support"}', '{}'),
  ('c3190000-0000-4000-8000-000000000005', 'c319.sansnom@example.test', false, now(), '{"role":"admin"}', '{}');
insert into public.profiles (user_id, first_name, last_name) values
  ('c3190000-0000-4000-8000-000000000001', 'Alex', 'Exemple'),
  ('c3190000-0000-4000-8000-000000000004', 'Dominique', 'Exemple')
on conflict (user_id) do update set first_name = excluded.first_name, last_name = excluded.last_name;
update public.profiles set first_name = null, last_name = null
where user_id = 'c3190000-0000-4000-8000-000000000005';
insert into public.commercials (id, user_id, code, nom, status, emploi, responsable) values
  ('c3191000-0000-4000-8000-000000000002', 'c3190000-0000-4000-8000-000000000002', 'sarah-319', 'Sarah Exemple', 'actif', 'salarie', false),
  ('c3191000-0000-4000-8000-000000000003', 'c3190000-0000-4000-8000-000000000003', 'marc-319', 'Marc Exemple', 'actif', 'salarie', true);
insert into public.prospects (id, siret, denomination, ape_code, code_postal, commune, departement) values
  ('c3193000-0000-4000-8000-000000000001', '00000319100010', 'PLOMBERIE C319 UN', '43.22A', '06300', 'NICE', '06'),
  ('c3193000-0000-4000-8000-000000000002', '00000319200018', 'ELEC C319 DEUX', '43.21A', '06300', 'NICE', '06');

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

select ok(not has_function_privilege('anon', 'public.admin_open_field_space(uuid, text)', 'execute'), 'ouverture fermée aux visiteurs');
select ok(not has_function_privilege('anon', 'public.admin_field_space_candidates()', 'execute'), 'liste fermée aux visiteurs');

-- ---------- Qui peut ouvrir ----------
set local role authenticated;
select pg_temp.connecter('c3190000-0000-4000-8000-000000000002', 'commercial');
select throws_ok($$ select public.admin_open_field_space('c3190000-0000-4000-8000-000000000001', 'alex-319') $$, '42501', null, 'refusé à un conseiller');
select throws_ok($$ select * from public.admin_field_space_candidates() $$, '42501', null, 'liste refusée à un conseiller');
select pg_temp.connecter('c3190000-0000-4000-8000-000000000004', 'support');
select throws_ok($$ select public.admin_open_field_space('c3190000-0000-4000-8000-000000000001', 'alex-319') $$, '42501', null, 'refusé au reste de l''équipe');
select pg_temp.connecter('c3190000-0000-4000-8000-000000000001', 'admin', 'aal1');
select throws_ok($$ select public.admin_open_field_space('c3190000-0000-4000-8000-000000000001', 'alex-319') $$, '42501', null, 'refusé sans la double authentification');

select pg_temp.connecter('c3190000-0000-4000-8000-000000000001', 'admin');
select throws_ok($$ select public.commercial_todo() $$, '42501', null, 'sans fiche, la direction n''a pas d''espace terrain');
select ok(exists (select 1 from public.admin_field_space_candidates() where user_id = 'c3190000-0000-4000-8000-000000000001' and nom = 'Alex Exemple'), 'la direction est proposée');
select ok(not exists (select 1 from public.admin_field_space_candidates() where user_id in ('c3190000-0000-4000-8000-000000000002', 'c3190000-0000-4000-8000-000000000004')), 'ni conseiller ni support');
select throws_ok($$ select public.admin_open_field_space('c3190000-0000-4000-8000-000000000004', 'dom-319') $$, '22023', null, 'réservé à la direction');
select throws_ok($$ select public.admin_open_field_space('c3190000-0000-4000-8000-000000000005', 'nom-319') $$, '22023', null, 'le nom est nécessaire : il est sur la carte');
select throws_ok($$ select public.admin_open_field_space('c3190000-0000-4000-8000-000000000001', 'A!') $$, '22023', null, 'code invalide');
select throws_ok($$ select public.admin_open_field_space('c3190000-0000-4000-8000-000000000001', 'sarah-319') $$, '22023', null, 'code déjà pris');
select lives_ok($$ select public.admin_open_field_space('c3190000-0000-4000-8000-000000000001', ' Alex-319 ') $$, 'espace ouvert');
select throws_ok($$ select public.admin_open_field_space('c3190000-0000-4000-8000-000000000001', 'alex-319') $$, '22023', null, 'un seul espace par personne');
select results_eq($$ select code, nom, emploi, status::text from public.commercials where user_id = 'c3190000-0000-4000-8000-000000000001' $$,
  $$ values ('alex-319', 'Alex Exemple', 'salarie', 'actif') $$, 'fiche sans primes, à son nom');
select ok(not exists (select 1 from public.admin_field_space_candidates() where user_id = 'c3190000-0000-4000-8000-000000000001'), 'plus proposé');

-- ---------- Son espace : ses lignes, pas celles des autres ----------
select lives_ok($$ select public.commercial_save_event('rdv', now() + interval '1 day', 45, 'c3193000-0000-4000-8000-000000000001') $$, 'son rendez-vous');
select pg_temp.connecter('c3190000-0000-4000-8000-000000000002', 'commercial');
select lives_ok($$ select public.commercial_save_event('rdv', now() + interval '1 day', 45, 'c3193000-0000-4000-8000-000000000002') $$, 'le rendez-vous de Sarah');
select is(jsonb_array_length(public.commercial_agenda((now() at time zone 'Europe/Paris')::date, (now() at time zone 'Europe/Paris')::date + 2)), 1, 'Sarah ne voit que le sien');
select is((select count(*)::int from public.commercials), 1, 'Sarah ne lit toujours que sa fiche');
select pg_temp.connecter('c3190000-0000-4000-8000-000000000001', 'admin');
select is(jsonb_array_length(public.commercial_agenda((now() at time zone 'Europe/Paris')::date, (now() at time zone 'Europe/Paris')::date + 2)), 1, 'la direction ne voit que le sien dans son agenda');
select is((select count(*)::int from public.commercial_events), 1, 'ni dans la table');
select ok((select p.mine from public.commercial_prospect('c3193000-0000-4000-8000-000000000001') p), 'son prospect');
select ok(not (select p.mine from public.commercial_prospect('c3193000-0000-4000-8000-000000000002') p), 'pas celui de Sarah');
select lives_ok($$ select public.admin_commercials() $$, 'son administration marche toujours');
select throws_ok($$ select public.lead_team() $$, '42501', null, 'elle n''est pas responsable d''office');

-- Sans la double authentification, rien ne s'ouvre.
select pg_temp.connecter('c3190000-0000-4000-8000-000000000001', 'admin', 'aal1');
select throws_ok($$ select public.commercial_todo() $$, '42501', null, 'fermé sans la double authentification');

-- Carte de visite : « Direction » pour elle seule.
reset role;
select is(public.commercial_card('alex-319') ->> 'direction', 'true', 'carte : direction');
select is(public.commercial_card('sarah-319') ->> 'direction', 'false', 'carte : conseiller');
set local role authenticated;

-- Le responsable suit ses conseillers, pas la direction.
select pg_temp.connecter('c3190000-0000-4000-8000-000000000003', 'commercial');
select ok(public.lead_team() -> 'members' @> '[{"nom":"Sarah Exemple"}]', 'Marc suit Sarah');
select ok(not public.lead_team() -> 'members' @> '[{"nom":"Alex Exemple"}]', 'mais pas la direction');

-- Redevenu simple client : plus d'espace, même avec la fiche.
select pg_temp.connecter('c3190000-0000-4000-8000-000000000001', 'particulier');
select throws_ok($$ select public.commercial_todo() $$, '42501', null, 'le rôle perdu ferme l''espace');
select pg_temp.connecter('c3190000-0000-4000-8000-000000000001', 'support');
select throws_ok($$ select public.commercial_todo() $$, '42501', null, 'réservé à la direction');

select * from finish();
rollback;
