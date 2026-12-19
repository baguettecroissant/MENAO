-- Fiche artisan et recherche de l'espace commercial (F-325, ADR 0511) : « Mes artisans » et la
-- fiche limités aux artisans rattachés au conseiller, activité en repères seulement, recherche
-- regroupée (artisans, inscriptions préparées, prospects et comptes rendus, base), fautes, accents
-- et téléphone, droits. Données fictives (c257…, SIRET 000257…), placées hors du seed.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2570000-0000-4000-8000-000000000001', 'com257.nina@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c2570000-0000-4000-8000-000000000002', 'com257.omar@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c2570000-0000-4000-8000-000000000003', 'com257.a1@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Karim"}'),
  ('c2570000-0000-4000-8000-000000000004', 'com257.a2@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Lise"}'),
  ('c2570000-0000-4000-8000-000000000005', 'com257.a3@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Hugo"}');
update public.profiles set phone = '+33612570001' where user_id = 'c2570000-0000-4000-8000-000000000003';

insert into public.commercials (id, user_id, code, nom, status) values
  ('c2571000-0000-4000-8000-000000000001', 'c2570000-0000-4000-8000-000000000001', 'nina-257', 'Nina Exemple', 'actif'),
  ('c2571000-0000-4000-8000-000000000002', 'c2570000-0000-4000-8000-000000000002', 'omar-257', 'Omar Exemple', 'actif');

insert into public.artisans (id, user_id, siret, raison_sociale, nom_commercial, adresse_commune, status) values
  ('c2572000-0000-4000-8000-000000000001', 'c2570000-0000-4000-8000-000000000003', '00025700000109', 'SARL AZUR C257', 'Plomberie Azur C257', 'Nice', 'valide'),
  ('c2572000-0000-4000-8000-000000000002', 'c2570000-0000-4000-8000-000000000004', '00025700000208', 'ÉLEC CÔTE C257', null, 'Cagnes', 'brouillon'),
  ('c2572000-0000-4000-8000-000000000003', 'c2570000-0000-4000-8000-000000000005', '00025700000307', 'TOITURES C257', null, 'Menton', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status, trial_end) values
  ('c2572000-0000-4000-8000-000000000001', 'base', 'cus_c257a', 'sub_c257a', 'trialing', now() + interval '5 days');
insert into public.commercial_attributions (artisan_id, commercial_id, via) values
  ('c2572000-0000-4000-8000-000000000001', 'c2571000-0000-4000-8000-000000000001', 'code'),
  ('c2572000-0000-4000-8000-000000000002', 'c2571000-0000-4000-8000-000000000001', 'contact'),
  ('c2572000-0000-4000-8000-000000000003', 'c2571000-0000-4000-8000-000000000002', 'code');

insert into public.prospects (id, siret, denomination, code_postal, commune, departement) values
  ('c2573000-0000-4000-8000-000000000001', '00025700000109', 'SARL AZUR C257', '99001', 'ILE C257', '99'),
  ('c2573000-0000-4000-8000-000000000002', '00025700000909', 'MENUISERIE ROUX C257', '99001', 'ILE C257', '99'),
  ('c2573000-0000-4000-8000-000000000003', '00025700000808', 'PEINTURE LIBRE C257', '99002', 'ILE C257', '99');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

-- Accès.
select pg_temp.connecter('c2570000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select throws_ok($$ select * from public.commercial_my_artisans() $$, '42501', null, 'artisan : liste refusée');
select throws_ok($$ select public.commercial_artisan('c2572000-0000-4000-8000-000000000001') $$, '42501', null,
  'artisan : fiche refusée');
select throws_ok($$ select public.commercial_search('azur') $$, '42501', null, 'artisan : recherche refusée');
select throws_ok($$ select app.search_fold('x') $$, '42501', null, 'repli du texte : fonction interne');
reset role;
set local role anon;
select throws_ok($$ select public.commercial_search('azur') $$, '42501', null, 'anonyme : recherche refusée');
reset role;

-- Nina : ses deux artisans, son prospect et un compte rendu.
select pg_temp.connecter('c2570000-0000-4000-8000-000000000001', 'commercial');
set local role authenticated;
select lives_ok($$ select public.commercial_follow_prospect('c2573000-0000-4000-8000-000000000001') $$, 'suit le prospect de P1');
select lives_ok($$ select public.commercial_follow_prospect('c2573000-0000-4000-8000-000000000002') $$, 'suit Roux');
select lives_ok($$ select public.commercial_add_report('c2573000-0000-4000-8000-000000000002',
  'Travaille seul, rappeler après le chantier de Villefranche.', 'tiede', '{}'::text[], 'a_contacter', null, null) $$, 'compte rendu');

select results_eq(
  $$ select nom, attention from public.commercial_my_artisans() order by attention $$,
  $$ values ('ÉLEC CÔTE C257'::text, 'bloque'::text), ('Plomberie Azur C257', 'invisible') $$,
  'mes artisans seulement, avec ce qui demande mon attention (étape d''activation avant la fin d''essai)');
select is(public.commercial_artisan('c2572000-0000-4000-8000-000000000003'), null::jsonb,
  'artisan d''un collègue : pas de fiche');
select is(public.commercial_artisan('c2572000-0000-4000-8000-000000000001') ->> 'phone', '+33612570001',
  'fiche : téléphone du patron');
select is(public.commercial_artisan('c2572000-0000-4000-8000-000000000001') ->> 'prospect_id',
  'c2573000-0000-4000-8000-000000000001', 'fiche : prospect de la même entreprise');
select is(public.commercial_artisan('c2572000-0000-4000-8000-000000000001') -> 'activity',
  jsonb_build_object('demandes', 'aucune', 'reponses', null, 'devis', 'jamais', 'last_seen', null),
  'activité : des repères, aucun chiffre');
select is(public.commercial_artisan('c2572000-0000-4000-8000-000000000001') #>> '{subscription,status}', 'trialing',
  'fiche : abonnement');

-- Recherche.
select is(public.commercial_search('a'), jsonb_build_object('artisans', '[]'::jsonb, 'prepared', '[]'::jsonb,
  'prospects', '[]'::jsonb, 'hot', '[]'::jsonb, 'base', '[]'::jsonb, 'base_count', 0), 'moins de 2 lettres : rien');
select is(jsonb_array_length(public.commercial_search('plombri azur c257') -> 'artisans'), 1,
  'faute de frappe tolérée');
select is(public.commercial_search('elec cote c257') #>> '{artisans,0,nom}', 'ÉLEC CÔTE C257', 'accents ignorés');
select is(public.commercial_search('06 12 57 00 01') #>> '{artisans,0,nom}', 'Plomberie Azur C257',
  'par téléphone, indicatif ou zéro');
select is(jsonb_array_length(public.commercial_search('toitures c257') -> 'artisans'), 0,
  'artisan d''un collègue : absent');
select is(public.commercial_search('villefranche') #>> '{prospects,0,nom}', 'MENUISERIE ROUX C257',
  'mes prospects : par le compte rendu');
select ok(public.commercial_search('villefranche') #>> '{prospects,0,report}' like '%Villefranche%',
  'le compte rendu trouvé est renvoyé');
select is(public.commercial_search('peinture libre c257') #>> '{base,0,nom}', 'PEINTURE LIBRE C257',
  'base des entreprises');
select ok(not exists (
    select 1 from jsonb_array_elements(public.commercial_search('menuiserie roux c257') -> 'base') b
    where b ->> 'id' = 'c2573000-0000-4000-8000-000000000002'),
  'base : sans mes propres prospects');
reset role;

select * from finish();
rollback;
