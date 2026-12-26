-- Le relevé suit les pièces (F-398, ADR 0567) : une pièce renommée garde ses ouvrages, ses symboles et
-- son contour ; une surface corrigée se reporte sur les ouvrages qui en viennent, jamais sur une
-- valeur écrite ou saisie. Données fictives (e276…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2760000-0000-4000-8000-000000000001', 'pieces276.entreprise@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2761000-0000-4000-8000-000000000001', 'e2760000-0000-4000-8000-000000000001', 'valide', 'PIECES 276', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2761000-0000-4000-8000-000000000001', 'entreprise', 'cus_e276a', 'sub_e276a', 'active');

create function pg_temp.dossier() returns uuid language sql as $$
  select id from public.tenders where artisan_id = 'e2761000-0000-4000-8000-000000000001'
$$;
create function pg_temp.ouvrage(nom text) returns text language sql as $$
  select concat_ws('|', w.room, w.quantity_milli, w.source, w.detail) from public.tender_works w
  where w.tender_id = pg_temp.dossier() and w.name = nom
$$;
-- Pièces d'aujourd'hui, telles que l'écran les renvoie, avec un nom et une surface changés.
create function pg_temp.pieces(avant text, apres text, surface integer) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('id', r.id, 'level', r.level,
    'name', case when r.name = avant then apres else r.name end,
    'areaCm2', case when r.name = avant then surface else r.area_cm2 end,
    'perimeterMm', r.perimeter_mm, 'heightMm', r.height_mm, 'wet', r.wet, 'habitable', r.habitable)
    order by r.position)
  from public.tender_rooms r where r.tender_id = pg_temp.dossier()
$$;

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'e2760000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);

select public.artisan_create_plan_tender('Villa 276', jsonb_build_array(jsonb_build_object(
  'path', 'e2761000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000001.pdf', 'name', 'RDC.pdf')),
  array['menuisier', 'electricien']);
select public.artisan_import_plan_reading(pg_temp.dossier(),
  '[{"level": "RDC", "name": "Chambre 3", "areaCm2": 111000, "source": "plan", "file": 1, "page": 1},
    {"level": "RDC", "name": "WC", "areaCm2": 15000, "source": "plan", "file": 1, "page": 1},
    {"level": "R+1", "name": "WC", "areaCm2": 19000, "source": "plan", "file": 1, "page": 1}]',
  '{}', null, '[]', '[]', '[]');
select public.artisan_import_plan_notes(pg_temp.dossier(),
  '[{"name": "Sol stratifié", "kind": "surface", "quantityMilli": 11100, "source": "calcul", "detail": "Surface de la pièce : Chambre 3", "room": "Chambre 3", "trade": "menuisier", "file": 1, "page": 1},
    {"name": "Placard", "kind": "surface", "quantityMilli": 11100, "source": "plan", "room": "Chambre 3", "trade": "menuisier", "file": 1, "page": 1},
    {"name": "Sol PVC", "kind": "surface", "quantityMilli": 1500, "source": "calcul", "detail": "Surface de la pièce : WC", "room": "WC", "trade": "menuisier", "file": 1, "page": 1}]',
  '{}');
select is(pg_temp.ouvrage('Sol stratifié'), 'Chambre 3|11100|calcul|Surface de la pièce : Chambre 3', 'départ');

reset role;
update public.tenders set
  plan_symbols = '[{"type": "prise", "x": 1, "y": 2, "file": 1, "page": 1, "room": "Chambre 3", "doubt": false},
    {"type": "prise", "x": 3, "y": 4, "file": 1, "page": 1, "room": null, "doubt": false}]',
  plan_traces = '[{"file": 1, "page": 1, "rooms": [{"name": "Chambre 3", "contour": "0,0 1,0 1,1"},
    {"name": "WC", "contour": "2,0 3,0 3,1"}]}]',
  plan_marks = '[{"kind": "surface", "name": "Chambre 3", "file": 1, "page": 1, "points": "0,0 9,0 9,9"},
    {"kind": "longueur", "name": "Chambre 3", "file": 1, "page": 1, "points": "0,0 9,0"}]'
