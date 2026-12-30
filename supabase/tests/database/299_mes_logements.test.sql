-- « Mes logements » (F-477, ADR 0638) : plusieurs biens par compte, chacun avec son usage et son nom ;
-- l'application déjà installée (« on conflict (user_id, kind) ») continue d'enregistrer ; chaque demande
-- retrouve son bien et en emporte la description, jamais le nom. Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2990000-0000-4000-8000-000000000001', 'biens299.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e2990000-0000-4000-8000-000000000002', 'biens299.autre@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e2990000-0000-4000-8000-000000000003', 'biens299.artisan@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode) values
  ('e2991000-0000-4000-8000-000000000003', 'e2990000-0000-4000-8000-000000000003', 'valide', 'PLOMBERIE 299', 'communes');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

-- ---------- L'application déjà installée ----------
select pg_temp.connecter('e2990000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select lives_ok($$
  insert into public.client_logements (user_id, kind, adresse, code_postal, ville_nom, type)
  values ('e2990000-0000-4000-8000-000000000001', 'principale', '1 rue Première', '06000', 'Nice', 'maison')
  on conflict (user_id, kind) do update set adresse = excluded.adresse $$,
  'ancienne application : enregistre la résidence principale');
select lives_ok($$
  insert into public.client_logements (user_id, kind, adresse, code_postal, ville_nom, type)
  values ('e2990000-0000-4000-8000-000000000001', 'principale', '1 rue Première', '06000', 'Nice', 'maison')
  on conflict (user_id, kind) do update set adresse = excluded.adresse, surface_m2 = 90 $$,
  'ancienne application : la modifie');
select is((select usage from public.client_logements where kind = 'principale'), 'principale', 'usage repris de la place');

-- ---------- Autant de biens qu'on veut ----------
select lives_ok($$
  insert into public.client_logements (id, user_id, usage, nom, adresse, code_postal, ville_nom, type, surface_m2) values
    ('e2992000-0000-4000-8000-000000000001', 'e2990000-0000-4000-8000-000000000001', 'location', 'Studio du port',
     '8, rue du Modèle', '06000', 'Nice', 'appartement', 24),
    ('e2992000-0000-4000-8000-000000000002', 'e2990000-0000-4000-8000-000000000001', 'client', 'Client Exemple',
     '8 rue du Modèle prolongée', '06000', 'Nice', 'appartement', 70),
    ('e2992000-0000-4000-8000-000000000003', 'e2990000-0000-4000-8000-000000000001', 'client', 'Projet Vence',
     '40 chemin des Essais', '06140', 'Vence', 'maison', 150),
    ('e2992000-0000-4000-8000-000000000004', 'e2990000-0000-4000-8000-000000000001', 'secondaire', null,
     null, '04100', 'Manosque', 'maison', 120),
    ('e2992000-0000-4000-8000-000000000005', 'e2990000-0000-4000-8000-000000000001', 'secondaire', 'Chalet',
     null, '05100', 'Briançon', 'maison', 60) $$, 'cinq biens de plus');
select is((select count(*)::int from public.client_logements), 6, 'six biens lus');
select is((select array_agg(kind order by id) from public.client_logements where usage <> 'principale'),
  array[null, null, null, 'secondaire', null]::text[],
  'seule la première résidence secondaire prend la place que connaît l''application');
select throws_ok($$
  insert into public.client_logements (user_id, usage) values ('e2990000-0000-4000-8000-000000000001', 'principale') $$,
  '23505', null, 'une seule résidence principale');
select throws_ok($$
  insert into public.client_logements (user_id, usage) values ('e2990000-0000-4000-8000-000000000001', 'chateau') $$,
  '23514', null, 'usage inconnu refusé');
select throws_ok($$
  insert into public.client_logements (user_id, usage) values ('e2990000-0000-4000-8000-000000000002', 'location') $$,
  '42501', null, 'jamais au nom d''un autre');
select lives_ok($$
  update public.client_logements set usage = 'location' where id = 'e2992000-0000-4000-8000-000000000004' $$,
  'une résidence secondaire devient un bien loué');
select is((select kind from public.client_logements where id = 'e2992000-0000-4000-8000-000000000004'), null,
  'elle rend sa place');
