-- F-268 (lot 8a du test de A à Z) : visite close dès l'envoi du devis, nouvelle heure de démarrage
-- sur le premier jour de travaux, paiement du démarrage au journal, photos des réserves et de leur
-- levée (droits, étapes, RLS). Données fictives (e208…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2081000-0000-4000-8000-000000000001', 'suivi.client@example.test', false, now(), '{}', '{"first_name":"Camille"}'),
  ('e2081000-0000-4000-8000-000000000002', 'suivi.autre@example.test', false, now(), '{}', '{"first_name":"Alex"}'),
  ('e2082000-0000-4000-8000-000000000001', 'suivi.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Xavier"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
create function pg_temp.serveur() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"service_role"}', true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id, assujetti_tva) values
  ('e2084000-0000-4000-8000-000000000001', 'e2082000-0000-4000-8000-000000000001', 'valide', '00000002080018',
   'ARTISAN SUIVI', '5710', '4 RUE DE LA PAIX', '75002', 'PARIS', 'communes', true, 'acct_suivi', true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status)
values ('e2084000-0000-4000-8000-000000000001', 'decennale', 'e2084000-0000-4000-8000-000000000001/decennale.pdf',
  'application/pdf', 1000, current_date + 400, 'DEC-1', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2085000-0000-4000-8000-000000000001', 'e2081000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Repeindre le salon.', 'Peinture du salon', 'electricien', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.project_photos (project_id, storage_path, sort_order) values
  ('e2085000-0000-4000-8000-000000000001', 'e2085000-0000-4000-8000-000000000001/b.jpg', 1),
  ('e2085000-0000-4000-8000-000000000001', 'e2085000-0000-4000-8000-000000000001/a.jpg', 0);
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2086000-0000-4000-8000-000000000001', 'e2085000-0000-4000-8000-000000000001',
   'e2084000-0000-4000-8000-000000000001', 'e2081000-0000-4000-8000-000000000001', '+33612345678');
select set_config('test.cases', '{"document":true,"cgu_prestataire":true,"cgu_menao":true,"echeancier":true}', true);
-- Un vendredi dans une à deux semaines.
select set_config('test.vendredi', ((current_date + 7)
  + ((12 - extract(isodow from current_date + 7)::int) % 7))::text, true);

-- ---------- Visite fixée à J+3, devis envoyé avant : la visite est close ----------
select pg_temp.connecter('e2082000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.chantier', public.artisan_fix_appointment(
  'e2086000-0000-4000-8000-000000000001', current_date + 3, '13:30')::text, true);
select is((select appointment_at is not null from public.artisan_chantiers()
  where chantier_id = current_setting('test.chantier')::uuid), true, 'visite planifiée : dans la liste');
select is((select request_photo_path from public.artisan_chantiers()
  where chantier_id = current_setting('test.chantier')::uuid),
  'e2085000-0000-4000-8000-000000000001/a.jpg', 'photo de la demande : la première');
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"main_oeuvre","designation":"Pose","quantityMilli":3000,"unit":"h","unitPriceHtCents":10000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format($$ select public.artisan_send_quote(%L, 30, %L, 3, false, 20, current_date + 10) $$,
  current_setting('test.devis'), current_setting('test.vendredi')), 'devis envoyé (30 % puis 20 % au démarrage)');
select is((select appointment_at from public.artisan_chantiers()
  where chantier_id = current_setting('test.chantier')::uuid), null,
  'visite close avant sa date : plus annoncée');
reset role;
select is((select status::text from public.appointments where chantier_id = current_setting('test.chantier')::uuid),
  'effectue', 'devis envoyé : la visite est faite');
select is((select count(*)::int from public.appointments
  where chantier_id = current_setting('test.chantier')::uuid and status = 'planifie'), 0,
  'plus aucune visite planifiée');

-- ---------- Signature, acompte, démarrage confirmé puis déplacé à 14 h 30 ----------
select pg_temp.connecter('e2081000-0000-4000-8000-000000000001', 'particulier');
select set_config('test.debut', public.particulier_start_signature(current_setting('test.devis')::uuid,
  current_setting('test.cases')::jsonb)::text, true);
select public.record_quote_signature((current_setting('test.debut')::jsonb ->> 'request_id')::uuid, now(),
  'e2084000/signe.pdf', 'e2084000/preuve.pdf');
select public.particulier_start_deposit(current_setting('test.devis')::uuid);
select pg_temp.serveur();
select is(public.record_payment(current_setting('test.devis')::uuid, 'acompte', 'acct_suivi', 'cs_a', 'pi_a',
  (select amount_cents from public.payments where quote_id = current_setting('test.devis')::uuid and kind = 'acompte'),
  'paye'), 'paye', 'acompte payé');

select pg_temp.connecter('e2082000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format($$ select public.artisan_confirm_start(%L, %L, '08:00') $$,
  current_setting('test.chantier'), current_setting('test.vendredi')), 'démarrage confirmé à 8 h');
select lives_ok(format($$ select public.artisan_confirm_start(%L, %L, '14:30') $$,
  current_setting('test.chantier'), current_setting('test.vendredi')::date + 7), 'démarrage déplacé à 14 h 30');
reset role;
select results_eq(
  $$ select (starts_at at time zone 'Europe/Paris')::date - current_setting('test.vendredi')::date,
       (starts_at at time zone 'Europe/Paris')::time, (ends_at at time zone 'Europe/Paris')::time
     from public.chantier_work_slots where chantier_id = current_setting('test.chantier')::uuid
     order by starts_at $$,
  $$ values (7, '14:30'::time, '17:00'::time), (10, '08:00'::time, '17:00'::time),
            (11, '08:00'::time, '17:00'::time) $$,
  'premier jour à 14 h 30, les suivants gardent leurs heures');
