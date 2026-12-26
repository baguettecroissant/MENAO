-- Mesurer un poste sur les plans (F-404, ADR 0573) : quantité, calcul et tracés gardés ensemble, perdus
-- dès que la quantité est corrigée autrement, repris au recalcul et dans la nouvelle version du DPGF ;
-- pour l'entreprise seule. Données fictives (e278…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2780000-0000-4000-8000-000000000001', 'poste278.entreprise@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2780000-0000-4000-8000-000000000002', 'poste278.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2780000-0000-4000-8000-000000000003', 'poste278.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2781000-0000-4000-8000-000000000001', 'e2780000-0000-4000-8000-000000000001', 'valide', 'POSTE 278', 'communes', true),
  ('e2781000-0000-4000-8000-000000000002', 'e2780000-0000-4000-8000-000000000002', 'valide', 'AUTRE 278', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2781000-0000-4000-8000-000000000001', 'entreprise', 'cus_e278a', 'sub_e278a', 'active'),
  ('e2781000-0000-4000-8000-000000000002', 'entreprise', 'cus_e278b', 'sub_e278b', 'active');
insert into public.tenders (id, artisan_id, name, source_kind, source_path, source_name, vat_rate_bp) values
  ('e2782000-0000-4000-8000-000000000001', 'e2781000-0000-4000-8000-000000000001', 'DPGF 278', 'xlsx',
    'e2781000-0000-4000-8000-000000000001/e2784000-0000-4000-8000-000000000001.xlsx', 'dpgf.xlsx', 2000),
  ('e2782000-0000-4000-8000-000000000002', 'e2781000-0000-4000-8000-000000000001', 'Plans 278', 'plan', null, null, 2000);
insert into public.tender_lines (id, tender_id, position, kind, lot, code, designation, unit, unit_label,
  architect_quantity_milli, quantity_milli, unit_price_ht_cents, price_source, quantity_source, quantity_detail) values
  ('e2783000-0000-4000-8000-000000000001', 'e2782000-0000-4000-8000-000000000001', 1, 'titre', 'LOT 05', null, 'LOT 05', null, null, null, null, null, null, null, null),
  ('e2783000-0000-4000-8000-000000000002', 'e2782000-0000-4000-8000-000000000001', 2, 'poste', 'LOT 05', '5.1', 'Carrelage', 'm2', 'm²', 62000, 62000, 5400, 'manuel', null, null),
  ('e2783000-0000-4000-8000-000000000003', 'e2782000-0000-4000-8000-000000000001', 3, 'poste', 'LOT 05', '5.2', 'Faïence', 'm2', 'm²', 28000, 28000, 7200, 'manuel', null, null),
  ('e2783000-0000-4000-8000-000000000004', 'e2782000-0000-4000-8000-000000000002', 1, 'poste', 'Carreleur', '1.1', 'Sol', 'm2', 'm²', null, 40000, 5400, 'manuel', 'calcul', 'Séjour 40,00 m²');

create function pg_temp.connecter(uid uuid, p_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;
create function pg_temp.tracee() returns jsonb language sql as $$
  select '{"way": "surface", "heightMm": null, "marks": [{"kind": "surface", "name": "Séjour", "file": 1, "page": 1,
    "points": "0,0 100,0 100,100", "amount": 284000, "minus": false}]}'::jsonb
$$;
create function pg_temp.mesurer(n text, q bigint, m jsonb default pg_temp.tracee()) returns uuid language sql as $$
  select public.artisan_measure_tender_line(('e2783000-0000-4000-8000-' || n)::uuid, q, 'Séjour 28,40 m²', m)
$$;
create function pg_temp.poste(n text) returns table (q bigint, s text, d text, m boolean) language sql as $$
  select quantity_milli, quantity_source, quantity_detail, quantity_marks is not null
  from public.tender_lines where id = ('e2783000-0000-4000-8000-' || n)::uuid
