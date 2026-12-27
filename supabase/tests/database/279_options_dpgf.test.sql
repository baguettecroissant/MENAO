-- Options et variantes d'un DPGF (F-414, ADR 0583) : le choix de l'artisan se garde, se retire, suit son
-- poste au recalcul et dans la nouvelle version du DPGF ; pour l'entreprise seule. Données fictives (e279…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2790000-0000-4000-8000-000000000001', 'option279.entreprise@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2790000-0000-4000-8000-000000000002', 'option279.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2790000-0000-4000-8000-000000000003', 'option279.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2791000-0000-4000-8000-000000000001', 'e2790000-0000-4000-8000-000000000001', 'valide', 'OPTION 279', 'communes', true),
  ('e2791000-0000-4000-8000-000000000002', 'e2790000-0000-4000-8000-000000000002', 'valide', 'AUTRE 279', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2791000-0000-4000-8000-000000000001', 'entreprise', 'cus_e279a', 'sub_e279a', 'active'),
  ('e2791000-0000-4000-8000-000000000002', 'entreprise', 'cus_e279b', 'sub_e279b', 'active');
insert into public.tenders (id, artisan_id, name, source_kind, source_path, source_name, vat_rate_bp) values
  ('e2792000-0000-4000-8000-000000000001', 'e2791000-0000-4000-8000-000000000001', 'DPGF 279', 'xlsx',
    'e2791000-0000-4000-8000-000000000001/e2794000-0000-4000-8000-000000000001.xlsx', 'dpgf.xlsx', 2000),
  ('e2792000-0000-4000-8000-000000000002', 'e2791000-0000-4000-8000-000000000001', 'Plans 279', 'plan', null, null, 2000);
insert into public.tender_lines (id, tender_id, position, kind, lot, code, designation, unit, unit_label,
  architect_quantity_milli, quantity_milli, unit_price_ht_cents, price_source) values
  ('e2793000-0000-4000-8000-000000000001', 'e2792000-0000-4000-8000-000000000001', 1, 'titre', 'LOT 05', null, 'LOT 05', null, null, null, null, null, null),
  ('e2793000-0000-4000-8000-000000000002', 'e2792000-0000-4000-8000-000000000001', 2, 'poste', 'LOT 05', '5.1', 'Carrelage', 'm2', 'm²', 62000, 62000, 5400, 'manuel'),
  ('e2793000-0000-4000-8000-000000000003', 'e2792000-0000-4000-8000-000000000001', 3, 'poste', 'LOT 05', '5.2', 'Faïence', 'm2', 'm²', 28000, 28000, 7200, 'manuel'),
  ('e2793000-0000-4000-8000-000000000004', 'e2792000-0000-4000-8000-000000000001', 4, 'poste', 'LOT 05', '5.3', 'Terrasse', 'm2', 'm²', 15000, 15000, 8200, 'manuel'),
  ('e2793000-0000-4000-8000-000000000005', 'e2792000-0000-4000-8000-000000000002', 1, 'poste', 'Carreleur', '1.1', 'Sol', 'm2', 'm²', null, 40000, 5400, 'manuel');

create function pg_temp.connecter(uid uuid, p_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;
create function pg_temp.choisir(p_options text[], p_base text[] default '{}', p_tender text default '000000000001')
returns void language sql as $$
  select public.artisan_set_tender_options(('e2792000-0000-4000-8000-' || p_tender)::uuid,
    (select array_agg(('e2793000-0000-4000-8000-' || x)::uuid) from unnest(p_options) x),
    (select array_agg(('e2793000-0000-4000-8000-' || x)::uuid) from unnest(p_base) x))
$$;
create function pg_temp.choix() returns boolean[] language sql as $$
  select array_agg(option order by position) from public.tender_lines
  where tender_id = 'e2792000-0000-4000-8000-000000000001'
$$;

set local role authenticated;
select pg_temp.connecter('e2790000-0000-4000-8000-000000000001');

-- 1. Choisir, puis revenir aux titres du DPGF.
select is(pg_temp.choix(), array[null, null, null, null]::boolean[], 'sans choix : les titres du DPGF décident');
select lives_ok($$ select pg_temp.choisir('{000000000004}', '{000000000003}') $$, 'choix gardé');
select is(pg_temp.choix(), array[null, null, false, true]::boolean[], 'une option, un poste ramené dans l''offre');
select lives_ok($$ select pg_temp.choisir('{000000000001,000000000005,000000000004}') $$, 'titre et poste d''un autre dossier : ignorés');
select is(pg_temp.choix(), array[null, null, null, true]::boolean[], 'le nouveau choix remplace le précédent');
select is((select option from public.tender_lines where id = 'e2793000-0000-4000-8000-000000000005'), null::boolean, 'l''autre dossier n''a pas bougé');

-- 2. Le PDF et l'Excel le lisent ; un prix enregistré n'y touche pas.
select is(public.tender_document('e2792000-0000-4000-8000-000000000001') -> 'lines' -> 3 ->> 'option', 'true', 'document : poste en option');
select public.artisan_save_tender('e2792000-0000-4000-8000-000000000001', 2000,
  '[{"id": "e2793000-0000-4000-8000-000000000004", "quantityMilli": 15000, "unitPriceHtCents": 9000}]');
select is(pg_temp.choix(), array[null, null, null, true]::boolean[], 'prix corrigé : l''option reste');

-- 3. Nouvelle version du DPGF : l'option suit son poste ; un poste nouveau n'en a pas.
select lives_ok($$ select public.artisan_replace_tender_dpgf('e2792000-0000-4000-8000-000000000001',
  'e2791000-0000-4000-8000-000000000001/e2794000-0000-4000-8000-000000000002.xlsx', 'dpgf-v2.xlsx', '{}',
  '[{"previousId": null, "kind": "titre", "designation": "LOT 05", "lot": "LOT 05"},
    {"previousId": null, "kind": "poste", "designation": "Plinthes", "unit": "ml", "quantityMilli": 5000},
    {"previousId": "e2793000-0000-4000-8000-000000000004", "kind": "poste", "designation": "Terrasse", "unit": "m2", "quantityMilli": 15000, "unitPriceHtCents": 9000},
    {"previousId": "e2793000-0000-4000-8000-000000000002", "kind": "poste", "designation": "Carrelage", "unit": "m2", "quantityMilli": 62000, "unitPriceHtCents": 5400}]',
  null) $$, 'nouvelle version');
select is(pg_temp.choix(), array[null, null, true, null]::boolean[], 'nouvelle version : l''option suit son poste');

-- 4. Recalcul depuis les plans : de même.
select is(public.artisan_import_plan_lines('e2792000-0000-4000-8000-000000000002',
  '[{"kind": "titre", "designation": "LOT 01", "option": true},
    {"kind": "poste", "designation": "Sol", "unit": "m2", "quantityMilli": 40000, "source": "calcul", "option": true},
    {"kind": "poste", "designation": "Plinthes", "unit": "ml", "quantityMilli": 9000, "source": "calcul"}]'), 3, 'DPGF recalculé');
select is((select array_agg(option order by position) from public.tender_lines
  where tender_id = 'e2792000-0000-4000-8000-000000000002'), array[null, true, null]::boolean[], 'recalcul : l''option suit son poste');

-- 5. Pour l'entreprise seule.
select pg_temp.connecter('e2790000-0000-4000-8000-000000000002');
select throws_ok($$ select pg_temp.choisir('{000000000002}') $$, '22023', null, 'autre entreprise : refusé');
select pg_temp.connecter('e2790000-0000-4000-8000-000000000003', 'particulier');
select throws_ok($$ select pg_temp.choisir('{000000000002}') $$, null, null, 'particulier : refusé');
reset role;
set local role anon;
select throws_ok($$ select pg_temp.choisir('{000000000002}') $$, '42501', null, 'visiteur : refusé');
reset role;
select is(pg_temp.choix(), array[null, null, true, null]::boolean[], 'rien n''a bougé');

select * from finish();
rollback;
