-- Lot 112 F1 (F-295, ADR 0488) : avenants. Brouillon du patron ou du chef d'équipe, envoi par le
-- patron seul (numéro sans trou), droits de lecture de chaque rôle, totaux identiques au cœur,
-- signature (espace, lien du carnet, sur place), solde et facture de solde, planning.
-- Données fictives (e234…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2341000-0000-4000-8000-000000000001', 'avenant234.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie","last_name":"Exemple"}'),
  ('e2342000-0000-4000-8000-000000000001', 'avenant234.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2342000-0000-4000-8000-000000000002', 'avenant234.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}'),
  ('e2342000-0000-4000-8000-000000000003', 'avenant234.chef@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Chef"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2344000-0000-4000-8000-000000000001', 'e2342000-0000-4000-8000-000000000001', 'valide', '00000002700003',
   'RENOVATION 234', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2344000-0000-4000-8000-000000000002', 'e2342000-0000-4000-8000-000000000002', 'valide', '00000001900000',
   'AUTRE 234', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2344000-0000-4000-8000-000000000001', 'e2342000-0000-4000-8000-000000000003', 'chef',
   'e2342000-0000-4000-8000-000000000001');
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2344000-0000-4000-8000-000000000001', 'decennale', 'e2344000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-234', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2344000-0000-4000-8000-000000000001', 'premium', 'cus_e234', 'sub_e234', 'active');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2345000-0000-4000-8000-000000000001', 'e2341000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Refaire le sol du séjour.', 'Sol du séjour', 'carreleur', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2346000-0000-4000-8000-000000000001', 'e2345000-0000-4000-8000-000000000001',
   'e2344000-0000-4000-8000-000000000001', 'e2341000-0000-4000-8000-000000000001', '+33612345678');

-- Devis de 1 000 € HT (TVA 10 %) envoyé au particulier venu par MENAO.
select pg_temp.connecter('e2342000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.chantier',
  public.artisan_fix_appointment('e2346000-0000-4000-8000-000000000001', current_date + 2, '10:00')::text, true);
set local role authenticated;
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"main_oeuvre","designation":"Pose du carrelage","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":100000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 5)', current_setting('test.devis'), current_date + 10),
  'devis envoyé');

-- Lignes de la maquette : +6 m² × 52 €, +4 u × 45 €, −4 ml × 65 €, TVA 10 %.
select set_config('test.lignes', $j$[
  {"direction":"plus","type":"main_oeuvre","designation":"Carrelage en plus","quantityMilli":6000,"unit":"m2","unitPriceHtCents":5200,"vatRateBp":1000},
  {"direction":"plus","type":"materiel","designation":"Seuils","quantityMilli":4000,"unit":"u","unitPriceHtCents":4500,"vatRateBp":1000},
  {"direction":"moins","type":"materiel","designation":"Plinthes retirées","quantityMilli":4000,"unit":"ml","unitPriceHtCents":6500,"vatRateBp":1000,"quoteLineId":"00000000-0000-4000-8000-000000000000"}
]$j$, true);

-- ---------- Avant la signature : pas d'avenant ----------
select throws_ok(format('select public.artisan_save_amendment(null, %L, %L, 0)', current_setting('test.chantier'),
  current_setting('test.lignes')), '22023',
  'Un avenant se fait entre la signature du devis et la réception des travaux', 'avenant interdit avant la signature');

-- Signature du devis (appel en propriétaire de la base).
reset role;
select public.transition_chantier(current_setting('test.chantier')::uuid, 'devis_signe');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = artisan_id || '/signe.pdf' where id = current_setting('test.devis')::uuid;
select set_config('test.ligne_devis', (select id::text from public.quote_lines
  where quote_id = current_setting('test.devis')::uuid), true);
-- Un jour de travaux déjà prévu, un lundi à venir.
insert into public.chantier_work_slots (chantier_id, artisan_id, starts_at, ends_at)
select current_setting('test.chantier')::uuid, 'e2344000-0000-4000-8000-000000000001',
  (d + time '08:00') at time zone 'Europe/Paris', (d + time '17:00') at time zone 'Europe/Paris'
from (select (current_date + 7 + (8 - extract(isodow from current_date + 7))::int % 7) as d) x;
select set_config('test.jours', (select count(*)::text from public.chantier_work_slots
  where chantier_id = current_setting('test.chantier')::uuid), true);

