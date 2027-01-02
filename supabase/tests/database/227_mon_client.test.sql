-- Lot 111 · B (F-285, ADR 0480) : « Mon client ». Carnet de clients (pro : toutes les formules, F-517),
-- chantier d'origine « client » sans demande ni particulier, devis envoyé par lien sécurisé
-- (empreinte seule, suivi d'ouverture), signé ou refusé sans compte, e-mails par la file des
-- notifications, relances réglables. Les chantiers MENAO gardent leurs trois liens.
-- Données fictives (e227…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2271000-0000-4000-8000-000000000001', 'moncli227.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie","last_name":"Exemple"}'),
  ('e2272000-0000-4000-8000-000000000001', 'moncli227.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2272000-0000-4000-8000-000000000002', 'moncli227.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
create function pg_temp.anonyme() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2274000-0000-4000-8000-000000000001', 'e2272000-0000-4000-8000-000000000001', 'valide', '00000002700003',
   'RENOVATION 227', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2274000-0000-4000-8000-000000000002', 'e2272000-0000-4000-8000-000000000002', 'valide', '00000001900000',
   'AUTRE 227', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2274000-0000-4000-8000-000000000001', 'decennale', 'e2274000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-227', 'Assurances Exemple', 'France métropolitaine', 'valide');
-- Chantier MENAO de comparaison (demande acceptée).
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2275000-0000-4000-8000-000000000001', 'e2271000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Rénover la salle de bains.', 'Salle de bains', 'plombier', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2276000-0000-4000-8000-000000000001', 'e2275000-0000-4000-8000-000000000001',
   'e2274000-0000-4000-8000-000000000001', 'e2271000-0000-4000-8000-000000000001', '+33612345678');

select pg_temp.connecter('e2272000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.menao',
  public.artisan_fix_appointment('e2276000-0000-4000-8000-000000000001', current_date + 2, '10:00')::text, true);
select set_config('test.cases', '{"document":true,"cgu_prestataire":true,"echeancier":true}', true);

set local role authenticated;

-- ---------- Carnet ----------
select set_config('test.helene', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":" Hélène ","last_name":"Exemple","email":" Helene.Exemple@Example.test ","phone":"+33600000000","adresse":"3 rue des Fleurs","code_postal":"06000","ville_nom":"Nice"}')::text, true);
select results_eq(
  $$ select kind, first_name, email, ville_nom from public.clients where id = current_setting('test.helene')::uuid $$,
  $$ values ('particulier'::text, 'Hélène'::text, 'helene.exemple@example.test'::text, 'Nice'::text) $$,
  'particulier enregistré (espaces retirés, e-mail en minuscules)');
select throws_ok($$ select public.artisan_save_client(null, '{"kind":"particulier","email":"a@example.test"}') $$,
  '22023', 'Fiche client incomplète ou invalide (nom, e-mail, SIREN à 9 chiffres)', 'un particulier a un nom');
select throws_ok($$ select public.artisan_save_client(null, '{"kind":"particulier","last_name":"X","email":"pas-un-mail"}') $$,
  '22023', 'Fiche client incomplète ou invalide (nom, e-mail, SIREN à 9 chiffres)', 'e-mail contrôlé');
select throws_ok($$ select public.artisan_save_client(null, '{"kind":"pro","company_name":"SCI Les Oliviers","siren":"123456789"}') $$,
  '42501', 'Cette fonction est comprise dans les formules Premium et Ultimate.', 'client pro : aucune formule en cours');
select throws_ok($$ insert into public.clients (artisan_id, kind, last_name)
  values ('e2274000-0000-4000-8000-000000000001', 'particulier', 'Direct') $$,
  '42501', null, 'pas d''écriture directe dans le carnet');

reset role;
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status)
values ('e2274000-0000-4000-8000-000000000001', 'base', 'cus_227', 'sub_227', 'active');
set local role authenticated;
select set_config('test.sci', public.artisan_save_client(null,
  '{"kind":"pro","company_name":"SCI Les Oliviers","siren":"123 456 789","vat_number":"fr 00 123456789","first_name":"Nadia","last_name":"Exemple","adresse":"12 av. des Pins","code_postal":"06800","ville_nom":"Cagnes-sur-Mer"}')::text, true);
select results_eq(
  $$ select kind, company_name, siren, vat_number, email from public.clients where id = current_setting('test.sci')::uuid $$,
  $$ values ('pro'::text, 'SCI Les Oliviers'::text, '123456789'::text, 'FR00123456789'::text, null::text) $$,
  'client pro dès la formule Base (SIREN et TVA nettoyés)');
select throws_ok($$ select public.artisan_save_client(null, '{"kind":"pro","company_name":"X","siren":"12345"}') $$,
  '22023', 'Fiche client incomplète ou invalide (nom, e-mail, SIREN à 9 chiffres)', 'SIREN à 9 chiffres');

select pg_temp.connecter('e2272000-0000-4000-8000-000000000002', 'artisan');
select is((select count(*)::int from public.clients), 0, 'un autre artisan ne voit pas le carnet');
select throws_ok(format('select public.artisan_save_client(%L, %L)', current_setting('test.helene'), '{"last_name":"Pirate"}'),
  '42501', 'Client introuvable', 'ni ne le modifie');
select throws_ok(format('select public.artisan_create_client_chantier(%L, %L)', current_setting('test.helene'), 'Vol'),
  '42501', 'Client introuvable', 'ni ne crée de chantier pour lui');
select pg_temp.connecter('e2271000-0000-4000-8000-000000000001', 'particulier');
select is((select count(*)::int from public.clients), 0, 'un particulier ne voit pas de carnet');

-- ---------- Chantier « client » ----------
select pg_temp.connecter('e2272000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.helene')::uuid, '  Rénovation du séjour  ')::text, true);
select results_eq(
  $$ select origin, status::text, title, adresse, ville_nom, request_id, particulier_id, project_id
     from public.chantiers where id = current_setting('test.chantier')::uuid $$,
  $$ values ('client'::text, 'rdv_planifie'::text, 'Rénovation du séjour'::text, '3 rue des Fleurs'::text, 'Nice'::text,
     null::uuid, null::uuid, null::uuid) $$,
  'chantier client : étape du devis, adresse du client, sans demande ni particulier');
