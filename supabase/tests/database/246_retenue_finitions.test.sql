-- Finitions de la retenue de garantie (F-308, ADR 0500) : retenue par défaut dans les réglages de
-- devis (valeurs limitées, reprise par un nouveau devis, pas par une nouvelle version), et « Payer la
-- retenue » depuis l'espace du particulier (une fois réclamée, jamais bloquée par une réserve, droits
-- de chaque rôle). Données fictives (e246…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2461000-0000-4000-8000-000000000001', 'rg246.a@example.test', false, now(), '{}', '{"first_name":"Camille","last_name":"Exemple"}'),
  ('e2461000-0000-4000-8000-000000000002', 'rg246.b@example.test', false, now(), '{}', '{"first_name":"Alex","last_name":"Exemple"}'),
  ('e2462000-0000-4000-8000-000000000001', 'rg246.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2462000-0000-4000-8000-000000000002', 'rg246.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id, assujetti_tva) values
  ('e2464000-0000-4000-8000-000000000001', 'e2462000-0000-4000-8000-000000000001', 'valide', '00000002600013',
   'ARTISAN 246', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'acct_e246', true),
  ('e2464000-0000-4000-8000-000000000002', 'e2462000-0000-4000-8000-000000000002', 'valide', '00000001800010',
   'AUTRE 246', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, 'acct_e246b', true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status)
values ('e2464000-0000-4000-8000-000000000001', 'decennale', 'e2464000/decennale.pdf', 'application/pdf', 1000,
  current_date + 200, 'DEC-246', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2465000-0000-4000-8000-000000000001', 'e2461000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Ajouter des prises.', 'Installation de prises', 'electricien', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now()),
  ('e2465000-0000-4000-8000-000000000002', 'e2461000-0000-4000-8000-000000000002', 'demande_envoyee',
   'Remplacer le tableau.', 'Tableau électrique', 'electricien', '06088', 'Nice', '06000',
   '2 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2466000-0000-4000-8000-000000000001', 'e2465000-0000-4000-8000-000000000001',
   'e2464000-0000-4000-8000-000000000001', 'e2461000-0000-4000-8000-000000000001', '+33612345678'),
  ('e2466000-0000-4000-8000-000000000002', 'e2465000-0000-4000-8000-000000000002',
   'e2464000-0000-4000-8000-000000000001', 'e2461000-0000-4000-8000-000000000002', '+33612345679');

-- ---------- 1. Retenue par défaut : valeurs limitées, droits ----------
select pg_temp.connecter('e2462000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ insert into public.artisan_pricing_settings (artisan_id, default_retention_mode)
    values ('e2464000-0000-4000-8000-000000000001', 'retenue') $$,
  '23514', null, 'retenue sans taux refusée');
select throws_ok($$ insert into public.artisan_pricing_settings (artisan_id, default_retention_mode, default_retention_percent)
    values ('e2464000-0000-4000-8000-000000000001', 'retenue', 6) $$,
  '23514', null, 'plus de 5 % refusé');
select throws_ok($$ insert into public.artisan_pricing_settings (artisan_id, default_retention_mode, default_retention_percent)
    values ('e2464000-0000-4000-8000-000000000001', 'caution', 5) $$,
  '23514', null, 'caution avec un taux refusée');
select throws_ok($$ insert into public.artisan_pricing_settings (artisan_id, default_retention_mode)
    values ('e2464000-0000-4000-8000-000000000001', 'autre') $$,
  '23514', null, 'mode inconnu refusé');
select lives_ok($$ insert into public.artisan_pricing_settings (artisan_id, default_retention_mode, default_retention_percent)
    values ('e2464000-0000-4000-8000-000000000001', 'retenue', 5) $$,
  'le patron règle une retenue de 5 % par défaut');
select throws_ok($$ insert into public.artisan_pricing_settings (artisan_id, default_retention_mode)
    values ('e2464000-0000-4000-8000-000000000002', 'caution') $$,
  '42501', null, 'pas de réglage pour une autre entreprise');
select pg_temp.connecter('e2462000-0000-4000-8000-000000000002', 'artisan');
select is_empty($$ select 1 from public.artisan_pricing_settings where default_retention_mode is not null $$,
  'autre artisan : réglage invisible');
reset role;

-- ---------- 2. Nouveau devis : l'option par défaut ; nouvelle version : rien d'imposé ----------
select pg_temp.connecter('e2462000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.chantier', public.artisan_fix_appointment('e2466000-0000-4000-8000-000000000001',
  current_date + 2, '10:00')::text, true);
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"materiel","designation":"Prise de courant","quantityMilli":4000,"unit":"u","unitPriceHtCents":2250,"vatRateBp":1000},
  {"type":"main_oeuvre","designation":"Pose","quantityMilli":3000,"unit":"h","unitPriceHtCents":5500,"vatRateBp":1000},
  {"type":"autre","designation":"Déplacement","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":4500,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select results_eq(format($$ select retention_mode, retention_percent from public.quotes where id = %L $$,
    current_setting('test.devis')),
  $$ values ('retenue'::text, 5::smallint) $$, 'nouveau devis : retenue de 5 % reprise des réglages');
select lives_ok(format($$ select public.artisan_set_quote_retention(%L, null, null) $$, current_setting('test.devis')),
  'l''artisan peut l''éteindre sur ce devis');
select is((select retention_mode from public.quotes where id = current_setting('test.devis')::uuid), null,
  'éteinte sur ce devis seulement');
select lives_ok(format($$ select public.artisan_set_quote_retention(%L, 'retenue', 5) $$, current_setting('test.devis')),
  'rallumée');
select set_config('test.chantier_b', public.artisan_fix_appointment('e2466000-0000-4000-8000-000000000002',
  current_date + 3, '10:00')::text, true);
insert into public.quotes (chantier_id, artisan_id, version, supersedes_id)
values (current_setting('test.chantier_b')::uuid, 'e2464000-0000-4000-8000-000000000001', 99,
  current_setting('test.devis')::uuid);
select is((select retention_mode from public.quotes where version = 99
    and chantier_id = current_setting('test.chantier_b')::uuid), null,
  'nouvelle version : l''option du devis d''origine, pas le réglage');
delete from public.quotes where version = 99 and chantier_id = current_setting('test.chantier_b')::uuid;
update public.artisan_pricing_settings set default_retention_mode = 'caution', default_retention_percent = null
where artisan_id = 'e2464000-0000-4000-8000-000000000001';
select set_config('test.devis_b', public.artisan_save_quote_draft(current_setting('test.chantier_b')::uuid, $j$[
  {"type":"autre","designation":"Tableau","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":100000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select results_eq(format($$ select retention_mode, retention_percent from public.quotes where id = %L $$,
    current_setting('test.devis_b')),
  $$ values ('caution'::text, null::smallint) $$, 'réglage « caution » : mention sur le nouveau devis');

-- ---------- 3. Payer la retenue depuis l'espace : devis de 330 € signé, 5 % = 16,50 € ----------
select pg_temp.connecter('e2462000-0000-4000-8000-000000000001', 'artisan');
select public.artisan_send_quote(current_setting('test.devis')::uuid, 30, current_date + 10, 2);
select public.transition_chantier(current_setting('test.chantier')::uuid, 'devis_signe');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = artisan_id || '/signe.pdf'
where id = current_setting('test.devis')::uuid;
select pg_temp.connecter('e2461000-0000-4000-8000-000000000001', 'particulier');
select public.particulier_start_deposit(current_setting('test.devis')::uuid);
select public.record_payment(current_setting('test.devis')::uuid, 'acompte', 'acct_e246', 'cs_e246a', 'pi_e246a', 9900, 'paye');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'date_confirmee', '{}');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'demarrage', '{}');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'fin_declaree', '{}');
select public.transition_chantier(current_setting('test.chantier')::uuid, 'pv_sans_reserves', '{}');

select pg_temp.connecter('e2461000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select throws_ok(format('select public.particulier_start_retention(%L)', current_setting('test.chantier')),
  '22023', 'Aucune retenue de garantie n''est à payer pour ce chantier', 'rien à payer avant la retenue');
select is((public.particulier_start_balance(current_setting('test.chantier')::uuid) ->> 'amount_cents')::bigint,
  21450::bigint, 'solde net : 231 − 16,50 = 214,50 €');
select is((select balance_cents from public.particulier_chantiers(current_setting('test.chantier')::uuid)),
  21450::bigint, 'solde affiché au particulier : le net débité, pas le brut');
reset role;
select public.record_payment(current_setting('test.devis')::uuid, 'solde', 'acct_e246', 'cs_e246b', 'pi_e246b', 21450, 'paye');
select is((select retention_cents from public.invoices i join public.payments p on p.id = i.payment_id
    where p.quote_id = current_setting('test.devis')::uuid and p.kind = 'solde'), 1650::bigint,
  'facture de solde : 16,50 € retenus');

select pg_temp.connecter('e2461000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select throws_ok(format('select public.particulier_start_retention(%L)', current_setting('test.chantier')),
  '22023', 'Aucune retenue de garantie n''est à payer pour ce chantier', 'pas avant la réclamation');
reset role;
update public.chantier_retentions set received_on = current_date - 366
where chantier_id = current_setting('test.chantier')::uuid;
select pg_temp.connecter('e2462000-0000-4000-8000-000000000001', 'artisan');
select public.artisan_claim_retention(current_setting('test.chantier')::uuid);

select pg_temp.connecter('e2461000-0000-4000-8000-000000000002', 'particulier');
set local role authenticated;
select throws_ok(format('select public.particulier_start_retention(%L)', current_setting('test.chantier')),
  '42501', 'Chantier introuvable', 'pas sur le chantier d''un autre particulier');
select pg_temp.connecter('e2462000-0000-4000-8000-000000000001', 'artisan');
select throws_ok(format('select public.particulier_start_retention(%L)', current_setting('test.chantier')),
  '42501', 'Chantier introuvable', 'pas pour l''artisan');
reset role;
set local role anon;
select throws_ok(format('select public.particulier_start_retention(%L)', current_setting('test.chantier')),
  '42501', null, 'pas pour anon');
reset role;

select pg_temp.connecter('e2461000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select lives_ok(format($$ select public.particulier_report_retention_reserve(%L, %L) $$,
  current_setting('test.chantier'), 'La prise du salon ne marche pas.'), 'réserve signalée');
select throws_ok(format('select public.particulier_start_retention(%L)', current_setting('test.chantier')),
  '22023', 'Une réserve est en cours : la retenue se paiera une fois la réserve levée', 'réserve : rien à payer');
select pg_temp.connecter('e2462000-0000-4000-8000-000000000001', 'artisan');
select lives_ok(format('select public.artisan_lift_retention_reserve(%L)', current_setting('test.chantier')),
  'réserve levée');
select pg_temp.connecter('e2461000-0000-4000-8000-000000000001', 'particulier');
select set_config('test.debut', public.particulier_start_retention(current_setting('test.chantier')::uuid)::text, true);
select results_eq(
  $$ select (v ->> 'amount_cents')::bigint, v ->> 'stripe_account_id', v ->> 'numero' is not null
     from (select current_setting('test.debut')::jsonb as v) x $$,
  $$ values (1650::bigint, 'acct_e246'::text, true) $$, 'paiement ouvert : 16,50 € sur le compte de l''artisan');
select is((public.particulier_start_retention(current_setting('test.chantier')::uuid) ->> 'payment_id'),
  current_setting('test.debut')::jsonb ->> 'payment_id', 'rejoué : le même paiement');
reset role;
select results_eq(
  $$ select kind::text, status::text, amount_cents from public.payments
     where quote_id = current_setting('test.devis')::uuid and kind::text = 'retenue' $$,
  $$ values ('retenue'::text, 'en_attente'::text, 1650::bigint) $$, 'un seul paiement de retenue en attente');
select public.record_payment(current_setting('test.devis')::uuid, 'retenue', 'acct_e246', 'cs_e246c', 'pi_e246c', 1650, 'paye');
select is(app.chantier_retention_of(current_setting('test.chantier')::uuid) ->> 'state', 'payee', 'retenue payée');
select pg_temp.connecter('e2461000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select throws_ok(format('select public.particulier_start_retention(%L)', current_setting('test.chantier')),
  '22023', 'Aucune retenue de garantie n''est à payer pour ce chantier', 'payée : plus rien à payer');
reset role;

select * from finish();
rollback;
