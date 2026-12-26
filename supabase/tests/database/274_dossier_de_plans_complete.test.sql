-- Dossier de plans qui se complète (F-392, ADR 0561) : plan ajouté à la suite, lu sans effacer le
-- relevé, valeurs différentes en attente de l'artisan, pages lues en détail, pour l'entreprise seule.
-- Données fictives (e274…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2740000-0000-4000-8000-000000000001', 'plans274.entreprise@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2740000-0000-4000-8000-000000000002', 'plans274.autre@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2741000-0000-4000-8000-000000000001', 'e2740000-0000-4000-8000-000000000001', 'valide', 'PLANS 274', 'communes', true),
  ('e2741000-0000-4000-8000-000000000002', 'e2740000-0000-4000-8000-000000000002', 'valide', 'AUTRE 274', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2741000-0000-4000-8000-000000000001', 'entreprise', 'cus_e274a', 'sub_e274a', 'active'),
  ('e2741000-0000-4000-8000-000000000002', 'entreprise', 'cus_e274b', 'sub_e274b', 'active');

create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;
-- Chemin d'un fichier du bucket de l'entreprise.
create function pg_temp.f(n integer, ext text default 'pdf') returns text language sql as $$
  select 'e2741000-0000-4000-8000-000000000001/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.' || ext
$$;
create function pg_temp.dossier() returns uuid language sql as $$
  select id from public.tenders where artisan_id = 'e2741000-0000-4000-8000-000000000001'
$$;
create function pg_temp.piece(nom text) returns public.tender_rooms language sql as $$
  select r from public.tender_rooms r where r.tender_id = pg_temp.dossier() and r.name = nom
$$;

set local role authenticated;
select pg_temp.connecter('e2740000-0000-4000-8000-000000000001');

-- 1. Création : 24 pages de PDF en images, nombre de pages gardé.
select lives_ok($$ select public.artisan_create_plan_tender('Villa 274', jsonb_build_array(jsonb_build_object(
  'path', pg_temp.f(1), 'name', 'RDC.pdf', 'pageCount', 40,
  'pages', (select jsonb_agg(jsonb_build_object('path', pg_temp.f(100 + n, 'jpg'), 'page', n))
    from generate_series(1, 24) n))), array['peintre', 'plombier']) $$, 'dossier créé');
select is((select plan_files -> 0 ->> 'pageCount' from public.tenders where id = pg_temp.dossier()), '40',
  'nombre de pages du PDF gardé');
select is((select jsonb_array_length(plan_files -> 0 -> 'pages') from public.tenders where id = pg_temp.dossier()),
  24, '24 pages en images');
select is((select plan_files_read::integer from public.tenders where id = pg_temp.dossier()), 0, 'aucun plan lu');
select throws_ok($$ select public.artisan_drop_unread_plans(pg_temp.dossier()) $$, '22023', null,
  'les plans de départ restent');

-- 2. Première lecture, puis corrections de l'artisan.
select public.artisan_import_plan_reading(pg_temp.dossier(),
  '[{"level": "RDC", "name": "Séjour", "areaCm2": 324000, "perimeterMm": 23000, "heightMm": 2500, "source": "plan", "file": 1, "page": 1},
    {"level": "RDC", "name": "Cuisine", "areaCm2": null, "source": "plan", "file": 1, "page": 1},
    {"level": "RDC", "name": "Bureau", "areaCm2": 90000, "source": "plan", "file": 1, "page": 1}]',
  '{"portes": 6}', '1/50',
  '[{"name": "Terrain à décaper", "kind": "surface", "quantityMilli": 850000, "source": "plan", "trade": "peintre", "file": 1, "page": 2}]',
  '[{"file": 1, "page": 1, "type": "niveau"}]', '[]');
select is((select plan_files_read::integer from public.tenders where id = pg_temp.dossier()), 1, 'un plan lu');
select public.artisan_import_plan_notes(pg_temp.dossier(),
  '[{"name": "Peinture mate", "kind": "nombre", "quantityMilli": 1000, "source": "unite", "trade": "peintre", "file": 1, "page": 1}]',
  array['plombier']);
select is((select plan_lots_idle from public.tenders where id = pg_temp.dossier()), array['plombier'],
  'lot non mentionné, écarté');

-- 3. Plan ajouté à la suite ; contrôles des fichiers.
select throws_ok($$ select public.artisan_add_plan_files(pg_temp.dossier(),
  jsonb_build_array(jsonb_build_object('path', pg_temp.f(1)))) $$, '22023', null, 'même fichier deux fois : refusé');
select throws_ok($$ select public.artisan_add_plan_files(pg_temp.dossier(),
  '[{"path": "e2741000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000009.pdf"}]') $$,
  '22023', null, 'fichier d''une autre entreprise : refusé');
select throws_ok($$ select public.artisan_add_plan_files(pg_temp.dossier(),
  (select jsonb_agg(jsonb_build_object('path', pg_temp.f(n))) from generate_series(10, 19) n)) $$,
  '22023', null, 'plus de dix plans : refusé');
select is(public.artisan_add_plan_files(pg_temp.dossier(),
  jsonb_build_array(jsonb_build_object('path', pg_temp.f(2), 'name', 'Raté.pdf',
    'pages', jsonb_build_array(jsonb_build_object('path', pg_temp.f(201, 'jpg'), 'page', 1))))), 2, 'plan ajouté');
select is((select plan_files_read::integer from public.tenders where id = pg_temp.dossier()), 1,
  'ajouté, pas encore lu');
select is(public.artisan_drop_unread_plans(pg_temp.dossier()), array[pg_temp.f(2), pg_temp.f(201, 'jpg')],
  'plan pas lu retiré, avec ses pages');
select is((select jsonb_array_length(plan_files) from public.tenders where id = pg_temp.dossier()), 1,
  'les plans lus restent');
select is(public.artisan_add_plan_files(pg_temp.dossier(),
  jsonb_build_array(jsonb_build_object('path', pg_temp.f(3), 'name', 'Indice B.pdf'))), 2, 'autre plan ajouté');

-- 4. Lecture du plan ajouté : rien d'effacé, le reste rempli ou en attente.
select throws_ok($$ select public.artisan_add_plan_reading(pg_temp.dossier(), '{"filesRead": 0}') $$, '40001', null,
  'une lecture faite entre-temps : refusée');
select is(public.artisan_add_plan_reading(pg_temp.dossier(), jsonb_build_object(
  'filesRead', 1,
  'rooms', '[{"level": "R+1", "name": "Chambre", "areaCm2": 120000, "source": "plan", "file": 2, "page": 1}]'::jsonb,
  'fills', jsonb_build_array(jsonb_build_object('id', (pg_temp.piece('Cuisine')).id, 'areaCm2', 140000, 'perimeterMm', 15000)),
  'roomRevisions', jsonb_build_array(
    jsonb_build_object('id', (pg_temp.piece('Séjour')).id, 'areaCm2', 351000, 'perimeterMm', 24000, 'file', 2, 'page', 1),
    jsonb_build_object('id', (pg_temp.piece('Bureau')).id, 'areaCm2', null, 'file', 2, 'page', 1)),
  'works', '[{"name": "Clôture", "kind": "lineaire", "quantityMilli": 42000, "source": "plan", "trade": "peintre", "file": 2, "page": 1}]'::jsonb,
  'workRevisions', (select jsonb_build_array(jsonb_build_object('id', w.id, 'quantityMilli', 920000, 'file', 2, 'page', 1))
    from public.tender_works w where w.tender_id = pg_temp.dossier() and w.name = 'Terrain à décaper'),
  'counts', '{"portes": 10, "wc": 1}'::jsonb,
  'scale', '1/100',
  'pages', '[{"file": 2, "page": 1, "type": "niveau"}]'::jsonb)), 2, 'une pièce et un ouvrage ajoutés');
select results_eq(
  $$ select position::integer, name, area_cm2, perimeter_mm, revision ->> 'areaCm2', revision is not null
     from public.tender_rooms where tender_id = pg_temp.dossier() order by position $$,
  $$ values (1, 'Séjour'::text, 324000, 23000, '351000'::text, true), (2, 'Cuisine', 140000, 15000, null, false),
     (3, 'Bureau', 90000, null, null, true), (4, 'Chambre', 120000, null, null, false) $$,
  'pièces gardées, manque rempli, changements en attente');
select results_eq(
  $$ select plan_files_read::integer, plan_counts ->> 'portes', plan_scale, jsonb_array_length(plan_pages)
     from public.tenders where id = pg_temp.dossier() $$,
  $$ values (2, '10'::text, '1/50'::text, 2) $$, 'éléments comptés et pages complétés, échelle gardée');

-- 5. Enregistrer le relevé ne perd pas ce qui attend ; corriger une surface à la main tranche.
select public.artisan_save_plan_rooms(pg_temp.dossier(),
  (select jsonb_agg(jsonb_build_object('id', r.id, 'level', r.level, 'name', case r.name when 'Séjour' then 'Salon' else r.name end,
    'areaCm2', r.area_cm2, 'perimeterMm', r.perimeter_mm, 'heightMm', r.height_mm, 'wet', r.wet, 'habitable', r.habitable)
    order by r.position) from public.tender_rooms r where r.tender_id = pg_temp.dossier()), '{"portes": 10}');
select is((pg_temp.piece('Salon')).revision ->> 'areaCm2', '351000', 'surface en attente gardée après un enregistrement');
select public.artisan_save_plan_works(pg_temp.dossier(),
  (select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'kind', w.kind, 'quantityMilli', w.quantity_milli,
    'trade', w.trade_code) order by w.position) from public.tender_works w where w.tender_id = pg_temp.dossier()));
