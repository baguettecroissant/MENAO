-- Offre de lancement et formules tranchées (F-233, ADR 0431) : prix de référence et places de
-- l'offre lisibles par tous, paiement au démarrage ouvert à toutes les formules, lectures de plans
-- comptées par mois et par entreprise, bilan de l'essai pour le patron. Données fictives (e196…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e1960000-0000-4000-8000-000000000001', 'offre196.base@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e1960000-0000-4000-8000-000000000002', 'offre196.premium@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e1960000-0000-4000-8000-000000000003', 'offre196.ultimate@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e1960000-0000-4000-8000-000000000004', 'offre196.autre@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e1961000-0000-4000-8000-000000000001', 'e1960000-0000-4000-8000-000000000001', 'valide', 'BASE 196', 'communes', true),
  ('e1961000-0000-4000-8000-000000000002', 'e1960000-0000-4000-8000-000000000002', 'valide', 'PREMIUM 196', 'communes', true),
  ('e1961000-0000-4000-8000-000000000003', 'e1960000-0000-4000-8000-000000000003', 'valide', 'ULTIMATE 196', 'communes', true),
  ('e1961000-0000-4000-8000-000000000004', 'e1960000-0000-4000-8000-000000000004', 'valide', 'AUTRE 196', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status, trial_end, essai_demarre_le) values
  ('e1961000-0000-4000-8000-000000000001', 'base', 'cus_e196a', 'sub_e196a', 'trialing', now() + interval '10 days', now() - interval '50 days'),
  ('e1961000-0000-4000-8000-000000000002', 'premium', 'cus_e196b', 'sub_e196b', 'trialing', now() + interval '10 days', now() - interval '50 days'),
  ('e1961000-0000-4000-8000-000000000003', 'entreprise', 'cus_e196c', 'sub_e196c', 'active', null, null),
  ('e1961000-0000-4000-8000-000000000004', 'entreprise', 'cus_e196d', 'sub_e196d', 'active', null, null);

create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;

-- ---------- Prix de référence, points des cartes et droits ----------
select is(
  (select jsonb_object_agg(code, prix_reference_ht_centimes) from public.plans
   where code in ('base', 'premium', 'entreprise')),
  '{"base": null, "premium": 50000, "entreprise": 150000}'::jsonb, 'prix de référence : rien de barré sur Base');
select is(
  (select count(*)::int from public.plans where prix_reference_ht_centimes <= prix_mensuel_ht_centimes),
  0, 'le prix de référence dépasse toujours le prix en vigueur');
select throws_ok(
  $$ update public.plans set prix_reference_ht_centimes = prix_mensuel_ht_centimes where code = 'base' $$,
  '23514', null, 'prix de référence égal au prix : refusé');
select is(
  (select count(*)::int from public.plans where jsonb_array_length(points) = 0 and code <> 'logiciel'), 0,
  'chaque formule a ses points');
select is(
  (select count(*)::int from public.plans where limites -> 'agents' ? 'echeancier'),
  0, 'paiement au démarrage : plus de droit de formule');

-- ---------- Offre de lancement : lisible par tous, places restantes ----------
select set_config('test.prises',
  (select count(*)::text from public.subscriptions where status in ('trialing', 'active', 'past_due')), true);
set local role anon;
select is(public.launch_offer() -> 'active', 'true'::jsonb, 'visiteur : offre en cours');
select is((public.launch_offer() ->> 'places')::int, 500, 'visiteur : 500 places');
select is((public.launch_offer() ->> 'restantes')::int, 500 - current_setting('test.prises')::int,
  'visiteur : une place prise par abonnement en cours');
select throws_ok($$ select * from public.platform_settings $$, '42501', null,
  'visiteur : réglages illisibles');
reset role;
update public.platform_settings set value = '{"active": false, "places": 500}' where key = 'offre_lancement';
set local role anon;
select is(public.launch_offer() -> 'active', 'false'::jsonb, 'offre coupée');
reset role;
update public.platform_settings set value = '{"active": true, "places": 2}' where key = 'offre_lancement';
select is((public.launch_offer() ->> 'restantes')::int, 0, 'jamais moins de zéro place');
update public.platform_settings set value = '{"active": true, "places": 500}' where key = 'offre_lancement';

-- ---------- Paiement au démarrage : ouvert à toutes les formules ----------
set local role authenticated;
select pg_temp.connecter('e1960000-0000-4000-8000-000000000001');
select lives_ok($$ select public.set_payment_defaults(30, 40) $$, 'Base : tranche au démarrage acceptée');
select throws_ok($$ select public.set_payment_defaults(60, 40) $$, '22023', null,
  'Base : pourcentages invalides toujours refusés');
select pg_temp.connecter('e1960000-0000-4000-8000-000000000002');
select lives_ok($$ select public.set_payment_defaults(30, 40) $$, 'Premium : tranche au démarrage acceptée');
reset role;
select is(
  (select default_start_percent::int from public.artisans where id = 'e1961000-0000-4000-8000-000000000001'),
  40, 'Base : défaut enregistré');
