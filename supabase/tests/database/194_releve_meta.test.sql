-- F-225 : relevé automatique des dépenses publicitaires chez Meta (ADR 0424) : état du relevé
-- lisible par les seuls admins en double authentification ; rattachement d'une campagne à sa
-- campagne Meta (à la main ou par le relevé) ; dépenses enregistrées par la clé serveur seulement,
-- le relevé remplaçant la saisie du jour ; un échec ne touche à rien.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('f2270000-0000-4000-8000-000000000001', 'releve.artisan@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('f2270000-0000-4000-8000-000000000002', 'releve.support@example.test', false, now(), '{"role":"support"}', '{}'),
  ('f2270000-0000-4000-8000-000000000003', 'releve.admin@example.test', false, now(), '{"role":"admin"}', '{}');

create function pg_temp.connecter(uid uuid, app_role text, niveau text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', niveau, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
create function pg_temp.jour(decalage integer default 0) returns date language sql as $$
  select (now() at time zone 'Europe/Paris')::date + decalage;
$$;

insert into public.ad_campaigns (id, code, nom, canal, trade_code, secteur, budget_jour, statut) values
  ('f2280000-0000-4000-8000-000000000001', 'meta-plombier-nice', 'Plombier Nice', 'meta', 'plombier', 1, 1000, 'active'),
  ('f2280000-0000-4000-8000-000000000002', 'meta-plombier-antibes', 'Plombier Antibes', 'meta', 'plombier', 3, 1000, 'active'),
  ('f2280000-0000-4000-8000-000000000003', 'google-plombier-nice', 'Plombier Nice, Google', 'google', 'plombier', 1, 1000, 'active');

-- ---------- Avant le branchement ----------
select lives_ok($$ select public.record_ad_sync('meta', 'non_configure') $$, 'relevé sans jeton : état enregistré');
select results_eq(
  $$ select statut, erreur, releve_le is null, campagnes, jours from public.ad_sync_state where regie = 'meta' $$,
  $$ values ('non_configure'::text, null::text, true, 0, 0) $$,
  'pas encore branché : aucun relevé réussi');
select throws_ok($$ select public.record_ad_sync('google', 'ok') $$, '22023', null, 'régie inconnue : refusée');
select throws_ok($$ select public.record_ad_sync('meta', 'peut-etre') $$, '22023', null, 'statut inconnu : refusé');

-- ---------- Lecture et écriture : admins en double authentification seulement ----------
set local role authenticated;
select pg_temp.connecter('f2270000-0000-4000-8000-000000000001', 'artisan');
select is((select count(*)::int from public.ad_sync_state), 0, 'artisan : état du relevé illisible');
select throws_ok($$ select public.record_ad_sync('meta', 'ok') $$, '42501', null,
  'artisan : enregistrement d''un relevé refusé');
select throws_ok(
  $$ select public.admin_set_ad_campaign_regie('f2280000-0000-4000-8000-000000000001', '120210000000001') $$,
  '42501', null, 'artisan : rattachement refusé');
select pg_temp.connecter('f2270000-0000-4000-8000-000000000002', 'support', 'aal2');
select is((select count(*)::int from public.ad_sync_state), 0, 'support : état du relevé illisible');
select throws_ok(
  $$ select public.admin_set_ad_campaign_regie('f2280000-0000-4000-8000-000000000001', '120210000000001') $$,
  '42501', null, 'support : rattachement refusé');
select pg_temp.connecter('f2270000-0000-4000-8000-000000000003', 'admin', 'aal1');
select throws_ok(
  $$ select public.admin_set_ad_campaign_regie('f2280000-0000-4000-8000-000000000001', '120210000000001') $$,
  '42501', null, 'admin sans double authentification : rattachement refusé');

select pg_temp.connecter('f2270000-0000-4000-8000-000000000003', 'admin', 'aal2');
select is((select count(*)::int from public.ad_sync_state), 1, 'admin : état du relevé lisible');
select throws_ok($$ select public.record_ad_sync('meta', 'ok') $$, '42501', null,
  'admin : le relevé reste réservé à la clé serveur');
select throws_ok(
  $$ insert into public.ad_sync_state (regie, statut) values ('meta', 'ok') $$,
  '42501', null, 'écriture directe de l''état refusée');
select throws_ok(
  $$ update public.ad_campaigns set regie_id = '120210000000001' where code = 'meta-plombier-nice' $$,
  '42501', null, 'rattachement direct refusé');

select lives_ok(
  $$ select public.admin_set_ad_campaign_regie('f2280000-0000-4000-8000-000000000001', ' 120210000000001 ') $$,
  'admin : campagne rattachée à sa campagne Meta');
select is((select regie_id from public.ad_campaigns where code = 'meta-plombier-nice'), '120210000000001',
  'identifiant Meta enregistré');
select throws_ok(
  $$ select public.admin_set_ad_campaign_regie('f2280000-0000-4000-8000-000000000002', '120210000000001') $$,
  '22023', null, 'une campagne Meta n''alimente qu''une campagne');
select throws_ok(
  $$ select public.admin_set_ad_campaign_regie('f2280000-0000-4000-8000-000000000002', 'act_12') $$,
  '22023', null, 'identifiant illisible : refusé');
select throws_ok(
  $$ select public.admin_set_ad_campaign_regie('f2280000-0000-4000-8000-000000000003', '120210000000003') $$,
  '22023', null, 'campagne Google : pas de relevé Meta');
select throws_ok(
  $$ select public.admin_set_ad_campaign_regie('00000000-0000-4000-8000-000000000000', '120210000000003') $$,
  '22023', null, 'campagne inconnue : refusée');
select lives_ok(
  $$ select public.admin_set_ad_campaign_regie('f2280000-0000-4000-8000-000000000001', null) $$,
  'admin : rattachement retiré');
select is((select regie_id from public.ad_campaigns where code = 'meta-plombier-nice'), null,
  'la campagne n''est plus relevée');
select lives_ok(
  $$ select public.admin_set_ad_campaign_regie('f2280000-0000-4000-8000-000000000001', '120210000000001') $$,
  'admin : campagne rattachée de nouveau');

-- Une dépense saisie à la main aujourd'hui, que le relevé remplacera.
select lives_ok(
  $$ select public.admin_save_ad_spend('f2280000-0000-4000-8000-000000000001', pg_temp.jour(), 1800, 24) $$,
  'dépense du jour saisie à la main');
select is((select source from public.ad_campaign_days), 'saisie', 'origine : saisie');
reset role;

-- ---------- Un relevé réussi (clé serveur) ----------
select results_eq(
  $$ select (r ->> 'liens')::int, (r ->> 'jours')::int, (r ->> 'campagnes')::int
     from public.record_ad_sync('meta', 'ok', null,
       jsonb_build_array(
         -- Trouvé par le nom : Antibes est libre.
         jsonb_build_object('campagne', 'f2280000-0000-4000-8000-000000000002', 'regie_id', '120210000000002'),
         -- Identifiant déjà utilisé par Nice : ignoré.
         jsonb_build_object('campagne', 'f2280000-0000-4000-8000-000000000002', 'regie_id', '120210000000001'),
         -- Campagne Google : jamais rattachée à Meta.
         jsonb_build_object('campagne', 'f2280000-0000-4000-8000-000000000003', 'regie_id', '120210000000003'),
         jsonb_build_object('campagne', 'f2280000-0000-4000-8000-000000000003', 'regie_id', 'abc')),
       jsonb_build_array(
         jsonb_build_object('campagne', 'f2280000-0000-4000-8000-000000000001', 'jour', pg_temp.jour(), 'depense', 1452, 'clics', 9),
         jsonb_build_object('campagne', 'f2280000-0000-4000-8000-000000000001', 'jour', pg_temp.jour(-1), 'depense', 310, 'clics', null),
         jsonb_build_object('campagne', 'f2280000-0000-4000-8000-000000000002', 'jour', pg_temp.jour(), 'depense', 500, 'clics', 3),
         -- Ignorés : campagne non rattachée, jour à venir, montant négatif.
         jsonb_build_object('campagne', 'f2280000-0000-4000-8000-000000000003', 'jour', pg_temp.jour(), 'depense', 999, 'clics', 1),
         jsonb_build_object('campagne', 'f2280000-0000-4000-8000-000000000001', 'jour', pg_temp.jour(5), 'depense', 100, 'clics', 1),
         jsonb_build_object('campagne', 'f2280000-0000-4000-8000-000000000002', 'jour', pg_temp.jour(-2), 'depense', -5, 'clics', 1)),
       jsonb_build_array(jsonb_build_object('id', '120210000000099', 'nom', 'Test audience large'))
     ) r $$,
  $$ values (1, 3, 2) $$,
  'relevé : un rattachement trouvé, trois jours enregistrés, deux campagnes rattachées');
select results_eq(
  $$ select code, regie_id from public.ad_campaigns where code like '%-plombier-%' order by code $$,
  $$ values ('google-plombier-nice'::text, null::text),
            ('meta-plombier-antibes'::text, '120210000000002'::text),
            ('meta-plombier-nice'::text, '120210000000001'::text) $$,
  'Antibes rattachée par le relevé, Google jamais');
select results_eq(
  $$ select c.code, d.jour, d.depense, d.clics, d.source, d.updated_by is null
     from public.ad_campaign_days d join public.ad_campaigns c on c.id = d.campaign_id
     order by c.code, d.jour $$,
  $$ values ('meta-plombier-antibes'::text, pg_temp.jour(), 500, 3, 'meta'::text, true),
            ('meta-plombier-nice'::text, pg_temp.jour(-1), 310, null::int, 'meta'::text, true),
            ('meta-plombier-nice'::text, pg_temp.jour(), 1452, 9, 'meta'::text, true) $$,
  'le relevé remplace la saisie du jour ; lignes hors règle ignorées');
select results_eq(
  $$ select statut, erreur, releve_le is not null, campagnes, jours, jsonb_array_length(non_reliees),
       non_reliees -> 0 ->> 'nom'
     from public.ad_sync_state where regie = 'meta' $$,
  $$ values ('ok'::text, null::text, true, 2, 3, 1, 'Test audience large'::text) $$,
  'état : relevé réussi, campagnes de Meta sans campagne ici gardées');

-- ---------- Un échec ne touche à rien ----------
select lives_ok($$ select public.record_ad_sync('meta', 'erreur', 'meta:190') $$, 'échec enregistré');
select results_eq(
  $$ select statut, erreur, releve_le is not null, campagnes, jours from public.ad_sync_state where regie = 'meta' $$,
  $$ values ('erreur'::text, 'meta:190'::text, true, 2, 3) $$,
  'échec : code court gardé, dernier relevé réussi conservé');
select is((select count(*)::int from public.ad_campaign_days), 3, 'échec : dépenses intactes');

-- La tour lit toujours les dépenses relevées.
set local role authenticated;
select pg_temp.connecter('f2270000-0000-4000-8000-000000000003', 'admin', 'aal2');
select is(
  (select sum((c ->> 'depense_totale')::int)::int
   from json_array_elements(public.admin_control_tower() -> 'campagnes') c
   where c ->> 'code' like 'meta-plombier-%'),
  2262, 'tour de contrôle : dépenses relevées comptées');
reset role;

-- ---------- Planification ----------
select is((select count(*)::int from cron.job where jobname = 'menao-releve-pubs'), 1,
  'relevé planifié toutes les trois heures');
update public.ad_campaigns set statut = 'terminee' where canal = 'meta';
select is(app.request_ad_sync(), false, 'aucune campagne Meta ouverte : rien n''est demandé');

select * from finish();
rollback;
