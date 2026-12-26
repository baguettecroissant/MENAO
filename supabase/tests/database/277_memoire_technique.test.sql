-- Mémoire technique (F-401, ADR 0570) : équipe, matériel et références, lus et écrits par
-- l'entreprise seule. Données fictives (e277…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2770000-0000-4000-8000-000000000001', 'memo277.entreprise@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2770000-0000-4000-8000-000000000002', 'memo277.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2770000-0000-4000-8000-000000000003', 'memo277.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2771000-0000-4000-8000-000000000001', 'e2770000-0000-4000-8000-000000000001', 'valide', 'MEMO 277', 'communes', true),
  ('e2771000-0000-4000-8000-000000000002', 'e2770000-0000-4000-8000-000000000002', 'valide', 'AUTRE 277', 'communes', true);

create function pg_temp.connecter(uid uuid, p_role text default 'artisan')
returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;

set local role authenticated;
select pg_temp.connecter('e2770000-0000-4000-8000-000000000001');

select lives_ok($$ insert into public.artisan_memo_settings (artisan_id, workers, team, equipment, site_references)
  values ('e2771000-0000-4000-8000-000000000001', 3, 'Une cheffe de chantier', array['Malaxeur'], 'Villa fictive, 2025')
  on conflict (artisan_id) do update set workers = excluded.workers $$, 'l''entreprise enregistre les siens');
select results_eq(
  $$ select workers, equipment from public.artisan_memo_settings $$,
  $$ values (3::smallint, array['Malaxeur']) $$, 'et les relit');
select lives_ok($$ insert into public.artisan_memo_settings (artisan_id, workers)
  values ('e2771000-0000-4000-8000-000000000001', 5)
  on conflict (artisan_id) do update set workers = excluded.workers $$, 'second enregistrement');
select is((select workers from public.artisan_memo_settings), 5::smallint, 'la dernière valeur est gardée');
select throws_ok($$ update public.artisan_memo_settings set workers = 0 $$, '23514', null,
  'personne sur le chantier : refusé');
select throws_ok($$ update public.artisan_memo_settings set team = repeat('a', 2001) $$, '23514', null,
  'texte trop long : refusé');
select throws_ok($$ insert into public.artisan_memo_settings (artisan_id)
  values ('e2771000-0000-4000-8000-000000000002') $$, '42501', null, 'au nom d''une autre entreprise : refusé');
select throws_ok($$ delete from public.artisan_memo_settings $$, '42501', null, 'suppression : refusée');

select pg_temp.connecter('e2770000-0000-4000-8000-000000000002');
select is_empty($$ select 1 from public.artisan_memo_settings $$, 'autre entreprise : rien');
select is_empty($$ update public.artisan_memo_settings set workers = 9 returning 1 $$,
  'autre entreprise : ne change rien');

select pg_temp.connecter('e2770000-0000-4000-8000-000000000003', 'particulier');
select is_empty($$ select 1 from public.artisan_memo_settings $$, 'particulier : rien');

reset role;
set local role anon;
select throws_ok($$ select 1 from public.artisan_memo_settings $$, '42501', null, 'visiteur : refusé');
reset role;

select * from finish();
rollback;