select results_eq(
  $$ select event::text, from_status::text, to_status::text from public.chantier_events
     where chantier_id = current_setting('test.chantier')::uuid $$,
  $$ values ('chantier_client'::text, 'demande_envoyee'::text, 'rdv_planifie'::text) $$,
  'création journalisée par transition_chantier()');
select throws_ok(format('select public.artisan_create_client_chantier(%L, %L)', current_setting('test.helene'), '  '),
  '22023', 'Donnez un titre au chantier (300 caractères au plus)', 'titre obligatoire');
select is((select origin from public.artisan_chantiers() where chantier_id = current_setting('test.chantier')::uuid), 'client',
  'dans la liste des chantiers, avec son origine');
select results_eq(
  $$ select client_first_name, client_last_name from public.artisan_chantiers() where chantier_id = current_setting('test.chantier')::uuid $$,
  $$ values ('Hélène'::text, 'Exemple'::text) $$, 'avec le nom du client du carnet');
select is(public.artisan_chantier_detail(current_setting('test.chantier')::uuid) #>> '{carnet,display_name}', 'Hélène Exemple',
  'fiche du chantier : client du carnet');
select is(public.artisan_chantier_detail(current_setting('test.chantier')::uuid) ->> 'origin', 'client', 'fiche : origine');
select is(public.artisan_chantier_detail(current_setting('test.chantier')::uuid) #>> '{client,email}', 'helene.exemple@example.test',
  'fiche : coordonnées du client');
select is(public.artisan_chantier_detail(current_setting('test.menao')::uuid) ->> 'origin', 'menao', 'chantier MENAO : origine menao');
select ok(public.artisan_chantier_detail(current_setting('test.menao')::uuid) ? 'description', 'chantier MENAO : détail de la demande inchangé');

