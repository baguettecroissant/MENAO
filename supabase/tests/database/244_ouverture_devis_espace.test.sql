-- F-306 (ADR 0498) : ouverture du devis d'une demande MENAO par le particulier, dans son espace.
-- Seul le particulier du chantier compte, pour un devis envoyé ; ni un autre compte, ni le
-- support, ni l'anonyme. Lu par l'entreprise du devis (fiche du chantier, liste des devis), jamais
-- par le particulier. Données fictives (e244…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2441000-0000-4000-8000-000000000001', 'ouv244.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie"}'),
  ('e2441000-0000-4000-8000-000000000002', 'ouv244.autre@example.test', false, now(), '{}', '{"first_name":"Alex"}'),
  ('e2442000-0000-4000-8000-000000000001', 'ouv244.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2442000-0000-4000-8000-000000000002', 'ouv244.artisan2@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', case when app_role = 'support' then 'aal2' else 'aal1' end, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2444000-0000-4000-8000-000000000001', 'e2442000-0000-4000-8000-000000000001', 'valide', '00000002440006',
   'RENOVATION 244', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2444000-0000-4000-8000-000000000002', 'e2442000-0000-4000-8000-000000000002', 'valide', '00000002440014',
   'AUTRE 244', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2444000-0000-4000-8000-000000000001', 'decennale', 'e2444000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-244', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2445000-0000-4000-8000-000000000001', 'e2441000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Rénover la salle de bains.', 'Salle de bains', 'plombier', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2446000-0000-4000-8000-000000000001', 'e2445000-0000-4000-8000-000000000001',
   'e2444000-0000-4000-8000-000000000001', 'e2441000-0000-4000-8000-000000000001', '+33612345678');

select pg_temp.connecter('e2442000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.chantier',
  public.artisan_fix_appointment('e2446000-0000-4000-8000-000000000001', current_date + 2, '10:00')::text, true);
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"autre","designation":"Pose d'une vasque","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":50000,"vatRateBp":1000}
]$j$::jsonb)::text, true);

set local role authenticated;

-- ---------- Brouillon : rien ----------
select pg_temp.connecter('e2441000-0000-4000-8000-000000000001', 'particulier');
select lives_ok(format('select public.particulier_quote_opened(%L)', current_setting('test.devis')),
  'brouillon ouvert : sans erreur');
reset role;
select is((select count(*)::int from public.quote_space_opens), 0, 'un brouillon ne compte pas');
set local role authenticated;

-- ---------- Devis envoyé ----------
select pg_temp.connecter('e2442000-0000-4000-8000-000000000001', 'artisan');
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.devis'), current_date + 10),
  'devis envoyé');
select is(public.artisan_chantier_detail(current_setting('test.chantier')::uuid) #>> '{liens,open_count}', '0',
  'fiche : devis envoyé, pas encore ouvert');
select is(public.artisan_chantier_detail(current_setting('test.chantier')::uuid) #>> '{liens,quote_id}',
  current_setting('test.devis'), 'fiche : le devis suivi');
select lives_ok(format('select public.particulier_quote_opened(%L)', current_setting('test.devis')),
  'l''artisan ouvre le devis : sans erreur');

select pg_temp.connecter('e2441000-0000-4000-8000-000000000002', 'particulier');
select lives_ok(format('select public.particulier_quote_opened(%L)', current_setting('test.devis')),
  'un autre particulier : sans erreur');
-- Le support connecté avec le compte du particulier ne compte pas non plus.
select pg_temp.connecter('e2441000-0000-4000-8000-000000000001', 'support');
select lives_ok(format('select public.particulier_quote_opened(%L)', current_setting('test.devis')),
  'support : sans erreur');
reset role;
select is((select count(*)::int from public.quote_space_opens), 0,
  'ni l''artisan, ni un autre particulier, ni le support ne comptent');
set local role authenticated;

select pg_temp.connecter('e2441000-0000-4000-8000-000000000001', 'particulier');
select lives_ok(format('select public.particulier_quote_opened(%L)', current_setting('test.devis')), 'ouverture 1');
select lives_ok(format('select public.particulier_quote_opened(%L)', current_setting('test.devis')),
  'second appel aussitôt');
select is((select count(*)::int from public.quote_space_opens), 0, 'le particulier ne lit pas le suivi');
select throws_ok(format($$ insert into public.quote_space_opens (quote_id, artisan_id) values (%L, %L) $$,
  current_setting('test.devis'), 'e2444000-0000-4000-8000-000000000001'), '42501', null,
  'ni ne l''écrit directement');
reset role;
select results_eq(
  $$ select open_count, opened_at is not null, last_opened_at is not null from public.quote_space_opens
     where quote_id = current_setting('test.devis')::uuid $$,
  $$ values (1, true, true) $$, 'première ouverture enregistrée, le second appel aussitôt ne compte pas');
update public.quote_space_opens set opened_at = now() - interval '1 hour', last_opened_at = now() - interval '1 hour'
where quote_id = current_setting('test.devis')::uuid;
set local role authenticated;
select lives_ok(format('select public.particulier_quote_opened(%L)', current_setting('test.devis')), 'ouverture 2');

-- ---------- Lu par l'entreprise ----------
select pg_temp.connecter('e2442000-0000-4000-8000-000000000001', 'artisan');
select is((select open_count from public.quote_space_opens), 2, 'l''entreprise lit le suivi');
select is(public.artisan_chantier_detail(current_setting('test.chantier')::uuid) #>> '{liens,open_count}', '2',
  'fiche du chantier : 2 ouvertures');
select ok((public.artisan_chantier_detail(current_setting('test.chantier')::uuid) #>> '{liens,opened_at}')::timestamptz
  < (public.artisan_chantier_detail(current_setting('test.chantier')::uuid) #>> '{liens,last_opened_at}')::timestamptz,
  'fiche : première et dernière ouverture');
select results_eq(
  $$ select open_count, last_opened_at is not null from public.artisan_quotes()
     where quote_id = current_setting('test.devis')::uuid $$,
  $$ values (2, true) $$, 'liste des devis : ouvertures du devis');
select pg_temp.connecter('e2442000-0000-4000-8000-000000000002', 'artisan');
select is((select count(*)::int from public.quote_space_opens), 0, 'un autre artisan ne lit rien');

-- ---------- Devis envoyé avant le suivi : pas de « Pas encore ouvert » ----------
reset role;
delete from public.quote_space_opens;
update public.quotes set sent_at = app.quote_space_opens_since() - interval '1 day'
where id = current_setting('test.devis')::uuid;
set local role authenticated;
select pg_temp.connecter('e2442000-0000-4000-8000-000000000001', 'artisan');
select is(public.artisan_chantier_detail(current_setting('test.chantier')::uuid) -> 'liens', 'null'::jsonb,
  'devis MENAO envoyé avant le suivi : pas de suivi');
select is((select open_count from public.artisan_quotes() where quote_id = current_setting('test.devis')::uuid), null::integer,
  'liste : pas de suivi non plus');

-- ---------- Anonyme ----------
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok(format('select public.particulier_quote_opened(%L)', current_setting('test.devis')), '42501', null,
  'l''anonyme ne peut pas appeler la fonction');

select * from finish();
rollback;
