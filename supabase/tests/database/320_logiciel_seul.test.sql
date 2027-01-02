-- Logiciel seul (F-515, ADR 0674) : les outils sans les demandes, jamais public, dossier en
-- brouillon ; rien ne change pour les autres artisans. Données fictives (e320…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3200000-0000-4000-8000-000000000001', 'logiciel320.lyon@example.test', false, now(), '{"role":"artisan_en_attente"}', '{}'),
  ('e3200000-0000-4000-8000-000000000002', 'logiciel320.brouillon@example.test', false, now(), '{"role":"artisan_en_attente"}', '{}'),
  ('e3200000-0000-4000-8000-000000000003', 'logiciel320.valide@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3200000-0000-4000-8000-000000000004', 'logiciel320.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e3200000-0000-4000-8000-000000000005', 'logiciel320.equipe@example.test', false, now(), '{"role":"admin"}', '{}');
delete from public.artisans where user_id::text like 'e3200000%';
insert into public.artisans (id, user_id, status, raison_sociale, siret, sirene_active, sirene_checked_at, zone_mode, assujetti_tva, connect_charges_enabled) values
  ('e3201000-0000-4000-8000-000000000001', 'e3200000-0000-4000-8000-000000000001', 'brouillon', 'LYON 320', null, true, now(), 'communes', true, true),
  ('e3201000-0000-4000-8000-000000000002', 'e3200000-0000-4000-8000-000000000002', 'brouillon', 'BROUILLON 320', null, true, now(), 'communes', true, false),
  ('e3201000-0000-4000-8000-000000000003', 'e3200000-0000-4000-8000-000000000003', 'valide', 'VALIDE 320', null, true, now(), 'communes', true, true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e3201000-0000-4000-8000-000000000003', 'base', 'cus_e320c', 'sub_e320c', 'trialing');

create function pg_temp.connecter(uid uuid, p_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal2',
    'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;

-- État de l'abonnement recopié de Stripe, comme le font billing-software et stripe-webhook.
create function pg_temp.abonner(p_status text, p_keys text[] default '{}', p_sub text default 'sub_e320_l', p_end interval default '1 month', p_stop boolean default false)
returns boolean language sql as $$
  select public.save_software_subscription('e3201000-0000-4000-8000-000000000001', p_sub, p_status,
    now() + p_end, p_stop, array['menao_logiciel_mensuel'] || p_keys);
$$;

-- 1. La formule ne paraît nulle part : fermée à l'inscription comme sur le site.
select is((select ouverte from public.plans where code = 'logiciel'), false, 'la formule Logiciel n''est pas proposée');
select is((select prix_mensuel_ht_centimes from public.plans where code = 'logiciel'), 7900, '79 € hors taxes par mois');
set local role authenticated;
select pg_temp.connecter('e3200000-0000-4000-8000-000000000002', 'artisan_en_attente');
select throws_ok($$ select public.artisan_choose_plan('logiciel') $$, '22023', 'plan_unavailable',
  'elle ne se choisit pas depuis l''inscription avec chantiers');

select is(public.software_offer() ->> 'prix_centimes', '7900', 'le prix se lit avant de payer');
select is(jsonb_array_length(public.software_offer() -> 'options'), 2, 'et les deux options');
select is((select string_agg((o ->> 'code') || ' ' || (o ->> 'prix_centimes'), ', ' order by o ->> 'code')
  from jsonb_array_elements(public.software_offer() -> 'options') o), 'etudes 14900, manon 5900', 'chacune avec son prix');

-- 2. Il faut un SIRET vérifié, puis un paiement.
select throws_ok($$ select public.software_can_subscribe('e3201000-0000-4000-8000-000000000001') $$, '42501', null, 'réservé au serveur');
select throws_ok($$ select public.save_software_subscription('e3201000-0000-4000-8000-000000000002', 'sub_x', 'active', now(), false, '{}') $$, '42501', null,
  'personne ne s''ouvre l''espace sans payer');
reset role;
select is(public.software_can_subscribe('e3201000-0000-4000-8000-000000000001'), 'siret_unverified', 'sans SIRET, rien ne se paie');
update public.artisans set siret = '73282932000074' where id = 'e3201000-0000-4000-8000-000000000001';
select is(public.software_can_subscribe('e3201000-0000-4000-8000-000000000001'), 'ok', 'SIRET vérifié : il peut payer');
select is(public.software_can_subscribe('e3201000-0000-4000-8000-000000000003'), 'software_unavailable', 'un artisan validé ne bascule pas');
select is(pg_temp.abonner('incomplete'), false, 'paiement refusé : rien ne s''ouvre');
select is((select logiciel from public.artisans where id = 'e3201000-0000-4000-8000-000000000001'), false, 'toujours fermé');
set local role authenticated;
select pg_temp.connecter('e3200000-0000-4000-8000-000000000001', 'artisan_en_attente');
select is(app.my_pro_artisan_id(), null::uuid, 'avant : pas d''espace');
reset role;
select is(pg_temp.abonner('active'), true, 'premier paiement');
select is(pg_temp.abonner('active'), true, 'le même événement, rejoué');
select is((select raw_app_meta_data ->> 'role' from auth.users where id = 'e3200000-0000-4000-8000-000000000001'), 'artisan', 'son compte devient artisan');
select is(public.software_can_subscribe('e3201000-0000-4000-8000-000000000001'), 'already_subscribed', 'il ne paie pas deux fois');
select is((select count(*)::int from public.subscriptions where artisan_id = 'e3201000-0000-4000-8000-000000000001'), 0, 'à part des formules : ni prime ni parrainage');
set local role authenticated;
select pg_temp.connecter('e3200000-0000-4000-8000-000000000001');
select is(app.my_pro_artisan_id(), 'e3201000-0000-4000-8000-000000000001'::uuid, 'après : ses outils sont ouverts');
select is(public.pro_space_context('x', 'x') #>> '{artisan,status}', 'valide', 'son espace s''ouvre');
select is(public.pro_space_context('x', 'x') #>> '{artisan,logiciel,actif}', 'true', 'son espace sait qu''il n''a que le logiciel');
select is(public.pro_space_context('x', 'x') ->> 'charte', 'true', 'pas de charte à signer');
select is(public.my_ai_agents() ->> 'formule', 'logiciel', 'formule Logiciel');
select is(public.my_ai_agents() #>> '{agents,secretaire}', 'false', 'pas de secrétaire sans l''option');
select is(public.my_ai_agents() #>> '{questions,incluses}', '300', '300 questions à Manon');
select throws_ok($$ update public.artisans set logiciel = false $$, '42501', null, 'il ne change pas son état lui-même');
select throws_ok($$ update public.artisans set siret = null $$, '42501', null, 'son SIRET est figé');
select throws_ok($$ update public.software_access set status = 'active' $$, '42501', null, 'ni son abonnement');

-- 3. Options : elles suivent l'abonnement.
select throws_ok($$ select app.tender_artisan() $$, '42501', null, 'pas d''appels d''offres sans l''option');
reset role;
select is(pg_temp.abonner('active', '{menao_logiciel_manon,menao_logiciel_etudes}'), true, 'les deux options payées');
set local role authenticated;
select pg_temp.connecter('e3200000-0000-4000-8000-000000000001');
select is(public.my_ai_agents() #>> '{agents,secretaire}', 'true', 'la secrétaire s''ouvre');
select is(public.my_ai_agents() ->> 'secondes_incluses', '12000', '200 minutes par mois');
select is(app.tender_artisan(), 'e3201000-0000-4000-8000-000000000001'::uuid, 'les appels d''offres s''ouvrent');
reset role;
select is(pg_temp.abonner('active', '{menao_logiciel_etudes}'), true, 'il arrête Manon');
select is(pg_temp.abonner('active', '{menao_logiciel_etudes}'), true, 'événement rejoué');
set local role authenticated;
select pg_temp.connecter('e3200000-0000-4000-8000-000000000001');
select is(public.my_ai_agents() #>> '{agents,secretaire}', 'true', 'le mois payé reste ouvert');
select is(public.my_software() #>> '{options,0,choisie}', 'false', 'l''option ne sera plus prélevée');
select isnt(public.my_software() #>> '{options,0,jusqua}', null, 'et sa date de fin est dite');
reset role;
update public.software_access set options_fin = jsonb_build_object('manon', now() - interval '1 minute');
set local role authenticated;
select pg_temp.connecter('e3200000-0000-4000-8000-000000000001');
select is(public.my_ai_agents() #>> '{agents,secretaire}', 'false', 'mois fini : la secrétaire se referme');
select is(public.pro_space_context('x', 'x') #> '{artisan,logiciel,options}', '["etudes"]'::jsonb, 'le menu suit');

-- 4. Jamais public, ni relancé, ni compté parmi les inscrits.
reset role;
select is(app.artisan_is_visible('e3201000-0000-4000-8000-000000000001'), false, 'invisible des particuliers');
select is((select count(*)::int from app.launch_artisans() where artisan_id = 'e3201000-0000-4000-8000-000000000001'), 0,
  'hors du décompte des artisans à recruter');
select is(app.secretary_line_included('e3201000-0000-4000-8000-000000000001'), false, 'pas de ligne sans l''option');

-- 5. Les autres artisans ne bougent pas.
select is(app.artisan_is_visible('e3201000-0000-4000-8000-000000000003'), true, 'l''artisan validé reste visible');
select is(app.artisan_agents('e3201000-0000-4000-8000-000000000003') ->> 'formule', 'base', 'sa formule est la sienne');
set local role authenticated;
select pg_temp.connecter('e3200000-0000-4000-8000-000000000003');
select is(public.my_software(), null::jsonb, 'rien à lui montrer');
select is(public.pro_space_context('x', 'x') #> '{artisan,logiciel}', 'null'::jsonb, 'son espace est inchangé');
select is((select count(*)::int from public.software_access), 0, 'il ne voit pas l''accès des autres');
select pg_temp.connecter('e3200000-0000-4000-8000-000000000002', 'artisan_en_attente');
select is(app.my_pro_artisan_id(), null::uuid, 'un dossier en brouillon reste fermé');
select pg_temp.connecter('e3200000-0000-4000-8000-000000000004', 'particulier');
select is((select count(*)::int from public.area_alerts), 0, 'un particulier ne lit pas les alertes');

-- 6. Impayé, puis arrêté : plus d'envoi de devis, mais ses documents restent à lui.
reset role;
select is(pg_temp.abonner('past_due'), true, 'paiement refusé');
select is(app.artisan_subscription_active('e3201000-0000-4000-8000-000000000001'), true, '15 jours pour changer de carte');
update public.software_access set past_due_since = now() - interval '16 days' where artisan_id = 'e3201000-0000-4000-8000-000000000001';
select is(app.artisan_subscription_active('e3201000-0000-4000-8000-000000000001'), false, 'au-delà : fermé');
select is(pg_temp.abonner('active'), true, 'carte changée');
select is((select past_due_since from public.software_access where artisan_id = 'e3201000-0000-4000-8000-000000000001'), null::timestamptz, 'l''impayé s''efface');
select is(pg_temp.abonner('canceled', '{}', 'sub_e320_vieux'), false, 'un ancien abonnement n''écrase pas celui en cours');
select is(pg_temp.abonner('canceled'), true, 'abonnement arrêté');
select is(app.artisan_subscription_active('e3201000-0000-4000-8000-000000000001'), false, 'plus d''accès payant');
select is(public.software_can_subscribe('e3201000-0000-4000-8000-000000000001'), 'ok', 'il peut reprendre');
set local role authenticated;
select pg_temp.connecter('e3200000-0000-4000-8000-000000000001');
select is(app.my_pro_artisan_id(), 'e3201000-0000-4000-8000-000000000001'::uuid, 'ses documents restent à lui');
reset role;
select is(pg_temp.abonner('active', '{}', 'sub_e320_neuf'), true, 'il reprend avec un nouvel abonnement');
set local role authenticated;
select pg_temp.connecter('e3200000-0000-4000-8000-000000000001');

-- 7. Il veut des chantiers : dossier, puis formule.
select lives_ok($$ select public.request_software_jobs() $$, 'il demande des chantiers');
reset role;
update public.artisans set status = 'valide' where id = 'e3201000-0000-4000-8000-000000000001';
select is((select logiciel from public.artisans where id = 'e3201000-0000-4000-8000-000000000001'), true, 'validé sans formule : encore le logiciel');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e3201000-0000-4000-8000-000000000001', 'base', 'cus_e320a', 'sub_e320a', 'trialing');
select is((select logiciel from public.artisans where id = 'e3201000-0000-4000-8000-000000000001'), false, 'formule prise : artisan comme les autres');
select is(app.artisan_is_visible('e3201000-0000-4000-8000-000000000001'), true, 'et visible');

-- 8. « Me prévenir » hors des départements ouverts.
set local role anon;
select lives_ok($$ select public.subscribe_area_alert('Alerte320@Example.test', '69', 'Lyon') $$, 'un visiteur s''inscrit');
select lives_ok($$ select public.subscribe_area_alert('alerte320@example.test', '69', 'Lyon') $$, 'deux fois sans erreur');
select throws_ok($$ select public.subscribe_area_alert('pas-une-adresse', '69', 'Lyon') $$, '23514', null, 'adresse refusée');
select throws_ok($$ select count(*) from public.area_alerts $$, '42501', null, 'un visiteur ne lit rien');
reset role;
select is((select count(*)::int from public.area_alerts where email = 'alerte320@example.test'), 1, 'une seule ligne');

select * from finish();
rollback;
