-- Comptes de démonstration des commerciaux (F-478, ADR 0639) : dates recalées en jours ouvrés,
-- remise à neuf, aucun envoi réel, copie illisible depuis l'API.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------- Dates ----------
select is(app.demo_date('2026-12-30', '2026-12-30', '2027-01-04'), '2027-01-04'::date, 'référence → aujourd''hui');
select is(app.demo_date('2026-12-31', '2026-12-30', '2027-01-08'), '2027-01-11'::date, 'le lendemain d''un vendredi est un lundi');
select is(app.demo_date('2026-12-29', '2026-12-30', '2027-01-04'), '2027-01-01'::date, 'la veille d''un lundi est un vendredi');
select is(app.demo_date('2026-12-30', '2026-12-30', '2027-01-10'), '2027-01-08'::date, 'un dimanche, « aujourd''hui » est le vendredi');
select ok(not exists (
  select 1 from generate_series(0, 60) j, generate_series(0, 13) d
  where extract(isodow from app.demo_date(date '2026-12-01' + j, '2026-12-30', date '2027-01-04' + d)) > 5
), 'jamais un week-end');
select is(
  app.demo_recaler('{"a":"2026-12-30","b":"2026-12-31T09:00:00+01:00","c":{"d":"2026-12-30"},"n":"DEVIS-2026-0014"}',
    '2026-12-30', '2027-01-04'),
  '{"a":"2027-01-04","b":"2027-01-05T09:00:00","c":{"d":"2027-01-04"},"n":"DEVIS-2026-0014"}'::jsonb,
  'dates recalées partout, numéros intacts, heure de Paris gardée');

-- ---------- Comptes ----------
insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c3100000-0000-4000-8000-000000000001', 'demo310@example.test', false, now(), '{"role":"artisan","demo_vente":true}', '{}'),
  ('c3100000-0000-4000-8000-000000000002', 'reel310@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c3100000-0000-4000-8000-000000000003', 'faux310@example.test', false, now(), '{"role":"artisan"}', '{"demo_vente":true}');
insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, assujetti_tva, masque_public) values
  ('c3101000-0000-4000-8000-000000000001', 'c3100000-0000-4000-8000-000000000001', 'valide', '00000031000003',
   'DEMO VENTE', '5710', '1 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('c3101000-0000-4000-8000-000000000002', 'c3100000-0000-4000-8000-000000000002', 'valide', '00000031000011',
   'ARTISAN REEL', '5710', '2 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, false);
select ok(app.is_sales_demo('c3100000-0000-4000-8000-000000000001'), 'compte de démonstration reconnu');
select ok(not app.is_sales_demo('c3100000-0000-4000-8000-000000000002'), 'artisan réel non reconnu');
select ok(not app.is_sales_demo('c3100000-0000-4000-8000-000000000003'), 'user_metadata ne compte jamais (règle 7)');
select ok(not app.is_demo_account('c3100000-0000-4000-8000-000000000001'), 'séparé des comptes d''examen des magasins');

-- ---------- Fiche ----------
select ok(not app.artisan_is_visible('c3101000-0000-4000-8000-000000000001'), 'fiche introuvable du public');
select set_config('request.jwt.claims', '{"sub":"c3100000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"artisan","demo_vente":true}}', true);
select ok(public.pro_space_context(null, null)::text ~ '"masque_public": false', 'aucun bandeau « Fiche masquée » dans son espace');
select set_config('request.jwt.claims', null, true);

-- ---------- Aucun envoi ----------
insert into public.clients (id, artisan_id, kind, first_name, last_name, email) values
  ('c3102000-0000-4000-8000-000000000001', 'c3101000-0000-4000-8000-000000000001', 'particulier', 'Client', 'Démo', 'vrai310@example.test'),
  ('c3102000-0000-4000-8000-000000000002', 'c3101000-0000-4000-8000-000000000002', 'particulier', 'Client', 'Réel', 'client310@example.test');
insert into public.notifications (id, user_id, client_id, type, channel, data) values
  ('c3103000-0000-4000-8000-000000000001', 'c3100000-0000-4000-8000-000000000001', null, 'nouvelle_demande', 'email', '{}'),
  ('c3103000-0000-4000-8000-000000000002', null, 'c3102000-0000-4000-8000-000000000001', 'devis_client', 'email', '{}'),
  ('c3103000-0000-4000-8000-000000000003', 'c3100000-0000-4000-8000-000000000002', null, 'nouvelle_demande', 'email', '{}'),
  ('c3103000-0000-4000-8000-000000000004', null, 'c3102000-0000-4000-8000-000000000002', 'devis_client', 'email', '{}');
select results_eq(
  $$ select status::text from public.notifications where id::text like 'c3103000-%' order by id $$,
  $$ values ('ignoree'), ('ignoree'), ('a_envoyer'), ('a_envoyer') $$,
  'rien ne part de la démonstration ; les vrais artisans envoient comme avant');
insert into public.secretary_sms (id, artisan_id, call_id, recipient, kind, status) values
  ('c3104000-0000-4000-8000-000000000001', 'c3101000-0000-4000-8000-000000000001', 'demo310', 'appelant', 'message', 'a_envoyer');
select is((select status from public.secretary_sms where id = 'c3104000-0000-4000-8000-000000000001'), 'echec', 'aucun SMS');

-- ---------- Remise à neuf ----------
-- La base de test peut déjà porter une vraie copie.
delete from app.demo_vente_lignes;
delete from app.demo_vente_comptes;
select is(app.reset_sales_demo(), 0, 'sans copie : rien ne se passe');
-- Un membre d'équipe fictif, et un particulier sans lien avec la démonstration.
insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c3100000-0000-4000-8000-000000000004', 'equipe310@example.test', false, now(), '{"role":"artisan","demo_vente":true}', '{}'),
  ('c3100000-0000-4000-8000-000000000005', 'ancien310@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisan_members (artisan_id, user_id, role) values
  ('c3101000-0000-4000-8000-000000000001', 'c3100000-0000-4000-8000-000000000004', 'ouvrier');
insert into app.demo_vente_comptes (user_id, artisan_id, email, jour_reference) values
  ('c3100000-0000-4000-8000-000000000001', 'c3101000-0000-4000-8000-000000000001', 'demo310@example.test', '2026-12-30');
insert into app.demo_vente_lignes (table_nom, ligne)
select 'auth.users', to_jsonb(u) from auth.users u where u.id = 'c3100000-0000-4000-8000-000000000001'
union all select 'public.artisans', to_jsonb(a) from public.artisans a where a.id = 'c3101000-0000-4000-8000-000000000001'
union all select 'public.artisan_members', to_jsonb(m) from public.artisan_members m where m.user_id = 'c3100000-0000-4000-8000-000000000004'
union all select 'public.clients', to_jsonb(c) - 'notes' from public.clients c where c.id = 'c3102000-0000-4000-8000-000000000001';
update public.artisans set nom_commercial = 'Changé en rendez-vous' where id = 'c3101000-0000-4000-8000-000000000001';
update auth.users set email = 'autre310@example.test' where id = 'c3100000-0000-4000-8000-000000000001';
insert into public.clients (artisan_id, kind, first_name, last_name) values
  ('c3101000-0000-4000-8000-000000000001', 'particulier', 'Ajouté', 'En rendez-vous');
select is(app.reset_sales_demo('2027-01-04'), 4, 'quatre lignes reposées');
select is((select nom_commercial from public.artisans where id = 'c3101000-0000-4000-8000-000000000001'), null, 'fiche d''origine');
select is((select count(*)::int from public.clients where artisan_id = 'c3101000-0000-4000-8000-000000000001'), 1, 'client ajouté effacé');
select is((select email::text from auth.users where id = 'c3100000-0000-4000-8000-000000000001'), 'demo310@example.test', 'adresse remise');
select is((select count(*)::int from public.clients where artisan_id = 'c3101000-0000-4000-8000-000000000002'), 1, 'artisan réel intact');
select is((select raw_app_meta_data ->> 'role' from auth.users where id = 'c3100000-0000-4000-8000-000000000004'), 'artisan', 'membre fictif : toujours artisan');
select is((select raw_app_meta_data ->> 'role' from auth.users where id = 'c3100000-0000-4000-8000-000000000005'), 'particulier', 'les autres comptes gardent leur rôle');
select is(current_setting('session_replication_role'), 'origin', 'déclencheurs rétablis');

update app.demo_vente_comptes set user_id = 'c3100000-0000-4000-8000-000000000002', artisan_id = 'c3101000-0000-4000-8000-000000000002';
select throws_ok('select app.reset_sales_demo()', '42501', null, 'jamais une vraie fiche');

-- ---------- Accès ----------
select ok(not has_table_privilege('authenticated', 'app.demo_vente_lignes', 'select'), 'copie illisible connecté');
select ok(not has_table_privilege('anon', 'app.demo_vente_comptes', 'select'), 'comptes illisibles sans session');
select ok(not has_function_privilege('authenticated', 'app.reset_sales_demo(date)', 'execute'), 'remise à neuf réservée à la base');

select * from finish();
rollback;