select ok(
  pg_catalog.pg_get_functiondef(
    'public.artisan_send_quote(uuid, integer, date, integer, boolean, integer, date, boolean)'::regprocedure)
    not like '%''echeancier''%'
  and pg_catalog.pg_get_functiondef('public.set_payment_defaults(integer, integer)'::regprocedure)
    not like '%''echeancier''%',
  'plus aucun contrôle de formule sur l''échéancier');
select is(
  (select valeurs from public.plan_features where libelle = 'Échéancier en plusieurs tranches'),
  '{"base": true, "premium": true, "entreprise": true}'::jsonb, 'comparatif : échéancier dans les trois formules');
select is(
  (select valeurs from public.plan_features where libelle = 'Paiement en plusieurs fois pour vos clients'),
  '{"base": false, "premium": true, "entreprise": true}'::jsonb, 'comparatif : paiement en plusieurs fois du client, Premium et Ultimate');
select ok(
  (select points @> '[{"fort": "Paiement en plusieurs fois", "texte": "pour vos clients · à venir"}]'::jsonb
     and not points @> '[{"texte": "Paiement en plusieurs tranches, dès le démarrage"}]'::jsonb
   from public.plans where code = 'premium'),
  'carte Premium : paiement en plusieurs fois à la place de la tranche au démarrage');
select is(
  (select jsonb_array_length(points) from public.plans where code = 'premium'), 8,
  'carte Premium : huit points, plans de l''architecte en option');
select is(
  (select jsonb_path_query_array(points, '$[0 to 1].fort') from public.plans where code = 'premium'),
  '["Devis généré par l''IA", "Bibliothèque de prix fournisseurs"]'::jsonb,
  'carte Premium : le devis par IA et les prix fournisseurs d''abord');
select is(
  (select points -> 0 ->> 'fort' from public.plans where code = 'entreprise'),
  'Déposez les plans de l''architecte', 'carte Ultimate : les plans de l''architecte d''abord');
select ok(
  (select points @> '[{"fort": "Le client paie en ligne"}]'::jsonb from public.plans where code = 'base'),
  'carte Base : le client paie en ligne, sur le compte de l''artisan');
select is(
  (select valeurs ->> 'entreprise' from public.plan_features where libelle = 'DPGF créé depuis un plan'),
  '10 plans par mois', 'comparatif : 10 plans par mois');

-- ---------- Lectures de plans : comptées par mois et par entreprise ----------
set local role authenticated;
select pg_temp.connecter('e1960000-0000-4000-8000-000000000003');
select lives_ok($$ select public.artisan_create_plan_tender('Maison 196',
  '[{"path":"e1961000-0000-4000-8000-000000000003/0b6f3c4e-1d2a-4b5c-8d9e-0f1a2b3c9601.jpg","name":"niveau.jpg"}]'::jsonb,
  array['plaquiste']) $$, 'création');
select is(public.artisan_plan_reading_quota(), '{"used": 0, "limit": 10}'::jsonb, 'quota : 10 par défaut');
select lives_ok($$ select public.artisan_record_plan_reading(
  (select id from public.tenders where name = 'Maison 196')) $$, 'lecture comptée');
select is((public.artisan_plan_reading_quota() ->> 'used')::int, 1, 'une lecture ce mois-ci');
select is((select count(*)::int from public.tender_plan_readings), 1, 'l''entreprise lit ses lectures');
select throws_ok($$ insert into public.tender_plan_readings (artisan_id)
  values ('e1961000-0000-4000-8000-000000000003') $$, '42501', null, 'écriture directe refusée');

