-- Présentation du devis (F-236, ADR 0434) : réglages de l'entreprise (TVA proposée, validité,
-- note), note écrite dans le document, validité choisie à l'envoi, reprise d'un devis expiré en
-- nouvelle version. Données fictives (e200…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2001000-0000-4000-8000-000000000001', 'pres200.client@example.test', false, now(), '{}', '{"first_name":"Camille","last_name":"Exemple"}'),
  ('e2002000-0000-4000-8000-000000000001', 'pres200.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2002000-0000-4000-8000-000000000002', 'pres200.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2004000-0000-4000-8000-000000000001', 'e2002000-0000-4000-8000-000000000001', 'valide', '00000002600013',
   'RENOVATION 200', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2004000-0000-4000-8000-000000000002', 'e2002000-0000-4000-8000-000000000002', 'valide', '00000001800010',
   'AUTRE 200', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2004000-0000-4000-8000-000000000001', 'decennale', 'e2004000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-200', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2005000-0000-4000-8000-000000000001', 'e2001000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Refaire la salle de bains.', 'Salle de bains', 'plombier', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now()),
  ('e2005000-0000-4000-8000-000000000002', 'e2001000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Repeindre le salon.', 'Peinture du salon', 'plombier', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2006000-0000-4000-8000-000000000001', 'e2005000-0000-4000-8000-000000000001',
   'e2004000-0000-4000-8000-000000000001', 'e2001000-0000-4000-8000-000000000001', '+33612345678'),
  ('e2006000-0000-4000-8000-000000000002', 'e2005000-0000-4000-8000-000000000002',
   'e2004000-0000-4000-8000-000000000001', 'e2001000-0000-4000-8000-000000000001', '+33612345678');

-- ---------- Réglages « Présentation du devis » ----------
select pg_temp.connecter('e2002000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ select public.artisan_set_quote_presentation(800, 30, null) $$,
  '22023', 'Taux de TVA invalide.', 'taux inconnu refusé');
select throws_ok($$ select public.artisan_set_quote_presentation(1000, 45, null) $$,
  '22023', 'Durée de validité invalide.', 'validité hors des choix refusée');
select throws_ok(format('select public.artisan_set_quote_presentation(1000, 30, %L)', repeat('a', 501)),
  '22023', 'La note fait 500 caractères au plus.', 'note trop longue refusée');
select lives_ok($$ select public.artisan_set_quote_presentation(1000, 60, '  Fournitures garanties 2 ans.  ') $$,
  'réglages enregistrés');
select results_eq(
  $$ select default_vat_bp, validity_days::int, quote_note from public.artisan_pricing_settings $$,
  $$ values (1000, 60, 'Fournitures garanties 2 ans.'::text) $$,
  'TVA, validité et note (espaces retirés)');
select lives_ok($$ select public.artisan_set_quote_presentation(null, 60, '   ') $$, 'note vide, sans taux');
select results_eq(
  $$ select default_vat_bp, quote_note from public.artisan_pricing_settings $$,
  $$ values (null::integer, null::text) $$,
  'note vide : aucune note ; aucun taux proposé');
select lives_ok($$ select public.artisan_set_quote_presentation(1000, 60, 'Fournitures garanties 2 ans.') $$,
  'réglages remis');

-- Autre entreprise : rien de visible.
select pg_temp.connecter('e2002000-0000-4000-8000-000000000002', 'artisan');
select is_empty($$ select 1 from public.artisan_pricing_settings $$, 'autre artisan : réglages invisibles');
-- Client : pas de réglages d'entreprise.
select pg_temp.connecter('e2001000-0000-4000-8000-000000000001', 'particulier');
select throws_ok($$ select public.artisan_set_quote_presentation(1000, 30, null) $$,
  '42501', null, 'client : réglages refusés');
reset role;

-- ---------- Envoi : validité des réglages, ou choisie à l'envoi ; note dans le document ----------
create function pg_temp.brouillon(p_request uuid) returns uuid language plpgsql as $$
declare
  v_chantier uuid;
begin
  perform pg_temp.connecter('e2002000-0000-4000-8000-000000000001', 'artisan');
  v_chantier := public.artisan_fix_appointment(p_request, current_date + 2, '10:00');
  return public.artisan_save_quote_draft(v_chantier, $j$[
    {"type":"main_oeuvre","designation":"Pose d'un WC suspendu","quantityMilli":1000,"unit":"u","unitPriceHtCents":66550,"vatRateBp":1000}
  ]$j$::jsonb);
end;
$$;
select set_config('test.devis_a', pg_temp.brouillon('e2006000-0000-4000-8000-000000000001')::text, true);
select set_config('test.devis_b', pg_temp.brouillon('e2006000-0000-4000-8000-000000000002')::text, true);

select pg_temp.connecter('e2002000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((public.quote_document(current_setting('test.devis_a')::uuid)) ->> 'note', 'Fournitures garanties 2 ans.',
  'aperçu : la note des réglages est dans le document');
select throws_ok(format('select public.artisan_send_quote(%L, 30, %L, 2, false, 0, %L)',
    current_setting('test.devis_a'), current_date + 10, (now() at time zone 'Europe/Paris')::date),
  '22023', 'Choisissez une date de validité à venir, dans les 6 mois', 'validité au jour même refusée');
select throws_ok(format('select public.artisan_send_quote(%L, 30, %L, 2, false, 0, %L)',
    current_setting('test.devis_a'), current_date + 10, (now() at time zone 'Europe/Paris')::date + 181),
  '22023', 'Choisissez une date de validité à venir, dans les 6 mois', 'validité au-delà de 6 mois refusée');
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.devis_a'), current_date + 10),
  'envoi sans validité choisie');
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2, false, 0, %L, true)',
    current_setting('test.devis_b'), current_date + 10, (now() at time zone 'Europe/Paris')::date + 15),
  'envoi avec une validité choisie');
