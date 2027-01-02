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

-- 1. La formule ne paraît nulle part : fermée à l'inscription comme sur le site.
select is((select ouverte from public.plans where code = 'logiciel'), false, 'la formule Logiciel n''est pas proposée');
select is((select prix_mensuel_ht_centimes from public.plans where code = 'logiciel'), 7900, '79 € hors taxes par mois');
set local role authenticated;
select pg_temp.connecter('e3200000-0000-4000-8000-000000000002', 'artisan_en_attente');
select throws_ok($$ select public.artisan_choose_plan('logiciel') $$, '22023', 'plan_unavailable',
  'elle ne se choisit pas depuis l''inscription avec chantiers');

-- 2. Il faut un SIRET vérifié.
select pg_temp.connecter('e3200000-0000-4000-8000-000000000001', 'artisan_en_attente');
select throws_ok($$ select public.open_software_space() $$, '22023', 'siret_unverified', 'sans SIRET, rien ne s''ouvre');
reset role;
update public.artisans set siret = '73282932000074' where id = 'e3201000-0000-4000-8000-000000000001';
set local role authenticated;
select pg_temp.connecter('e3200000-0000-4000-8000-000000000001', 'artisan_en_attente');
select is(app.my_pro_artisan_id(), null::uuid, 'avant : pas d''espace');
select ok(public.open_software_space() between now() + interval '29 days' and now() + interval '31 days', '30 jours d''essai');
select lives_ok($$ select public.open_software_space() $$, 'rouvrir ne change rien');
select pg_temp.connecter('e3200000-0000-4000-8000-000000000001');
select is(app.my_pro_artisan_id(), 'e3201000-0000-4000-8000-000000000001'::uuid, 'après : ses outils sont ouverts');
select is(public.pro_space_context('x', 'x') #>> '{artisan,status}', 'valide', 'son espace s''ouvre');
select isnt(public.pro_space_context('x', 'x') #>> '{artisan,logiciel,fin_essai}', null, 'son espace sait qu''il n''a que le logiciel');
select is(public.pro_space_context('x', 'x') ->> 'charte', 'true', 'pas de charte à signer');
select is(public.my_ai_agents() ->> 'formule', 'logiciel', 'formule Logiciel');
select is(public.my_ai_agents() #>> '{agents,secretaire}', 'false', 'pas de secrétaire sans l''option');
select is(public.my_ai_agents() #>> '{questions,incluses}', '300', '300 questions à Manon');
select throws_ok($$ update public.artisans set logiciel = false $$, '42501', null, 'il ne change pas son état lui-même');
select throws_ok($$ update public.artisans set siret = null $$, '42501', null, 'son SIRET est figé');
select throws_ok($$ update public.software_access set trial_ends_at = now() + interval '1 year' $$, '42501', null,
  'il ne prolonge pas son essai');

-- 3. Options : Manon au téléphone, plans et appels d'offres.
select lives_ok($$ select public.set_software_option('manon', true) $$, 'option Manon');
select is(public.my_ai_agents() #>> '{agents,secretaire}', 'true', 'la secrétaire s''ouvre');
select is(public.my_ai_agents() ->> 'secondes_incluses', '1800', '30 minutes pendant l''essai');
select throws_ok($$ select app.tender_artisan() $$, '42501', null, 'pas d''appels d''offres sans l''option');
select lives_ok($$ select public.set_software_option('etudes', true) $$, 'option Plans');
select is(app.tender_artisan(), 'e3201000-0000-4000-8000-000000000001'::uuid, 'les appels d''offres s''ouvrent');
select lives_ok($$ select public.set_software_option('manon', false) $$, 'option retirée');
select is(public.my_ai_agents() #>> '{agents,secretaire}', 'false', 'la secrétaire se referme');
select throws_ok($$ select public.set_software_option('inconnue', true) $$, '22023', 'option_unavailable', 'option inconnue');
select is(jsonb_array_length(public.my_software() -> 'options'), 2, 'ses deux options');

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
select throws_ok($$ select public.open_software_space() $$, '22023', 'software_unavailable', 'un artisan validé ne bascule pas');
select is(public.my_software(), null::jsonb, 'rien à lui montrer');
select is(public.pro_space_context('x', 'x') #> '{artisan,logiciel}', 'null'::jsonb, 'son espace est inchangé');
select throws_ok($$ select public.set_software_option('manon', true) $$, '42501', null, 'pas d''option pour lui');
select is((select count(*)::int from public.software_access), 0, 'il ne voit pas l''accès des autres');
select pg_temp.connecter('e3200000-0000-4000-8000-000000000002', 'artisan_en_attente');
select is(app.my_pro_artisan_id(), null::uuid, 'un dossier en brouillon reste fermé');
select pg_temp.connecter('e3200000-0000-4000-8000-000000000004', 'particulier');
select throws_ok($$ select public.open_software_space() $$, '42501', null, 'un particulier n''ouvre rien');
select is((select count(*)::int from public.area_alerts), 0, 'un particulier ne lit pas les alertes');

-- 6. Essai terminé : plus d'envoi de devis ni d'option.
reset role;
update public.software_access set trial_ends_at = now() - interval '1 minute' where artisan_id = 'e3201000-0000-4000-8000-000000000001';
select is(app.artisan_subscription_active('e3201000-0000-4000-8000-000000000001'), false, 'essai terminé');
set local role authenticated;
select pg_temp.connecter('e3200000-0000-4000-8000-000000000001');
select throws_ok($$ select public.set_software_option('manon', true) $$, '42501', null, 'plus d''option');
select is(app.my_pro_artisan_id(), 'e3201000-0000-4000-8000-000000000001'::uuid, 'ses documents restent à lui');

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
