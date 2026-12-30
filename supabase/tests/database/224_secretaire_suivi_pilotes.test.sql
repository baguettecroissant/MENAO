-- Suivi des pilotes de la secrétaire (F-278, ADR 0474) : `admin_secretary_pilots` réservé à
-- l'équipe MENAO (un utilisateur de chaque rôle : artisan, particulier, support, admin avec et sans
-- double authentification), artisans retenus (ligne renvoyée, numéro dédié, vrai appel récent),
-- compteurs sur 7 et 30 jours et du mois, et aucune donnée de l'appelant dans la réponse.
-- Données fictives (identifiants c224…, numéros +33970…, +33600…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2240000-0000-4000-8000-000000000001', 'pilote224.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2240000-0000-4000-8000-000000000002', 'pilote224.dedie@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2240000-0000-4000-8000-000000000003', 'pilote224.sans@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2240000-0000-4000-8000-000000000005', 'pilote224.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('c2240000-0000-4000-8000-000000000006', 'pilote224.admin@example.test', false, now(), '{"role":"admin"}', '{}'),
  ('c2240000-0000-4000-8000-000000000007', 'pilote224.support@example.test', false, now(), '{"role":"support"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2241000-0000-4000-8000-000000000001', 'c2240000-0000-4000-8000-000000000001', 'valide', 'PILOTE 224', 'Plomberie 224', 'communes'),
  ('c2241000-0000-4000-8000-000000000002', 'c2240000-0000-4000-8000-000000000002', 'valide', 'DEDIE 224', null, 'communes'),
  ('c2241000-0000-4000-8000-000000000003', 'c2240000-0000-4000-8000-000000000003', 'valide', 'SANS LIGNE 224', null, 'communes');
insert into public.secretary_settings (artisan_id, forward_line, forward_mode, line_verified_at, paused) values
  ('c2241000-0000-4000-8000-000000000001', '+33600022401', 'sans_reponse', now() - interval '2 days', false),
  ('c2241000-0000-4000-8000-000000000003', null, null, null, false);
insert into public.secretary_numbers (e164, kind, artisan_id, vapi_phone_number_id, active) values
  ('+33970022402', 'dedie', 'c2241000-0000-4000-8000-000000000002', 'vapi-c224-2', true);

-- Appels du pilote : 3 cette semaine, 1 il y a 20 jours, 1 trop ancien, 1 appel d'essai (exclu).
insert into public.secretary_calls (artisan_id, call_id, channel, caller_phone, caller_name, started_at,
  duration_s, outcome, summary) values
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-1', 'telephone', '+33600022411', 'Client Fictif',
   now() - interval '1 day', 95, 'urgent', 'Résumé fictif.'),
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-2', 'telephone', null, null,
   now() - interval '2 days', 40, 'demarchage', null),
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-3', 'telephone', '+33600022413', 'Autre Fictif',
   now() - interval '3 days', 120, 'rendez_vous', null),
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-4', 'telephone', null, null,
   now() - interval '20 days', 30, 'message', null),
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-5', 'telephone', null, null,
   now() - interval '45 days', 30, 'message', null),
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-6', 'essai', null, null,
   now() - interval '1 day', 30, 'message', null);
insert into public.secretary_transfers (artisan_id, call_id, caller_phone, destination, brief, sms_text, status) values
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-1', '+33600022411', '+33600022401', 'Phrase fictive.',
   'SMS fictif', 'abouti'),
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-7', null, '+33600022401', 'Phrase fictive.',
   'SMS fictif', 'echec');
insert into public.secretary_sms (artisan_id, call_id, recipient, kind, status) values
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-1', 'appelant', 'message', 'envoye'),
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-3', 'appelant', 'rendez_vous', 'envoye'),
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-7', 'artisan', 'urgence', 'echec');
insert into public.voice_usage (artisan_id, call_id, agent, seconds, month) values
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-1', 'secretaire', 95,
   date_trunc('month', (now() at time zone 'Europe/Paris'))::date),
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-3', 'secretaire', 120,
   date_trunc('month', (now() at time zone 'Europe/Paris'))::date),
  ('c2241000-0000-4000-8000-000000000001', 'appel-c224-8', 'devis', 300,
   date_trunc('month', (now() at time zone 'Europe/Paris'))::date);

create function pg_temp.connecter(p_user uuid, p_role text, p_aal text default 'aal1')
returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated',
    'aal', p_aal, 'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;
-- Ligne d'un artisan dans la réponse lue par le rôle connecté (gardée dans `test.pilotes`).
create function pg_temp.pilote(p_artisan uuid)
returns jsonb language sql as $$
  select e from jsonb_array_elements(current_setting('test.pilotes')::jsonb) e
  where e ->> 'artisan_id' = p_artisan::text
