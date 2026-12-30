-- Droits de l'équipe MENAO et file « À traiter » (F-479, ADR 0640) : cinq rôles, un niveau par
-- rubrique, cinq gestes graves ; double authentification partout ; la direction seule change un
-- droit. Données fictives (adresses droits290.*).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('d2900000-0000-4000-8000-000000000001', 'droits290.direction@example.test', false, now(), now(), '{"role":"admin"}', '{}'),
  ('d2900000-0000-4000-8000-000000000002', 'droits290.relation@example.test', false, now(), now(), '{"role":"support"}', '{}'),
  ('d2900000-0000-4000-8000-000000000003', 'droits290.resp@example.test', false, now(), now(), '{"role":"responsable_commercial"}', '{}'),
  ('d2900000-0000-4000-8000-000000000004', 'droits290.marketing@example.test', false, now(), now(), '{"role":"marketing"}', '{}'),
  ('d2900000-0000-4000-8000-000000000005', 'droits290.compta@example.test', false, now(), now(), '{"role":"comptabilite"}', '{}'),
  ('d2900000-0000-4000-8000-000000000006', 'droits290.client@example.test', false, now(), now(), '{"role":"particulier"}', '{}'),
  ('d2900000-0000-4000-8000-000000000007', 'droits290.artisan@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('d2900000-0000-4000-8000-000000000008', 'droits290.artisan2@example.test', false, now(), now(), '{"role":"artisan"}', '{}');

insert into public.artisans (id, user_id, status, submitted_at, zone_mode, base_location, radius_km, nom_commercial) values
  ('d2901000-0000-4000-8000-000000000001', 'd2900000-0000-4000-8000-000000000007', 'en_verification', now(), 'rayon',
   extensions.st_setsrid(extensions.st_makepoint(7.26, 43.70), 4326)::extensions.geography, 20, 'Couverture Fictive 290'),
  ('d2901000-0000-4000-8000-000000000002', 'd2900000-0000-4000-8000-000000000008', 'valide', now(), 'rayon',
   extensions.st_setsrid(extensions.st_makepoint(7.26, 43.70), 4326)::extensions.geography, 20, 'Jardins Fictifs 290');
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin)
values ('d2901000-0000-4000-8000-000000000001', 'decennale', 'd2901000/dec290.pdf', 'application/pdf', 100, current_date + 400);
insert into public.subscriptions (id, artisan_id, plan_code, status, stripe_customer_id, stripe_subscription_id)
select 'd2902000-0000-4000-8000-000000000001', 'd2901000-0000-4000-8000-000000000002', p.code, 'past_due', 'cus_fictif_290', 'sub_fictif_290'
from public.plans p order by p.code limit 1;
insert into public.tickets (id, type, user_id, message, subject, contact_email, contact_phone) values
  ('d2903000-0000-4000-8000-000000000001', 'contact', 'd2900000-0000-4000-8000-000000000006', 'Bonjour, question fictive.', 'Question 290', 'droits290.client@example.test', null),
  ('d2903000-0000-4000-8000-000000000002', 'rappel_pro', null, E'Prénom : Fictif290\nMétier : Peintre\nCommune : Nice', 'Rappel', 'droits290.rappel@example.test', '+33639980290');

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
-- Les éléments de cet essai, dans la file du membre connecté.
create function pg_temp.file() returns setof text language sql as $$
  select x ->> 'kind' from jsonb_array_elements(public.team_tasks()) x
  where x ->> 'id' like 'd290%' order by 1;
$$;

select has_table('public', 'team_rights', 'table des droits');
select ok((select relrowsecurity from pg_class where oid = 'public.team_rights'::regclass), 'RLS sur team_rights');
select ok((select relrowsecurity from pg_class where oid = 'public.team_task_claims'::regclass), 'RLS sur team_task_claims');
select is((select count(*)::int from public.team_rights), 55, 'cinq rôles, onze droits');

set local role authenticated;