where id = pg_temp.dossier();
set local role authenticated;

-- 1. Renommée et corrigée dans « Mes pièces ».
select lives_ok($$ select public.artisan_save_plan_rooms(pg_temp.dossier(),
  pg_temp.pieces('Chambre 3', 'Bureau', 120500), '{}') $$, 'pièces enregistrées');
select is(pg_temp.ouvrage('Sol stratifié'), 'Bureau|12050|calcul|Surface de la pièce : Bureau',
  'l''ouvrage suit le nom et la surface');
select is(pg_temp.ouvrage('Placard'), 'Bureau|11100|plan', 'une quantité écrite sur le plan reste');
select is((select plan_symbols -> 0 ->> 'room' from public.tenders where id = pg_temp.dossier()), 'Bureau',
  'le symbole suit');
select is((select plan_symbols -> 1 ->> 'room' from public.tenders where id = pg_temp.dossier()), null,
  'un symbole sans pièce reste sans pièce');
select is((select plan_traces #>> '{0,rooms,0,name}' from public.tenders where id = pg_temp.dossier()), 'Bureau',
  'le contour suit');
select is((select plan_traces #>> '{0,rooms,0,contour}' from public.tenders where id = pg_temp.dossier()),
  '0,0 1,0 1,1', 'le contour garde son tracé');

select is((select plan_marks from public.tenders where id = pg_temp.dossier()),
  '[{"kind": "surface", "name": "Bureau", "file": 1, "page": 1, "points": "0,0 9,0 9,9"},
    {"kind": "longueur", "name": "Chambre 3", "file": 1, "page": 1, "points": "0,0 9,0"}]'::jsonb,
  'la surface tracée à la main suit, une longueur du même nom reste');

-- 2. Deux pièces du même nom : on ne devine pas laquelle.
select public.artisan_save_plan_rooms(pg_temp.dossier(), (
  select jsonb_agg(case when x ->> 'level' = 'R+1' then x || '{"name": "WC étage"}' else x end order by n)
  from jsonb_array_elements(pg_temp.pieces('', '', null)) with ordinality e(x, n)), '{}');
select is(pg_temp.ouvrage('Sol PVC'), 'WC|1500|calcul|Surface de la pièce : WC', 'deux WC : rien ne bouge');

-- 3. Surface changée ailleurs que dans « Mes pièces ».
reset role;
update public.tender_rooms set area_cm2 = 130000 where tender_id = pg_temp.dossier() and name = 'Bureau';
select is(pg_temp.ouvrage('Sol stratifié'), 'Bureau|13000|calcul|Surface de la pièce : Bureau',
  'point vérifié ou chat : la quantité suit');
update public.tender_works set quantity_milli = 14000, source = 'saisi', detail = null
where tender_id = pg_temp.dossier() and name = 'Sol stratifié';
update public.tender_rooms set area_cm2 = 140000 where tender_id = pg_temp.dossier() and name = 'Bureau';
update public.tender_rooms set area_cm2 = 150000 where tender_id = pg_temp.dossier() and name = 'Bureau';
select is(pg_temp.ouvrage('Sol stratifié'), 'Bureau|14000|saisi', 'une quantité saisie reste');
update public.tender_rooms set area_cm2 = null where tender_id = pg_temp.dossier() and name = 'WC';
select is(pg_temp.ouvrage('Sol PVC'), 'WC|1500|calcul|Surface de la pièce : WC', 'surface effacée : la quantité reste');

-- 4. Fonctions internes, hors de portée d'un compte.
select is(has_function_privilege('authenticated', 'app.follow_plan_rooms(uuid, jsonb)', 'execute'), false,
  'report réservé à la base');

select * from finish();
rollback;