-- ---------- Brouillon du patron : totaux ----------
set local role authenticated;
select set_config('test.av1', public.artisan_save_amendment(null, current_setting('test.chantier')::uuid,
  current_setting('test.lignes')::jsonb, 2, 'Six mètres carrés en plus, quatre seuils, on enlève les plinthes.', 'fr')::text, true);
select results_eq(
  $$ select plus_ht_cents, moins_ht_cents, total_ht_cents, total_tva_cents, total_ttc_cents, vat_breakdown, status::text, number
     from public.quote_amendments where id = current_setting('test.av1')::uuid $$,
  $$ values (49200::bigint, 26000::bigint, 23200::bigint, 2320::bigint, 25520::bigint,
       '[{"rateBp":1000,"baseHtCents":23200,"tvaCents":2320}]'::jsonb, 'brouillon'::text, null::integer) $$,
  'totaux de la maquette : HT 232 €, TVA 23,20 €, TTC 255,20 €');
select is((select count(*)::int from public.quote_amendment_lines
  where amendment_id = current_setting('test.av1')::uuid and quote_line_id is null), 3,
  'une ligne reprise inconnue du devis signé n''est pas gardée');
select lives_ok(format('select public.artisan_save_amendment(%L, %L, %L, 2)', current_setting('test.av1'),
  current_setting('test.chantier'), jsonb_set(current_setting('test.lignes')::jsonb, '{2,quoteLineId}',
  to_jsonb(current_setting('test.ligne_devis')))), 'brouillon modifié');
select results_eq(
  $$ select (select count(*)::int from public.quote_amendment_lines where amendment_id = current_setting('test.av1')::uuid),
       (select quote_line_id::text from public.quote_amendment_lines where amendment_id = current_setting('test.av1')::uuid and position = 3),
       (select transcript_language from public.quote_amendments where id = current_setting('test.av1')::uuid) $$,
  $$ values (3, current_setting('test.ligne_devis'), 'fr'::text) $$,
  'lignes remplacées, ligne du devis signé reprise, dictée gardée');
select throws_ok(format('select public.artisan_save_amendment(null, %L, %L, 0)', current_setting('test.chantier'),
  '[{"direction":"plus","type":"autre","designation":"X","quantityMilli":1000,"unit":"u","unitPriceHtCents":100,"vatRateBp":0}]'),
  '22023', 'Taux de TVA incompatible avec votre régime de TVA', 'TVA selon le régime de l''entreprise');
select throws_ok(format('select public.artisan_save_amendment(null, %L, %L, 0)', current_setting('test.chantier'),
  '[{"direction":"autre","type":"autre","designation":"X","quantityMilli":1000,"unit":"u","unitPriceHtCents":100,"vatRateBp":1000}]'),
  '22023', 'Ligne 1 de l''avenant invalide', 'sens inconnu refusé');
select throws_ok(format('select public.artisan_save_amendment(null, %L, %L, 200)', current_setting('test.chantier'),
  current_setting('test.lignes')), '22023', 'Effet sur le planning invalide : 120 jours au plus', 'planning borné');

-- ---------- Chef d'équipe : son brouillon seulement ----------
select pg_temp.connecter('e2342000-0000-4000-8000-000000000003', 'artisan');
select set_config('test.av_chef', public.artisan_save_amendment(null, current_setting('test.chantier')::uuid,
  '[{"direction":"plus","type":"materiel","designation":"Joint à chiffrer","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":0,"vatRateBp":1000}]',
  0, 'Un joint en plus.', 'fr')::text, true);
select is((select array_agg(id::text) from public.quote_amendments), array[current_setting('test.av_chef')],
  'chef : seulement son brouillon');
select throws_ok(format('select public.artisan_save_amendment(%L, %L, %L, 0)', current_setting('test.av1'),
  current_setting('test.chantier'), current_setting('test.lignes')), '42501', 'Avenant introuvable',
  'chef : pas le brouillon du patron');
select throws_ok(format('select public.artisan_send_amendment(%L)', current_setting('test.av_chef')), '42501',
  'Réservé au responsable de l''entreprise', 'chef : il n''envoie pas');
