-- « Mon logement » (F-237, ADR 0435) : chaque particulier lit et modifie le sien seulement, deux
-- logements au plus (principale, secondaire) ; copie sans l'adresse jointe à la demande au premier
-- envoi, figée ensuite, choisie par code postal ; visible de l'artisan dans le détail de la
-- demande. Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2010000-0000-4000-8000-000000000001', 'logement201.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e2010000-0000-4000-8000-000000000002', 'logement201.autre@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e2010000-0000-4000-8000-000000000003', 'logement201.artisan@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode) values
  ('e2011000-0000-4000-8000-000000000003', 'e2010000-0000-4000-8000-000000000003', 'valide', 'PLOMBERIE 201', 'communes');
insert into public.projects (id, user_id, description, summary, trade_code, ville_code_insee, ville_nom, code_postal,
  ville_location) values
  ('e2012000-0000-4000-8000-000000000001', 'e2010000-0000-4000-8000-000000000001',
   'Fuite sous l''évier de la cuisine', 'Fuite sous évier', 'plombier', '06088', 'Nice', '06000',
   extensions.st_setsrid(extensions.st_makepoint(7.26, 43.70), 4326)::extensions.geography),
  ('e2012000-0000-4000-8000-000000000002', 'e2010000-0000-4000-8000-000000000001',
   'Chauffe-eau à remplacer', 'Chauffe-eau', 'plombier', '04112', 'Manosque', '04100',
   extensions.st_setsrid(extensions.st_makepoint(5.78, 43.83), 4326)::extensions.geography);

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

-- ---------- Le particulier décrit son logement ----------
select pg_temp.connecter('e2010000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select lives_ok($$
  insert into public.client_logements (user_id, adresse, code_postal, ville_nom, type, etage, ascenseur,
    surface_m2, pieces, annee_construction, chauffage, statut)
  values ('e2010000-0000-4000-8000-000000000001', '12 rue des Essais', '06000', 'Nice', 'appartement', 3, true,
    68, 3, 1985, 'gaz_individuel', 'proprietaire_occupant') $$,
  'le particulier enregistre sa résidence principale');
select lives_ok($$
  insert into public.client_logements (user_id, kind, code_postal, ville_nom, type, surface_m2)
  values ('e2010000-0000-4000-8000-000000000001', 'secondaire', '04100', 'Manosque', 'maison', 120) $$,
  'et une résidence secondaire');
select throws_ok($$
  insert into public.client_logements (user_id, kind) values ('e2010000-0000-4000-8000-000000000001', 'principale') $$,
  '23505', null, 'une seule résidence principale');
select throws_ok($$
  insert into public.client_logements (user_id) values ('e2010000-0000-4000-8000-000000000002') $$,
  '42501', null, 'pas de logement au nom d''un autre');
select throws_ok($$
  update public.client_logements set etage = 99 where user_id = 'e2010000-0000-4000-8000-000000000001' and kind = 'principale' $$,
  '23514', null, 'étage contrôlé');
select lives_ok($$
  update public.client_logements set pieces = 4 where user_id = 'e2010000-0000-4000-8000-000000000001' and kind = 'principale' $$,
  'le particulier modifie son logement');
select is((select count(*)::int from public.client_logements), 2, 'il lit ses deux logements');
reset role;

-- ---------- Les autres comptes n'y ont pas accès ----------
select pg_temp.connecter('e2010000-0000-4000-8000-000000000002', 'particulier');
set local role authenticated;
select is_empty($$ select 1 from public.client_logements $$, 'autre particulier : rien à lire');
update public.client_logements set pieces = 1;
delete from public.client_logements;
reset role;
select is((select pieces::int from public.client_logements where kind = 'principale'), 4,
  'autre particulier : ni modification ni suppression');
select is((select count(*)::int from public.client_logements), 2, 'logements intacts');

select pg_temp.connecter('e2010000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select is_empty($$ select 1 from public.client_logements $$, 'artisan : pas d''accès direct aux logements');
reset role;

set local role anon;
select throws_ok($$ select 1 from public.client_logements $$, '42501', null, 'visiteur : refusé');
reset role;

-- ---------- Copie jointe à la demande au premier envoi ----------
insert into public.requests (project_id, artisan_id, particulier_id, contact_phone) values
  ('e2012000-0000-4000-8000-000000000001', 'e2011000-0000-4000-8000-000000000003',
   'e2010000-0000-4000-8000-000000000001', '+33612345678'),
  ('e2012000-0000-4000-8000-000000000002', 'e2011000-0000-4000-8000-000000000003',
   'e2010000-0000-4000-8000-000000000001', '+33612345678');
select is(
  (select logement from public.projects where id = 'e2012000-0000-4000-8000-000000000001'),
  '{"type": "appartement", "etage": 3, "ascenseur": true, "surface_m2": 68, "pieces": 4,
    "annee_construction": 1985, "chauffage": "gaz_individuel", "statut": "proprietaire_occupant"}'::jsonb,
  'copie de la résidence principale, sans l''adresse');
select is(
  (select logement from public.projects where id = 'e2012000-0000-4000-8000-000000000002'),
  '{"type": "maison", "surface_m2": 120}'::jsonb,
  'demande à Manosque : la résidence secondaire du même code postal');

-- Logement modifié ensuite : la demande envoyée garde sa copie.
update public.client_logements set pieces = 5 where kind = 'principale';
select is(
  (select (logement ->> 'pieces')::int from public.projects where id = 'e2012000-0000-4000-8000-000000000001'),
  4, 'copie figée au premier envoi');

-- ---------- L'artisan la voit dans le détail de la demande ----------
select pg_temp.connecter('e2010000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select is(
  (select public.artisan_request_detail(r.id) -> 'logement' ->> 'chauffage'
   from public.requests r where r.project_id = 'e2012000-0000-4000-8000-000000000001'),
  'gaz_individuel', 'artisan : logement dans le détail de la demande');
select ok(
  (select public.artisan_request_detail(r.id) ->> 'adresse'
   from public.requests r where r.project_id = 'e2012000-0000-4000-8000-000000000001') is null,
  'artisan : toujours pas d''adresse avant acceptation');
reset role;

-- Compte supprimé : ses logements avec lui.
delete from auth.users where id = 'e2010000-0000-4000-8000-000000000002';
delete from public.requests where particulier_id = 'e2010000-0000-4000-8000-000000000001';
delete from public.projects where user_id = 'e2010000-0000-4000-8000-000000000001';
delete from auth.users where id = 'e2010000-0000-4000-8000-000000000001';
select is_empty($$ select 1 from public.client_logements $$, 'logements supprimés avec le compte');

select * from finish();
rollback;