-- ---------- Direction ----------
select pg_temp.connecter('d2900000-0000-4000-8000-000000000001', 'admin');
select ok(app.can_act('argent') and app.can_act('banque') and app.can_act('reglages'), 'direction : tout');
select results_eq('select pg_temp.file()', $$ values ('abonnement'), ('dossier'), ('ticket'), ('ticket') $$,
  'direction : toute la file');
select is(public.team_task_count(), jsonb_array_length(public.team_tasks()), 'pastille : le même nombre que la file');

-- ---------- Sans double authentification : rien ----------
select pg_temp.connecter('d2900000-0000-4000-8000-000000000002', 'support', 'aal1');
select ok(not app.is_team() and not app.is_staff() and not app.can_view('clients'), 'relation clients sans double authentification : rien');
select throws_ok('select public.team_tasks()', '42501', null, 'file refusée sans double authentification');
select is_empty('select 1 from public.team_rights', 'droits invisibles sans double authentification');

-- ---------- Relation clients ----------
select pg_temp.connecter('d2900000-0000-4000-8000-000000000002', 'support');
select results_eq('select pg_temp.file()', $$ values ('dossier'), ('ticket'), ('ticket') $$,
  'relation clients : messages, rappels et dossiers, pas l''argent');
select is((select count(*)::int from public.team_rights), 11, 'relation clients : ses droits seulement');
select isnt_empty($$ select 1 from public.artisan_documents where storage_path = 'd2901000/dec290.pdf' $$,
  'relation clients : lit les documents du dossier');
select lives_ok($$ select public.team_take_task('dossier', 'd2901000-0000-4000-8000-000000000001') $$, 'je m''en occupe');
select is((select x ->> 'mine' from jsonb_array_elements(public.team_tasks()) x where x ->> 'id' = 'd2901000-0000-4000-8000-000000000001'),
  'true', 'le dossier est à moi');
select lives_ok($$ select public.team_take_task('ticket', 'd2903000-0000-4000-8000-000000000001') $$, 'je prends le message');
select is((select handled_by from public.tickets where id = 'd2903000-0000-4000-8000-000000000001'),
  'd2900000-0000-4000-8000-000000000002'::uuid, 'message : responsable enregistré');
select lives_ok($$ select public.team_take_task('dossier', 'd2901000-0000-4000-8000-000000000001', false) $$, 'je rends la main');
select is_empty($$ select 1 from public.team_task_claims where ref_id = 'd2901000-0000-4000-8000-000000000001' $$, 'plus personne dessus');
select throws_ok($$ select public.team_take_task('abonnement', 'd2902000-0000-4000-8000-000000000001') $$, '22023', null,
  'un élément hors de ses droits n''existe pas');
select throws_ok($$ select public.admin_suspend_artisan('d2901000-0000-4000-8000-000000000002', 'Motif fictif') $$, '42501', null,
  'relation clients : ne retire pas un artisan');
select throws_ok($$ select public.admin_suspend_account('d2900000-0000-4000-8000-000000000006', 'Motif fictif') $$, '42501', null,
  'relation clients : ne bloque pas un compte');
select throws_ok('select * from public.admin_subscription_counts()', '42501', null, 'relation clients : pas les abonnements');
select throws_ok('select * from public.admin_commercials()', '42501', null, 'relation clients : pas les commerciaux');
select is_empty('select 1 from public.artisan_bank_details', 'relation clients : aucune coordonnée bancaire');
select is_empty('select 1 from public.menao_invoices_out', 'relation clients : aucune facture de MENAO');
select throws_ok($$ select public.admin_set_team_right('support', 'argent', 2) $$, '42501', null, 'nul ne se donne un droit');
select throws_ok($$ update public.team_rights set level = 2 where key = 'argent' $$, '42501', null, 'ni en écrivant dans la table');