reset role;
select throws_ok($$ insert into public.chantiers (artisan_id, title) values ('e2274000-0000-4000-8000-000000000001', 'Sans lien') $$,
  '23514', null, 'un chantier MENAO garde sa demande, son projet et son particulier');
select throws_ok(format($$ update public.chantiers set client_id = %L where id = %L $$, current_setting('test.sci'), current_setting('test.chantier')),
  '42501', 'Les parties d''un chantier ne changent pas', 'le client d''un chantier ne change pas');
set local role authenticated;

-- ---------- Devis envoyé par lien ----------
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"autre","designation":"Peinture du séjour","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":100000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 2)', current_setting('test.devis'), current_date + 10),
  'devis envoyé comme d''habitude');
select is((select status::text from public.chantiers where id = current_setting('test.chantier')::uuid), 'devis_envoye',
  'chantier au devis envoyé');
select is(public.quote_document(current_setting('test.devis')::uuid) -> 'client',
  '{"first_name":"Hélène","last_name":"Exemple","adresse":"3 rue des Fleurs","code_postal":"06000","ville_nom":"Nice"}'::jsonb,
  'document : client du carnet et son adresse');

reset role;
select is((select count(*)::int from public.notifications where user_id is null and client_id is null
  and data ->> 'chantier_id' = current_setting('test.chantier')), 0, 'aucune notification sans destinataire');
select results_eq(
  $$ select type::text, channel::text, data ->> 'moment', data ->> 'quote_id', (data ->> 'lien') ~ '^[0-9a-f]{64}$'
     from public.notifications where client_id = current_setting('test.helene')::uuid $$,
  format($$ values ('devis_client'::text, 'email'::text, 'envoi'::text, %L::text, true) $$, current_setting('test.devis')),
  'e-mail au client avec un lien');
select set_config('test.lien', (select data ->> 'lien' from public.notifications
  where client_id = current_setting('test.helene')::uuid), true);
select is((select count(*)::int from public.quote_links where token_hash = current_setting('test.lien')), 0,
  'le jeton n''est pas gardé en clair');
select is((select channel from public.quote_links where quote_id = current_setting('test.devis')::uuid), 'email',
  'seule son empreinte, liée au devis');
