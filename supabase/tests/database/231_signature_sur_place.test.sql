-- Lot 111 · D (F-289, ADR 0484) : signature du devis sur place, sur le téléphone de l'artisan,
-- pour un client du carnet (particulier ou professionnel) ou un client venu par MENAO.
-- Données fictives (e231…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2311000-0000-4000-8000-000000000001', 'place231.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie","last_name":"Exemple"}'),
  ('e2312000-0000-4000-8000-000000000001', 'place231.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2312000-0000-4000-8000-000000000002', 'place231.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2314000-0000-4000-8000-000000000001', 'e2312000-0000-4000-8000-000000000001', 'valide', '00000002700003',
   'RENOVATION 231', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2314000-0000-4000-8000-000000000002', 'e2312000-0000-4000-8000-000000000002', 'valide', '00000001900000',
   'AUTRE 231', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2314000-0000-4000-8000-000000000001', 'decennale', 'e2314000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-231', 'Assurances Exemple', 'France métropolitaine', 'valide');
-- Premium : clients professionnels du carnet.
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2314000-0000-4000-8000-000000000001', 'premium', 'cus_e231', 'sub_e231', 'active');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2315000-0000-4000-8000-000000000001', 'e2311000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Rénover la salle de bains.', 'Salle de bains', 'plombier', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2316000-0000-4000-8000-000000000001', 'e2315000-0000-4000-8000-000000000001',
   'e2314000-0000-4000-8000-000000000001', 'e2311000-0000-4000-8000-000000000001', '+33612345678');

select pg_temp.connecter('e2312000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.menao',
  public.artisan_fix_appointment('e2316000-0000-4000-8000-000000000001', current_date + 2, '10:00')::text, true);
set local role authenticated;

-- Trois devis envoyés : client du carnet sans e-mail, client professionnel, client MENAO.
create function pg_temp.devis(p_chantier uuid) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := public.artisan_save_quote_draft(p_chantier, $j$[
    {"type":"autre","designation":"Peinture","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":100000,"vatRateBp":1000}
  ]$j$::jsonb);
  perform public.artisan_send_quote(v, 30, current_date + 10, 2, false, 0);
  return v;
end $$;
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple"}')::text, true);
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Séjour')::text, true);
select set_config('test.devis', pg_temp.devis(current_setting('test.chantier')::uuid)::text, true);
select set_config('test.pro', public.artisan_save_client(null,
  '{"kind":"pro","company_name":"SCI EXEMPLE","siren":"123456789","first_name":"Marc","last_name":"Exemple","email":"sci231@example.test"}')::text, true);
select set_config('test.chantier_pro', public.artisan_create_client_chantier(
  current_setting('test.pro')::uuid, 'Bureaux')::text, true);
select set_config('test.devis_pro', pg_temp.devis(current_setting('test.chantier_pro')::uuid)::text, true);
select set_config('test.devis_menao', pg_temp.devis(current_setting('test.menao')::uuid)::text, true);
select is((select count(*)::int from public.quotes q join public.chantiers c on c.id = q.chantier_id
  where q.artisan_id = 'e2314000-0000-4000-8000-000000000001' and q.status = 'envoye' and c.status = 'devis_envoye'),
  3, 'trois devis envoyés');

-- ---------- Client du carnet, particulier ----------
select set_config('test.cases', '{"document":true,"cgu_prestataire":true,"echeancier":true,"retractation":true}', true);
select throws_ok(format('select public.artisan_start_onsite_signature(%L, %L)', current_setting('test.devis'),
  '{"document":true,"cgu_prestataire":true,"echeancier":true}'), '22023',
  'Le client doit cocher toutes les cases pour signer', 'particulier : la rétractation est une case obligatoire');
select throws_ok(format('select public.artisan_start_onsite_signature(%L, %L)', current_setting('test.devis'),
  current_setting('test.cases')), '22023',
  'Indiquez l''adresse e-mail du client : il y reçoit le code et le devis signé', 'e-mail demandé s''il manque');

-- Une signature par lien déjà ouverte est remplacée.
reset role;
insert into public.signature_requests (quote_id, consents, signing_url)
values (current_setting('test.devis')::uuid, '{"par":"lien"}', 'https://example.test/s/lien');
set local role authenticated;
select set_config('test.sig', public.artisan_start_onsite_signature(current_setting('test.devis')::uuid,
  current_setting('test.cases')::jsonb, ' Helene231@Example.test ')::text, true);
select results_eq(
  $$ select current_setting('test.sig')::jsonb #>> '{signer,email}', current_setting('test.sig')::jsonb #>> '{signer,name}',
       (current_setting('test.sig')::jsonb ->> 'retractation')::boolean,
       current_setting('test.sig')::jsonb ->> 'chantier_id' $$,
  format($$ values ('helene231@example.test'::text, 'Hélène Exemple'::text, true, %L::text) $$, current_setting('test.chantier')),
  'signataire : le client, e-mail noté dans le carnet');
reset role;
select is((select email from public.clients where id = current_setting('test.client')::uuid), 'helene231@example.test',
  'e-mail gardé dans le carnet');
select results_eq(
  $$ select status::text, consents ->> 'par', (consents ->> 'hors_etablissement')::boolean, signing_url is null
     from public.signature_requests where quote_id = current_setting('test.devis')::uuid order by created_at, status $$,
  $$ values ('abandonnee'::text, 'lien'::text, null::boolean, false), ('en_attente', 'sur_place', true, true) $$,
  'la signature par lien est abandonnée, la signature sur place ouverte');
select lives_ok(format($$ select public.record_quote_signature(%L, now(), 'e2314000/signe.pdf', 'e2314000/preuve.pdf') $$,
  current_setting('test.sig')::jsonb ->> 'request_id'), 'signature enregistrée (webhook)');
select results_eq(
  $$ select q.status::text, c.status::text from public.quotes q join public.chantiers c on c.id = q.chantier_id
     where q.id = current_setting('test.devis')::uuid $$,
  $$ values ('signe'::text, 'devis_signe'::text) $$, 'devis signé, chantier à l''étape suivante');
set local role authenticated;
select throws_ok(format('select public.artisan_start_onsite_signature(%L, %L)', current_setting('test.devis'),
  current_setting('test.cases')), '22023', 'Ce devis ne peut plus être signé', 'pas deux fois');

-- ---------- Client professionnel du carnet ----------
select ok((public.artisan_start_onsite_signature(current_setting('test.devis_pro')::uuid,
  '{"document":true,"cgu_prestataire":true,"echeancier":true}') ->> 'retractation') = 'false',
  'professionnel : pas de rétractation');

-- ---------- Client venu par MENAO ----------
select throws_ok(format('select public.artisan_start_onsite_signature(%L, %L)', current_setting('test.devis_menao'),
  current_setting('test.cases')), '22023', 'Le client doit cocher toutes les cases pour signer',
  'client MENAO : il accepte aussi les conditions de MENAO');
select set_config('test.sig_menao', public.artisan_start_onsite_signature(current_setting('test.devis_menao')::uuid,
  '{"document":true,"cgu_prestataire":true,"echeancier":true,"retractation":true,"cgu_menao":true}')::text, true);
select results_eq(
  $$ select current_setting('test.sig_menao')::jsonb #>> '{signer,email}', current_setting('test.sig_menao')::jsonb #>> '{signer,phone}' $$,
  $$ values ('place231.particulier@example.test'::text, '+33612345678'::text) $$,
  'signataire : le particulier MENAO, son téléphone de demande');

-- ---------- Garde-fous ----------
select pg_temp.connecter('e2312000-0000-4000-8000-000000000002', 'artisan');
select throws_ok(format('select public.artisan_start_onsite_signature(%L, %L)', current_setting('test.devis_menao'),
  current_setting('test.cases')), '42501', 'Devis introuvable', 'un autre artisan ne peut rien ouvrir');
select pg_temp.connecter('e2311000-0000-4000-8000-000000000001', 'particulier');
select throws_ok(format('select public.artisan_start_onsite_signature(%L, %L)', current_setting('test.devis_menao'),
  current_setting('test.cases')), '42501', null, 'ni le particulier lui-même');
set local role anon;
select throws_ok(format('select public.artisan_start_onsite_signature(%L, %L)', current_setting('test.devis_menao'),
  current_setting('test.cases')), '42501', null, 'ni un anonyme');

select * from finish();
rollback;
