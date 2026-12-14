-- Lot 111 · A (F-284, ADR 0479) : éditeur de devis « élite ». Parties, options hors total, unité
-- libre, remise (en % ou en euros, répartie sur les taux), note du devis, reprise à la demande de
-- modification, modèles de devis (patron seul). Mêmes chiffres que packages/core/test/quote-elite.test.ts.
-- Données fictives (e226…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2261000-0000-4000-8000-000000000001', 'elite226.client@example.test', false, now(), '{}', '{"first_name":"Camille","last_name":"Exemple"}'),
  ('e2262000-0000-4000-8000-000000000001', 'elite226.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2262000-0000-4000-8000-000000000002', 'elite226.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2264000-0000-4000-8000-000000000001', 'e2262000-0000-4000-8000-000000000001', 'valide', '00000002600013',
   'RENOVATION 226', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2264000-0000-4000-8000-000000000002', 'e2262000-0000-4000-8000-000000000002', 'valide', '00000001800010',
   'AUTRE 226', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2264000-0000-4000-8000-000000000001', 'decennale', 'e2264000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-226', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2265000-0000-4000-8000-000000000001', 'e2261000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Rénover le séjour.', 'Séjour', 'plombier', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2266000-0000-4000-8000-000000000001', 'e2265000-0000-4000-8000-000000000001',
   'e2264000-0000-4000-8000-000000000001', 'e2261000-0000-4000-8000-000000000001', '+33612345678');

select pg_temp.connecter('e2262000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.chantier',
  public.artisan_fix_appointment('e2266000-0000-4000-8000-000000000001', current_date + 2, '10:00')::text, true);

set local role authenticated;

-- ---------- Lignes : partie, option, unité libre ----------
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"autre","designation":"Protection des sols","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":615200,"vatRateBp":1000,"section":"  Préparation "},
  {"type":"materiel","designation":"Six spots LED","quantityMilli":6000,"unit":"u","unitPriceHtCents":4500,"vatRateBp":1000,"section":"Faux plafond","isOption":true},
  {"type":"autre","designation":"Évacuation","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":0,"vatRateBp":1000,"unitLabel":"le lot"}
]$j$::jsonb)::text, true);
select results_eq(
  $$ select position::int, section, is_option, unit_label from public.quote_lines
     where quote_id = current_setting('test.devis')::uuid order by position $$,
  $$ values (1, 'Préparation'::text, false, null::text), (2, 'Faux plafond', true, null), (3, null, false, 'le lot') $$,
  'partie (espaces retirés), option et unité libre enregistrées');
select results_eq(
  $$ select total_ht_cents::int, total_ttc_cents::int, discount_ht_cents::int from public.quotes
     where id = current_setting('test.devis')::uuid $$,
  $$ values (615200, 676720, 0) $$,
  'l''option n''entre pas dans le total');

-- ---------- Remise en euros (exemple de la maquette) ----------
select lives_ok(format('select public.artisan_set_quote_terms(%L, null, 15200, %L)',
  current_setting('test.devis'), '  Peintures non comprises.  '), 'remise et note enregistrées');
select results_eq(
  $$ select total_ht_cents::int, total_tva_cents::int, total_ttc_cents::int, discount_ht_cents::int, note
     from public.quotes where id = current_setting('test.devis')::uuid $$,
  $$ values (600000, 60000, 660000, 15200, 'Peintures non comprises.'::text) $$,
  '6 152 € − 152 € = 6 000 € HT, 6 600 € TTC');
select is((public.quote_document(current_setting('test.devis')::uuid)) #>> '{quote,discount_ht_cents}', '15200',
  'document : remise du devis');
select is((public.quote_document(current_setting('test.devis')::uuid)) ->> 'quote_note', 'Peintures non comprises.',
  'document : note du devis');
select is((public.quote_document(current_setting('test.devis')::uuid)) -> 'lines',
  $j$[
    {"type":"autre","designation":"Protection des sols","description":null,"quantity_milli":1000,"unit":"forfait","unit_price_ht_cents":615200,"vat_rate_bp":1000,"total_ht_cents":615200,"section":"Préparation"},
    {"type":"materiel","designation":"Six spots LED","description":null,"quantity_milli":6000,"unit":"u","unit_price_ht_cents":4500,"vat_rate_bp":1000,"total_ht_cents":27000,"section":"Faux plafond","is_option":true},
    {"type":"autre","designation":"Évacuation","description":null,"quantity_milli":1000,"unit":"forfait","unit_price_ht_cents":0,"vat_rate_bp":1000,"total_ht_cents":0,"unit_label":"le lot"}
  ]$j$::jsonb,
  'document : clés ajoutées seulement quand elles servent');