select is(public.amendment_document(current_setting('test.av1')::uuid), null, 'chef : pas le document du patron');
select ok(public.amendment_document(current_setting('test.av_chef')::uuid) #>> '{amendment,lines,0,designation}' = 'Joint à chiffrer',
  'chef : le document de son brouillon');

-- ---------- Patron : tout ; prix à compléter avant l'envoi ----------
select pg_temp.connecter('e2342000-0000-4000-8000-000000000001', 'artisan');
select is((select count(*)::int from public.quote_amendments), 2, 'patron : tous les avenants');
select throws_ok(format('select public.artisan_send_amendment(%L)', current_setting('test.av_chef')), '22023',
  'Complétez les prix avant d''envoyer', 'prix à 0 refusé à l''envoi');

-- ---------- Autre entreprise, particulier avant l'envoi ----------
select pg_temp.connecter('e2342000-0000-4000-8000-000000000002', 'artisan');
select is((select count(*)::int from public.quote_amendments), 0, 'autre entreprise : rien');
select throws_ok(format('select public.artisan_save_amendment(null, %L, %L, 0)', current_setting('test.chantier'),
  current_setting('test.lignes')), '42501', 'Chantier introuvable', 'autre entreprise : pas d''avenant sur ce chantier');
select pg_temp.connecter('e2341000-0000-4000-8000-000000000001', 'particulier');
select is((select count(*)::int from public.quote_amendments), 0, 'particulier : pas les brouillons');

-- ---------- Envoi : numéros sans trou ----------
select pg_temp.connecter('e2342000-0000-4000-8000-000000000001', 'artisan');
select is((public.artisan_send_amendment(current_setting('test.av1')::uuid) ->> 'number')::int, 1, 'premier avenant : n° 1');
select results_eq(
  $$ select status::text, number, document #>> '{amendment,number}', (document #>> '{contract,after_ttc_cents}')::bigint,
       document #>> '{quote,numero}' = (select numero from public.quotes where id = current_setting('test.devis')::uuid)
     from public.quote_amendments where id = current_setting('test.av1')::uuid $$,
  $$ values ('envoye'::text, 1, '1'::text, 135520::bigint, true) $$,
  'document figé à l''envoi : devis signé et nouveau total du chantier');
select is((select verified_at from public.quote_amendments where id = current_setting('test.av1')::uuid), null,
  'ancienne appli, sans la case : aucune date inventée');
select throws_ok(format('select public.artisan_save_amendment(%L, %L, %L, 0)', current_setting('test.av1'),
  current_setting('test.chantier'), current_setting('test.lignes')), '22023',
  'Cet avenant est déjà envoyé : il ne se modifie plus', 'un avenant envoyé ne se modifie plus');
reset role;
select results_eq(
  $$ select event::text, from_status::text, to_status::text, details ->> 'numero', (details ->> 'montant_ttc')::bigint
     from public.chantier_events where chantier_id = current_setting('test.chantier')::uuid and event::text = 'avenant_envoye' $$,
  $$ values ('avenant_envoye'::text, 'devis_signe'::text, 'devis_signe'::text, 'Avenant n° 1'::text, 25520::bigint) $$,
  'journal : avenant envoyé, sans changer l''état');
select results_eq(
  $$ select type::text, (data ->> 'avenant')::int, (data ->> 'montant_ttc')::bigint, data ->> 'sens'
     from public.notifications where user_id = 'e2341000-0000-4000-8000-000000000001' and type::text = 'avenant_recu' $$,
  $$ values ('avenant_recu'::text, 1, 25520::bigint, 'plus'::text) $$,
  'le particulier est prévenu');
set local role authenticated;

-- Moins-value seule (−100 € HT), envoyée puis annulée : elle garde son numéro.
select set_config('test.moins', '[{"direction":"moins","type":"autre","designation":"Nettoyage fait par le client","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":10000,"vatRateBp":1000}]', true);
select set_config('test.av2', public.artisan_save_amendment(null, current_setting('test.chantier')::uuid,
  current_setting('test.moins')::jsonb, 0)::text, true);
select is((select total_ttc_cents from public.quote_amendments where id = current_setting('test.av2')::uuid), -11000::bigint,
  'moins-value : total négatif');