reset role;
select results_eq(
  $$ select id = current_setting('test.devis_b')::uuid, verified_at from public.quotes
     where id in (current_setting('test.devis_a')::uuid, current_setting('test.devis_b')::uuid) order by 1 $$,
  $$ values (false, null::timestamptz), (true, now()) $$,
  'date de vérification gardée quand la case est cochée, jamais inventée sinon (F-504)');
select results_eq(
  $$ select valid_until - (now() at time zone 'Europe/Paris')::date, document #>> '{terms,valid_until}',
       document ->> 'note'
     from public.quotes where id = current_setting('test.devis_a')::uuid $$,
  $$ values (60, ((now() at time zone 'Europe/Paris')::date + 60)::text, 'Fournitures garanties 2 ans.'::text) $$,
  'sans choix : 60 jours des réglages ; note figée dans le document');
select is((select valid_until - (now() at time zone 'Europe/Paris')::date from public.quotes
  where id = current_setting('test.devis_b')::uuid), 15, 'choix à l''envoi : 15 jours');

-- La note change ensuite : le devis envoyé garde la sienne.
update public.artisan_pricing_settings set quote_note = 'Autre note.'
where artisan_id = 'e2004000-0000-4000-8000-000000000001';
select is((select document ->> 'note' from public.quotes where id = current_setting('test.devis_a')::uuid),
  'Fournitures garanties 2 ans.', 'devis envoyé : note inchangée');

-- ---------- Devis expiré : reprise en nouvelle version ----------
select pg_temp.connecter('e2002000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok(format('select public.artisan_renew_quote(%L)', current_setting('test.devis_a')),
  '22023', 'Ce devis est encore valable', 'devis encore valable : pas de reprise');
reset role;
update public.quotes set valid_until = current_date - 1 where id = current_setting('test.devis_a')::uuid;

select pg_temp.connecter('e2001000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select throws_ok(format('select public.artisan_renew_quote(%L)', current_setting('test.devis_a')),
  '42501', 'Devis introuvable', 'client : pas de reprise');
select pg_temp.connecter('e2002000-0000-4000-8000-000000000002', 'artisan');
select throws_ok(format('select public.artisan_renew_quote(%L)', current_setting('test.devis_a')),
  '42501', 'Devis introuvable', 'autre artisan : pas de reprise');

select pg_temp.connecter('e2002000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.v2', public.artisan_renew_quote(current_setting('test.devis_a')::uuid)::text, true);
select is(public.artisan_renew_quote(current_setting('test.devis_a')::uuid)::text, current_setting('test.v2'),
  'appelée deux fois : même brouillon');
reset role;
select results_eq(
  $$ select q.status::text, q.version::int, q.supersedes_id::text, q.total_ttc_cents::int, c.status::text
     from public.quotes q join public.chantiers c on c.id = q.chantier_id
     where q.id = current_setting('test.v2')::uuid $$,
  $$ values ('brouillon'::text, 2, current_setting('test.devis_a'), 73205, 'devis_en_revision'::text) $$,
  'version 2 en brouillon, mêmes lignes ; chantier en révision');
select results_eq(
  $$ select e.event::text, e.from_status::text, e.to_status::text, e.details ->> 'quote_id'
     from public.chantier_events e
     join public.quotes q on q.chantier_id = e.chantier_id
     where q.id = current_setting('test.v2')::uuid and e.event = 'renouvellement_devis' $$,
  $$ values ('renouvellement_devis'::text, 'devis_envoye'::text, 'devis_en_revision'::text, current_setting('test.devis_a')) $$,
  'reprise journalisée');

select pg_temp.connecter('e2002000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.v2'), current_date + 10),
  'version 2 envoyée');
reset role;
select is((select numero from public.quotes where id = current_setting('test.v2')::uuid),
  (select numero || '-v2' from public.quotes where id = current_setting('test.devis_a')::uuid),
  'numéro de la première version suivi de -v2');
select is((select status::text from public.quotes where id = current_setting('test.devis_a')::uuid), 'remplace',
  'ancienne version remplacée');
select is((select c.status::text from public.chantiers c join public.quotes q on q.chantier_id = c.id
  where q.id = current_setting('test.v2')::uuid), 'devis_envoye', 'chantier : devis envoyé');

-- Une fois remplacé, le devis ne se reprend plus.
select pg_temp.connecter('e2002000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok(format('select public.artisan_renew_quote(%L)', current_setting('test.devis_a')),
  '22023', 'Ce devis ne peut pas être renvoyé', 'devis remplacé : pas de reprise');
reset role;

select * from finish();
rollback;
