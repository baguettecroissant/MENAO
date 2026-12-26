-- Nouvelle version d'un DPGF (F-396, ADR 0565) : lignes remplacées en une fois, prix et identifiants
-- repris, changements gardés jusqu'à « C'est vu », pour l'entreprise seule. Données fictives (e275…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2750000-0000-4000-8000-000000000001', 'dpgf275.entreprise@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2750000-0000-4000-8000-000000000002', 'dpgf275.autre@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2751000-0000-4000-8000-000000000001', 'e2750000-0000-4000-8000-000000000001', 'valide', 'DPGF 275', 'communes', true),
  ('e2751000-0000-4000-8000-000000000002', 'e2750000-0000-4000-8000-000000000002', 'valide', 'AUTRE 275', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2751000-0000-4000-8000-000000000001', 'entreprise', 'cus_e275a', 'sub_e275a', 'active'),
  ('e2751000-0000-4000-8000-000000000002', 'entreprise', 'cus_e275b', 'sub_e275b', 'active');
insert into public.tenders (id, artisan_id, name, source_kind, source_path, source_name, vat_rate_bp, plan_tender_id) values
  ('e2752000-0000-4000-8000-000000000002', 'e2751000-0000-4000-8000-000000000001', 'Plans 275', 'plan', null, null, 2000, null),
  ('e2752000-0000-4000-8000-000000000001', 'e2751000-0000-4000-8000-000000000001', 'DPGF 275', 'pdf',
    'e2751000-0000-4000-8000-000000000001/e2754000-0000-4000-8000-000000000001.pdf', 'dpgf.pdf', 1000,
    'e2752000-0000-4000-8000-000000000002'),
  ('e2752000-0000-4000-8000-000000000003', 'e2751000-0000-4000-8000-000000000002', 'Autre 275', 'xlsx',
    'e2751000-0000-4000-8000-000000000002/e2754000-0000-4000-8000-000000000003.xlsx', 'dpgf.xlsx', 2000, null);
insert into public.tender_lines (id, tender_id, position, kind, lot, code, designation, unit, unit_label,
  architect_quantity_milli, quantity_milli, unit_price_ht_cents, price_source, sheet_row, quantity_source, quantity_detail, added) values
  ('e2753000-0000-4000-8000-000000000001', 'e2752000-0000-4000-8000-000000000001', 1, 'poste', 'LOT 05', '5.1', 'Carrelage', 'm2', 'm²', 62000, 77000, 5400, 'menao', null, null, null, false),
  ('e2753000-0000-4000-8000-000000000002', 'e2752000-0000-4000-8000-000000000001', 2, 'poste', 'LOT 05', '5.2', 'Faïence', 'm2', 'm²', 28000, 28000, 7200, 'manuel', null, null, null, false),
  ('e2753000-0000-4000-8000-000000000003', 'e2752000-0000-4000-8000-000000000001', 3, 'poste', 'LOT 05', null, 'Protection', 'm2', 'm²', null, 60000, 350, 'manuel', null, 'saisi', 'deux passages', true),
  ('e2753000-0000-4000-8000-000000000009', 'e2752000-0000-4000-8000-000000000003', 1, 'poste', null, '1', 'Ailleurs', 'u', 'U', 1000, 1000, 100, 'manuel', 2, null, null, false);

create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;
create function pg_temp.remplacer(p_tender text, p_file text, p_lines jsonb) returns text language sql as $$
  select public.artisan_replace_tender_dpgf(('e2752000-0000-4000-8000-' || p_tender)::uuid,
    'e2751000-0000-4000-8000-000000000001/e2754000-0000-4000-8000-' || p_file, ' DPGF indice B.xlsx ',
    '{"name": "DPGF"}'::jsonb, p_lines,
    '{"totalHtCents": 638400, "removed": [{"code": "5.2", "designation": "Faïence"}]}'::jsonb) $$;

set local role authenticated;
select pg_temp.connecter('e2750000-0000-4000-8000-000000000001');

select is(pg_temp.remplacer('000000000001', '000000000005.xlsx',
  '[{"previousId": null, "kind": "titre", "lot": "LOT 05", "designation": "LOT 05", "sheetRow": 3, "added": false, "revision": null},
    {"previousId": "e2753000-0000-4000-8000-000000000001", "kind": "poste", "lot": "LOT 05", "code": "5.1", "designation": "Carrelage", "unit": "m2", "unitLabel": "m²",
     "architectQuantityMilli": 70000, "quantityMilli": 70000, "unitPriceHtCents": 5400, "priceSource": "menao", "priceReference": "Carrelage collé", "sheetRow": 4, "added": false,
     "revision": {"quantityMilli": 62000, "ownQuantityMilli": 77000}},
    {"previousId": "e2753000-0000-4000-8000-000000000009", "kind": "poste", "lot": "LOT 05", "code": "5.2", "designation": "Chape", "unit": "m2", "unitLabel": "m²",
     "architectQuantityMilli": 12000, "quantityMilli": 12000, "unitPriceHtCents": null, "priceSource": "menao", "sheetRow": 5, "added": false, "revision": {"new": true}},
    {"previousId": "e2753000-0000-4000-8000-000000000003", "kind": "poste", "lot": "LOT 05", "designation": "Protection", "unit": "m2", "unitLabel": "m²",
     "architectQuantityMilli": null, "quantityMilli": 60000, "unitPriceHtCents": 350, "priceSource": "manuel", "added": true, "revision": null}]'::jsonb),
  'e2751000-0000-4000-8000-000000000001/e2754000-0000-4000-8000-000000000001.pdf',
  'nouvelle version : l''ancien fichier est rendu pour être effacé');
select results_eq(
  $$ select position::integer, designation, architect_quantity_milli, quantity_milli, unit_price_ht_cents, price_source, added, revision
     from public.tender_lines where tender_id = 'e2752000-0000-4000-8000-000000000001' order by position $$,
  $$ values (1, 'LOT 05'::text, null::bigint, null::bigint, null::integer, null::text, false, null::jsonb),
     (2, 'Carrelage', 70000, 70000, 5400, 'menao', false, '{"quantityMilli": 62000, "ownQuantityMilli": 77000}'::jsonb),
     (3, 'Chape', 12000, 12000, null, null, false, '{"new": true}'::jsonb),
     (4, 'Protection', null, 60000, 350, 'manuel', true, null) $$,
  'lignes, prix repris et changements');
select results_eq(
  $$ select id, quantity_source, quantity_detail from public.tender_lines
     where tender_id = 'e2752000-0000-4000-8000-000000000001' and position in (2, 4) order by position $$,
  $$ values ('e2753000-0000-4000-8000-000000000001'::uuid, null::text, null::text),
     ('e2753000-0000-4000-8000-000000000003', 'saisi', 'deux passages') $$,
  'une ligne reprise garde son identifiant et son détail');
select is((select count(*)::integer from public.tender_lines
  where tender_id = 'e2752000-0000-4000-8000-000000000001' and id = 'e2753000-0000-4000-8000-000000000009'),
  0, 'l''identifiant d''un autre appel d''offres n''est pas repris');
select results_eq(
  $$ select source_kind, source_name, sheet ->> 'name', vat_rate_bp::integer, plan_tender_id, dpgf_version ->> 'totalHtCents',
       dpgf_version -> 'removed' -> 0 ->> 'designation', dpgf_version ? 'at'
     from public.tenders where id = 'e2752000-0000-4000-8000-000000000001' $$,
  $$ values ('xlsx'::text, 'DPGF indice B.xlsx'::text, 'DPGF'::text, 1000, 'e2752000-0000-4000-8000-000000000002'::uuid,
       '638400'::text, 'Faïence'::text, true) $$,
  'fichier remplacé ; TVA et plans reliés gardés');

select throws_ok($$ select pg_temp.remplacer('000000000001', '000000000005.xlsx', '[{"kind": "titre", "designation": "x"}]') $$,
  '22023', null, 'même fichier : refusé');
select throws_ok($$ select pg_temp.remplacer('000000000001', '000000000006.docx', '[{"kind": "titre", "designation": "x"}]') $$,
  '22023', null, 'ni Excel ni PDF : refusé');
select throws_ok($$ select pg_temp.remplacer('000000000001', '000000000006.xlsx', '[]') $$,
  '22023', null, 'aucune ligne : refusé');
select throws_ok($$ select pg_temp.remplacer('000000000002', '000000000006.xlsx', '[{"kind": "titre", "designation": "x"}]') $$,
  '22023', null, 'dossier de plans : refusé');
select throws_ok($$ select pg_temp.remplacer('000000000003', '000000000006.xlsx', '[{"kind": "titre", "designation": "x"}]') $$,
  '22023', null, 'appel d''offres d''une autre entreprise : refusé');
select throws_ok($$ select public.artisan_dismiss_tender_version('e2752000-0000-4000-8000-000000000003') $$,
  '22023', null, '« C''est vu » d''une autre entreprise : refusé');

select lives_ok($$ select public.artisan_dismiss_tender_version('e2752000-0000-4000-8000-000000000001') $$, 'changements vus');
select is((select count(*)::integer from public.tender_lines
  where tender_id = 'e2752000-0000-4000-8000-000000000001' and revision is not null), 0, 'plus rien de signalé');
select ok((select dpgf_version is null from public.tenders where id = 'e2752000-0000-4000-8000-000000000001'),
  'plus de version à voir');

reset role;
set local role anon;
select throws_ok($$ select public.artisan_dismiss_tender_version('e2752000-0000-4000-8000-000000000001') $$,
  '42501', null, 'sans connexion : refusé');
reset role;
select * from finish();
rollback;