$$;

set local role authenticated;
select pg_temp.connecter('e2780000-0000-4000-8000-000000000001');

-- 1. Mesurer, puis refuser ce qui n'est pas une mesure.
select is(pg_temp.mesurer('000000000002', 28400), 'e2782000-0000-4000-8000-000000000001'::uuid, 'poste mesuré');
select results_eq($$ select * from pg_temp.poste('000000000002') $$,
  $$ values (28400::bigint, 'trace'::text, 'Séjour 28,40 m²'::text, true) $$, 'quantité, origine, calcul et tracés gardés');
select throws_ok($$ select pg_temp.mesurer('000000000001', 28400) $$, '22023', null, 'un titre ne se mesure pas');
select throws_ok($$ select pg_temp.mesurer('000000000002', 0) $$, '22023', null, 'quantité nulle : refusée');
select throws_ok($$ select pg_temp.mesurer('000000000002', 28400, '{"way": "surface"}') $$, '22023', null, 'sans tracé : refusée');
select throws_ok($$ select pg_temp.mesurer('000000000002', 28400, '[]') $$, '22023', null, 'liste au lieu d''une mesure : refusée');
select throws_ok($$ select pg_temp.mesurer('000000000002', 28400, '{"marks": []}') $$, '22023', null, 'aucun tracé : refusée');

-- 2. Un prix changé ne touche pas la mesure ; une quantité corrigée l'efface.
select public.artisan_save_tender('e2782000-0000-4000-8000-000000000001', 2000,
  '[{"id": "e2783000-0000-4000-8000-000000000002", "quantityMilli": 28400, "unitPriceHtCents": 6000}]');
select results_eq($$ select * from pg_temp.poste('000000000002') $$,
  $$ values (28400::bigint, 'trace'::text, 'Séjour 28,40 m²'::text, true) $$, 'prix corrigé : la mesure reste');
select public.artisan_save_tender('e2782000-0000-4000-8000-000000000001', 2000,
  '[{"id": "e2783000-0000-4000-8000-000000000002", "quantityMilli": 30000, "unitPriceHtCents": 6000}]');
select results_eq($$ select * from pg_temp.poste('000000000002') $$,
  $$ values (30000::bigint, 'saisi'::text, null::text, false) $$, 'quantité corrigée : la mesure s''efface');

-- 3. Mesure refaite, puis retirée : la quantité de l'architecte revient.
select pg_temp.mesurer('000000000002', 28400);
select pg_temp.mesurer('000000000002', 40500);
select results_eq($$ select * from pg_temp.poste('000000000002') $$,
  $$ values (40500::bigint, 'trace'::text, 'Séjour 28,40 m²'::text, true) $$, 'mesure refaite : la nouvelle reste');
select public.artisan_measure_tender_line('e2783000-0000-4000-8000-000000000002');
select results_eq($$ select * from pg_temp.poste('000000000002') $$,
  $$ values (30000::bigint, 'saisi'::text, null::text, false) $$, 'mesure retirée : la quantité d''avant la première mesure');
select public.artisan_measure_tender_line('e2783000-0000-4000-8000-000000000004');
select results_eq($$ select * from pg_temp.poste('000000000004') $$,
  $$ values (40000::bigint, 'calcul'::text, 'Séjour 40,00 m²'::text, false) $$, 'sans mesure : rien ne bouge');
select pg_temp.mesurer('000000000004', 28400);
select public.artisan_measure_tender_line('e2783000-0000-4000-8000-000000000004');
select results_eq($$ select * from pg_temp.poste('000000000004') $$,
  $$ values (40000::bigint, 'calcul'::text, 'Séjour 40,00 m²'::text, false) $$, 'DPGF des plans : le calcul de MENAO revient');

