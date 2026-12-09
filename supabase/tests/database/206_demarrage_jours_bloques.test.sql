-- F-262 : confirmer le démarrage pose les jours du chantier dans l'agenda (durée du devis, jours
-- ouvrés, de l'heure de démarrage à 17 h), une seule fois ; une nouvelle date décale ces jours ;
-- des jours déjà posés par l'artisan ne sont pas doublés. Données fictives (e206…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------- Jours ouvrés et fin de journée ----------
select is(array(select app.chantier_work_dates('2027-01-08', 4)),
  array['2027-01-08', '2027-01-11', '2027-01-12', '2027-01-13']::date[],
  'vendredi + 4 jours : le week-end est sauté');
select is(array(select app.chantier_work_dates('2027-01-09', 2)),
  array['2027-01-09', '2027-01-11']::date[], 'démarrage un samedi : ce jour compte');
select is(array(select app.chantier_work_dates('2027-01-11', null)), array['2027-01-11']::date[],
  'sans durée : un jour');
select is((select count(*)::int from app.chantier_work_dates('2027-01-11', 500)), 60, '60 jours au plus');
select is(app.work_day_end('08:00'), '17:00'::time, 'journée jusqu''à 17 h');
select is(app.work_day_end('18:30'), '19:30'::time, 'démarrage tardif : une heure');
select is(app.work_day_end('23:30'), '23:59'::time, 'jamais au-delà de minuit');

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2061000-0000-4000-8000-000000000001', 'jours.a@example.test', false, now(), '{}', '{"first_name":"Camille"}'),
  ('e2061000-0000-4000-8000-000000000002', 'jours.b@example.test', false, now(), '{}', '{"first_name":"Alex"}'),
  ('e2062000-0000-4000-8000-000000000001', 'jours.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Xavier"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id, assujetti_tva) values
  ('e2064000-0000-4000-8000-000000000001', 'e2062000-0000-4000-8000-000000000001', 'valide', '00000002600013',
   'ARTISAN JOURS', '5710', '4 RUE DE LA PAIX', '75002', 'PARIS', 'communes', true, 'acct_jours', true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status)
values ('e2064000-0000-4000-8000-000000000001', 'decennale', 'e2064000-0000-4000-8000-000000000001/decennale.pdf',
  'application/pdf', 1000, current_date + 400, 'DEC-1', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2065000-0000-4000-8000-000000000001', 'e2061000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Repeindre le salon.', 'Peinture du salon', 'electricien', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now()),
  ('e2065000-0000-4000-8000-000000000002', 'e2061000-0000-4000-8000-000000000002', 'demande_envoyee',
   'Changer une prise.', 'Petite réparation', 'electricien', '06088', 'Nice', '06000',
   '2 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2066000-0000-4000-8000-000000000001', 'e2065000-0000-4000-8000-000000000001',
   'e2064000-0000-4000-8000-000000000001', 'e2061000-0000-4000-8000-000000000001', '+33612345678'),
  ('e2066000-0000-4000-8000-000000000002', 'e2065000-0000-4000-8000-000000000002',
   'e2064000-0000-4000-8000-000000000001', 'e2061000-0000-4000-8000-000000000002', '+33612345679');
select set_config('test.cases', '{"document":true,"cgu_prestataire":true,"cgu_menao":true,"echeancier":true}', true);
-- Un vendredi dans une à deux semaines.
select set_config('test.vendredi', ((current_date + 7)
  + ((12 - extract(isodow from current_date + 7)::int) % 7))::text, true);

-- Devis signé (durée en jours donnée) puis acompte de 30 % payé.
create function pg_temp.acompte_paye(p_request uuid, p_client uuid, p_days int) returns uuid
language plpgsql as $$
declare
  v_chantier uuid;
  v_devis uuid;
  v_debut jsonb;
begin
  perform pg_temp.connecter('e2062000-0000-4000-8000-000000000001', 'artisan');
  v_chantier := public.artisan_fix_appointment(p_request, current_date + 2, '10:00');
  v_devis := public.artisan_save_quote_draft(v_chantier, $j$[
    {"type":"main_oeuvre","designation":"Pose","quantityMilli":3000,"unit":"h","unitPriceHtCents":10000,"vatRateBp":1000}
  ]$j$::jsonb);
  perform public.artisan_send_quote(v_devis, 30, current_setting('test.vendredi')::date, p_days, false, 0,
    current_date + 10);
  perform pg_temp.connecter(p_client, 'particulier');
  v_debut := public.particulier_start_signature(v_devis, current_setting('test.cases')::jsonb);
  perform public.record_quote_signature((v_debut ->> 'request_id')::uuid, now(), 'e2064000/signe.pdf', 'e2064000/preuve.pdf');
  perform public.particulier_start_deposit(v_devis);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform public.record_payment(v_devis, 'acompte', 'acct_jours', 'cs_' || p_days, 'pi_' || p_days, 9900, 'paye');
  return v_chantier;
end;
$$;

-- ---------- Première confirmation : les 4 jours du devis sont posés ----------
select set_config('test.chantier_a', pg_temp.acompte_paye('e2066000-0000-4000-8000-000000000001',
  'e2061000-0000-4000-8000-000000000001', 4)::text, true);
select pg_temp.connecter('e2062000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format($$ select public.artisan_confirm_start(%L, %L, '08:00') $$,
  current_setting('test.chantier_a'), current_setting('test.vendredi')), 'démarrage confirmé');
reset role;
select results_eq(
  $$ select (starts_at at time zone 'Europe/Paris')::date - current_setting('test.vendredi')::date,
       (starts_at at time zone 'Europe/Paris')::time, (ends_at at time zone 'Europe/Paris')::time
     from public.chantier_work_slots where chantier_id = current_setting('test.chantier_a')::uuid
     order by starts_at $$,
  $$ values (0, '08:00'::time, '17:00'::time), (3, '08:00'::time, '17:00'::time),
            (4, '08:00'::time, '17:00'::time), (5, '08:00'::time, '17:00'::time) $$,
  'agenda : vendredi, lundi, mardi, mercredi, de 8 h à 17 h');
select is((select status::text from public.chantiers where id = current_setting('test.chantier_a')::uuid),
  'planifie', 'chantier planifié');

-- ---------- Nouvelle date : les jours suivent, sans doublon ----------
select pg_temp.connecter('e2062000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format($$ select public.artisan_confirm_start(%L, %L, '08:00') $$,
  current_setting('test.chantier_a'), current_setting('test.vendredi')::date + 7), 'date modifiée');
