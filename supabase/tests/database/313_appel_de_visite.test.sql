-- Appel de confirmation d'une visite (F-508, ADR 0667) : formule, horaires, numéro, un appel à la
-- fois, compteur commun avec les SMS, réponse notée sur la visite, refus d'être appelé, client qui
-- rappelle, droits. Données fictives (c313…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c3130000-0000-4000-8000-000000000001', 'appel313.paul@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c3130000-0000-4000-8000-000000000002', 'appel313.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('c3130000-0000-4000-8000-000000000003', 'appel313.premium@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c3131000-0000-4000-8000-000000000001', 'c3130000-0000-4000-8000-000000000001', 'valide', 'PAUL 313', 'Plomberie Paul', 'communes'),
  ('c3131000-0000-4000-8000-000000000003', 'c3130000-0000-4000-8000-000000000003', 'valide', 'PREMIUM 313', null, 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c3131000-0000-4000-8000-000000000001', 'entreprise', 'cus_c313', 'sub_c313', 'active'),
  ('c3131000-0000-4000-8000-000000000003', 'premium', 'cus_c313b', 'sub_c313b', 'active');
insert into public.secretary_numbers (e164, provider, kind, vapi_phone_number_id, artisan_id) values
  ('+33499990313', 'twilio', 'dedie', 'vapi-313', 'c3131000-0000-4000-8000-000000000001'),
  ('+33499990314', 'twilio', 'partage', 'vapi-314', null);
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at)
select ('c3132000-0000-4000-8000-00000000000' || n)::uuid, 'c3130000-0000-4000-8000-000000000002', 'criteres_valides',
  'Projet ' || n, 'plombier', '06004', 'Antibes', now()
from generate_series(1, 3) n;
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status)
select ('c3133000-0000-4000-8000-00000000000' || n)::uuid, ('c3132000-0000-4000-8000-00000000000' || n)::uuid,
  case when n = 3 then 'c3131000-0000-4000-8000-000000000003'::uuid else 'c3131000-0000-4000-8000-000000000001'::uuid end,
  'c3130000-0000-4000-8000-000000000002', '+3361234531' || n, 'acceptee'
from generate_series(1, 3) n;
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title)
select ('c3134000-0000-4000-8000-00000000000' || n)::uuid, ('c3132000-0000-4000-8000-00000000000' || n)::uuid,
  ('c3133000-0000-4000-8000-00000000000' || n)::uuid,
  case when n = 3 then 'c3131000-0000-4000-8000-000000000003'::uuid else 'c3131000-0000-4000-8000-000000000001'::uuid end,
  'c3130000-0000-4000-8000-000000000002', 'Chantier ' || n
from generate_series(1, 3) n;
-- Un lundi d'hiver, 16 h à Paris, dans le futur : les heures ne dépendent pas du jour de l'essai.
create temp table t313 as select timestamptz '2035-01-08 15:00+00' as lundi;
grant all on t313 to public;
insert into public.appointments (id, chantier_id, starts_at, status)
select ('c3135000-0000-4000-8000-00000000000' || n)::uuid, ('c3134000-0000-4000-8000-00000000000' || n)::uuid,
  (select lundi from t313) + interval '20 hours', 'planifie'
from generate_series(1, 3) n;

create function pg_temp.lancer(p_visite int, p_at timestamptz) returns text language sql as $$
  select public.visit_call_start(
    case when p_visite = 3 then 'c3131000-0000-4000-8000-000000000003'::uuid else 'c3131000-0000-4000-8000-000000000001'::uuid end,
    null, ('c3135000-0000-4000-8000-00000000000' || p_visite)::uuid, p_at) ->> 'statut'
$$;

-- ---------- Refus ----------
select is(pg_temp.lancer(3, (select lundi from t313)), 'non_inclus', 'Premium : pas d''appel');
select is(pg_temp.lancer(1, (select lundi from t313) - interval '8 hours'), 'heure', 'jamais avant 9 h');
select is(pg_temp.lancer(1, (select lundi from t313) + interval '4 hours'), 'heure', 'jamais après 19 h');
select is(pg_temp.lancer(1, (select lundi from t313) - interval '1 day'), 'heure', 'jamais le dimanche');
select is(pg_temp.lancer(1, (select lundi from t313) + interval '2 days'), 'passe', 'visite passée');
select is(pg_temp.lancer(1, (select lundi from t313) - interval '20 days'), 'trop_tot', 'plus de sept jours avant');
select is(public.visit_call_start('c3131000-0000-4000-8000-000000000003', null, 'c3135000-0000-4000-8000-000000000001') ->> 'statut',
  'non_inclus', 'visite d''un autre artisan, sans la formule');
