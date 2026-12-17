-- Modèles de document (lot 116, F-307, ADR 0499) : modèle et couleur réglés par l'entreprise,
-- valeurs limitées, invisibles des autres ; habillage dans le document du devis, figé à l'envoi, et
-- dans l'émetteur figé des factures libres et avenants. Données fictives (e245…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2451000-0000-4000-8000-000000000001', 'doc245.client@example.test', false, now(), '{}', '{"first_name":"Camille","last_name":"Exemple"}'),
  ('e2452000-0000-4000-8000-000000000001', 'doc245.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2452000-0000-4000-8000-000000000002', 'doc245.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2454000-0000-4000-8000-000000000001', 'e2452000-0000-4000-8000-000000000001', 'valide', '00000002600013',
   'RENOVATION 245', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2454000-0000-4000-8000-000000000002', 'e2452000-0000-4000-8000-000000000002', 'valide', '00000001800010',
   'AUTRE 245', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2454000-0000-4000-8000-000000000001', 'decennale', 'e2454000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-245', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2455000-0000-4000-8000-000000000001', 'e2451000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Refaire la salle de bains.', 'Salle de bains', 'plombier', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2456000-0000-4000-8000-000000000001', 'e2455000-0000-4000-8000-000000000001',
   'e2454000-0000-4000-8000-000000000001', 'e2451000-0000-4000-8000-000000000001', '+33612345678');

-- ---------- Colonnes : valeurs par défaut, valeurs limitées ----------
-- Expression brute du défaut (col_default_is l'évalue ou non selon la version de pgTAP).
select is((select column_default from information_schema.columns where table_schema = 'public'
  and table_name = 'artisan_pricing_settings' and column_name = 'document_template'),
  '''classique''::text', 'modèle par défaut : Classique');
select is((select column_default from information_schema.columns where table_schema = 'public'
  and table_name = 'artisan_pricing_settings' and column_name = 'document_color'),
  '''bleu''::text', 'couleur par défaut : bleu');
select is(app.document_style('e2454000-0000-4000-8000-000000000001'),
  '{"template":"classique","color":"bleu"}'::jsonb, 'sans réglages : Classique bleu');

select pg_temp.connecter('e2452000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ insert into public.artisan_pricing_settings (artisan_id, document_template)
    values ('e2454000-0000-4000-8000-000000000001', 'baroque') $$,
  '23514', null, 'modèle inconnu refusé');
select throws_ok($$ insert into public.artisan_pricing_settings (artisan_id, document_color)
    values ('e2454000-0000-4000-8000-000000000001', 'fuchsia') $$,
  '23514', null, 'couleur inconnue refusée');
select lives_ok($$ insert into public.artisan_pricing_settings (artisan_id, document_template, document_color)
    values ('e2454000-0000-4000-8000-000000000001', 'moderne', 'marine')
    on conflict (artisan_id) do update set document_template = excluded.document_template,
      document_color = excluded.document_color $$,
  'l''entreprise règle son modèle et sa couleur');
select results_eq($$ select document_template, document_color from public.artisan_pricing_settings $$,
  $$ values ('moderne'::text, 'marine'::text) $$, 'réglages enregistrés');
select throws_ok($$ insert into public.artisan_pricing_settings (artisan_id, document_template)
    values ('e2454000-0000-4000-8000-000000000002', 'compact') $$,
  '42501', null, 'pas de réglages pour une autre entreprise');

-- Autre entreprise : rien de visible, rien de modifiable.
select pg_temp.connecter('e2452000-0000-4000-8000-000000000002', 'artisan');
select is_empty($$ select 1 from public.artisan_pricing_settings $$, 'autre artisan : réglages invisibles');
update public.artisan_pricing_settings set document_color = 'bordeaux'
  where artisan_id = 'e2454000-0000-4000-8000-000000000001';
reset role;
select is((select document_color from public.artisan_pricing_settings
    where artisan_id = 'e2454000-0000-4000-8000-000000000001'), 'marine',
  'autre artisan : modification sans effet');
select pg_temp.connecter('e2452000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ select app.document_style('e2454000-0000-4000-8000-000000000001') $$,
  '42501', null, 'fonction interne : pas d''appel direct');
reset role;

-- ---------- Document du devis : habillage en aperçu, figé à l'envoi ----------
create function pg_temp.brouillon(p_request uuid) returns uuid language plpgsql as $$
declare
  v_chantier uuid;
begin
  perform pg_temp.connecter('e2452000-0000-4000-8000-000000000001', 'artisan');
  v_chantier := public.artisan_fix_appointment(p_request, current_date + 2, '10:00');
  return public.artisan_save_quote_draft(v_chantier, $j$[
    {"type":"main_oeuvre","designation":"Pose d'un WC suspendu","quantityMilli":1000,"unit":"u","unitPriceHtCents":66550,"vatRateBp":1000}
  ]$j$::jsonb);
end;
$$;
select set_config('test.devis', pg_temp.brouillon('e2456000-0000-4000-8000-000000000001')::text, true);

select pg_temp.connecter('e2452000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is(public.quote_document(current_setting('test.devis')::uuid) #> '{issuer,doc_style}',
  '{"template":"moderne","color":"marine"}'::jsonb, 'aperçu : habillage du moment');
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.devis'),
  current_date + 10), 'devis envoyé');
update public.artisan_pricing_settings set document_template = 'compact', document_color = 'sapin';
select is(public.quote_document(current_setting('test.devis')::uuid) #> '{issuer,doc_style}',
  '{"template":"moderne","color":"marine"}'::jsonb,
  'devis envoyé : il garde l''habillage de l''envoi');
reset role;
select is((select document #> '{issuer,doc_style}' from public.quotes
    where id = current_setting('test.devis')::uuid),
  '{"template":"moderne","color":"marine"}'::jsonb, 'habillage figé dans le document');

-- ---------- Émetteur figé des factures libres, avoirs et avenants ----------
select is(app.issuer_snapshot('e2454000-0000-4000-8000-000000000001') -> 'doc_style',
  '{"template":"compact","color":"sapin"}'::jsonb, 'émetteur figé : habillage du moment');
select is(app.issuer_snapshot('e2454000-0000-4000-8000-000000000001') ->> 'logo_path', null,
  'émetteur figé : le logo reste à sa place');

select * from finish();
rollback;