-- 4. Nouvelle version du DPGF : la mesure suit son poste tant que sa quantité est gardée.
select pg_temp.mesurer('000000000002', 28400);
select pg_temp.mesurer('000000000003', 28400);
select lives_ok($$ select public.artisan_replace_tender_dpgf('e2782000-0000-4000-8000-000000000001',
  'e2781000-0000-4000-8000-000000000001/e2784000-0000-4000-8000-000000000002.xlsx', 'B.xlsx', '{}',
  '[{"previousId": "e2783000-0000-4000-8000-000000000002", "kind": "poste", "lot": "LOT 05", "code": "5.1", "designation": "Carrelage", "unit": "m2", "unitLabel": "m²",
     "architectQuantityMilli": 62000, "quantityMilli": 28400, "unitPriceHtCents": 5400, "priceSource": "manuel", "sheetRow": 4, "added": false, "revision": null},
    {"previousId": "e2783000-0000-4000-8000-000000000003", "kind": "poste", "lot": "LOT 05", "code": "5.2", "designation": "Faïence", "unit": "m2", "unitLabel": "m²",
     "architectQuantityMilli": 35000, "quantityMilli": 35000, "unitPriceHtCents": 7200, "priceSource": "manuel", "sheetRow": 5, "added": false, "revision": null}]', null) $$,
  'nouvelle version du DPGF');
select results_eq($$ select * from pg_temp.poste('000000000002') $$,
  $$ values (28400::bigint, 'trace'::text, 'Séjour 28,40 m²'::text, true) $$, 'quantité gardée : la mesure aussi');
select results_eq($$ select * from pg_temp.poste('000000000003') $$,
  $$ values (35000::bigint, null::text, null::text, false) $$, 'quantité reprise de l''architecte : mesure perdue');

select is((select quantity_marks -> 'before' ->> 'quantityMilli' from public.tender_lines
  where id = 'e2783000-0000-4000-8000-000000000002'), '62000', 'la quantité à reprendre est celle de la nouvelle version');

-- 5. Recalcul du DPGF des plans : les tracés envoyés avec le poste sont gardés.
select pg_temp.mesurer('000000000004', 28400);
select public.artisan_import_plan_lines('e2782000-0000-4000-8000-000000000002', jsonb_build_array(
  jsonb_build_object('kind', 'titre', 'lot', 'Carreleur', 'code', '1', 'designation', 'Carreleur', 'marks', pg_temp.tracee()),
  jsonb_build_object('kind', 'poste', 'lot', 'Carreleur', 'code', '1.1', 'designation', 'Sol', 'unit', 'm2', 'unitLabel', 'm²',
    'quantityMilli', 28400, 'source', 'trace', 'detail', 'Séjour 28,40 m²', 'marks', pg_temp.tracee()),
  jsonb_build_object('kind', 'poste', 'lot', 'Carreleur', 'code', '1.2', 'designation', 'Plinthes', 'unit', 'ml', 'unitLabel', 'ml',
    'quantityMilli', 9000, 'source', 'calcul', 'detail', null, 'marks', null)));
select results_eq($$ select quantity_source, quantity_marks is not null from public.tender_lines
  where tender_id = 'e2782000-0000-4000-8000-000000000002' order by position $$,
  $$ values (null::text, false), ('trace', true), ('calcul', false) $$, 'recalcul : la mesure suit son poste');

-- 6. L'entreprise seule.
select pg_temp.connecter('e2780000-0000-4000-8000-000000000002');
select throws_ok($$ select pg_temp.mesurer('000000000002', 1000) $$, '22023', null, 'autre entreprise : refusée');
select pg_temp.connecter('e2780000-0000-4000-8000-000000000003', 'particulier');
select throws_ok($$ select pg_temp.mesurer('000000000002', 1000) $$, null, null, 'particulier : refusé');
set local role anon;
select throws_ok($$ select public.artisan_measure_tender_line('e2783000-0000-4000-8000-000000000002') $$,
  '42501', null, 'sans compte : refusé');

select * from finish();
rollback;