select is((select w.revision ->> 'quantityMilli' from public.tender_works w
  where w.tender_id = pg_temp.dossier() and w.name = 'Terrain à décaper'), '920000', 'quantité en attente gardée');
select public.artisan_save_plan_works(pg_temp.dossier(),
  (select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'kind', w.kind,
    'quantityMilli', case w.name when 'Terrain à décaper' then 900000 else w.quantity_milli end,
    'trade', w.trade_code) order by w.position) from public.tender_works w where w.tender_id = pg_temp.dossier()));
select is((select w.revision from public.tender_works w
  where w.tender_id = pg_temp.dossier() and w.name = 'Terrain à décaper'), null, 'corrigée à la main : tranchée');

-- 6. Décisions : prendre la nouvelle surface, garder l'ancienne, retirer une pièce disparue.
select public.artisan_check_plan_point(pg_temp.dossier(), 'piece:salon', (pg_temp.piece('Salon')).id, 351000);
select results_eq(
  $$ select r.area_cm2, r.perimeter_mm, r.file_index::integer, r.source, r.revision is null
     from public.tender_rooms r where r.tender_id = pg_temp.dossier() and r.name = 'Salon' $$,
  $$ values (351000, 24000, 2, 'saisi'::text, true) $$, 'nouvelle surface prise, avec son périmètre et sa page');