-- Seule la notification du client reste à envoyer (la file en a peut-être d'autres).
update public.notifications set status = 'envoyee' where status = 'a_envoyer' and client_id is null;
select results_eq(
  $$ select email, first_name from public.claim_notifications(100) where type = 'devis_client' $$,
  $$ values ('helene.exemple@example.test'::text, 'Hélène'::text) $$,
  'la file d''envoi trouve l''adresse du client');
select lives_ok($$ select public.complete_notification(id, true) from public.notifications where type = 'devis_client' $$,
  'e-mail envoyé');
select ok(not exists (select 1 from public.notifications where type = 'devis_client' and data ? 'lien'),
  'le jeton est effacé après l''envoi');
select is((select data ->> 'quote_id' from public.notifications where type = 'devis_client'), current_setting('test.devis'),
  'le reste de la notification est gardé');

-- ---------- Le client ouvre le lien ----------
select set_config('test.numero', (select numero from public.quotes where id = current_setting('test.devis')::uuid), true);
set local role anon;
select pg_temp.anonyme();
select is(public.client_quote_view('0000'), null, 'jeton inconnu : rien');
select is(public.client_quote_view(repeat('a', 64)), null, 'jeton bien formé mais inconnu : rien');
select is((public.client_quote_view(current_setting('test.lien'))) ->> 'can_answer', 'true', 'le client peut répondre');
select is((public.client_quote_view(current_setting('test.lien'))) #>> '{document,quote,numero}',
  current_setting('test.numero'), 'il voit son devis');
select is((public.client_quote_view(current_setting('test.lien'))) #>> '{artisan,email}', 'moncli227.artisan@example.test',
  'et comment joindre l''artisan');
reset role;
select is((select open_count from public.quote_links where quote_id = current_setting('test.devis')::uuid), 0,
  'lire le devis ne compte pas (aperçus des messageries)');
set local role anon;
select lives_ok(format('select public.client_quote_opened(%L)', current_setting('test.lien')), 'ouverture 1');
select lives_ok(format('select public.client_quote_opened(%L)', current_setting('test.lien')), 'ouverture 2');
select lives_ok(format('select public.client_quote_opened(%L)', current_setting('test.lien')), 'ouverture 3');
select lives_ok(format('select public.client_quote_opened(%L)', repeat('c', 64)), 'jeton inconnu : rien');
reset role;
select results_eq(
  $$ select open_count, opened_at is not null from public.quote_links where quote_id = current_setting('test.devis')::uuid $$,
  $$ values (3, true) $$, 'ouvertures comptées');
select pg_temp.connecter('e2272000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select ok(public.client_quote_view(current_setting('test.lien')) is not null, 'l''artisan peut vérifier le lien');
select lives_ok(format('select public.client_quote_opened(%L)', current_setting('test.lien')), 'ouverture par l''artisan');
select is(public.artisan_chantier_detail(current_setting('test.chantier')::uuid) #>> '{liens,open_count}', '3',
  'sans compter ses propres ouvertures');
select throws_ok(format('select public.artisan_resend_quote_email(%L)', current_setting('test.devis')),
  '22023', 'E-mail déjà envoyé il y a moins d''une heure', 'pas de renvoi en rafale');
select ok(public.artisan_quote_link(current_setting('test.devis')::uuid) ~ '^[0-9a-f]{64}$', 'lien à partager');
select throws_ok(format('select public.artisan_quote_link(%L)',
  (select id from public.quotes where chantier_id = current_setting('test.menao')::uuid limit 1)),
  '42501', 'Devis introuvable', 'pas de lien pour un chantier MENAO');
select pg_temp.connecter('e2272000-0000-4000-8000-000000000002', 'artisan');
select throws_ok(format('select public.artisan_quote_link(%L)', current_setting('test.devis')),
  '42501', 'Devis introuvable', 'ni pour un autre artisan');

-- ---------- Signature sans compte ----------
set local role anon;
select pg_temp.anonyme();
select throws_ok(format('select public.client_start_signature(%L, %L)', current_setting('test.lien'), '{"document":true}'),
  '22023', 'Cochez toutes les cases pour signer le devis', 'cases à cocher');
select throws_ok(format('select public.client_start_signature(%L, %L)', repeat('b', 64), current_setting('test.cases')),
  '42501', 'Lien introuvable ou expiré', 'jeton inconnu refusé');
select set_config('test.signature', public.client_start_signature(current_setting('test.lien'),
  current_setting('test.cases')::jsonb)::text, true);
select results_eq(
  $$ select current_setting('test.signature')::jsonb #>> '{signer,email}', current_setting('test.signature')::jsonb #>> '{signer,name}' $$,
  $$ values ('helene.exemple@example.test'::text, 'Hélène Exemple'::text) $$,
  'signataire : le client du carnet');
select ok(public.client_quote_document(current_setting('test.lien')) ? 'lines', 'document pour la signature');
reset role;
select lives_ok(format($$ select public.record_quote_signature(%L, now(), 'e2274000/signe.pdf', 'e2274000/preuve.pdf') $$,
  current_setting('test.signature')::jsonb ->> 'request_id'), 'signature enregistrée');
select is((select status::text from public.chantiers where id = current_setting('test.chantier')::uuid), 'devis_signe',
  'chantier : devis signé');
select results_eq(
  $$ select n.data ->> 'client' from public.notifications n
     where n.type = 'devis_signe' and n.user_id = 'e2272000-0000-4000-8000-000000000001' $$,
  $$ values ('Hélène Exemple'::text) $$, 'l''artisan est prévenu avec le nom du client');
select is((select count(*)::int from public.notifications where type = 'devis_client' and data ->> 'moment' = 'signe'), 1,
  'le client reçoit son devis signé par un nouveau lien');
set local role anon;
select pg_temp.anonyme();
select is((public.client_quote_view(current_setting('test.lien'))) ->> 'can_answer', 'false', 'plus rien à signer');
select is((public.client_quote_view(current_setting('test.lien'))) ->> 'quote_status', 'signe', 'devis signé visible');
reset role;

-- ---------- Refus sans compte (client pro, sans e-mail) ----------
select pg_temp.connecter('e2272000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.chantier2', public.artisan_create_client_chantier(
  current_setting('test.sci')::uuid, 'Doublage de 6 appartements', 'Résidence Les Oliviers, bât. B')::text, true);
select set_config('test.devis2', public.artisan_save_quote_draft(current_setting('test.chantier2')::uuid, $j$[
  {"type":"autre","designation":"Doublage","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":200000,"vatRateBp":2000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 5)', current_setting('test.devis2'), current_date + 10),
  'devis au client pro envoyé');
select is(public.quote_document(current_setting('test.devis2')::uuid) -> 'client',
  '{"first_name":"Nadia","last_name":"Exemple","company":"SCI Les Oliviers","siren":"123456789","vat_number":"FR00123456789","adresse":"12 av. des Pins","code_postal":"06800","ville_nom":"Cagnes-sur-Mer"}'::jsonb,
  'document : entreprise, SIREN, TVA et adresse de facturation');
select is((select adresse from public.chantiers where id = current_setting('test.chantier2')::uuid), 'Résidence Les Oliviers, bât. B',
  'adresse du chantier différente de celle du client');
reset role;
select is((select count(*)::int from public.notifications where client_id = current_setting('test.sci')::uuid), 0,
  'sans e-mail : rien n''est envoyé, l''artisan partage le lien');
select pg_temp.connecter('e2272000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok(format('select public.artisan_resend_quote_email(%L)', current_setting('test.devis2')),
  '22023', 'Ajoutez l''adresse e-mail du client dans votre carnet', 'renvoi impossible sans e-mail');
select set_config('test.lien2', public.artisan_quote_link(current_setting('test.devis2')::uuid), true);
set local role anon;
select pg_temp.anonyme();
select throws_ok(format('select public.client_start_signature(%L, %L)', current_setting('test.lien2'), current_setting('test.cases')),
  '22023', 'Indiquez votre adresse e-mail pour recevoir le devis signé', 'signature : e-mail demandé s''il manque');
select lives_ok(format('select public.client_refuse_quote(%L, %L, %L)', current_setting('test.lien2'), 'trop_cher', 'Budget dépassé'),
  'le client refuse');
select throws_ok(format('select public.client_refuse_quote(%L, %L)', current_setting('test.lien2'), 'autre'),
  '22023', 'Ce devis n''attend plus de réponse', 'une seule réponse');
reset role;
select results_eq(
  $$ select c.status::text, q.status::text, q.refusal_reason::text from public.chantiers c join public.quotes q on q.chantier_id = c.id
     where c.id = current_setting('test.chantier2')::uuid $$,
  $$ values ('devis_refuse'::text, 'refuse'::text, 'trop_cher'::text) $$, 'refus enregistré');
select is((select data ->> 'client' from public.notifications where type = 'devis_refuse'
  and user_id = 'e2272000-0000-4000-8000-000000000001'), 'SCI Les Oliviers', 'l''artisan est prévenu avec le nom de l''entreprise');

-- ---------- Relances réglables ----------
select pg_temp.connecter('e2272000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.chantier3', public.artisan_create_client_chantier(current_setting('test.helene')::uuid, 'Cuisine')::text, true);
select set_config('test.devis3', public.artisan_save_quote_draft(current_setting('test.chantier3')::uuid, $j$[
  {"type":"autre","designation":"Crédence","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":50000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 1, false, 0, %L)', current_setting('test.devis3'),
  current_date + 10, current_date + 20), 'troisième devis envoyé');
select throws_ok($$ select public.artisan_set_quote_reminders(31, true, null) $$, '22023', 'Relances invalides', '30 jours au plus');
select lives_ok($$ select public.artisan_set_quote_reminders(0, true, '  Je reste joignable au 06.  ') $$, 'relances réglées');
reset role;
update public.quotes set sent_at = now() - interval '5 days' where id = current_setting('test.devis3')::uuid;
create function pg_temp.relances() returns int language sql as $$
  select count(*)::int from public.notifications
  where type = 'devis_client' and data ->> 'quote_id' = current_setting('test.devis3') and data ->> 'moment' <> 'envoi'
$$;
select lives_ok('select app.remind_quotes()', 'relances passées');
select is(pg_temp.relances(), 0, 'relance après N jours désactivée (0)');
update public.artisan_pricing_settings set quote_reminder_days = 4 where artisan_id = 'e2274000-0000-4000-8000-000000000001';
select lives_ok('select app.remind_quotes()', 'relances passées de nouveau');
select is(pg_temp.relances(), 1, 'relance après 4 jours');
select results_eq(
  $$ select data ->> 'moment', data ->> 'message', (data ->> 'lien') ~ '^[0-9a-f]{64}$' from public.notifications
     where type = 'devis_client' and data ->> 'quote_id' = current_setting('test.devis3') and data ->> 'moment' <> 'envoi' $$,
  $$ values ('sans_reponse'::text, 'Je reste joignable au 06.'::text, true) $$,
  'e-mail de relance avec le mot de l''artisan et un nouveau lien');
select lives_ok('select app.remind_quotes()', 'troisième passage');
select is(pg_temp.relances(), 1, 'une seule relance');

-- ---------- Demande de modification par le lien ----------
select pg_temp.connecter('e2272000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.lien3', public.artisan_quote_link(current_setting('test.devis3')::uuid), true);
set local role anon;
select pg_temp.anonyme();
select throws_ok(format('select public.client_request_quote_revision(%L, %L)', current_setting('test.lien3'), 'Court'),
  '22023', 'Décrivez la modification souhaitée (10 à 1 000 caractères)', 'modification décrite');
select lives_ok(format('select public.client_request_quote_revision(%L, %L)', current_setting('test.lien3'),
  'Pouvez-vous ajouter la crédence en verre ?'), 'le client demande une modification');
select is((public.client_quote_view(current_setting('test.lien3'))) ->> 'can_answer', 'false', 'plus de réponse sur l''ancienne version');
reset role;
select results_eq(
  $$ select c.status::text, (select count(*)::int from public.quotes q where q.chantier_id = c.id),
       (select status::text from public.quotes q where q.chantier_id = c.id and q.version = 2)
     from public.chantiers c where c.id = current_setting('test.chantier3')::uuid $$,
  $$ values ('devis_en_revision'::text, 2, 'brouillon'::text) $$, 'nouvelle version en brouillon pour l''artisan');
select is((select details ->> 'par' from public.chantier_events where chantier_id = current_setting('test.chantier3')::uuid
  and event = 'revision_demandee'), 'lien', 'journal : demandée par le lien');

-- ---------- Carnet, notification sans destinataire ----------
select pg_temp.connecter('e2272000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select results_eq(
  $$ select origin, display_name, chantiers from public.artisan_clients() order by origin, display_name $$,
  $$ values ('client'::text, 'Hélène Exemple'::text, 2), ('client', 'SCI Les Oliviers', 1), ('menao', 'Lucie Exemple', 1) $$,
  'carnet : clients de l''artisan et clients MENAO');
select lives_ok(format('select public.artisan_archive_client(%L, true)', current_setting('test.sci')), 'client rangé');
select throws_ok(format('select public.artisan_create_client_chantier(%L, %L)', current_setting('test.sci'), 'Nouveau'),
  '22023', 'Ce client est rangé : ressortez-le du carnet d''abord', 'pas de chantier pour un client rangé');
reset role;
select lives_ok($$ select app.notify(null, 'devis_recu', '{}') $$, 'notification sans destinataire : ignorée');

select * from finish();
rollback;