-- Une autre entreprise ne lit ni ne compte rien.
select pg_temp.connecter('e1960000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.tender_plan_readings), 0, 'autre entreprise : rien à lire');
select is((public.artisan_plan_reading_quota() ->> 'used')::int, 0, 'autre entreprise : son propre compteur');
select throws_ok($$ select public.artisan_record_plan_reading(
  (select id from public.tenders where name = 'Maison 196')) $$, '22023', null,
  'autre entreprise : appel d''offres introuvable');

-- Formule sans appels d'offres : refusé.
select pg_temp.connecter('e1960000-0000-4000-8000-000000000002');
select throws_ok($$ select public.artisan_plan_reading_quota() $$, '42501', null,
  'Premium : lectures de plans non comprises');
reset role;

-- Une lecture du mois précédent ne compte plus.
update public.tender_plan_readings set created_at = now() - interval '40 days';
set local role authenticated;
select pg_temp.connecter('e1960000-0000-4000-8000-000000000003');
select is((public.artisan_plan_reading_quota() ->> 'used')::int, 0, 'compteur remis à zéro chaque mois');
reset role;

set local role anon;
select throws_ok($$ select public.artisan_plan_reading_quota() $$, '42501', null, 'visiteur : refusé');
select throws_ok($$ select * from public.tender_plan_readings $$, '42501', null, 'visiteur : table illisible');
reset role;

-- ---------- Bilan de l'essai ----------
insert into public.voice_usage (artisan_id, call_id, agent, seconds, month, created_at) values
  ('e1961000-0000-4000-8000-000000000002', 'call_e196_1', 'secretaire', 120, date_trunc('month', now())::date, now() - interval '5 days'),
  ('e1961000-0000-4000-8000-000000000002', 'call_e196_2', 'secretaire', 90, date_trunc('month', now())::date, now() - interval '3 days'),
  ('e1961000-0000-4000-8000-000000000002', 'call_e196_3', 'devis', 200, date_trunc('month', now())::date, now() - interval '2 days'),
  ('e1961000-0000-4000-8000-000000000002', 'call_e196_4', 'secretaire', 60, date_trunc('month', now() - interval '80 days')::date, now() - interval '80 days');
set local role authenticated;
select pg_temp.connecter('e1960000-0000-4000-8000-000000000002');
select is(public.my_trial_summary() - 'fin',
  '{"formule": "premium", "appels": 2, "devis": 1, "relances": 0}'::jsonb,
  'Premium en essai : appels et devis depuis la mise en ligne');
select pg_temp.connecter('e1960000-0000-4000-8000-000000000003');
select is(public.my_trial_summary(), null::jsonb, 'hors essai : pas de bilan');
reset role;
set local role anon;
select throws_ok($$ select public.my_trial_summary() $$, '42501', null, 'visiteur : refusé');
reset role;

-- ---------- Plafonds de demandes et minutes de voix (04/12/2026) ----------
select is(
  (select jsonb_agg(jsonb_build_array(limites ->> 'demandes_mois', limites -> 'agents' ->> 'voix_minutes') order by ordre)
     from public.plans where code <> 'logiciel'),
  '[["5", "0"], ["15", "200"], [null, "500"]]'::jsonb,
  'demandes 5 / 15 / illimitées ; minutes 0 / 200 / 500');
select is(
  (select valeurs from public.plan_features where libelle = 'Minutes au téléphone incluses par mois'),
  '{"base": false, "premium": "200", "entreprise": "500"}'::jsonb,
  'comparatif : 200 et 500 minutes');
select is(
  (select valeurs from public.plan_features where libelle = 'Demandes reçues par mois'),
  '{"base": "Jusqu''à 5", "premium": "Jusqu''à 15", "entreprise": "Illimitées"}'::jsonb,
  'comparatif : jusqu''à 5 et 15 demandes');
select ok(
  (select points @> '[{"fort": "Manon répond au téléphone", "texte": "quand vous n''êtes pas disponible et organise vos rendez-vous · 200 min"}]'::jsonb
     from public.plans where code = 'premium'),
  'carte Premium : 200 minutes');
select ok(
  (select points @> '[{"fort": "500 minutes", "texte": "de Manon, votre assistante IA au téléphone"}]'::jsonb
     from public.plans where code = 'entreprise'),
  'carte Ultimate : 500 minutes');

select is(
  (select jsonb_path_query_array(points, '$[0 to 1].fort') from public.plans where code = 'base'),
  '["Devis et factures illimités", "Manon, votre assistante"]'::jsonb,
  'carte Base : devis puis Manon en tête');
select is(
  (select jsonb_agg(p ->> 'texte') from public.plans, jsonb_array_elements(points) p
    where code = 'base' and (p ->> 'absent')::boolean),
  '["Parler à Manon à la voix"]'::jsonb,
  'carte Base : seule la conversation à la voix est dite « non comprise » (F-496)');

select ok(
  (select points @> '[{"fort": "Devis généré par l''IA", "texte": ": décrivez le chantier à Manon, votre assistante IA, il est chiffré"}]'::jsonb
     from public.plans where code = 'premium'),
  'carte Premium : Manon, votre assistante IA');

select is(
  (select array_agg(accroche order by ordre) from public.plans where code in ('premium', 'entreprise')),
  array['Recommandé pour les auto-entrepreneurs et les entreprises jusqu''à 10 salariés',
        'Recommandé pour les entreprises de plus de 10 salariés'],
  'accroches : recommandé pour…');

select is(
  (select count(*)::int from public.plan_features where libelle = 'Devis pré-générés selon vos paramètres'), 0,
  'comparatif : plus de devis pré-générés');
select is(
  (select count(*)::int from public.plan_features where libelle = 'Demande d''avis Google après la réception'), 0,
  'comparatif : plus de demande d''avis Google');
select is(
  (select count(*)::int from public.plan_features where libelle = 'Plusieurs équipes sur un planning unifié'), 0,
  'comparatif : plus de « plusieurs équipes »');
select is(
  (select count(*)::int from public.plan_features where libelle = 'Planning partagé entre vos comptes'), 1,
  'comparatif : le planning partagé reste');
select ok(
  (select avantages ? 'Jusqu''à 15 demandes par mois, métiers illimités' from public.plans where code = 'premium'),
  'résumé Premium : 15 demandes');

select * from finish();
rollback;