select pg_temp.connecter('e2082000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select (works_end_at at time zone 'Europe/Paris')::date - current_setting('test.vendredi')::date
  from public.artisan_chantiers() where chantier_id = current_setting('test.chantier')::uuid), 11,
  'fin du dernier jour de travaux');
reset role;

-- ---------- Démarrage payé : inscrit au journal sans changer l'état ----------
select app.start_due_chantiers(now() + interval '30 days');
select is((select status::text from public.chantiers where id = current_setting('test.chantier')::uuid),
  'en_cours', 'travaux commencés');
select pg_temp.connecter('e2081000-0000-4000-8000-000000000001', 'particulier');
select public.particulier_start_demarrage(current_setting('test.chantier')::uuid);
select pg_temp.serveur();
select is(public.record_payment(current_setting('test.devis')::uuid, 'demarrage', 'acct_suivi', 'cs_d', 'pi_d',
  (select amount_cents from public.payments where quote_id = current_setting('test.devis')::uuid and kind = 'demarrage'),
  'paye'), 'paye', 'démarrage payé');
select results_eq(
  $$ select from_status::text, to_status::text, (details ->> 'montant')::bigint from public.chantier_events
     where chantier_id = current_setting('test.chantier')::uuid and event = 'demarrage_paye' $$,
  $$ select 'en_cours'::text, 'en_cours'::text, amount_cents::bigint from public.payments
     where quote_id = current_setting('test.devis')::uuid and kind = 'demarrage' $$,
  'paiement du démarrage au journal, chantier toujours en cours');
select is((select status::text from public.chantiers where id = current_setting('test.chantier')::uuid),
  'en_cours', 'état inchangé');

-- ---------- Photos des réserves et de la levée ----------
select pg_temp.serveur();
select is(public.record_reception_photo(current_setting('test.chantier')::uuid,
  'e2081000-0000-4000-8000-000000000001', 'reserve', current_setting('test.chantier') || '/reception/r0.jpg'),
  'locked', 'travaux en cours : pas encore de réserves');
select pg_temp.connecter('e2082000-0000-4000-8000-000000000001', 'artisan');
select public.artisan_declare_finished(current_setting('test.chantier')::uuid);
select pg_temp.serveur();
select is(public.record_reception_photo(current_setting('test.chantier')::uuid,
  'e2081000-0000-4000-8000-000000000001', 'reserve', current_setting('test.chantier') || '/reception/r1.jpg'),
  'ok', 'client : photo d''une réserve à la réception');
select is(public.record_reception_photo(current_setting('test.chantier')::uuid,
  'e2082000-0000-4000-8000-000000000001', 'reserve', current_setting('test.chantier') || '/reception/r2.jpg'),
  'forbidden', 'artisan : pas de photo de réserve');
select is(public.record_reception_photo(current_setting('test.chantier')::uuid,
  'e2081000-0000-4000-8000-000000000002', 'reserve', current_setting('test.chantier') || '/reception/r3.jpg'),
  'forbidden', 'autre client : refusé');
select is(public.record_reception_photo(current_setting('test.chantier')::uuid,
  'e2082000-0000-4000-8000-000000000001', 'levee', current_setting('test.chantier') || '/reception/l0.jpg'),
  'locked', 'levée avant les réserves : refusée');
select is(public.record_reception_photo(current_setting('test.chantier')::uuid,
  'e2081000-0000-4000-8000-000000000001', 'autre', current_setting('test.chantier') || '/reception/x.jpg'),
  'forbidden', 'moment inconnu : refusé');
select throws_ok(format($$ select public.record_reception_photo(%L, %L, 'reserve', 'ailleurs/r.jpg') $$,
  current_setting('test.chantier'), 'e2081000-0000-4000-8000-000000000001'), '23514', null,
  'fichier hors du dossier du chantier : refusé');

-- Réserves émises : l'artisan joint la photo de la reprise.
select public.transition_chantier(current_setting('test.chantier')::uuid, 'pv_avec_reserves', '{}');
select is(public.record_reception_photo(current_setting('test.chantier')::uuid,
  'e2082000-0000-4000-8000-000000000001', 'levee', current_setting('test.chantier') || '/reception/l1.jpg'),
  'ok', 'artisan : photo de la levée');

-- Lecture : les parties du chantier, personne d'autre ; aucune écriture directe.
select pg_temp.connecter('e2081000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select results_eq($$ select phase from public.reception_photos order by created_at $$,
  $$ values ('reserve'::text), ('levee'::text) $$, 'client : voit les photos de son chantier');
select throws_ok(format($$ insert into public.reception_photos (chantier_id, phase, storage_path)
  values (%L, 'reserve', %L) $$, current_setting('test.chantier'),
  current_setting('test.chantier') || '/reception/z.jpg'), '42501', null, 'client : pas d''écriture directe');
select throws_ok(format($$ select public.record_reception_photo(%L, %L, 'reserve', 'x') $$,
  current_setting('test.chantier'), 'e2081000-0000-4000-8000-000000000001'), '42501', null,
  'client : pas d''appel direct à l''enregistrement');
reset role;
select pg_temp.connecter('e2082000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.reception_photos), 2, 'artisan : voit les photos de son chantier');
reset role;
select pg_temp.connecter('e2081000-0000-4000-8000-000000000002', 'particulier');
set local role authenticated;
select is((select count(*)::int from public.reception_photos), 0, 'autre client : ne voit rien');
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok('select 1 from public.reception_photos', '42501', null, 'visiteur : aucun accès');
reset role;

select * from finish();
rollback;