reset role;
select results_eq(
  $$ select (starts_at at time zone 'Europe/Paris')::date - current_setting('test.vendredi')::date
     from public.chantier_work_slots where chantier_id = current_setting('test.chantier_a')::uuid
     order by starts_at $$,
  $$ values (7), (10), (11), (12) $$,
  'les 4 jours décalés d''une semaine');

-- ---------- Jours déjà posés par l'artisan : rien n'est ajouté ----------
select set_config('test.chantier_b', pg_temp.acompte_paye('e2066000-0000-4000-8000-000000000002',
  'e2061000-0000-4000-8000-000000000002', 3)::text, true);
select pg_temp.connecter('e2062000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format($$ select public.artisan_save_work_slot(%L, %L, '09:00', '12:00') $$,
  current_setting('test.chantier_b'), current_setting('test.vendredi')::date + 3), 'jour posé à la main');
select lives_ok(format($$ select public.artisan_confirm_start(%L, %L, '09:00') $$,
  current_setting('test.chantier_b'), current_setting('test.vendredi')::date + 3), 'démarrage confirmé');
reset role;
select is((select count(*)::int from public.chantier_work_slots
  where chantier_id = current_setting('test.chantier_b')::uuid), 1, 'jours de l''artisan gardés tels quels');

-- ---------- Droits ----------
select pg_temp.connecter('e2061000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select throws_ok(format($$ select public.artisan_confirm_start(%L, %L, '08:00') $$,
  current_setting('test.chantier_a'), current_setting('test.vendredi')), '42501', 'Chantier introuvable',
  'client : pas de confirmation du démarrage');
select throws_ok($$ select app.chantier_work_dates('2027-01-08', 2) $$, '42501', null,
  'client : pas d''accès aux fonctions internes');
reset role;

select * from finish();
rollback;
