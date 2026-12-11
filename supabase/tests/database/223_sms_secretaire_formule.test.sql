-- SMS de la secrétaire décomptés des SMS inclus de la formule (F-277, ADR 0473) : SMS au client
-- refusé quand les SMS du mois sont épuisés, SMS d'urgence à l'artisan toujours réservé mais
-- décompté, échecs non comptés, plafond de 300 SMS de la secrétaire par mois. Données fictives
-- (identifiants c223…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2230000-0000-4000-8000-000000000001', 'sms223.un@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c2230000-0000-4000-8000-000000000002', 'sms223.deux@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('c2231000-0000-4000-8000-000000000001', 'c2230000-0000-4000-8000-000000000001', 'valide', 'UN 223', null, 'communes'),
  ('c2231000-0000-4000-8000-000000000002', 'c2230000-0000-4000-8000-000000000002', 'valide', 'DEUX 223', null, 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c2231000-0000-4000-8000-000000000001', 'premium', 'cus_c223a', 'sub_c223a', 'active'),
  ('c2231000-0000-4000-8000-000000000002', 'premium', 'cus_c223b', 'sub_c223b', 'active');
-- Deux SMS inclus par mois pour l'essai (annulé à la fin de la transaction).
update public.plans set limites = jsonb_set(limites, '{agents,sms_mois}', '2') where code = 'premium';

set local role service_role;
select is(public.voice_secretary_sms_claim('c2231000-0000-4000-8000-000000000001', 'appel-c223-1', 'appelant', 'message'),
  true, '1er SMS au client : réservé');
select is(public.voice_secretary_sms_claim('c2231000-0000-4000-8000-000000000001', 'appel-c223-2', 'appelant', 'rendez_vous'),
  true, '2e SMS au client : réservé');
select is(public.voice_secretary_sms_claim('c2231000-0000-4000-8000-000000000001', 'appel-c223-3', 'appelant', 'message'),
  false, 'SMS inclus du mois épuisés : pas de SMS au client');
select is(public.voice_secretary_sms_claim('c2231000-0000-4000-8000-000000000001', 'appel-c223-3', 'artisan', 'urgence'),
  true, 'SMS d''urgence à l''artisan : toujours réservé');
reset role;

select is(app.artisan_sms_used('c2231000-0000-4000-8000-000000000001'), 3,
  'les SMS de la secrétaire sont décomptés des SMS du mois (urgence comprise)');
update public.secretary_sms set status = 'echec'
  where call_id = 'appel-c223-1' and recipient = 'appelant';
select is(app.artisan_sms_used('c2231000-0000-4000-8000-000000000001'), 2,
  'un SMS en échec n''est pas décompté');

-- Plafond de 300 SMS de la secrétaire par mois, même pour l'urgence.
update public.plans set limites = jsonb_set(limites, '{agents,sms_mois}', '1000') where code = 'premium';
insert into public.secretary_sms (artisan_id, call_id, recipient, kind, status)
select 'c2231000-0000-4000-8000-000000000002', 'appel-c223-plein-' || g, 'appelant', 'message', 'envoye'
from generate_series(1, 300) g;
set local role service_role;
select is(public.voice_secretary_sms_claim('c2231000-0000-4000-8000-000000000002', 'appel-c223-9', 'artisan', 'urgence'),
  false, '300 SMS de la secrétaire ce mois-ci : plus rien ne part');
reset role;

select * from finish();
rollback;