$$;

-- ---------- Structure ----------
select is((select prosecdef from pg_proc where oid = 'public.admin_secretary_pilots()'::regprocedure), true,
  'fonction security definer');
select ok(not has_function_privilege('anon', 'public.admin_secretary_pilots()', 'execute'),
  'anonyme : aucun droit d''exécution');

-- ---------- Refus ----------
select pg_temp.connecter('c2240000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ select public.admin_secretary_pilots() $$, '42501', null, 'artisan : refusé');
reset role;
select pg_temp.connecter('c2240000-0000-4000-8000-000000000005', 'particulier');
set local role authenticated;
select throws_ok($$ select public.admin_secretary_pilots() $$, '42501', null, 'particulier : refusé');
reset role;
select pg_temp.connecter('c2240000-0000-4000-8000-000000000006', 'admin', 'aal1');
set local role authenticated;
select throws_ok($$ select public.admin_secretary_pilots() $$, '42501', null,
  'admin sans double authentification : refusé');
reset role;

-- ---------- Support ----------
select pg_temp.connecter('c2240000-0000-4000-8000-000000000007', 'support', 'aal2');
set local role authenticated;
select lives_ok($$ select set_config('test.pilotes', public.admin_secretary_pilots()::text, true) $$,
  'support : autorisé');
reset role;
select is(pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'entreprise', 'Plomberie 224',
  'pilote : nom commercial');
select is(pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'ligne_branchee', 'true', 'ligne branchée');
select is(pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'mode_renvoi', 'sans_reponse', 'mode du renvoi');
select ok(pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'verifiee_le' is not null,
  'date de vérification de la ligne');
select is(pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'en_pause', 'false', 'pas en pause');
select is((pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'appels_7j')::integer, 3,
  'appels des 7 derniers jours (essai exclu)');
select is((pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'appels_30j')::integer, 4,
  'appels des 30 derniers jours');
select is(pg_temp.pilote('c2241000-0000-4000-8000-000000000001') -> 'issues',
  '{"urgent": 1, "rendez_vous": 1, "message": 1, "demarchage": 1, "manque": 0, "sans_suite": 0}'::jsonb,
  'répartition des issues sur 30 jours');
select is((pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'transferts_aboutis')::integer, 1,
  'transferts aboutis');
select is((pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'transferts_echec')::integer, 1,
  'transferts en échec');
select is((pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'sms_envoyes_mois')::integer, 2,
  'SMS envoyés du mois');
select is((pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'sms_echec_mois')::integer, 1,
  'SMS en échec du mois');
select is((pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'demarchages_30j')::integer, 1,
  'démarchages écartés');
select is((pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'secondes_mois')::integer, 215,
  'secondes du mois (secrétaire seulement)');
select ok(pg_temp.pilote('c2241000-0000-4000-8000-000000000001')::text !~ '\+33|Fictif|Résumé',
  'aucun numéro, nom ni résumé dans la réponse');
select is((select array_agg(k order by k) from jsonb_object_keys(
    pg_temp.pilote('c2241000-0000-4000-8000-000000000001')) k),
  array['appels_30j', 'appels_7j', 'artisan_id', 'demarchages_30j', 'en_pause', 'entreprise', 'issues',
    'ligne_branchee', 'mode_renvoi', 'secondes_mois', 'sms_echec_mois', 'sms_envoyes_mois',
    'transferts_aboutis', 'transferts_echec', 'verifiee_le'],
  'seulement des compteurs et des états');
select is(pg_temp.pilote('c2241000-0000-4000-8000-000000000002') ->> 'appels_30j', '0',
  'numéro dédié sans ligne branchée : retenu, à zéro');
select is(pg_temp.pilote('c2241000-0000-4000-8000-000000000002') ->> 'ligne_branchee', 'false',
  'numéro dédié : ligne non branchée');
select is(pg_temp.pilote('c2241000-0000-4000-8000-000000000003'), null, 'artisan sans ligne : absent');

-- ---------- Admin avec double authentification, après une mise en pause ----------
update public.secretary_settings set paused = true where artisan_id = 'c2241000-0000-4000-8000-000000000001';
select pg_temp.connecter('c2240000-0000-4000-8000-000000000006', 'admin', 'aal2');
set local role authenticated;
select lives_ok($$ select set_config('test.pilotes', public.admin_secretary_pilots()::text, true) $$,
  'admin (aal2) : autorisé');
reset role;
select is((pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'appels_30j')::integer, 4,
  'admin : mêmes compteurs');
select is(pg_temp.pilote('c2241000-0000-4000-8000-000000000001') ->> 'en_pause', 'true', 'pause relue');

select * from finish();
rollback;
