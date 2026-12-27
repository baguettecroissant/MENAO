-- Le bâtiment (F-434, ADR 0601) : le contour validé et ses postes entrent au relevé ; un second
-- enregistrement remplace les postes calculés, jamais une valeur corrigée à la main ni un ouvrage
-- écrit sur le plan. Données fictives (e288…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2880000-0000-4000-8000-000000000001', 'batiment288.entreprise@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2880000-0000-4000-8000-000000000002', 'batiment288.voisin@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2880000-0000-4000-8000-000000000003', 'batiment288.chef@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2881000-0000-4000-8000-000000000001', 'e2880000-0000-4000-8000-000000000001', 'valide', 'BATIMENT 288', 'communes', true),
  ('e2881000-0000-4000-8000-000000000002', 'e2880000-0000-4000-8000-000000000002', 'valide', 'VOISIN 288', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2881000-0000-4000-8000-000000000001', 'entreprise', 'cus_e288a', 'sub_e288a', 'active'),
  ('e2881000-0000-4000-8000-000000000002', 'entreprise', 'cus_e288b', 'sub_e288b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2881000-0000-4000-8000-000000000001', 'e2880000-0000-4000-8000-000000000003', 'chef', 'e2880000-0000-4000-8000-000000000001');

create function pg_temp.dossier() returns uuid language sql security definer as $$
  select id from public.tenders where artisan_id = 'e2881000-0000-4000-8000-000000000001'
$$;
create function pg_temp.connexion(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated',
    'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true)
$$;
create function pg_temp.releve() returns text language sql as $$
  select string_agg(concat_ws('|', w.name, w.quantity_milli, w.source, w.building), ' ; ' order by w.name)
  from public.tender_works w where w.tender_id = pg_temp.dossier()
$$;
create function pg_temp.poste(p_key text, p_name text, p_milli bigint, p_trade text default 'macon') returns jsonb
language sql as $$
  select jsonb_build_object('building', p_key, 'name', p_name, 'kind', 'surface', 'quantityMilli', p_milli,
    'source', 'calcul', 'detail', 'Emprise du bâtiment', 'trade', p_trade, 'file', 1, 'page', 1)
$$;
create function pg_temp.batir(variadic p_works jsonb[] default '{}') returns integer language sql as $$
  select public.artisan_save_plan_building(pg_temp.dossier(), '{"areaCm2": 800000, "perimeterMm": 36000}',
    to_jsonb(p_works))
$$;

set local role authenticated;
select pg_temp.connexion('e2880000-0000-4000-8000-000000000001');
select public.artisan_create_plan_tender('Maison 288', jsonb_build_array(jsonb_build_object(
  'path', 'e2881000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000001.pdf', 'name', 'RDC.pdf')),
  array['macon', 'plaquiste']);
select public.artisan_import_plan_reading(pg_temp.dossier(), '[]', '{}', null,
  '[{"name": "Mur de soutènement", "kind": "lineaire", "quantityMilli": 9000, "source": "plan", "trade": "macon", "file": 1, "page": 1},
    {"name": "Escalier béton", "kind": "nombre", "quantityMilli": 1000, "source": "plan", "trade": "macon", "file": 1, "page": 1}]',
  '[]', '[]');

-- 1. Le bâtiment et ses postes
select is(pg_temp.batir(pg_temp.poste('dallage', 'Dallage', 80000), pg_temp.poste('doublage', 'Doublage', 150000, 'plaquiste')), 2,
  'deux postes ajoutés');
select is(pg_temp.releve(),
  'Dallage|80000|calcul|dallage ; Doublage|150000|calcul|doublage ; Escalier béton|1000|plan ; Mur de soutènement|9000|plan',
  'les ouvrages écrits restent');
select is((select detail from public.tender_works where tender_id = pg_temp.dossier() and building = 'dallage'),
  'Emprise du bâtiment', 'le calcul est gardé');
select is((select plan_building ->> 'areaCm2' from public.tenders where id = pg_temp.dossier()), '800000',
  'le contour est gardé');

-- 2. Un second enregistrement remplace les postes calculés, sans doublon
select pg_temp.batir(pg_temp.poste('dallage', 'Dallage', 90000));
select is(pg_temp.releve(), 'Dallage|90000|calcul|dallage ; Escalier béton|1000|plan ; Mur de soutènement|9000|plan',
  'dallage remplacé, doublage décoché retiré');
select ok((select max(position) <= 4 from public.tender_works where tender_id = pg_temp.dossier()),
  'les places libérées resservent');

-- 3. Valeur corrigée à la main dans le relevé : elle garde sa provenance, et reste
select public.artisan_save_plan_works(pg_temp.dossier(), (
  select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'kind', w.kind, 'trade', w.trade_code,
    'quantityMilli', case when w.building = 'dallage' then 85000 else w.quantity_milli end) order by w.position)
  from public.tender_works w where w.tender_id = pg_temp.dossier()));
select matches(pg_temp.releve(), 'Dallage\|85000\|saisi\|dallage', 'corrigé à la main, toujours du bâtiment');
select pg_temp.batir(pg_temp.poste('murs', 'Murs', 183600));
select matches(pg_temp.releve(), 'Dallage\|85000\|saisi\|dallage', 'la valeur de l''artisan n''est pas effacée');
select pg_temp.batir(pg_temp.poste('dallage', 'Dallage', 91000));
select is(pg_temp.releve(), 'Dallage|91000|calcul|dallage ; Escalier béton|1000|plan ; Mur de soutènement|9000|plan',
  'redemandé, il est recalculé');
select is(pg_temp.batir(), 0, 'le contour seul s''enregistre, sans poste');
select is(pg_temp.releve(), 'Escalier béton|1000|plan ; Mur de soutènement|9000|plan', 'aucun poste du bâtiment');

-- 4. Refus
select throws_ok($$ select pg_temp.batir(pg_temp.poste('dallage', 'A', 1000), pg_temp.poste('dallage', 'B', 1000)) $$,
  '22023', null, 'un poste une seule fois');
select throws_ok($$ select pg_temp.batir(pg_temp.poste('charpente', 'Charpente', 1000, 'couvreur')) $$,
  '22023', null, 'un lot qui n''est pas dans l''appel d''offres');
select throws_ok($$ select pg_temp.batir(pg_temp.poste('piscine', 'Piscine', 1000)) $$,
  '23514', null, 'un poste inconnu');
select throws_ok($$ select pg_temp.batir(pg_temp.poste('dallage', 'Dallage', null)) $$,
  '22023', null, 'un poste sans quantité');
select throws_ok($$ select public.artisan_save_plan_building(pg_temp.dossier(), '[]', '[]') $$,
  '22023', null, 'un bâtiment mal formé');

-- 5. Droits : l'entreprise seule, et ni l'équipe ni un voisin
select pg_temp.connexion('e2880000-0000-4000-8000-000000000002');
select throws_ok($$ select pg_temp.batir() $$, null, null, 'un voisin ne touche pas au dossier');
select is((select count(*)::integer from public.tenders where id = pg_temp.dossier()), 0, 'ni ne le lit');
select pg_temp.connexion('e2880000-0000-4000-8000-000000000003');
select throws_ok($$ select pg_temp.batir() $$, null, null, 'un chef d''équipe non plus');
reset role;
set local role anon;
select throws_ok($$ select public.artisan_save_plan_building('e2881000-0000-4000-8000-000000000001', '{}', '[]') $$,
  '42501', null, 'ni un visiteur');
reset role;

select * from finish();
rollback;
