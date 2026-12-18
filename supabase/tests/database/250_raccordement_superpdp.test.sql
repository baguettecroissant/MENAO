-- Lot 120, facture électronique lot B « raccordement » (F-313, ADR 0504) : état du raccordement
-- pour le patron seul, clés d'accès et demandes d'autorisation fermées, « garder l'autre », vue
-- de l'équipe MENAO, relève programmée. Données fictives (e250…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2502000-0000-4000-8000-000000000001', 'rs250.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2502000-0000-4000-8000-000000000002', 'rs250.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}'),
  ('e2502000-0000-4000-8000-000000000003', 'rs250.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Léo"}'),
  ('e2502000-0000-4000-8000-000000000004', 'rs250.equipe@example.test', false, now(), '{"role":"admin"}', '{"first_name":"Equipe"}'),
  ('e2502000-0000-4000-8000-000000000005', 'rs250.client@example.test', false, now(), '{"role":"particulier"}', '{"first_name":"Ana"}');

create function pg_temp.connecter(uid uuid, app_role text, niveau text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', niveau, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, assujetti_tva) values
  ('e2504000-0000-4000-8000-000000000001', 'e2502000-0000-4000-8000-000000000001', 'valide', '00000002700011',
   'PLATRERIE 250', '1000', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true),
  ('e2504000-0000-4000-8000-000000000002', 'e2502000-0000-4000-8000-000000000002', 'valide', '00000001900018',
   'AUTRE 250', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true);
insert into public.artisan_members (artisan_id, user_id, role) values
  ('e2504000-0000-4000-8000-000000000001', 'e2502000-0000-4000-8000-000000000003', 'ouvrier');

-- Écritures par la clé de service (fonctions serveur).
insert into public.einvoice_connections (artisan_id, env, status, company_id, company_number, company_name,
  directory_identifier, last_sync_at) values
  ('e2504000-0000-4000-8000-000000000001', 'sandbox', 'reliee', 101, '000000027', 'PLATRERIE 250',
   '0225:000000027', now() - interval '4 minutes'),
  ('e2504000-0000-4000-8000-000000000002', 'sandbox', 'ailleurs', 102, '000000019', 'AUTRE 250', null, null);
insert into public.einvoice_connection_tokens (artisan_id, refresh_token_enc, access_token_enc) values
  ('e2504000-0000-4000-8000-000000000001', 'v1.chiffre-fictif-aaaaaaaa.bbbbbbbb', 'v1.chiffre-fictif-cccccccc.dddddddd');
insert into public.einvoice_oauth_states (state_hash, artisan_id, user_id, code_verifier_enc, return_origin) values
  (repeat('a', 64), 'e2504000-0000-4000-8000-000000000001', 'e2502000-0000-4000-8000-000000000001',
   'v1.chiffre-fictif-eeeeeeee.ffffffff', 'https://menao.example');

-- ---------- 1. Contraintes ----------
select throws_ok($$ insert into public.einvoice_connections (artisan_id, env, status)
  values ('e2504000-0000-4000-8000-000000000001', 'sandbox', 'inconnu') $$, '23514', null, 'état inconnu refusé');
select throws_ok($$ update public.einvoice_connections set company_number = '12' where artisan_id = 'e2504000-0000-4000-8000-000000000001' $$,
  '23514', null, 'numéro d''entreprise à 9 chiffres');
select throws_ok($$ insert into public.einvoice_oauth_states (state_hash, artisan_id, user_id, code_verifier_enc, return_origin)
  values ('court', 'e2504000-0000-4000-8000-000000000001', 'e2502000-0000-4000-8000-000000000001', 'v1.chiffre-fictif-eeeeeeee.ffffffff', 'https://menao.example') $$,
  '23514', null, 'état : empreinte SHA-256 seulement');

-- ---------- 2. Le patron ----------
select pg_temp.connecter('e2502000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.einvoice_connections), 1, 'le patron voit son raccordement seul');
select is((public.my_einvoice_connection() ->> 'status'), 'reliee', 'état du raccordement');
select is((public.my_einvoice_connection() ->> 'directory_identifier'), '0225:000000027', 'adresse de réception');
select is((public.my_einvoice_connection() ->> 'received_this_month')::int, 0, 'factures du mois');
select throws_ok($$ select * from public.einvoice_connection_tokens $$, '42501', null, 'clés d''accès : jamais lisibles');
select throws_ok($$ select * from public.einvoice_oauth_states $$, '42501', null, 'demandes d''autorisation : jamais lisibles');
select throws_ok($$ update public.einvoice_connections set status = 'reliee' $$, '42501', null, 'aucune écriture directe');
select throws_ok($$ select * from public.admin_einvoice_connections() $$, '42501', 'acces_refuse', 'vue de l''équipe MENAO interdite');
select is(public.artisan_keep_einvoice_elsewhere(true), true, '« garder l''autre »');
reset role;
select is((select keep_elsewhere from public.einvoice_connections where artisan_id = 'e2504000-0000-4000-8000-000000000001'),
  true, 'choix gardé');

-- ---------- 3. L'autre artisan, l'ouvrier, le particulier ----------
select pg_temp.connecter('e2502000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select is((public.my_einvoice_connection() ->> 'status'), 'ailleurs', 'chacun son raccordement');
select is((select count(*)::int from public.einvoice_connections
  where artisan_id = 'e2504000-0000-4000-8000-000000000001'), 0, 'rien de l''autre entreprise');
reset role;

select pg_temp.connecter('e2502000-0000-4000-8000-000000000003', 'artisan');
set local role authenticated;
select is(public.my_einvoice_connection(), null, 'l''équipe de l''entreprise : rien (patron seul)');
select is((select count(*)::int from public.einvoice_connections), 0, 'l''ouvrier ne lit pas le raccordement');
select throws_ok($$ select public.artisan_keep_einvoice_elsewhere(true) $$, '42501', 'acces_refuse', 'ni ne le règle');
reset role;

select pg_temp.connecter('e2502000-0000-4000-8000-000000000005', 'particulier');
set local role authenticated;
select is((select count(*)::int from public.einvoice_connections), 0, 'le particulier ne voit rien');
select is(public.my_einvoice_connection(), null, 'ni par la fonction');
reset role;

set local role anon;
select throws_ok($$ select * from public.einvoice_connections $$, '42501', null, 'anonyme : refusé');
reset role;

-- ---------- 4. L'équipe MENAO ----------
select pg_temp.connecter('e2502000-0000-4000-8000-000000000004', 'admin', 'aal2');
set local role authenticated;
select is((select count(*)::int from public.admin_einvoice_connections()
  where artisan_id in ('e2504000-0000-4000-8000-000000000001', 'e2504000-0000-4000-8000-000000000002')), 2,
  'l''équipe voit les entreprises reliées');
select is((select count(*)::int from public.einvoice_connections
  where artisan_id in ('e2504000-0000-4000-8000-000000000001', 'e2504000-0000-4000-8000-000000000002')), 2,
  'et les lit');
select throws_ok($$ select * from public.einvoice_connection_tokens $$, '42501', null, 'mais jamais les clés');
reset role;

-- ---------- 5. Relève programmée ----------
select ok(exists (select 1 from cron.job where jobname = 'menao-factures-electroniques' and schedule = '*/15 * * * *'),
  'relève toutes les 15 minutes');
update public.platform_settings set value = 'false' where key = 'factures_electroniques_actives';
update public.einvoice_oauth_states set created_at = now() - interval '2 hours';
select is(app.dispatch_einvoice_sync(), false, 'interrupteur fermé : pas de relève');
select is((select count(*)::int from public.einvoice_oauth_states), 0, 'demandes d''autorisation périmées retirées');

-- ---------- 6. Délier : le raccordement s'efface avec l'entreprise, les clés avec lui ----------
delete from public.einvoice_connections where artisan_id = 'e2504000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.einvoice_connection_tokens), 0, 'clés retirées avec le raccordement');

select * from finish();
rollback;
