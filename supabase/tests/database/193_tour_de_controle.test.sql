-- F-221 : tour de contrôle des demandes (ADR 0420) : campagnes et dépenses réservées aux admins en
-- double authentification ; attribution d'une demande à une campagne par le code du lien ;
-- priorité au moins servi (en essai, sous son objectif sur 30 jours, demandes directes exclues).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('f2210000-0000-4000-8000-000000000001', 'tour.client@example.test', false, now(), '{}', '{}'),
  ('f2220000-0000-4000-8000-000000000001', 'tour.artisan.a@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('f2220000-0000-4000-8000-000000000002', 'tour.artisan.b@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('f2230000-0000-4000-8000-000000000001', 'tour.support@example.test', false, now(), '{"role":"support"}', '{}'),
  ('f2230000-0000-4000-8000-000000000002', 'tour.admin@example.test', false, now(), '{"role":"admin"}', '{}');

create function pg_temp.connecter(uid uuid, app_role text, niveau text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', niveau, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

-- Deux plombiers validés il y a deux mois, à Nice, tous deux en essai.
insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, stripe_account_id, assujetti_tva) values
  ('f2240000-0000-4000-8000-000000000001', 'f2220000-0000-4000-8000-000000000001', 'valide', '00000002710002',
   'TOUR PLOMBERIE A', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'acct_tour_a', true),
  ('f2240000-0000-4000-8000-000000000002', 'f2220000-0000-4000-8000-000000000002', 'valide', '00000002710010',
   'TOUR PLOMBERIE B', '5710', '5 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, 'acct_tour_b', true);
insert into public.artisan_trades (artisan_id, trade_code) values
  ('f2240000-0000-4000-8000-000000000001', 'plombier'),
  ('f2240000-0000-4000-8000-000000000002', 'plombier');
insert into public.artisan_reviews (artisan_id, decision, created_at) values
  ('f2240000-0000-4000-8000-000000000001', 'valide', now() - interval '2 months'),
  ('f2240000-0000-4000-8000-000000000002', 'valide', now() - interval '2 months');
insert into public.subscriptions (artisan_id, stripe_customer_id, stripe_subscription_id, status, trial_end) values
  ('f2240000-0000-4000-8000-000000000001', 'cus_tour_a', 'sub_tour_a', 'trialing', now() + interval '30 days'),
  ('f2240000-0000-4000-8000-000000000002', 'cus_tour_b', 'sub_tour_b', 'trialing', now() + interval '30 days');

-- Deux demandes de plomberie à Nice pour A : une ordinaire, une directe (« Redemander un devis »).
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom,
  code_postal, location, criteria_validated_at, preferred_artisan_id) values
  ('f2250000-0000-4000-8000-000000000001', 'f2210000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Fuite sous l''évier.', 'plombier', '06088', 'Nice', '06000', 'SRID=4326;POINT(7.26 43.70)', now(), null),
  ('f2250000-0000-4000-8000-000000000002', 'f2210000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Changer un robinet.', 'plombier', '06088', 'Nice', '06000', 'SRID=4326;POINT(7.26 43.70)', now(),
   'f2240000-0000-4000-8000-000000000001');
insert into public.requests (project_id, artisan_id, particulier_id, contact_phone, status) values
  ('f2250000-0000-4000-8000-000000000001', 'f2240000-0000-4000-8000-000000000001',
   'f2210000-0000-4000-8000-000000000001', '+33612345678', 'envoyee'),
  ('f2250000-0000-4000-8000-000000000002', 'f2240000-0000-4000-8000-000000000001',
   'f2210000-0000-4000-8000-000000000001', '+33612345678', 'envoyee');

-- ---------- Priorité au moins servi ----------
select is(app.artisan_requests_30d('f2240000-0000-4000-8000-000000000001'), 1,
  'A : une demande sur 30 jours, la demande directe ne compte pas');
select is(app.artisan_priority_served('f2240000-0000-4000-8000-000000000001'), 1,
  'A, en essai et sous l''objectif de 4 : prioritaire avec 1 demande reçue');
select is(app.artisan_priority_served('f2240000-0000-4000-8000-000000000002'), 0,
  'B, en essai sans aucune demande : prioritaire avant A');

insert into public.artisan_lead_targets (artisan_id, objectif)
  values ('f2240000-0000-4000-8000-000000000001', 1);
select is(app.artisan_priority_served('f2240000-0000-4000-8000-000000000001'), null,
  'A a atteint son objectif propre : plus de priorité');
update public.artisan_lead_targets set objectif = 0
  where artisan_id = 'f2240000-0000-4000-8000-000000000001';
select is(app.artisan_priority_served('f2240000-0000-4000-8000-000000000001'), null,
  'objectif à 0 (hors suivi) : pas de priorité');
delete from public.artisan_lead_targets where artisan_id = 'f2240000-0000-4000-8000-000000000001';

update public.subscriptions set status = 'active' where artisan_id = 'f2240000-0000-4000-8000-000000000002';
select is(app.artisan_priority_served('f2240000-0000-4000-8000-000000000002'), null,
  'B n''est plus en essai : pas de priorité');
update public.subscriptions set status = 'trialing' where artisan_id = 'f2240000-0000-4000-8000-000000000002';

update public.platform_settings set value = 'false' where key = 'priorite_moins_servi';
select is(app.artisan_priority_served('f2240000-0000-4000-8000-000000000002'), null,
  'réglage coupé : pas de priorité');
update public.platform_settings set value = 'true' where key = 'priorite_moins_servi';

-- ---------- Campagnes : réservées aux admins en double authentification ----------
insert into public.ad_campaigns (id, code, nom, canal, trade_code, secteur, budget_jour, statut) values
  ('f2260000-0000-4000-8000-000000000001', 'tour-brouillon', 'Brouillon', 'google', 'plombier', 1, 1000, 'brouillon');

set local role authenticated;
select pg_temp.connecter('f2220000-0000-4000-8000-000000000001', 'artisan');
select is((select count(*)::int from public.ad_campaigns), 0, 'artisan : aucune campagne lisible');
select is((select count(*)::int from public.ad_campaign_days), 0, 'artisan : aucune dépense lisible');
select is((select count(*)::int from public.ad_campaign_attributions), 0, 'artisan : aucune attribution lisible');
select throws_ok('select public.admin_control_tower()', '42501', null, 'artisan : tour de contrôle refusée');
select throws_ok(
  $$ select public.admin_save_ad_campaign('Plombier Nice', 'google', 'plombier', 1, 2000, 'active', 'tour-plombier-nice') $$,
  '42501', null, 'artisan : création de campagne refusée');
select pg_temp.connecter('f2230000-0000-4000-8000-000000000001', 'support', 'aal2');
select throws_ok('select public.admin_control_tower()', '42501', null, 'support : tour de contrôle refusée');
select is((select count(*)::int from public.ad_campaigns), 0, 'support : aucune campagne lisible');
select pg_temp.connecter('f2230000-0000-4000-8000-000000000002', 'admin', 'aal1');
select throws_ok('select public.admin_control_tower()', '42501', null,
  'admin sans double authentification : refusé');

select pg_temp.connecter('f2230000-0000-4000-8000-000000000002', 'admin', 'aal2');
select lives_ok(
  $$ select public.admin_save_ad_campaign('Plombier Nice', 'google', 'plombier', 1, 2000, 'active', 'tour-plombier-nice') $$,
  'admin : campagne créée');
select is((select count(*)::int from public.ad_campaigns), 2, 'admin : campagnes lisibles');
select throws_ok(
  $$ select public.admin_save_ad_campaign('Autre', 'meta', 'plombier', 1, 2000, 'active', 'tour-plombier-nice') $$,
  '22023', null, 'code déjà pris : refusé');
select throws_ok(
  $$ select public.admin_save_ad_campaign('Autre', 'meta', 'plombier', 0, 2000, 'active', 'tour-autre') $$,
  '22023', null, 'secteur inconnu : refusé');
select throws_ok(
  $$ select public.admin_save_ad_campaign('Autre', 'meta', 'inconnu', 1, 2000, 'active', 'tour-autre') $$,
  '22023', null, 'métier inconnu : refusé');
select throws_ok(
  $$ select public.admin_save_ad_campaign('Autre', 'meta', 'plombier', 1, 2000, 'active', 'tour-change',
       (select id from public.ad_campaigns where code = 'tour-plombier-nice')) $$,
  '22023', null, 'le code d''une campagne ne change jamais');
select lives_ok(
  $$ select public.admin_save_ad_campaign('Plombier Nice, recherche', 'google', 'plombier', 1, 3500, 'en_pause', null,
       (select id from public.ad_campaigns where code = 'tour-plombier-nice')) $$,
  'admin : campagne modifiée');
select results_eq(
  $$ select nom, budget_jour, statut from public.ad_campaigns where code = 'tour-plombier-nice' $$,
  $$ values ('Plombier Nice, recherche'::text, 3500, 'en_pause'::text) $$,
  'nom, budget et statut enregistrés');
select throws_ok(
  $$ insert into public.ad_campaigns (code, nom, canal, trade_code, secteur) values ('tour-direct', 'X', 'meta', 'plombier', 1) $$,
  '42501', null, 'écriture directe refusée');

-- Dépenses.
select lives_ok(
  $$ select public.admin_save_ad_spend((select id from public.ad_campaigns where code = 'tour-plombier-nice'),
       (now() at time zone 'Europe/Paris')::date, 1500, 20) $$,
  'dépense du jour saisie');
select lives_ok(
  $$ select public.admin_save_ad_spend((select id from public.ad_campaigns where code = 'tour-plombier-nice'),
       (now() at time zone 'Europe/Paris')::date, 1800, 24) $$,
  'dépense du jour corrigée');
select results_eq(
  $$ select depense, clics from public.ad_campaign_days $$,
  $$ values (1800, 24) $$,
  'une seule ligne par campagne et par jour');
select throws_ok(
  $$ select public.admin_save_ad_spend((select id from public.ad_campaigns where code = 'tour-plombier-nice'),
       ((now() at time zone 'Europe/Paris')::date + 1), 1500) $$,
  '22023', null, 'jour à venir : refusé');
select throws_ok(
  $$ select public.admin_save_ad_spend('00000000-0000-4000-8000-000000000000',
       (now() at time zone 'Europe/Paris')::date, 1500) $$,
  '22023', null, 'campagne inconnue : refusée');
reset role;

-- ---------- Attribution par le code du lien (clé serveur) ----------
select is(public.attribute_project_partner('f2250000-0000-4000-8000-000000000001', 'tour-brouillon'), false,
  'campagne en brouillon : aucune attribution');
select is(public.attribute_project_partner('f2250000-0000-4000-8000-000000000001', 'Tour-Plombier-Nice '), true,
  'demande attribuée à la campagne par son code');
select is(public.attribute_project_partner('f2250000-0000-4000-8000-000000000001', 'tour-plombier-nice'), false,
  'une seule attribution par demande');
select is(public.attribute_project_partner('f2250000-0000-4000-8000-000000000002', 'code-inconnu'), false,
  'code inconnu : aucune attribution');
select is(app.link_code_taken('tour-plombier-nice'), true, 'le code d''une campagne est réservé');

-- ---------- Chiffres de la tour ----------
set local role authenticated;
select pg_temp.connecter('f2230000-0000-4000-8000-000000000002', 'admin', 'aal2');
select is((public.admin_control_tower() ->> 'objectif_defaut')::int, 4, 'objectif par défaut : 4 demandes');
select is((public.admin_control_tower() ->> 'plafond')::int, 8000, 'plafond par artisan : 80 €');
select is((public.admin_control_tower() ->> 'cout_reference')::int, 3300, 'coût de référence : 33 €');
select is((public.admin_control_tower() ->> 'priorite')::boolean, true, 'priorité au moins servi active');
select results_eq(
  $$ select a ->> 'nom', a ->> 'code_postal', (a -> 'recues' ->> 'plombier')::int, (a ->> 'directes')::int,
       (a ->> 'recues_30j')::int, (a ->> 'essai')::boolean, (a ->> 'objectif')::int
     from json_array_elements(public.admin_control_tower() -> 'artisans') a
     where a ->> 'nom' like 'TOUR PLOMBERIE %' order by a ->> 'nom' $$,
  $$ values ('TOUR PLOMBERIE A'::text, '06000'::text, 1, 1, 1, true, 4),
            ('TOUR PLOMBERIE B'::text, '06000'::text, null::int, 0, 0, true, 4) $$,
  'demandes reçues par métier, directes à part, essai et objectif');
select results_eq(
  $$ select d ->> 'metier', d ->> 'code_postal', (d ->> 'n')::int, (d ->> 'artisans')::int,
       (select c.code from public.ad_campaigns c where c.id = (d ->> 'campagne')::uuid)
     from json_array_elements(public.admin_control_tower() -> 'demandes') d
     where d ->> 'campagne' is not null $$,
  $$ values ('plombier'::text, '06000'::text, 1, 1, 'tour-plombier-nice'::text) $$,
  'une demande du mois (la directe est à part), rattachée à sa campagne');
select results_eq(
  $$ select c ->> 'code', (c ->> 'secteur')::int, (c ->> 'budget_jour')::int, c ->> 'statut',
       (c -> 'jours' -> 0 ->> 'depense')::int, (c ->> 'depense_totale')::int, (c ->> 'projets')::int
     from json_array_elements(public.admin_control_tower() -> 'campagnes') c
     where c ->> 'code' = 'tour-plombier-nice' $$,
  $$ values ('tour-plombier-nice'::text, 1, 3500, 'en_pause'::text, 1800, 1800, 1) $$,
  'campagne avec sa dépense du mois et ses demandes arrivées par le lien');
select throws_ok($$ select public.admin_control_tower((current_date + interval '2 months')::date) $$,
  '22023', null, 'mois à venir : refusé');

select lives_ok(
  $$ select public.admin_save_ad_spend((select id from public.ad_campaigns where code = 'tour-plombier-nice'),
       (now() at time zone 'Europe/Paris')::date, null) $$,
  'saisie du jour effacée');
select is((select count(*)::int from public.ad_campaign_days), 0, 'plus aucune dépense');
reset role;

select * from finish();
rollback;