reset role;

-- ---------- Chaque demande retrouve son bien ----------
insert into public.projects (id, user_id, description, summary, trade_code, ville_code_insee, ville_nom, code_postal,
  adresse, location, ville_location, logement_id)
select v.id::uuid, 'e2990000-0000-4000-8000-000000000001', 'Fuite', 'Fuite', 'plombier', v.insee, v.ville, v.cp, v.adresse,
  case when v.adresse is not null then g.p end, g.p, v.bien::uuid
from (values
  ('e2993000-0000-4000-8000-000000000001', '06088', 'Nice', '06000', '8 Rue du Modèle 06000 Nice', null),
  ('e2993000-0000-4000-8000-000000000002', '06088', 'Nice', '06000', '8 Rue du Modèle Prolongée 06000 Nice', null),
  ('e2993000-0000-4000-8000-000000000003', '06157', 'Vence', '06140', null, null),
  ('e2993000-0000-4000-8000-000000000004', '06088', 'Nice', '06000', null, null),
  ('e2993000-0000-4000-8000-000000000005', '06088', 'Nice', '06000', null, 'e2992000-0000-4000-8000-000000000001'),
  ('e2993000-0000-4000-8000-000000000006', '06029', 'Cannes', '06400', '5 Rue Ailleurs 06400 Cannes', null)
) as v (id, insee, ville, cp, adresse, bien),
lateral (select extensions.st_setsrid(extensions.st_makepoint(7.26, 43.70), 4326)::extensions.geography as p) g;

select pg_temp.connecter('e2990000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select results_eq(
  $$ select right(project_id::text, 1), right(logement_id::text, 1) from public.particulier_logement_projects() order by 1 $$,
  $$ values ('1', '1'), ('2', '2'), ('3', '3'), ('4', null), ('5', '1'), ('6', null) $$,
  'par la rue, par le seul bien du code postal, par le choix du particulier ; sinon aucun');
reset role;
select pg_temp.connecter('e2990000-0000-4000-8000-000000000002', 'particulier');
set local role authenticated;
select is_empty($$ select 1 from public.client_logements $$, 'autre particulier : aucun bien lu');
select is_empty($$ select * from public.particulier_logement_projects() $$, 'autre particulier : aucune demande');
reset role;
set local role anon;
select throws_ok($$ select * from public.particulier_logement_projects() $$, '42501', null, 'visiteur : refusé');
reset role;

-- Code postal changé après coup : le bien choisi ne correspond plus.
update public.projects set code_postal = '06400' where id = 'e2993000-0000-4000-8000-000000000005';
select is(app.project_logement('e2993000-0000-4000-8000-000000000005'), null,
  'demande déplacée dans une autre commune : plus rattachée au bien choisi');
update public.projects set code_postal = '06000' where id = 'e2993000-0000-4000-8000-000000000005';

-- ---------- La description du bon bien part avec la demande ----------
select set_config('request.jwt.claims', '', true);
insert into public.requests (project_id, artisan_id, particulier_id, contact_phone)
select id, 'e2991000-0000-4000-8000-000000000003', user_id, '+33612345678'
from public.projects where user_id = 'e2990000-0000-4000-8000-000000000001';
select results_eq(
  $$ select right(id::text, 1), logement ->> 'surface_m2' from public.projects
     where user_id = 'e2990000-0000-4000-8000-000000000001' order by 1 $$,
  $$ values ('1', '24'), ('2', '70'), ('3', '150'), ('4', '90'), ('5', '24'), ('6', '90') $$,
  'surface du bon bien ; sans bien retrouvé, la résidence principale comme avant');
select is_empty(
  $$ select 1 from public.projects where user_id = 'e2990000-0000-4000-8000-000000000001'
     and (logement ? 'nom' or logement ? 'usage' or logement ? 'adresse') $$,
  'ni nom du client, ni usage, ni adresse dans la copie');

-- Bien supprimé : la demande reste.
delete from public.client_logements where id = 'e2992000-0000-4000-8000-000000000001';
select is((select logement_id from public.projects where id = 'e2993000-0000-4000-8000-000000000005'), null,
  'bien supprimé : la demande garde sa copie, sans lien');

select * from finish();
rollback;
