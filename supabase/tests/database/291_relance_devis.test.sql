-- F-454 (ADR 0616) : « Relancer » un devis envoyé, à la main. Même e-mail que la relance
-- automatique, au plus une fois tous les 3 jours, jamais le jour de l'envoi ni en double de la
-- relance « sans réponse ». Données fictives (e291…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2910000-0000-4000-8000-000000000001', 'relance291.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie","last_name":"Exemple"}'),
  ('e2910000-0000-4000-8000-000000000002', 'relance291.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2910000-0000-4000-8000-000000000003', 'relance291.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2911000-0000-4000-8000-000000000001', 'e2910000-0000-4000-8000-000000000002', 'valide', '00000291500007',
   'RENOVATION 291', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2911000-0000-4000-8000-000000000002', 'e2910000-0000-4000-8000-000000000003', 'valide', '00000292300001',
   'AUTRE 291', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_pricing_settings (artisan_id, quote_reminder_message)
values ('e2911000-0000-4000-8000-000000000001', 'Je reste joignable au téléphone.');

-- Chantier d'un particulier MENAO.
insert into public.projects (id, user_id, description, trade_code, ville_code_insee, ville_nom) values
  ('e2912000-0000-4000-8000-000000000001', 'e2910000-0000-4000-8000-000000000001', 'Salle de bains', 'plombier', '06088', 'Nice');
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('e2913000-0000-4000-8000-000000000001', 'e2912000-0000-4000-8000-000000000001', 'e2911000-0000-4000-8000-000000000001',
   'e2910000-0000-4000-8000-000000000001', '+33612345678', 'acceptee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title, adresse, code_postal, ville_nom) values
  ('e2914000-0000-4000-8000-000000000001', 'e2912000-0000-4000-8000-000000000001', 'e2913000-0000-4000-8000-000000000001',
   'e2911000-0000-4000-8000-000000000001', 'e2910000-0000-4000-8000-000000000001', 'Salle de bains', '12 rue de l''Exemple', '06000', 'Nice');
select public.transition_chantier('e2914000-0000-4000-8000-000000000001', 'rdv_fixe');
select public.transition_chantier('e2914000-0000-4000-8000-000000000001', 'devis_envoye');

-- Chantiers de deux clients du carnet, avec et sans adresse e-mail.
select pg_temp.connecter('e2910000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select set_config('test.c' || n, public.artisan_create_client_chantier(public.artisan_save_client(null, client), 'Chantier ' || n)::text, true)
from (values (2, '{"kind":"particulier","last_name":"Avec","email":"avec@example.test"}'::jsonb),
             (3, '{"kind":"particulier","last_name":"Sans"}'::jsonb)) v (n, client);
reset role;
select public.transition_chantier(current_setting('test.c' || n)::uuid, 'devis_envoye') from generate_series(2, 3) n;

insert into public.quotes (id, chantier_id, artisan_id, status, numero, sent_at, valid_until, start_date,
  duration_days, payment_schedule, document)
select ('e2915000-0000-4000-8000-00000000000' || n)::uuid,
  case n when 1 then 'e2914000-0000-4000-8000-000000000001'::uuid else current_setting('test.c' || n)::uuid end,
  'e2911000-0000-4000-8000-000000000001', 'envoye', 'DEVIS-2026-291' || n, now() - interval '2 days',
  current_date + 30, current_date + 40, 5, '[]'::jsonb, '{}'::jsonb
from generate_series(1, 3) n;

create function pg_temp.relances(n int) returns bigint language sql as $$
  select count(*) from public.notifications
  where type in ('devis_relance', 'devis_client') and data ->> 'moment' = 'sans_reponse'
    and data ->> 'quote_id' = 'e2915000-0000-4000-8000-00000000000' || n
$$;

-- ---------- Droits ----------
set local role anon;
select throws_ok($$ select public.artisan_remind_quote('e2915000-0000-4000-8000-000000000001') $$, '42501', null,
  'pas sans compte');
select throws_ok('select * from public.artisan_quote_reminders()', '42501', null, 'ni la liste');
set local role authenticated;
select pg_temp.connecter('e2910000-0000-4000-8000-000000000003', 'artisan');
select throws_ok($$ select public.artisan_remind_quote('e2915000-0000-4000-8000-000000000001') $$, '42501',
  'Devis introuvable', 'pas le devis d''un autre artisan');
select is_empty('select * from public.artisan_quote_reminders()', 'liste vide pour un autre artisan');
select pg_temp.connecter('e2910000-0000-4000-8000-000000000001', 'particulier');
select throws_ok($$ select public.artisan_remind_quote('e2915000-0000-4000-8000-000000000001') $$, '42501',
  'Devis introuvable', 'ni un particulier');

-- ---------- Particulier MENAO ----------
select pg_temp.connecter('e2910000-0000-4000-8000-000000000002', 'artisan');
select results_eq('select quote_id, reminded_at from public.artisan_quote_reminders() order by 1',
  $$ select ('e2915000-0000-4000-8000-00000000000' || n)::uuid, null::timestamptz from generate_series(1, 3) n $$,
  'trois devis attendent une réponse, aucun relancé');
select lives_ok($$ select public.artisan_remind_quote('e2915000-0000-4000-8000-000000000001') $$, 'client relancé');
select throws_ok($$ select public.artisan_remind_quote('e2915000-0000-4000-8000-000000000001') $$, '22023',
  'Ce client a déjà été relancé il y a moins de 3 jours.', 'pas deux fois de suite');
select isnt((select reminded_at from public.artisan_quote_reminders()
  where quote_id = 'e2915000-0000-4000-8000-000000000001'), null, 'relance datée dans la liste');
reset role;
select results_eq(
  $$ select user_id, data ->> 'moment', data ->> 'titre', data ->> 'message', data ->> 'chantier_id' from public.notifications
     where type = 'devis_relance' and channel = 'email' and data ->> 'quote_id' = 'e2915000-0000-4000-8000-000000000001' $$,
  $$ values ('e2910000-0000-4000-8000-000000000001'::uuid, 'sans_reponse', 'Salle de bains',
       'Je reste joignable au téléphone.', 'e2914000-0000-4000-8000-000000000001') $$,
  'même e-mail que la relance automatique, avec le mot de l''artisan');

-- ---------- Client du carnet ----------
set local role authenticated;
select lives_ok($$ select public.artisan_remind_quote('e2915000-0000-4000-8000-000000000002') $$, 'client du carnet relancé');
select throws_ok($$ select public.artisan_remind_quote('e2915000-0000-4000-8000-000000000003') $$, '22023',
  'Ajoutez l''adresse e-mail du client dans votre carnet', 'sans e-mail : l''artisan sait quoi faire');
reset role;
select is((select (data ->> 'lien') ~ '^[0-9a-f]{64}$' from public.notifications
  where type = 'devis_client' and data ->> 'quote_id' = 'e2915000-0000-4000-8000-000000000002'), true,
  'un nouveau lien personnel dans l''e-mail');

-- ---------- Pas de doublon avec la relance automatique ----------
select lives_ok($$ select app.remind_quotes(now() + interval '4 days') $$, 'relances automatiques passées');
select is(pg_temp.relances(1), 1::bigint, 'déjà relancé à la main : pas de seconde relance « sans réponse »');

-- ---------- Trois jours plus tard ; devis du jour, expiré ou qui n'attend plus ----------
update public.notifications set created_at = now() - interval '3 days 1 minute'
where data ->> 'quote_id' = 'e2915000-0000-4000-8000-000000000001';
set local role authenticated;
select lives_ok($$ select public.artisan_remind_quote('e2915000-0000-4000-8000-000000000001') $$, 'nouvelle relance après 3 jours');
reset role;
delete from public.notifications where data ->> 'quote_id' = 'e2915000-0000-4000-8000-000000000001';
update public.quotes set sent_at = now() - interval '2 hours' where id = 'e2915000-0000-4000-8000-000000000001';
set local role authenticated;
select throws_ok($$ select public.artisan_remind_quote('e2915000-0000-4000-8000-000000000001') $$, '22023',
  'Devis envoyé il y a moins d''un jour : laissez au client le temps de le lire.', 'pas le jour de l''envoi');
reset role;
update public.quotes set sent_at = now() - interval '40 days', valid_until = current_date - 2
where id = 'e2915000-0000-4000-8000-000000000001';
set local role authenticated;
select throws_ok($$ select public.artisan_remind_quote('e2915000-0000-4000-8000-000000000001') $$, '22023',
  'Ce devis n''est plus valable : renvoyez-le avant de relancer', 'devis expiré');
select is((select count(*)::int from public.artisan_quote_reminders()
  where quote_id = 'e2915000-0000-4000-8000-000000000001'), 0, 'absent de la liste');
reset role;
select public.transition_chantier('e2914000-0000-4000-8000-000000000001', 'devis_signe');
set local role authenticated;
select throws_ok($$ select public.artisan_remind_quote('e2915000-0000-4000-8000-000000000001') $$, '22023',
  'Ce devis n''attend plus de réponse', 'devis signé');
reset role;

select * from finish();
rollback;