select is((public.artisan_send_amendment(current_setting('test.av2')::uuid, true) ->> 'number')::int, 2, 'deuxième avenant : n° 2');
select lives_ok(format('select public.artisan_cancel_amendment(%L)', current_setting('test.av2')), 'avenant annulé');
select results_eq($$ select status::text, number from public.quote_amendments where id = current_setting('test.av2')::uuid $$,
  $$ values ('annule'::text, 2) $$, 'l''avenant annulé garde son numéro');
select set_config('test.av3', public.artisan_save_amendment(null, current_setting('test.chantier')::uuid,
  '[{"direction":"plus","type":"autre","designation":"Évacuation","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":5000,"vatRateBp":1000}]', 0)::text, true);
select is((public.artisan_send_amendment(current_setting('test.av3')::uuid) ->> 'number')::int, 3,
  'le suivant prend le n° 3 (aucun numéro repris)');
select set_config('test.av_trop', public.artisan_save_amendment(null, current_setting('test.chantier')::uuid,
  '[{"direction":"moins","type":"autre","designation":"Tout","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":200000,"vatRateBp":1000}]', 0)::text, true);
-- Lot 112 F2 : une moins-value plus grande que le solde n'est plus refusée (avoir de trop-perçu à la
-- signature, test 235) ; ce brouillon est supprimé pour garder les numéros suivants.
select lives_ok(format('select public.artisan_delete_amendment(%L)', current_setting('test.av_trop')),
  'moins-value plus grande que le solde : brouillon supprimé (trop-perçu testé en 235)');

-- ---------- Particulier : les avenants envoyés ----------
select pg_temp.connecter('e2341000-0000-4000-8000-000000000001', 'particulier');
select is((select array_agg(number order by number) from public.quote_amendments), array[1, 2, 3],
  'particulier : les avenants envoyés, pas les brouillons');
select is((select count(*)::int from public.quote_amendment_lines), 5, 'particulier : leurs lignes');
select ok(public.amendment_document(current_setting('test.av1')::uuid) #>> '{state,status}' = 'envoye',
  'particulier : le document de l''avenant');
select throws_ok(format('select public.particulier_start_amendment_signature(%L, %L)', current_setting('test.av1'),
  '{"document":true}'), '22023', 'Cochez toutes les cases pour signer l''avenant', 'toutes les cases');
select throws_ok(format('select public.particulier_start_amendment_signature(%L, %L)', current_setting('test.av2'),
  '{"document":true,"cgu_prestataire":true}'), '22023', 'Cet avenant ne peut plus être signé', 'avenant annulé : pas de signature');
select set_config('test.sig1', public.particulier_start_amendment_signature(current_setting('test.av1')::uuid,
  '{"document":true,"cgu_prestataire":true}')::text, true);