select is((select count(*)::int from public.visit_calls), 0, 'un refus ne réserve rien');

-- ---------- Un appel, une réponse ----------
select is(pg_temp.lancer(1, (select lundi from t313)), 'ok', 'Ultimate, lundi 16 h : l''appel part');
select is(pg_temp.lancer(2, (select lundi from t313) + interval '1 minute'), 'en_cours', 'un seul appel à la fois');
select is(app.artisan_sms_used('c3131000-0000-4000-8000-000000000001', (select lundi from t313)), 1, 'l''appel compte avec les SMS du mois');
select ok(public.visit_call_answer((select id from public.visit_calls), 'a_decaler', '  plutôt jeudi matin  '), 'réponse notée');
select is((select client_confirmation from public.appointments where id = 'c3135000-0000-4000-8000-000000000001'), 'a_decaler',
  'la visite porte la réponse');
select is((select note from public.visit_calls), 'plutôt jeudi matin', 'note gardée');
select is((select count(*)::int from public.notifications where type = 'rdv_a_decaler'
  and user_id = 'c3130000-0000-4000-8000-000000000001' and channel <> 'sms'), (select count(*)::int from public.notifications
  where type = 'rdv_a_decaler'), 'l''artisan est prévenu, lui seul');
select public.visit_call_finish((select id from public.visit_calls), 'echec', 41);
select is((select status || ':' || seconds from public.visit_calls), 'repondu:41', 'une réponse l''emporte sur la raison de fin');
select is(public.visit_call_answer((select id from public.visit_calls), 'confirme'), false, 'plus de réponse après la fin');

-- ---------- Limites ----------
select is(pg_temp.lancer(1, (select lundi from t313) + interval '10 minutes'), 'ok', 'second appel');
select public.visit_call_finish((select id from public.visit_calls where status = 'lance'), 'sans_reponse', 0);
select is(pg_temp.lancer(1, (select lundi from t313) + interval '20 minutes'), 'trop', 'pas de troisième appel dans la journée');

-- ---------- Ne plus appeler ----------
select is(pg_temp.lancer(2, (select lundi from t313) + interval '30 minutes'), 'ok', 'autre visite');
select public.visit_call_refuse((select id from public.visit_calls where status = 'lance'));
select public.visit_call_finish((select id from public.visit_calls where status = 'lance'), 'repondu', 9);
select is(pg_temp.lancer(2, (select lundi from t313) + interval '40 minutes'), 'refuse', 'le client ne veut plus être appelé');
select ok((select phone_hash not like '%612%' from public.visit_call_refusals), 'empreinte, pas le numéro');

-- ---------- Le client rappelle le numéro partagé ----------
update public.visit_calls set created_at = now() - interval '1 hour';
select is(public.voice_secretary_resolve('+33499990314', null, '+33612345311') ->> 'via', 'rappel', 'client reconnu par son numéro');
select is(public.voice_secretary_resolve('+33499990314', null, '+33699999999') ->> 'statut', 'non_attribue', 'inconnu : comme avant');
update public.visit_calls set created_at = now() - interval '8 days';
select app.purge_visit_calls();
select is((select count(phone)::int from public.visit_calls), 0, 'numéros effacés après sept jours');

-- ---------- Droits ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c3130000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(id)::int from public.visit_calls), 3, 'le patron lit ses appels');
select is((public.my_client_reminders() ->> 'appels_inclus')::boolean, true, 'appels compris en Ultimate');
select throws_ok('select phone from public.visit_calls', '42501', null, 'le numéro ne sort pas');
select throws_ok('update public.visit_calls set status = ''repondu''', '42501', null, 'aucune écriture');
select throws_ok($$select public.visit_call_start('c3131000-0000-4000-8000-000000000001', null, 'c3135000-0000-4000-8000-000000000001')$$,
  '42501', null, 'lancement réservé au serveur');
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c3130000-0000-4000-8000-000000000003',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(id)::int from public.visit_calls), 0, 'un autre artisan ne voit rien');
select is((public.my_client_reminders() ->> 'appels_inclus')::boolean, false, 'Premium : sans appels');
reset role;

select * from finish();
rollback;
