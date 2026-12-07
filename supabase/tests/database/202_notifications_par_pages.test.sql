-- F-242 : centre de notifications par pages (curseur date + identifiant), droits de chaque rôle.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('d7200000-0000-4000-8000-000000000001', 'pages.a@example.test', false, now(), '{}', '{"first_name":"Camille"}'),
  ('d7200000-0000-4000-8000-000000000002', 'pages.b@example.test', false, now(), '{}', '{"first_name":"Alex"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

update public.notifications set status = 'envoyee' where status in ('a_envoyer', 'en_cours');
select app.notify('d7200000-0000-4000-8000-000000000001', 'devis_recu', '{"titre":"Un"}');
select app.notify('d7200000-0000-4000-8000-000000000001', 'devis_recu', '{"titre":"Deux"}');
select app.notify('d7200000-0000-4000-8000-000000000001', 'devis_recu', '{"titre":"Trois"}');
select app.notify('d7200000-0000-4000-8000-000000000002', 'devis_recu', '{"titre":"Autre"}');
-- Dates distinctes : « Un » le plus ancien, « Trois » le plus récent.
update public.notifications set created_at = now() - interval '3 days' where data->>'titre' = 'Un';
update public.notifications set created_at = now() - interval '2 days' where data->>'titre' = 'Deux';
update public.notifications set created_at = now() - interval '1 day' where data->>'titre' = 'Trois';

select pg_temp.connecter('d7200000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select results_eq(
  $$ select data->>'titre' from public.my_notifications(2) $$,
  $$ values ('Trois'), ('Deux') $$,
  'première page : les deux plus récentes');
select results_eq(
  $$ select data->>'titre' from public.my_notifications(2,
       (select created_at from public.my_notifications(2) offset 1 limit 1),
       (select notification_id from public.my_notifications(2) offset 1 limit 1)) $$,
  $$ values ('Un') $$,
  'page suivante : la plus ancienne, sans doublon');
select is(
  (select count(*)::int from public.my_notifications(10, now() - interval '10 days', null)),
  0, 'curseur plus ancien que tout : liste vide');
select is((select count(*)::int from public.my_notifications()), 3,
  'sans curseur : toutes ses notifications');
reset role;

select pg_temp.connecter('d7200000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select results_eq($$ select data->>'titre' from public.my_notifications(10, now() + interval '1 day', null) $$,
  $$ values ('Autre') $$, 'autre compte : seulement les siennes, même avec un curseur');
reset role;

select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok($$ select * from public.my_notifications(10, now(), null) $$, '42501', null,
  'visiteur : aucune lecture');
reset role;
select * from finish();
rollback;
