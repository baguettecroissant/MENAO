-- « Demander à MENAO » qui exécute (F-388, ADR 0557) : conversation sur un DPGF reçu, postes
-- ajoutés à leur lot, changements appliqués en une fois et une seule fois, pour l'entreprise seule.
-- Données fictives (e272…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2720000-0000-4000-8000-000000000001', 'chat272.entreprise@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2720000-0000-4000-8000-000000000002', 'chat272.autre@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2721000-0000-4000-8000-000000000001', 'e2720000-0000-4000-8000-000000000001', 'valide', 'CHAT 272', 'communes', true),
  ('e2721000-0000-4000-8000-000000000002', 'e2720000-0000-4000-8000-000000000002', 'valide', 'AUTRE 272', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2721000-0000-4000-8000-000000000001', 'entreprise', 'cus_e272a', 'sub_e272a', 'active'),
  ('e2721000-0000-4000-8000-000000000002', 'entreprise', 'cus_e272b', 'sub_e272b', 'active');
-- DPGF reçu : deux lots, trois postes.
insert into public.tenders (id, artisan_id, name, source_kind) values
  ('e2722000-0000-4000-8000-000000000001', 'e2721000-0000-4000-8000-000000000001', 'DPGF 272', 'xlsx');
insert into public.tender_lines (id, tender_id, position, kind, lot, code, designation, unit, unit_label,
  architect_quantity_milli, quantity_milli, unit_price_ht_cents, price_source, price_reference, sheet_row) values
  ('e2723000-0000-4000-8000-000000000001', 'e2722000-0000-4000-8000-000000000001', 1, 'titre', 'LOT 05', '5', 'SOLS', null, null, null, null, null, null, null, 3),
  ('e2723000-0000-4000-8000-000000000002', 'e2722000-0000-4000-8000-000000000001', 2, 'poste', 'LOT 05', '5.1', 'Carrelage', 'm2', 'm²', 62000, 62000, 5400, 'menao', 'Carrelage collé', 4),
  ('e2723000-0000-4000-8000-000000000003', 'e2722000-0000-4000-8000-000000000001', 3, 'titre', 'LOT 09', '9', 'ELECTRICITE', null, null, null, null, null, null, null, 6),
  ('e2723000-0000-4000-8000-000000000004', 'e2722000-0000-4000-8000-000000000001', 4, 'poste', 'LOT 09', '9.1', 'Prise', 'u', 'U', 10000, 10000, null, null, null, 7);

create function pg_temp.reponse(p_tender text) returns uuid language sql as $$
  select m.id from public.tender_chat_messages m join public.tenders x on x.id = m.tender_id
  where x.name = p_tender and m.role = 'menao' $$;
create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;

set local role authenticated;
select pg_temp.connecter('e2720000-0000-4000-8000-000000000001');

select lives_ok($$ select public.artisan_save_plan_chat('e2722000-0000-4000-8000-000000000001',
  'Mets 69,7 m² de carrelage et ajoute les plinthes', 'Voici les changements.',
  '{"titre": "Sols", "lignes": [], "actions": [{"type": "poste"}, {"type": "ajout"}, {"type": "poste"}]}'::jsonb) $$,
  'conversation sur un DPGF reçu');

-- Postes ajoutés : à la fin de leur lot, dans l'ordre demandé.
select is(public.artisan_add_tender_lines('e2722000-0000-4000-8000-000000000001',
  '[{"lot": "LOT 09", "designation": "Prise extérieure", "unit": "u", "quantityMilli": 2000, "unitPriceHtCents": 9500, "priceSource": "menao", "priceReference": "Prise étanche"},
    {"lot": "LOT 05", "designation": "Plinthes", "unit": "ml", "unitLabel": "ml", "quantityMilli": 31500},
    {"lot": "LOT 05", "designation": "Seuil", "unit": "u", "quantityMilli": 1000, "unitPriceHtCents": 2500}]'::jsonb),
  3, 'trois postes ajoutés');
select results_eq(
  $$ select position::integer, lot, designation, price_source, added from public.tender_lines
     where tender_id = 'e2722000-0000-4000-8000-000000000001' order by position $$,
  $$ values (1, 'LOT 05'::text, 'SOLS'::text, null::text, false), (2, 'LOT 05', 'Carrelage', 'menao', false),
     (3, 'LOT 05', 'Plinthes', null, true), (4, 'LOT 05', 'Seuil', 'manuel', true),
     (5, 'LOT 09', 'ELECTRICITE', null, false), (6, 'LOT 09', 'Prise', null, false),
     (7, 'LOT 09', 'Prise extérieure', 'menao', true) $$,
  'chacun à la fin de son lot');
select throws_ok($$ select public.artisan_add_tender_lines('e2722000-0000-4000-8000-000000000001',
  '[{"lot": "LOT 12", "designation": "Peinture", "unit": "m2", "quantityMilli": 1000}]'::jsonb) $$,
  '22023', null, 'lot absent : refusé');
select throws_ok($$ select public.artisan_add_tender_lines('e2722000-0000-4000-8000-000000000001',
  '[{"lot": "LOT 05", "designation": "Peinture", "unit": "truc", "quantityMilli": 1000}]'::jsonb) $$,
  '22023', null, 'unité inconnue : refusée');

-- Un poste ajouté se retire, pas un poste de l'architecte.
select lives_ok($$ select public.artisan_remove_tender_line(
  (select id from public.tender_lines where designation = 'Seuil'
   and tender_id = 'e2722000-0000-4000-8000-000000000001')) $$, 'poste ajouté retiré');
select throws_ok($$ select public.artisan_remove_tender_line('e2723000-0000-4000-8000-000000000002') $$,
  '22023', null, 'poste de l''architecte : reste');

-- Changements choisis dans la réponse.
select lives_ok($$ select public.artisan_apply_plan_chat(pg_temp.reponse('DPGF 272'), array[0, 1],
  '{"lines": [{"id": "e2723000-0000-4000-8000-000000000002", "quantityMilli": 69700, "unitPriceHtCents": 5400},
              {"id": "e2723000-0000-4000-8000-000000000004", "quantityMilli": 10000, "unitPriceHtCents": 8200, "priceSource": "menao", "priceReference": "Prise 16 A"}],
    "added": [{"lot": "LOT 05", "designation": "Ragréage", "unit": "m2", "quantityMilli": 69700}]}'::jsonb) $$,
  'changements appliqués');
select results_eq(
  $$ select quantity_milli, unit_price_ht_cents, price_source, price_reference, architect_quantity_milli
     from public.tender_lines where id in ('e2723000-0000-4000-8000-000000000002',
       'e2723000-0000-4000-8000-000000000004') order by position $$,
  $$ values (69700::bigint, 5400, 'menao'::text, 'Carrelage collé'::text, 62000::bigint),
     (10000, 8200, 'menao', 'Prise 16 A', 10000) $$,
  'quantité et prix changés, origine du prix gardée, quantité de l''architecte intacte');
select ok(exists (select 1 from public.tender_lines where designation = 'Ragréage' and added),
  'ouvrage ajouté');
select is((select result -> 'actions_faites' from public.tender_chat_messages
  where id = pg_temp.reponse('DPGF 272')), '[0, 1]'::jsonb, 'changements notés faits');
select throws_ok($$ select public.artisan_apply_plan_chat(pg_temp.reponse('DPGF 272'), array[1], '{}'::jsonb) $$,
  '23505', null, 'deux fois le même changement : refusé');
select throws_ok($$ select public.artisan_apply_plan_chat(pg_temp.reponse('DPGF 272'), array[3], '{}'::jsonb) $$,
  '22023', null, 'changement jamais proposé : refusé');
select throws_ok($$ select public.artisan_apply_plan_chat(pg_temp.reponse('DPGF 272'), array[2],
  '{"added": [{"lot": "LOT 12", "designation": "X", "unit": "u", "quantityMilli": 1000}]}'::jsonb) $$,
  '22023', null, 'une partie impossible : rien n''est fait');
select is((select jsonb_array_length(result -> 'actions_faites') from public.tender_chat_messages
  where id = pg_temp.reponse('DPGF 272')), 2, 'et rien n''est noté');

-- Relevé de plans : pièces et ouvrages.
select lives_ok($$ select public.artisan_create_plan_tender('Plans 272',
  '[{"path":"e2721000-0000-4000-8000-000000000001/0b6f3c4e-1d2a-4b5c-8d9e-0f1a2b3c2721.jpg","name":"rdc.jpg"}]'::jsonb,
  array['carreleur']) $$, 'relevé créé');
select lives_ok($$ select public.artisan_save_plan_rooms(
  (select id from public.tenders where name = 'Plans 272'),
  '[{"name": "Chambre 1", "areaCm2": 120000, "perimeterMm": 14000, "heightMm": 2500}]'::jsonb, '{}'::jsonb) $$,
  'une pièce');
select lives_ok($$ select public.artisan_save_plan_chat((select id from public.tenders where name = 'Plans 272'),
  'Chambre en parquet, 12,4 m²', 'Voici.', '{"actions": [{"type": "piece"}, {"type": "ajout"}]}'::jsonb) $$,
  'réponse sur les plans');
select lives_ok($$ select public.artisan_apply_plan_chat(pg_temp.reponse('Plans 272'), array[0, 1],
  (select jsonb_build_object(
    'finishes', jsonb_build_array(jsonb_build_object('id', r.id, 'floor', 'parquet', 'walls', 'peinture', 'ceiling', 'aucun')),
    'measures', jsonb_build_array(jsonb_build_object('id', r.id, 'areaCm2', 124000, 'perimeterMm', 14000, 'heightMm', 2500)),
    'works', '[{"name": "Seuil", "kind": "nombre", "quantityMilli": 2000, "trade": "carreleur"}]'::jsonb)
   from public.tender_rooms r join public.tenders x on x.id = r.tender_id where x.name = 'Plans 272')) $$,
  'pièce et ouvrage du relevé');
select results_eq(
  $$ select r.floor, r.area_cm2, r.source from public.tender_rooms r
     join public.tenders x on x.id = r.tender_id where x.name = 'Plans 272' $$,
  $$ values ('parquet'::text, 124000, 'saisi'::text) $$, 'sol et surface changés');
select is((select count(*)::int from jsonb_array_elements(
  public.tender_document('e2722000-0000-4000-8000-000000000001') -> 'lines') l where (l ->> 'added')::boolean),
  (select count(*)::int from public.tender_lines
   where tender_id = 'e2722000-0000-4000-8000-000000000001' and added), 'postes ajoutés signalés dans le PDF');
select is((select w.name from public.tender_works w join public.tenders x on x.id = w.tender_id
  where x.name = 'Plans 272'), 'Seuil', 'ouvrage ajouté au relevé');
select throws_ok($$ select public.artisan_add_tender_lines((select id from public.tenders where name = 'Plans 272'),
  '[{"designation": "X", "unit": "u", "quantityMilli": 1000}]'::jsonb) $$,
  '22023', null, 'DPGF calculé depuis les plans : l''ouvrage va au relevé');

-- Une autre entreprise, puis un visiteur.
select set_config('menao.reponse', pg_temp.reponse('DPGF 272')::text, true);
select pg_temp.connecter('e2720000-0000-4000-8000-000000000002');
select throws_ok($$ select public.artisan_apply_plan_chat(current_setting('menao.reponse')::uuid, array[2], '{}'::jsonb) $$,
  '22023', null, 'autre entreprise : réponse introuvable');
select throws_ok($$ select public.artisan_add_tender_lines('e2722000-0000-4000-8000-000000000001',
  '[{"lot": "LOT 05", "designation": "X", "unit": "u", "quantityMilli": 1000}]'::jsonb) $$,
  '22023', null, 'autre entreprise : appel d''offres introuvable');
select throws_ok($$ select public.artisan_remove_tender_line((select id from public.tender_lines where designation = 'Ragréage')) $$,
  '22023', null, 'autre entreprise : poste introuvable');
reset role;

set local role anon;
select throws_ok($$ select public.artisan_apply_plan_chat(gen_random_uuid(), array[0], '{}'::jsonb) $$,
  '42501', null, 'visiteur : refusé');
select throws_ok($$ select public.artisan_add_tender_lines(gen_random_uuid(), '[]'::jsonb) $$,
  '42501', null, 'visiteur : refusé');
select throws_ok($$ select public.artisan_remove_tender_line(gen_random_uuid()) $$,
  '42501', null, 'visiteur : refusé');
reset role;

select * from finish();
rollback;
