-- Lot 2 de la refonte (F-323, ADR 0509) : agenda essentiel. Un jour retiré d'un créneau répété,
-- visite fixée pour un client du carnet (chantier « client »). Données fictives (e255…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2551000-0000-4000-8000-000000000001', 'agenda255.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie","last_name":"Exemple"}'),
  ('e2552000-0000-4000-8000-000000000001', 'agenda255.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2552000-0000-4000-8000-000000000002', 'agenda255.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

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
  ('e2554000-0000-4000-8000-000000000001', 'e2552000-0000-4000-8000-000000000001', 'valide', '00000002550002',
   'AGENDA 255', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2554000-0000-4000-8000-000000000002', 'e2552000-0000-4000-8000-000000000002', 'valide', '00000002551000',
   'AUTRE 255', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2554000-0000-4000-8000-000000000001', 'decennale', 'e2554000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-255', 'Assurances Exemple', 'France métropolitaine', 'valide');
-- Chantier MENAO de comparaison (demande acceptée).
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2555000-0000-4000-8000-000000000001', 'e2551000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Rénover la salle de bains.', 'Salle de bains', 'plombier', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2556000-0000-4000-8000-000000000001', 'e2555000-0000-4000-8000-000000000001',
   'e2554000-0000-4000-8000-000000000001', 'e2551000-0000-4000-8000-000000000001', '+33612345678');

select pg_temp.connecter('e2552000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.menao',
  public.artisan_fix_appointment('e2556000-0000-4000-8000-000000000001', current_date + 2, '10:00')::text, true);
-- ---------- Créneau répété : un jour retiré, la série reste ----------
select set_config('test.lundi', (date_trunc('week', now() at time zone 'Europe/Paris')::date + 7)::text, true);
insert into public.artisan_blocked_slots (id, artisan_id, starts_at, ends_at, label, repeat_until) values
  ('e2557000-0000-4000-8000-000000000001', 'e2554000-0000-4000-8000-000000000001',
   (current_setting('test.lundi')::date + time '12:00') at time zone 'Europe/Paris',
   (current_setting('test.lundi')::date + time '13:00') at time zone 'Europe/Paris',
   'Déjeuner', current_setting('test.lundi')::date + 21);
select is((select count(*)::int from app.blocked_slot_occurrences('e2554000-0000-4000-8000-000000000001',
  now(), now() + interval '60 days')), 4, 'quatre lundis');
set local role authenticated;
select throws_ok(format('select public.skip_artisan_blocked_slot_day(%L, %L)', 'e2557000-0000-4000-8000-000000000001',
  current_setting('test.lundi')::date + 1), '22023', 'Ce jour ne fait pas partie de la série', 'un mardi : refusé');
select lives_ok(format('select public.skip_artisan_blocked_slot_day(%L, %L)', 'e2557000-0000-4000-8000-000000000001',
  current_setting('test.lundi')::date + 7), 'deuxième lundi retiré');
select lives_ok(format('select public.skip_artisan_blocked_slot_day(%L, %L)', 'e2557000-0000-4000-8000-000000000001',
  current_setting('test.lundi')::date + 7), 'retirer deux fois : sans effet');
select is((select skipped_dates from public.artisan_blocked_slots where id = 'e2557000-0000-4000-8000-000000000001'),
  array[current_setting('test.lundi')::date + 7], 'jour noté une seule fois');
reset role;
select is((select count(*)::int from app.blocked_slot_occurrences('e2554000-0000-4000-8000-000000000001',
  now(), now() + interval '60 days')), 3, 'trois lundis restent');
set local role authenticated;
select pg_temp.connecter('e2552000-0000-4000-8000-000000000002', 'artisan');
select throws_ok(format('select public.skip_artisan_blocked_slot_day(%L, %L)', 'e2557000-0000-4000-8000-000000000001',
  current_setting('test.lundi')::date + 14), '42501', 'Créneau introuvable', 'autre artisan : refusé');

-- ---------- Visite pour un client du carnet ----------
select pg_temp.connecter('e2552000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple","phone":"+33600000000"}')::text, true);
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Rénovation du séjour')::text, true);
select throws_ok(format('select public.artisan_plan_client_visit(%L, %L, %L, 90)',
  (select id from public.chantiers where request_id = 'e2556000-0000-4000-8000-000000000001'), current_date + 3, '09:00'),
  '22023', 'La visite de ce chantier se fixe depuis sa demande', 'chantier MENAO : par sa demande');
select throws_ok(format('select public.artisan_plan_client_visit(%L, %L, %L, 5)', current_setting('test.chantier'),
  current_date + 3, '09:00'), '22023', 'Une visite dure de 15 minutes à 8 heures', 'durée contrôlée');
select lives_ok(format('select public.artisan_plan_client_visit(%L, %L, %L, 90)', current_setting('test.chantier'),
  current_date + 3, '09:00'), 'visite fixée pour le client du carnet');
select results_eq(
  format($$ select duration_minutes::int, status::text from public.appointments where chantier_id = %L $$, current_setting('test.chantier')),
  $$ values (90, 'planifie'::text) $$, 'une visite planifiée de 1 h 30');
select throws_ok(format('select public.artisan_plan_client_visit(%L, %L, %L, 60)', current_setting('test.chantier'),
  current_date + 4, '09:00'), '22023', 'Une visite est déjà prévue : déplacez-la', 'une seule visite');
select lives_ok(format('select public.artisan_update_appointment(%L, %L, %L, 60)', current_setting('test.chantier'),
  current_date + 4, '14:00'), 'elle se déplace comme les autres');
select pg_temp.connecter('e2552000-0000-4000-8000-000000000002', 'artisan');
select throws_ok(format('select public.artisan_plan_client_visit(%L, %L, %L, 60)', current_setting('test.chantier'),
  current_date + 5, '09:00'), '42501', 'Chantier introuvable', 'autre artisan : refusé');
reset role;
set local role anon;
select throws_ok(format('select public.artisan_plan_client_visit(%L, %L, %L, 60)', current_setting('test.chantier'),
  current_date + 5, '09:00'), '42501', null, 'visiteur : refusé');
reset role;

select * from finish();
rollback;
