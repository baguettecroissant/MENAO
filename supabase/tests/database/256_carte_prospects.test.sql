-- Carte des prospects du conseiller (F-324, ADR 0510) : partie de la carte demandée (sinon mes
-- suivis, sinon la Côte d'Azur), compteurs par sorte, mes prospects un par un, les autres regroupés
-- en pastilles au-delà de 600, filtres, recherche et métier ; réservée aux commerciaux actifs.
-- Données fictives placées en plein Atlantique (aucun prospect du seed) : SIRET 000256…, c256….
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2560000-0000-4000-8000-000000000001', 'com256.nina@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c2560000-0000-4000-8000-000000000002', 'com256.omar@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c2560000-0000-4000-8000-000000000003', 'com256.artisan@example.test', false, now(), '{"role":"artisan"}', '{}');

insert into public.commercials (id, user_id, code, nom, status) values
  ('c2561000-0000-4000-8000-000000000001', 'c2560000-0000-4000-8000-000000000001', 'nina-256', 'Nina Exemple', 'actif'),
  ('c2561000-0000-4000-8000-000000000002', 'c2560000-0000-4000-8000-000000000002', 'omar-256', 'Omar Exemple', 'actif');

create function pg_temp.pt(lon double precision, lat double precision) returns extensions.geography
language sql immutable as $$
  select extensions.st_setsrid(extensions.st_makepoint(lon, lat), 4326)::extensions.geography
$$;

insert into public.prospects (id, siret, denomination, enseigne, ape_code, code_postal, commune, departement, location) values
  ('c2563000-0000-4000-8000-000000000001', '00025600000101', 'PLOMBERIE C256 UN', null, '43.22A', '99001', 'ILE C256', '99', pg_temp.pt(-30.00, 10.00)),
  ('c2563000-0000-4000-8000-000000000002', '00025600000202', 'ELEC C256 DEUX', null, '43.21A', '99001', 'ILE C256', '99', pg_temp.pt(-29.90, 10.10)),
  ('c2563000-0000-4000-8000-000000000003', '00025600000303', 'PEINTURE C256 TROIS', 'ENSEIGNE C256', '43.34Z', '99002', 'ILE C256', '99', pg_temp.pt(-29.95, 10.05)),
  ('c2563000-0000-4000-8000-000000000004', '00025600000404', 'CARRELAGE C256 QUATRE', null, '43.33Z', '99002', 'ILE C256', '99', pg_temp.pt(-29.80, 10.20)),
  ('c2563000-0000-4000-8000-000000000005', '00025600000505', 'MACONNERIE C256 CINQ', null, '43.99C', '99003', 'ILE C256', '99', pg_temp.pt(-29.70, 10.30)),
  ('c2563000-0000-4000-8000-000000000006', '00025600000606', 'SANS LIEU C256', null, '43.99C', '99003', 'ILE C256', '99', null);

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

-- Omar suit P4.
select pg_temp.connecter('c2560000-0000-4000-8000-000000000002', 'commercial');
set local role authenticated;
select lives_ok($$ select public.commercial_follow_prospect('c2563000-0000-4000-8000-000000000004') $$, 'Omar suit P4');
reset role;

-- Accès.
select pg_temp.connecter('c2560000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select throws_ok($$ select public.commercial_prospect_map() $$, '42501', null, 'artisan : carte refusée');
reset role;
set local role anon;
select throws_ok($$ select public.commercial_prospect_map() $$, '42501', null, 'anonyme : carte refusée');
reset role;

-- Nina suit P1 et P2.
select pg_temp.connecter('c2560000-0000-4000-8000-000000000001', 'commercial');
set local role authenticated;
select lives_ok($$ select public.commercial_follow_prospect('c2563000-0000-4000-8000-000000000001') $$, 'Nina suit P1');
select lives_ok($$ select public.commercial_follow_prospect('c2563000-0000-4000-8000-000000000002') $$, 'Nina suit P2');

-- Premier affichage : cadré sur ses suivis, marge de 0,02°.
select is(
  (select array(select round(v::numeric, 2) from jsonb_array_elements_text(public.commercial_prospect_map() -> 'box') v)),
  array[-30.02, 9.98, -29.88, 10.12]::numeric[],
  'sans cadre : autour de mes prospects suivis');
select is(
  (select array(select round(v::numeric, 2) from jsonb_array_elements_text(
     public.commercial_prospect_map('tous', null, null, 10, 0, 5, 1) -> 'box') v)),
  array[-30.02, 9.98, -29.88, 10.12]::numeric[],
  'cadre impossible (ouest après est) : même cadrage');

-- Cadre explicite sur l'île.
select is(
  public.commercial_prospect_map('tous', null, null, -31, 9, -29, 11) -> 'counts',
  '{"mine": 2, "free": 2, "other": 1}'::jsonb,
  'compteurs : les miens, libres, suivis par un collègue (sans lieu : absent)');
select is(
  (select jsonb_array_length(public.commercial_prospect_map('tous', null, null, -31, 9, -29, 11) -> 'points')),
  5, 'peu de points : tous un par un');
select is(
  (select array_agg(p ->> 'nom' order by p ->> 'nom')
     from jsonb_array_elements(public.commercial_prospect_map('tous', null, null, -31, 9, -29, 11) -> 'points') p
     where p ->> 'kind' = 'mine'),
  array['ELEC C256 DEUX', 'PLOMBERIE C256 UN'],
  'mes prospects marqués « mine »');
select is(
  (select p ->> 'nom' from jsonb_array_elements(public.commercial_prospect_map('tous', null, null, -31, 9, -29, 11) -> 'points') p
     where p ->> 'id' = 'c2563000-0000-4000-8000-000000000003'),
  'ENSEIGNE C256', 'nom : enseigne d''abord');
select is(
  public.commercial_prospect_map('tous', null, null, -29.85, 10.15, -29.65, 10.35) -> 'counts',
  '{"mine": 0, "free": 1, "other": 1}'::jsonb,
  'seulement la partie demandée');

-- Filtres, recherche, métier.
select is(public.commercial_prospect_map('miens', null, null, -31, 9, -29, 11) -> 'counts',
  '{"mine": 2, "free": 0, "other": 0}'::jsonb, 'filtre « miens »');
select is(public.commercial_prospect_map('libres', null, null, -31, 9, -29, 11) -> 'counts',
  '{"mine": 0, "free": 2, "other": 0}'::jsonb, 'filtre « libres »');
select is(public.commercial_prospect_map('inconnu', null, null, -31, 9, -29, 11) -> 'counts',
  '{"mine": 2, "free": 2, "other": 1}'::jsonb, 'filtre inconnu : tous');
select is(public.commercial_prospect_map('tous', 'peinture c256', null, -31, 9, -29, 11) -> 'counts',
  '{"mine": 0, "free": 1, "other": 0}'::jsonb, 'recherche sur le nom');
select is(public.commercial_prospect_map('tous', '99002', null, -31, 9, -29, 11) -> 'counts',
  '{"mine": 0, "free": 1, "other": 1}'::jsonb, 'recherche sur le code postal');
select is(public.commercial_prospect_map('tous', null, array['43.22A', '43.21A'], -31, 9, -29, 11) -> 'counts',
  '{"mine": 2, "free": 0, "other": 0}'::jsonb, 'métier : codes APE choisis');
reset role;

-- Plus de 600 prospects : regroupés en pastilles, les miens restent un par un.
insert into public.prospects (siret, denomination, ape_code, code_postal, commune, departement, location)
select '0002569' || lpad(g::text, 7, '0'), 'LOT C256 ' || g, '43.22A', '99004', 'ILE C256', '99',
  pg_temp.pt(-30.5 + (g % 30) * 0.01, 9.5 + (g / 30) * 0.01)
from generate_series(1, 650) g;
select pg_temp.connecter('c2560000-0000-4000-8000-000000000001', 'commercial');
set local role authenticated;
select is(public.commercial_prospect_map('tous', null, null, -31, 9, -29, 11) -> 'counts',
  '{"mine": 2, "free": 652, "other": 1}'::jsonb, 'compteurs complets');
select ok(
  (select count(*) < 300 from jsonb_array_elements(public.commercial_prospect_map('tous', null, null, -31, 9, -29, 11) -> 'points')),
  'beaucoup de points : regroupés');
select is(
  (select sum((p ->> 'n')::int)::int from jsonb_array_elements(public.commercial_prospect_map('tous', null, null, -31, 9, -29, 11) -> 'points') p),
  655, 'pastilles : chaque prospect compté une fois');
select is(
  (select count(*)::int from jsonb_array_elements(public.commercial_prospect_map('tous', null, null, -31, 9, -29, 11) -> 'points') p
     where p ->> 'kind' = 'mine'),
  2, 'les miens restent un par un');
select ok(
  (select count(*) > 0 from jsonb_array_elements(public.commercial_prospect_map('tous', null, null, -31, 9, -29, 11) -> 'points') p
     where p ->> 'kind' = 'cluster' and (p ->> 'n')::int > 1),
  'pastilles avec leur nombre');
reset role;

select * from finish();
rollback;