select throws_ok($$ select public.artisan_remove_plan_room(pg_temp.dossier(), gen_random_uuid()) $$,
  '22023', null, 'pièce inconnue : refusée');
select lives_ok($$ select public.artisan_remove_plan_room(pg_temp.dossier(), (pg_temp.piece('Bureau')).id) $$,
  'pièce disparue retirée');
select is((select count(*)::integer from public.tender_rooms where tender_id = pg_temp.dossier()), 3, 'trois pièces');

-- 7. Passage de plus : tout est enregistré d'un coup, le lot écarté revient, l'écarté reste dit.
select is(public.artisan_add_plan_details(pg_temp.dossier(), jsonb_build_object(
  'pagesRead', 0,
  'workRevisions', (select jsonb_build_array(jsonb_build_object('id', w.id, 'quantityMilli', 45000, 'file', 2, 'page', 1))
    from public.tender_works w where w.tender_id = pg_temp.dossier() and w.name = 'Clôture'),
  'traces', '[{"file": 2, "page": 1, "width": 2000, "height": 1400, "umPerPx": 9000, "rooms": []}]'::jsonb,
  'symbols', '[]'::jsonb, 'legend', '[]'::jsonb,
  'labels', '[{"file": 2, "page": 1, "label": "Plan du R+1", "role": "projet", "counts": {"portes": 4, "wc": 0, "autre": 3}}]'::jsonb,
  'counts', '{"portes": 12}'::jsonb,
  'works', '[{"name": "Évacuation", "kind": "lineaire", "quantityMilli": null, "source": "plan", "trade": "plombier", "file": 2, "page": 1, "room": "Chambre"}]'::jsonb,
  'finishes', '[{"position": 4, "floor": "parquet", "floorNote": "Parquet chêne"}]'::jsonb)), 1, 'un ouvrage écrit ajouté');
