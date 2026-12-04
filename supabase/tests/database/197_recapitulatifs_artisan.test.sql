-- Récapitulatifs de l'artisan (F-234, ADR 0432) : le lendemain chaque soir, la semaine le
-- dimanche, pour le patron et les chefs d'équipe, chacun avec ses réglages ; rien si la journée
-- est vide ; une seule fois. Données fictives (e197…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
-- Instant à l'heure de Paris.
create function pg_temp.paris(p text) returns timestamptz language sql as $$
  select p::timestamp at time zone 'Europe/Paris';
$$;

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('e1970000-0000-4000-8000-000000000001', 'recap197.patron@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('e1970000-0000-4000-8000-000000000002', 'recap197.chef@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('e1970000-0000-4000-8000-000000000003', 'recap197.ouvrier@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('e1970000-0000-4000-8000-000000000005', 'recap197.client@example.test', false, now(), now(), '{"role":"particulier"}', '{}'),
  ('e1970000-0000-4000-8000-000000000006', 'recap197.autre@example.test', false, now(), now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('e1971000-0000-4000-8000-000000000001', 'e1970000-0000-4000-8000-000000000001', 'valide', 'PATRON 197', 'Plomberie 197', 'communes'),
  ('e1971000-0000-4000-8000-000000000006', 'e1970000-0000-4000-8000-000000000006', 'valide', 'AUTRE 197', null, 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e1971000-0000-4000-8000-000000000001', 'premium', 'cus_e197', 'sub_e197', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e1971000-0000-4000-8000-000000000001', 'e1970000-0000-4000-8000-000000000002', 'chef', 'e1970000-0000-4000-8000-000000000001'),
  ('e1971000-0000-4000-8000-000000000001', 'e1970000-0000-4000-8000-000000000003', 'ouvrier', 'e1970000-0000-4000-8000-000000000001');

-- Quatre projets : deux chantiers de la première entreprise (travaux, rendez-vous), une demande
-- sans réponse pour chacune des deux entreprises.
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at)
select ('e1972000-0000-4000-8000-00000000000' || n)::uuid, 'e1970000-0000-4000-8000-000000000005', 'criteres_valides',
  'Projet 197-' || n, 'plombier', '06088', 'Nice', now()
from generate_series(1, 4) n;
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status, expires_at)
select ('e1973000-0000-4000-8000-00000000000' || n)::uuid, ('e1972000-0000-4000-8000-00000000000' || n)::uuid,
  case when n = 4 then 'e1971000-0000-4000-8000-000000000006' else 'e1971000-0000-4000-8000-000000000001' end::uuid,
  'e1970000-0000-4000-8000-000000000005', '+33600001970',
  case when n <= 2 then 'acceptee' else 'envoyee' end::public.request_status, pg_temp.paris('2028-01-01 12:00')
from generate_series(1, 4) n;
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title, code_postal, ville_nom)
select ('e1974000-0000-4000-8000-00000000000' || n)::uuid, ('e1972000-0000-4000-8000-00000000000' || n)::uuid,
  ('e1973000-0000-4000-8000-00000000000' || n)::uuid, 'e1971000-0000-4000-8000-000000000001',
  'e1970000-0000-4000-8000-000000000005', 'Chantier 197-' || n, '06000', 'Nice'
from generate_series(1, 2) n;
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'planifie', start_at = pg_temp.paris('2027-03-02 14:00')
  where id = 'e1974000-0000-4000-8000-000000000001';
update public.chantiers set status = 'rdv_planifie' where id = 'e1974000-0000-4000-8000-000000000002';
select set_config('menao.transition_chantier', '', true);

-- Mardi 2 mars 2027 : un rendez-vous à 9 h, des travaux à 14 h (le démarrage du même jour n'est
-- pas répété). Mercredi 10 mars : des travaux. Rien le mercredi 3.
insert into public.appointments (chantier_id, starts_at, reminder_sent_at) values
  ('e1974000-0000-4000-8000-000000000002', pg_temp.paris('2027-03-02 09:00'), now());
insert into public.chantier_work_slots (chantier_id, artisan_id, starts_at, ends_at) values
  ('e1974000-0000-4000-8000-000000000001', 'e1971000-0000-4000-8000-000000000001',
   pg_temp.paris('2027-03-02 14:00'), pg_temp.paris('2027-03-02 17:00')),
  ('e1974000-0000-4000-8000-000000000001', 'e1971000-0000-4000-8000-000000000001',
   pg_temp.paris('2027-03-10 08:00'), pg_temp.paris('2027-03-10 12:00'));
-- Manon : deux appels le lundi 1er mars, un la veille.
insert into public.voice_usage (artisan_id, call_id, agent, seconds, month, created_at) values
  ('e1971000-0000-4000-8000-000000000001', 'e197-a', 'secretaire', 60, '2027-03-01', pg_temp.paris('2027-03-01 10:00')),
  ('e1971000-0000-4000-8000-000000000001', 'e197-b', 'secretaire', 60, '2027-03-01', pg_temp.paris('2027-03-01 11:00')),
  ('e1971000-0000-4000-8000-000000000001', 'e197-c', 'secretaire', 60, '2027-02-01', pg_temp.paris('2027-02-28 11:00'));

create function pg_temp.recaps(uid uuid, t text) returns setof public.notifications language sql as $$
  select * from public.notifications where user_id = uid and type::text = t;
$$;

-- ---------- Catégorie, comparatif, programmation ----------
select is(app.notification_category('recap_demain'), 'rappels', 'récapitulatif du soir : un rappel');
select is(app.notification_category('recap_semaine'), 'rappels', 'récapitulatif du dimanche : un rappel');
select is(app.notification_category('conseiller_lien'), 'rappels', 'les autres rappels inchangés');
select is(app.notification_category('devis_signe'), 'transactionnel', 'le reste inchangé');
select is(
  (select valeurs from public.plan_features where libelle = 'Récapitulatif du soir et de la semaine'),
  '{"base": true, "premium": true, "entreprise": true}'::jsonb, 'comparatif : compris dans les trois formules');
select is((select count(*)::int from cron.job where jobname = 'menao-recapitulatifs'), 1, 'envoi programmé chaque heure');

-- ---------- Le soir ----------
select is(app.enqueue_recaps(pg_temp.paris('2027-03-01 12:10')), 0, 'à midi : rien');
select is(app.enqueue_recaps(pg_temp.paris('2027-03-01 19:10')), 0, 'à 19 h : personne n''a choisi cette heure');
select is(app.enqueue_recaps(pg_temp.paris('2027-03-01 18:10')), 2, 'lundi à 18 h : le patron et le chef d''équipe');
select is((select count(*)::int from pg_temp.recaps('e1970000-0000-4000-8000-000000000001', 'recap_demain')), 1, 'patron : un récapitulatif');
select is((select count(*)::int from pg_temp.recaps('e1970000-0000-4000-8000-000000000002', 'recap_demain')), 1, 'chef d''équipe : un récapitulatif');
select is((select count(*)::int from pg_temp.recaps('e1970000-0000-4000-8000-000000000003', 'recap_demain')), 0, 'ouvrier : rien');
select is((select count(*)::int from pg_temp.recaps('e1970000-0000-4000-8000-000000000006', 'recap_demain')), 0, 'journée vide : rien, même avec une demande en attente');
select is(
  (select data ->> 'jour' from pg_temp.recaps('e1970000-0000-4000-8000-000000000001', 'recap_demain')),
  '2027-03-02', 'le jour du lendemain');
select is(
  (select jsonb_path_query_array(data, '$.evenements[*].genre') from pg_temp.recaps('e1970000-0000-4000-8000-000000000001', 'recap_demain')),
  '["rdv", "travaux"]'::jsonb, 'rendez-vous puis travaux, démarrage non répété');
select is(
  (select data #>> '{evenements,0,ville}' from pg_temp.recaps('e1970000-0000-4000-8000-000000000001', 'recap_demain')),
  'Nice', 'ville du rendez-vous');
select ok(
  (select data::text !~ '33600001970|example\.test' from pg_temp.recaps('e1970000-0000-4000-8000-000000000001', 'recap_demain')),
  'ni téléphone ni e-mail dans la notification');
select is(
  (select (data ->> 'demandes')::int from pg_temp.recaps('e1970000-0000-4000-8000-000000000001', 'recap_demain')),
  1, 'une demande sans réponse');
select is(
  (select (data ->> 'appels')::int from pg_temp.recaps('e1970000-0000-4000-8000-000000000001', 'recap_demain')),
  2, 'Manon : les appels du jour seulement');
select is(app.enqueue_recaps(pg_temp.paris('2027-03-01 18:40')), 0, 'deuxième passage : une seule fois');
select is(app.enqueue_recaps(pg_temp.paris('2027-03-02 18:10')), 0, 'mardi soir : rien de prévu mercredi, rien d''envoyé');

-- ---------- Réglages ----------
select pg_temp.connecter('e1970000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select is(public.my_recap_preferences(), '{"soir": true, "semaine": true, "heure": 18}'::jsonb, 'chef : activé par défaut, à 18 h');
select throws_ok($$ select public.set_recap_preferences(true, true, 9) $$, '22023', null, 'heure hors de 17 h à 21 h : refusée');
select lives_ok($$ select public.set_recap_preferences(false, true, 20) $$, 'chef : réglages enregistrés');
select is(public.my_recap_preferences(), '{"soir": false, "semaine": true, "heure": 20}'::jsonb, 'chef : réglages relus');
reset role;
select pg_temp.connecter('e1970000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select is(public.my_recap_preferences(), null, 'ouvrier : pas de récapitulatif');
select throws_ok($$ select public.set_recap_preferences(true, true, 18) $$, '42501', null, 'ouvrier : réglage refusé');
reset role;
select pg_temp.connecter('e1970000-0000-4000-8000-000000000005', 'particulier');
set local role authenticated;
select is(public.my_recap_preferences(), null, 'client : pas de récapitulatif');
select throws_ok($$ select public.set_recap_preferences(true, true, 18) $$, '42501', null, 'client : réglage refusé');
reset role;
set local role anon;
select throws_ok($$ select public.my_recap_preferences() $$, '42501', null, 'visiteur : fonction fermée');
reset role;
select ok(
  (select notification_preferences -> 'email' is null and notification_preferences -> 'recap' is not null
   from public.profiles where user_id = 'e1970000-0000-4000-8000-000000000002'),
  'les autres préférences ne sont pas touchées');

-- ---------- Le dimanche ----------
select is(app.enqueue_recaps(pg_temp.paris('2027-03-07 18:05')), 2,
  'dimanche à 18 h : le patron, et l''autre entreprise (rien de prévu mais une demande attend)');
select is(
  (select data ->> 'jour' from pg_temp.recaps('e1970000-0000-4000-8000-000000000001', 'recap_semaine')),
  '2027-03-08', 'la semaine commence le lundi');
select is(
  (select jsonb_path_query_array(data, '$.evenements[*].jour') from pg_temp.recaps('e1970000-0000-4000-8000-000000000001', 'recap_semaine')),
  '["2027-03-10"]'::jsonb, 'les travaux du mercredi');
select is(
  (select jsonb_array_length(data -> 'evenements') from pg_temp.recaps('e1970000-0000-4000-8000-000000000006', 'recap_semaine')),
  0, 'autre entreprise : semaine vide');
select is((select count(*)::int from pg_temp.recaps('e1970000-0000-4000-8000-000000000001', 'recap_demain')
  where data ->> 'jour' = '2027-03-08'), 0, 'le dimanche, la semaine remplace le récapitulatif du soir');
select is((select count(*)::int from pg_temp.recaps('e1970000-0000-4000-8000-000000000002', 'recap_semaine')), 0, 'chef : pas avant son heure');
select is(app.enqueue_recaps(pg_temp.paris('2027-03-07 20:05')), 1, 'dimanche à 20 h : le chef d''équipe');
select is((select count(*)::int from pg_temp.recaps('e1970000-0000-4000-8000-000000000002', 'recap_semaine')), 1, 'chef : sa semaine, à son heure');

-- Chef suspendu, entreprise non validée : plus rien.
update public.artisan_members set suspended_at = now(), suspended_reason = 'patron'
  where user_id = 'e1970000-0000-4000-8000-000000000002';
update public.artisans set status = 'suspendu' where id = 'e1971000-0000-4000-8000-000000000006';
select is(app.enqueue_recaps(pg_temp.paris('2027-03-14 20:05')), 0, 'chef suspendu : rien');
select is(app.enqueue_recaps(pg_temp.paris('2027-03-14 18:05')), 1,
  'entreprise suspendue : rien ; le patron de la première reçoit ce qui attend');
select is((select count(*)::int from pg_temp.recaps('e1970000-0000-4000-8000-000000000006', 'recap_semaine')), 1,
  'entreprise suspendue : pas de nouveau récapitulatif');

select * from finish();
rollback;