-- ---------- Remise répartie sur plusieurs taux ----------
select lives_ok(format($f$select public.artisan_save_quote_draft(%L, '[
  {"type":"autre","designation":"A","quantityMilli":1000,"unit":"u","unitPriceHtCents":70000,"vatRateBp":1000},
  {"type":"autre","designation":"B","quantityMilli":1000,"unit":"u","unitPriceHtCents":30000,"vatRateBp":2000},
  {"type":"autre","designation":"C","quantityMilli":1000,"unit":"u","unitPriceHtCents":1,"vatRateBp":550}
]'::jsonb)$f$, current_setting('test.chantier')), 'trois taux');
select lives_ok(format('select public.artisan_set_quote_terms(%L, null, 10000, null)', current_setting('test.devis')),
  'remise de 100 €');
select is((select vat_breakdown from public.quotes where id = current_setting('test.devis')::uuid),
  '[{"rateBp":550,"baseHtCents":1,"tvaCents":0},{"rateBp":1000,"baseHtCents":63000,"tvaCents":6300},{"rateBp":2000,"baseHtCents":27000,"tvaCents":5400}]'::jsonb,
  'remise au prorata, le plus gros taux prend le reste');

-- ---------- Remise en pourcentage, bornes ----------
select lives_ok(format($f$select public.artisan_save_quote_draft(%L, '[
  {"type":"autre","designation":"A","quantityMilli":1000,"unit":"u","unitPriceHtCents":33333,"vatRateBp":1000}
]'::jsonb)$f$, current_setting('test.chantier')), 'une ligne');
select lives_ok(format('select public.artisan_set_quote_terms(%L, 500, null, null)', current_setting('test.devis')),
  'remise de 5 %');
select results_eq(
  $$ select discount_ht_cents::int, total_ht_cents::int, note from public.quotes where id = current_setting('test.devis')::uuid $$,
  $$ values (1667, 31666, null::text) $$,
  '5 % de 333,33 € = 16,67 € ; note effacée');
select throws_ok(format('select public.artisan_set_quote_terms(%L, 500, 100, null)', current_setting('test.devis')),
  '22023', 'Une seule remise : en pourcentage ou en euros', 'deux remises refusées');
select throws_ok(format('select public.artisan_set_quote_terms(%L, 10001, null, null)', current_setting('test.devis')),
  '22023', 'Remise ou note invalide', 'plus de 100 % refusé');
select lives_ok(format('select public.artisan_set_quote_terms(%L, null, 99999999, null)', current_setting('test.devis')),
  'remise plus grande que le total');
select is((select total_ht_cents::int from public.quotes where id = current_setting('test.devis')::uuid), 0,
  'remise plafonnée au total');
select throws_ok(format($f$select public.artisan_save_quote_draft(%L, '[
  {"type":"autre","designation":"A","quantityMilli":1000,"unit":"u","unitPriceHtCents":100,"vatRateBp":1000,"isOption":true}
]'::jsonb)$f$, current_setting('test.chantier')),
  '22023', 'Un devis ne peut pas contenir que des options', 'devis fait d''options seulement refusé');

-- ---------- Un autre artisan, le client ----------
reset role;
select pg_temp.connecter('e2262000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select throws_ok(format('select public.artisan_set_quote_terms(%L, 500, null, null)', current_setting('test.devis')),
  '42501', 'Brouillon introuvable', 'autre artisan : remise refusée');
reset role;
select pg_temp.connecter('e2261000-0000-4000-8000-000000000001', null);
set local role authenticated;
select throws_ok(format('select public.artisan_set_quote_terms(%L, 500, null, null)', current_setting('test.devis')),
  '42501', 'Brouillon introuvable', 'client : remise refusée');
reset role;

-- ---------- Envoi, puis demande de modification : tout est repris ----------
select pg_temp.connecter('e2262000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format($f$select public.artisan_save_quote_draft(%L, '[
  {"type":"autre","designation":"Cloison","quantityMilli":18000,"unit":"m2","unitPriceHtCents":5200,"vatRateBp":1000,"section":"Cloisons"},
  {"type":"materiel","designation":"Spots","quantityMilli":6000,"unit":"u","unitPriceHtCents":4500,"vatRateBp":1000,"section":"Cloisons","isOption":true}
]'::jsonb)$f$, current_setting('test.chantier')), 'brouillon final');
select lives_ok(format('select public.artisan_set_quote_terms(%L, null, 3600, %L)', current_setting('test.devis'), 'Accès par le garage.'),
  'remise et note');
select lives_ok(format($f$select public.artisan_save_quote_costs(%L, '[{"position":1,"unitCostCents":3100}]'::jsonb)$f$,
  current_setting('test.devis')), 'coût privé');
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.devis'), current_date + 10),
  'devis envoyé');
select is((select document #>> '{quote,discount_ht_cents}' from public.quotes where id = current_setting('test.devis')::uuid),
  '3600', 'remise figée à l''envoi');
reset role;
select pg_temp.connecter('e2261000-0000-4000-8000-000000000001', null);
set local role authenticated;
select set_config('test.v2', public.particulier_request_quote_revision(current_setting('test.devis')::uuid,
  'Pouvez-vous ajouter les spots au total ?')::text, true);
reset role;
select results_eq(
  $$ select section, is_option from public.quote_lines where quote_id = current_setting('test.v2')::uuid order by position $$,
  $$ values ('Cloisons'::text, false), ('Cloisons', true) $$,
  'nouvelle version : parties et options reprises');
select results_eq(
  $$ select discount_amount_cents::int, note, total_ht_cents::int from public.quotes where id = current_setting('test.v2')::uuid $$,
  $$ values (3600, 'Accès par le garage.'::text, 90000) $$,
  'nouvelle version : remise et note reprises, totaux recalculés');
select is((select unit_cost_cents from public.quote_line_costs where quote_id = current_setting('test.v2')::uuid and position = 1),
  3100, 'nouvelle version : coût privé repris');

-- ---------- Modèles de devis ----------
select pg_temp.connecter('e2262000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok($$ select public.artisan_save_quote_template('Séjour', '[{"designation":"Cloison"}]'::jsonb, 500, null) $$,
  'modèle enregistré');
select lives_ok($$ select public.artisan_save_quote_template(' Séjour ', '[{"designation":"Cloison"},{"designation":"Plafond"}]'::jsonb) $$,
  'même nom : modèle remplacé');
select results_eq($$ select name, jsonb_array_length(lines), discount_percent_bp from public.quote_templates $$,
  $$ values ('Séjour'::text, 2, null::integer) $$, 'un seul modèle, à jour');
select throws_ok($$ select public.artisan_save_quote_template('Vide', '[]'::jsonb) $$,
  '22023', 'Nom ou lignes du modèle invalides', 'modèle sans ligne refusé');
select throws_ok($$ insert into public.quote_templates (artisan_id, name, lines) values
  ('e2264000-0000-4000-8000-000000000001', 'Direct', '[{}]') $$,
  '42501', null, 'écriture directe refusée');
reset role;
select pg_temp.connecter('e2262000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.quote_templates), 0, 'autre artisan : aucun modèle visible');
select throws_ok(format('select public.artisan_delete_quote_template(%L)',
  (select id from public.quote_templates limit 1)), '42501', 'Modèle introuvable', 'autre artisan : suppression refusée');
reset role;
select pg_temp.connecter('e2261000-0000-4000-8000-000000000001', null);
set local role authenticated;
select is((select count(*)::int from public.quote_templates), 0, 'client : aucun modèle visible');
select throws_ok($$ select public.artisan_save_quote_template('X', '[{"designation":"A"}]'::jsonb) $$,
  '42501', 'Réservé au patron de l''entreprise', 'client : enregistrement refusé');
reset role;
select pg_temp.connecter('e2262000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format('select public.artisan_delete_quote_template(%L)',
  (select id from public.quote_templates where name = 'Séjour')), 'modèle supprimé');
select is((select count(*)::int from public.quote_templates), 0, 'plus de modèle');
reset role;

select * from finish();
rollback;