-- ---------- Responsable commercial ----------
select pg_temp.connecter('d2900000-0000-4000-8000-000000000003', 'responsable_commercial');
select lives_ok('select * from public.admin_commercials()', 'responsable commercial : ses conseillers');
select isnt_empty($$ select 1 from public.artisans where id = 'd2901000-0000-4000-8000-000000000001' $$, 'responsable commercial : voit les artisans');
select is_empty($$ select 1 from public.artisan_documents where storage_path = 'd2901000/dec290.pdf' $$,
  'responsable commercial : pas les pièces des dossiers');
select throws_ok($$ select public.team_take_task('dossier', 'd2901000-0000-4000-8000-000000000001') $$, '22023', null,
  'responsable commercial : le dossier n''est pas dans sa file');
select throws_ok($$ select public.admin_decide_artisan('d2901000-0000-4000-8000-000000000001', 'valide', null) $$, '42501', null,
  'responsable commercial : ne valide pas un dossier');
select is_empty($$ select 1 from public.tickets where id = 'd2903000-0000-4000-8000-000000000001' $$, 'responsable commercial : pas les messages');
select throws_ok('select * from public.admin_staff_members()', '42501', null, 'responsable commercial : pas l''équipe');

-- ---------- Marketing ----------
select pg_temp.connecter('d2900000-0000-4000-8000-000000000004', 'marketing');
select is_empty('select pg_temp.file()', 'marketing : rien de cet essai à traiter');
select ok(app.can_act('croissance') and not app.can_view('artisans', 'clients', 'argent'), 'marketing : la croissance seule');
select is_empty($$ select 1 from public.profiles where user_id = 'd2900000-0000-4000-8000-000000000006' $$, 'marketing : aucun particulier');
select is_empty($$ select 1 from public.audit_logs $$, 'marketing : pas le journal');

-- ---------- Comptabilité ----------
select pg_temp.connecter('d2900000-0000-4000-8000-000000000005', 'comptabilite');
select results_eq('select pg_temp.file()', $$ values ('abonnement') $$, 'comptabilité : l''argent seulement');
select lives_ok('select * from public.admin_subscription_counts()', 'comptabilité : les abonnements');
select throws_ok($$ select public.admin_register_commercial(gen_random_uuid(), 'Fictif', 'fictif290') $$, '42501', null,
  'comptabilité : voit les commerciaux sans les modifier');
select ok(app.can_act('banque'), 'comptabilité : coordonnées bancaires');
select is_empty($$ select 1 from public.projects $$, 'comptabilité : pas les demandes');

-- ---------- Un droit changé prend effet tout de suite ----------
select pg_temp.connecter('d2900000-0000-4000-8000-000000000001', 'admin');
select lives_ok($$ select public.admin_set_team_right('support', 'clients', 1) $$, 'direction : clients en lecture');
select throws_ok($$ select public.admin_set_team_right('support', 'banque', 1) $$, '22023', null, 'un geste est permis ou non');
select throws_ok($$ select public.admin_set_team_right('admin', 'clients', 0) $$, '22023', null, 'la direction garde ses droits');
select isnt_empty($$ select 1 from public.audit_logs where action = 'equipe.droit' and data ->> 'droit' = 'clients' $$, 'changement journalisé');
select pg_temp.connecter('d2900000-0000-4000-8000-000000000002', 'support');
select isnt_empty($$ select 1 from public.tickets where id = 'd2903000-0000-4000-8000-000000000001' $$, 'lecture gardée');
select throws_ok($$ select public.staff_take_ticket('d2903000-0000-4000-8000-000000000001', true) $$, '42501', null, 'plus d''action');
select throws_ok($$ select public.add_ticket_message('d2903000-0000-4000-8000-000000000001', 'Réponse fictive') $$, '42501', null, 'plus de réponse');

-- ---------- Hors de l'équipe ----------
select pg_temp.connecter('d2900000-0000-4000-8000-000000000006', 'particulier');
select ok(not app.is_team() and app.team_level('clients') = 0, 'un particulier n''a aucun droit');
select throws_ok('select public.team_tasks()', '42501', null, 'un particulier ne lit pas la file');
select is_empty('select 1 from public.team_rights', 'un particulier ne lit pas les droits');

select * from finish();
rollback;
