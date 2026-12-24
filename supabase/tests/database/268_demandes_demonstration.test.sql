-- Demandes ouvertes aux seuls comptes de démonstration (F-346, ADR 0530) : avant l'ouverture, une
-- session de démonstration peut envoyer une demande, sans code SMS, et seulement à un artisan de
-- démonstration. Les autres comptes restent bloqués jusqu'à la date. Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2680000-0000-4000-9000-000000000001', 'l268.demo@example.test', false, now(), '{"role":"particulier","demo":true}', '{}'),
  ('c2680000-0000-4000-9000-000000000002', 'l268.reel@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('c2680000-0000-4000-9000-000000000101', 'l268.a1@example.test', false, now(), '{"role":"artisan","demo":true}', '{}'),
  ('c2680000-0000-4000-9000-000000000102', 'l268.a2@example.test', false, now(), '{"role":"artisan"}', '{}');

create function pg_temp.connecter(uid uuid, demo boolean, user_meta jsonb default '{}') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', 'particulier') || case when demo then '{"demo":true}'::jsonb else '{}' end,
    'user_metadata', user_meta
  )::text, true);
$$;

-- Artisan 1 : démonstration, fiche retirée du site. Artisan 2 : vrai artisan, visible.
update public.artisans set paused = true;
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, connect_charges_enabled, masque_public)
select ('c2681000-0000-4000-9000-00000000000' || n)::uuid, ('c2680000-0000-4000-9000-00000000010' || n)::uuid,
  'valide', 'L268 ' || n, 'communes', true, n = 1
from generate_series(1, 2) n;
insert into public.artisan_trades (artisan_id, trade_code)
select ('c2681000-0000-4000-9000-00000000000' || n)::uuid, 'plombier' from generate_series(1, 2) n;
insert into public.artisan_zones (artisan_id, code_insee, nom)
select ('c2681000-0000-4000-9000-00000000000' || n)::uuid, '06088', 'Nice' from generate_series(1, 2) n;
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status, trial_end)
select ('c2681000-0000-4000-9000-00000000000' || n)::uuid, 'base', 'cus_l268_' || n, 'sub_l268_' || n, 'trialing',
  now() + interval '30 days'
from generate_series(1, 2) n;

-- Projet 1 : compte de démonstration. Projet 2 : particulier ordinaire.
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  criteria_validated_at)
select ('c2682000-0000-4000-9000-00000000000' || n)::uuid, ('c2680000-0000-4000-9000-00000000000' || n)::uuid,
  'criteres_valides', 'Fuite ' || n, 'Fuite sous évier ' || n, 'plombier', '06088', 'Nice', now()
from generate_series(1, 2) n;

create function pg_temp.envoyer(p int, a int) returns int language sql as $$
  select public.send_project_requests(('c2682000-0000-4000-9000-00000000000' || p)::uuid,
    array[('c2681000-0000-4000-9000-00000000000' || a)::uuid], null, '+33639980099', 'des_que_possible', null, null)
$$;

update public.platform_settings set value = to_jsonb('2099-04-01T00:00:00+02:00'::text) where key = 'ouverture_demandes';
update public.platform_settings set value = 'true' where key = 'verification_sms_particulier';

-- ---------- Ouverture vue par chaque session ----------
select is(public.requests_opening() ->> 'open', 'false', 'sans session (site public) : fermé');
select is(public.requests_opening() ->> 'sms', 'true', 'sans session : code SMS demandé');

select pg_temp.connecter('c2680000-0000-4000-9000-000000000002', false, '{"demo":true}');
select is(public.requests_opening() ->> 'open', 'false', 'compte ordinaire : fermé, même avec user_metadata.demo');
select is(public.requests_opening() ->> 'sms', 'true', 'compte ordinaire : code SMS demandé');

select pg_temp.connecter('c2680000-0000-4000-9000-000000000001', true);
select is(public.requests_opening() ->> 'open', 'true', 'démonstration : ouvert');
select is(public.requests_opening() ->> 'sms', 'false', 'démonstration : pas de code SMS');
select is((public.requests_opening() ->> 'opens_at')::timestamptz, '2099-04-01T00:00:00+02:00'::timestamptz,
  'démonstration : la date annoncée ne change pas');
select ok(not app.requests_open(), 'démonstration : la vraie ouverture (alertes, essais) reste fermée');

-- ---------- Artisans proposés ----------
set local role authenticated;
select results_eq($$ select artisan_id from public.match_artisans('c2682000-0000-4000-9000-000000000001', 20) $$,
  $$ values ('c2681000-0000-4000-9000-000000000001'::uuid) $$, 'démonstration : seul l''artisan de démonstration');
select throws_ok($$ select pg_temp.envoyer(1, 2) $$, '22023',
  'Un des artisans choisis n''est plus disponible pour ce projet', 'démonstration : vrai artisan refusé');
select is(pg_temp.envoyer(1, 1), 1, 'démonstration : demande envoyée avant l''ouverture, sans code SMS');
reset role;
select results_eq($$ select status::text, phone_verified from public.requests
  where project_id = 'c2682000-0000-4000-9000-000000000001' $$,
  $$ values ('envoyee', false) $$, 'demande transmise, numéro jamais annoncé comme vérifié');

-- Même en écrivant directement dans la table (autre chemin d'envoi), un vrai artisan est protégé.
select throws_ok($$ insert into public.requests (project_id, artisan_id, particulier_id, contact_phone, callback_mode)
  values ('c2682000-0000-4000-9000-000000000001', 'c2681000-0000-4000-9000-000000000002',
    'c2680000-0000-4000-9000-000000000001', '+33639980099', 'des_que_possible') $$, '22023',
  'Un compte de démonstration n''écrit qu''à un artisan de démonstration.', 'verrou de la base');

select pg_temp.connecter('c2680000-0000-4000-9000-000000000002', false);
set local role authenticated;
select results_eq($$ select artisan_id from public.match_artisans('c2682000-0000-4000-9000-000000000002', 20) $$,
  $$ values ('c2681000-0000-4000-9000-000000000002'::uuid) $$, 'compte ordinaire : jamais l''artisan de démonstration');
select throws_ok($$ select pg_temp.envoyer(2, 2) $$, '22023',
  'Les demandes de travaux ouvrent le 1er avril 2099.', 'compte ordinaire : toujours fermé');
reset role;

-- ---------- Sans réponse : ticket pour un vrai client, pas pour la démonstration ----------
select set_config('request.jwt.claims', '', true);
insert into public.requests (project_id, artisan_id, particulier_id, contact_phone, callback_mode)
values ('c2682000-0000-4000-9000-000000000002', 'c2681000-0000-4000-9000-000000000002',
  'c2680000-0000-4000-9000-000000000002', '+33611111111', 'des_que_possible');
update public.requests set status = 'expiree'
where project_id in ('c2682000-0000-4000-9000-000000000001', 'c2682000-0000-4000-9000-000000000002');
select results_eq($$ select project_id from public.tickets where type = 'demande_sans_reponse'
  and project_id in ('c2682000-0000-4000-9000-000000000001', 'c2682000-0000-4000-9000-000000000002') $$,
  $$ values ('c2682000-0000-4000-9000-000000000002'::uuid) $$, 'ticket pour le vrai client seulement');

-- ---------- Droits ----------
select ok(not has_function_privilege('authenticated', 'app.requests_open_for_session()', 'execute')
  and not has_function_privilege('anon', 'app.requests_open_for_session()', 'execute'), 'fonction interne fermée');

select * from finish();
rollback;