select is(current_setting('test.sig1')::jsonb #>> '{signer,email}', 'avenant234.particulier@example.test', 'signataire : le particulier');
select lives_ok(format('select public.particulier_refuse_amendment(%L)', current_setting('test.av3')), 'avenant n° 3 refusé');
select is((select status::text from public.quote_amendments where id = current_setting('test.av3')::uuid), 'refuse', 'refusé');
select pg_temp.connecter('e2342000-0000-4000-8000-000000000002', 'artisan');
select is(public.amendment_document(current_setting('test.av1')::uuid), null, 'autre entreprise : pas de document');
set local role anon;
select is((select count(*)::int from public.quote_amendments), 0, 'anonyme : rien');
select throws_ok(format('select public.particulier_refuse_amendment(%L)', current_setting('test.av1')), '42501', null,
  'anonyme : aucune fonction');

-- ---------- Signature enregistrée (webhook) : solde, planning, journal ----------
reset role;
select is(app.quote_balance(current_setting('test.devis')::uuid), 110000::bigint, 'solde avant : le devis signé');
select throws_ok(format($$ select public.record_quote_signature(%L, now(), 'x.pdf', 'y.pdf') $$,
  current_setting('test.sig1')::jsonb ->> 'request_id'), '22023', 'Procédure de signature introuvable',
  'une signature d''avenant ne passe jamais pour celle du devis');
select is(public.record_amendment_signature((current_setting('test.sig1')::jsonb ->> 'request_id')::uuid, now(),
  'e2344000/avenant-1-signe.pdf', 'e2344000/avenant-1-preuve.pdf'), 'signe', 'avenant signé');
select is(public.record_amendment_signature((current_setting('test.sig1')::jsonb ->> 'request_id')::uuid, now(),
  'e2344000/avenant-1-signe.pdf', 'e2344000/avenant-1-preuve.pdf'), 'deja_signe', 'idempotent');
select is(app.quote_balance(current_setting('test.devis')::uuid), 135520::bigint, 'solde : + 255,20 €');
select is((select count(*)::int from public.chantier_work_slots where chantier_id = current_setting('test.chantier')::uuid),
  current_setting('test.jours')::int + 2,
  'planning : deux jours ouvrés ajoutés');
select is((select count(*)::int from public.chantier_work_slots where chantier_id = current_setting('test.chantier')::uuid
  and extract(isodow from starts_at at time zone 'Europe/Paris') > 5), 0, 'planning : pas de week-end');
select results_eq(
  $$ select (select status::text from public.chantiers where id = current_setting('test.chantier')::uuid),
       (select count(*)::int from public.chantier_events where chantier_id = current_setting('test.chantier')::uuid and event::text = 'avenant_signe'),
       (select count(*)::int from public.notifications where user_id = 'e2342000-0000-4000-8000-000000000001' and type::text = 'avenant_signe'),
       (select count(*)::int from public.notifications where user_id = 'e2342000-0000-4000-8000-000000000001' and type::text = 'avenant_refuse'),
       (select (data ? 'montant_ttc') from public.notifications where user_id = 'e2342000-0000-4000-8000-000000000003' and type::text = 'avenant_signe') $$,
  $$ values ('devis_signe'::text, 1, 1, 1, false) $$,
  'chantier inchangé, journal, artisan prévenu (signé, refusé), chef prévenu sans montant');

-- Moins-value seule, signée sur place : le solde baisse, un jour de travaux retiré.
select pg_temp.connecter('e2342000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.av4', public.artisan_save_amendment(null, current_setting('test.chantier')::uuid,
  current_setting('test.moins')::jsonb, -1)::text, true);
select lives_ok(format('select public.artisan_send_amendment(%L)', current_setting('test.av4')), 'moins-value envoyée (n° 4)');
select throws_ok(format('select public.artisan_start_onsite_amendment_signature(%L, %L)', current_setting('test.av4'),
  '{"document":true,"cgu_prestataire":true}'), '22023', 'Le client doit cocher toutes les cases pour signer',
  'sur place, chez un particulier : rétractation obligatoire');
select set_config('test.sig4', public.artisan_start_onsite_amendment_signature(current_setting('test.av4')::uuid,
  '{"document":true,"cgu_prestataire":true,"retractation":true}')::text, true);
reset role;
select is(public.record_amendment_signature((current_setting('test.sig4')::jsonb ->> 'request_id')::uuid, now(),
  'e2344000/avenant-4-signe.pdf', 'e2344000/avenant-4-preuve.pdf'), 'signe', 'moins-value signée');
select is(app.quote_balance(current_setting('test.devis')::uuid), 124520::bigint, 'moins-value seule : le solde baisse de 110 €');
select is((select count(*)::int from public.chantier_work_slots where chantier_id = current_setting('test.chantier')::uuid),
  current_setting('test.jours')::int + 1,
  'planning : un jour retiré');
select is(app.contract_vat(current_setting('test.devis')::uuid),
  '[{"rateBp":1000,"baseHtCents":113200,"tvaCents":11320}]'::jsonb, 'TVA du contrat : devis + avenants signés');

-- ---------- Après la réception : plus d'avenant ; facture de solde avec les avenants ----------
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'receptionne' where id = current_setting('test.chantier')::uuid;
select set_config('menao.transition_chantier', '', true);
set local role authenticated;
select throws_ok(format('select public.artisan_save_amendment(null, %L, %L, 0)', current_setting('test.chantier'),
  current_setting('test.lignes')), '22023',
  'Un avenant se fait entre la signature du devis et la réception des travaux', 'avenant interdit après la réception');
select throws_ok(format('select public.artisan_send_amendment(%L)', current_setting('test.av_chef')), '22023',
  'Un avenant se fait entre la signature du devis et la réception des travaux', 'envoi interdit après la réception');
select set_config('test.solde', public.artisan_record_settlement('e2349000-0000-4000-8000-000000000001',
  current_setting('test.chantier')::uuid, 'solde', 'virement', current_date)::text, true);
select is((current_setting('test.solde')::jsonb ->> 'amount_cents')::bigint, 124520::bigint, 'solde réglé : devis + avenants signés');
reset role;
select results_eq(
  $$ select total_ttc_cents, vat_breakdown, jsonb_array_length(document -> 'amendments'),
       (document ->> 'contract_total_ttc_cents')::bigint,
       (select array_agg((x ->> 'numero')::int order by (x ->> 'numero')::int) from jsonb_array_elements(document -> 'amendments') x)
     from public.invoices where id = (current_setting('test.solde')::jsonb ->> 'invoice_id')::uuid $$,
  $$ values (124520::bigint, '[{"rateBp":1000,"baseHtCents":113200,"tvaCents":11320}]'::jsonb, 2, 124520::bigint, array[1, 4]) $$,
  'facture de solde : TVA et total du contrat, avenants signés repris');

-- ---------- Client du carnet : par le lien du devis signé ----------
select pg_temp.connecter('e2342000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple","email":"helene234@example.test"}')::text, true);
select set_config('test.chantier_c', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Cuisine')::text, true);
select set_config('test.devis_c', public.artisan_save_quote_draft(current_setting('test.chantier_c')::uuid, $j$[
  {"type":"autre","designation":"Peinture","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":100000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2, false, 0)', current_setting('test.devis_c'), current_date + 10),
  'devis du carnet envoyé');
select set_config('test.jeton', public.artisan_quote_link(current_setting('test.devis_c')::uuid), true);
reset role;
select public.transition_chantier(current_setting('test.chantier_c')::uuid, 'devis_signe');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = artisan_id || '/signe.pdf' where id = current_setting('test.devis_c')::uuid;
set local role authenticated;
select set_config('test.av_c', public.artisan_save_amendment(null, current_setting('test.chantier_c')::uuid,
  current_setting('test.lignes')::jsonb, 0)::text, true);
select lives_ok(format('select public.artisan_send_amendment(%L)', current_setting('test.av_c')), 'avenant du carnet envoyé (n° 1)');
reset role;
select results_eq(
  $$ select data ->> 'moment', data ->> 'lien' ~ '^[0-9a-f]{64}$', (data ->> 'avenant')::int
     from public.notifications where client_id = current_setting('test.client')::uuid and data ->> 'moment' = 'avenant' $$,
  $$ values ('avenant'::text, true, 1) $$, 'client du carnet : e-mail avec un lien du devis signé');
set local role anon;
select is(jsonb_array_length(public.client_amendments(current_setting('test.jeton'))), 1,
  'le lien du devis, valable après la signature, montre l''avenant');
select is(public.client_amendments(repeat('0', 64)), '[]'::jsonb, 'jeton inconnu : rien');
select is(public.client_amendment_document(current_setting('test.jeton'), current_setting('test.av1')::uuid), null,
  'un avenant d''un autre devis : rien');
select ok(public.client_amendment_document(current_setting('test.jeton'), current_setting('test.av_c')::uuid)
  #>> '{amendment,total_ttc_cents}' = '25520', 'document de l''avenant par le lien');
select set_config('test.sig_c', public.client_start_amendment_signature(current_setting('test.jeton'),
  current_setting('test.av_c')::uuid, '{"document":true,"cgu_prestataire":true}')::text, true);
select is(current_setting('test.sig_c')::jsonb #>> '{signer,email}', 'helene234@example.test', 'signataire : le client du carnet');
select throws_ok(format('select public.client_refuse_amendment(%L, %L)', repeat('0', 64), current_setting('test.av_c')),
  '42501', 'Lien introuvable ou expiré', 'refus : jeton vérifié');
reset role;
select is(public.record_amendment_signature((current_setting('test.sig_c')::jsonb ->> 'request_id')::uuid, now(),
  'e2344000/c-signe.pdf', 'e2344000/c-preuve.pdf'), 'signe', 'avenant du carnet signé');
select is((select count(*)::int from public.notifications where client_id = current_setting('test.client')::uuid
  and data ->> 'moment' = 'avenant_signe'), 1, 'client du carnet : e-mail de l''avenant signé');

select * from finish();
rollback;