select results_eq(
  $$ select plan_trades, plan_lots_idle, plan_counts ->> 'portes', plan_page_labels -> 0 -> 'counts'
     from public.tenders where id = pg_temp.dossier() $$,
  $$ values (array['peintre', 'plombier'], '{}'::text[], '12'::text, '{"wc": 0, "portes": 4}'::jsonb) $$,
  'le lot demandé par un plan revient ; appareils comptés par page');
select is((pg_temp.piece('Chambre')).floor, 'parquet', 'revêtement écrit repris');
select is((select w.revision ->> 'quantityMilli' from public.tender_works w
  where w.tender_id = pg_temp.dossier() and w.name = 'Clôture'), '45000', 'autre quantité écrite, en attente');
select throws_ok($$ select public.artisan_add_plan_details(pg_temp.dossier(), '{"pagesRead": 0}') $$, '40001', null,
  'pages lues entre-temps : refusé');
select public.artisan_add_plan_details(pg_temp.dossier(), '{"pagesRead": 1, "idle": ["peintre"], "lots": ["electricien", "inconnu"]}');
select results_eq(
  $$ select plan_trades, plan_lots_idle from public.tenders where id = pg_temp.dossier() $$,
  $$ values (array['plombier', 'electricien'], array['peintre']) $$, 'lot écarté, lot montré par les symboles');
select throws_ok($$ select public.artisan_add_plan_details(pg_temp.dossier(), jsonb_build_object('pagesRead', 1, 'traces',
  (select jsonb_agg('{"file": 1, "page": 1, "width": 2000, "height": 1400, "umPerPx": 9000, "rooms": []}'::jsonb)
   from generate_series(1, 13)))) $$, '22023', null, 'plus de douze tracés : refusé');

-- 8. Une autre entreprise, ou personne : refusé.
create temp table ids as select pg_temp.dossier() as id;
grant select on ids to authenticated, anon;
select pg_temp.connecter('e2740000-0000-4000-8000-000000000002');
select throws_ok($$ select public.artisan_add_plan_files((select id from ids),
  '[{"path": "e2741000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000009.pdf"}]') $$,
  '22023', null, 'ajout au dossier d''un autre : refusé');
select throws_ok($$ select public.artisan_add_plan_reading((select id from ids), '{}') $$, '22023', null,
  'lecture du dossier d''un autre : refusée');
select throws_ok($$ select public.artisan_add_plan_details((select id from ids), '{}') $$, '22023', null,
  'détails du dossier d''un autre : refusés');
select throws_ok($$ select public.artisan_drop_unread_plans((select id from ids)) $$, '22023', null,
  'retrait des plans d''un autre : refusé');
set local role anon;
select throws_ok($$ select public.artisan_add_plan_files((select id from ids), '[]') $$, '42501', null,
  'sans connexion : refusé');

select * from finish();
rollback;
