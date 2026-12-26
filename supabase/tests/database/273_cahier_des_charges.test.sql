-- Cahier des charges d'un appel d'offres (F-391, ADR 0560) : pièce écrite ajoutée, lue et retirée par
-- l'entreprise seule ; ses fichiers partent avec l'appel d'offres. Données fictives (e273…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2730000-0000-4000-8000-000000000001', 'cctp273.entreprise@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2730000-0000-4000-8000-000000000002', 'cctp273.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2730000-0000-4000-8000-000000000003', 'cctp273.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e2730000-0000-4000-8000-000000000004', 'cctp273.admin@example.test', false, now(), '{"role":"admin"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2731000-0000-4000-8000-000000000001', 'e2730000-0000-4000-8000-000000000001', 'valide', 'CCTP 273', 'communes', true),
  ('e2731000-0000-4000-8000-000000000002', 'e2730000-0000-4000-8000-000000000002', 'valide', 'AUTRE 273', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2731000-0000-4000-8000-000000000001', 'entreprise', 'cus_e273a', 'sub_e273a', 'active'),
  ('e2731000-0000-4000-8000-000000000002', 'entreprise', 'cus_e273b', 'sub_e273b', 'active');
insert into public.tenders (id, artisan_id, name, source_kind, source_path) values
  ('e2732000-0000-4000-8000-000000000001', 'e2731000-0000-4000-8000-000000000001', 'DPGF 273', 'xlsx',
   'e2731000-0000-4000-8000-000000000001/e2734000-0000-4000-8000-000000000001.xlsx');

create function pg_temp.connecter(uid uuid, p_role text default 'artisan', p_aal text default 'aal1')
returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', p_aal,
    'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;

set local role authenticated;
select pg_temp.connecter('e2730000-0000-4000-8000-000000000001');

select lives_ok($$ select public.artisan_add_tender_document('e2732000-0000-4000-8000-000000000001',
  ' CCTP lot 05.pdf ', 'e2731000-0000-4000-8000-000000000001/e2734000-0000-4000-8000-000000000002.pdf',
  array['5.1 Carrelage', null, '5.2 Faïence']) $$, 'pièce ajoutée');
select results_eq(
  $$ select name, kind, pages from public.tender_documents
     where tender_id = 'e2732000-0000-4000-8000-000000000001' $$,
  $$ values ('CCTP lot 05.pdf'::text, 'pdf'::text, array['5.1 Carrelage', '', '5.2 Faïence']) $$,
  'texte gardé page par page, une page sans texte garde sa place');

select throws_ok($$ select public.artisan_add_tender_document('e2732000-0000-4000-8000-000000000001', 'x',
  'e2731000-0000-4000-8000-000000000002/e2734000-0000-4000-8000-000000000003.pdf', array['a']) $$,
  '22023', null, 'fichier d''une autre entreprise : refusé');
select throws_ok($$ select public.artisan_add_tender_document('e2732000-0000-4000-8000-000000000001', 'x',
  'e2731000-0000-4000-8000-000000000001/e2734000-0000-4000-8000-000000000003.exe', array['a']) $$,
  '22023', null, 'autre type de fichier : refusé');
select throws_ok($$ select public.artisan_add_tender_document('e2732000-0000-4000-8000-000000000001', 'x',
  'e2731000-0000-4000-8000-000000000001/e2734000-0000-4000-8000-000000000003.pdf', array['', null]) $$,
  '22023', null, 'document sans texte : refusé');
select throws_ok($$ insert into public.tender_documents (tender_id, name, path, kind, pages)
  values ('e2732000-0000-4000-8000-000000000001', 'x', 'y.pdf', 'pdf', array['a']) $$,
  '42501', null, 'écriture directe : refusée');

-- Une autre entreprise et un particulier ne voient rien, et ne retirent rien.
select pg_temp.connecter('e2730000-0000-4000-8000-000000000002');
select is_empty($$ select 1 from public.tender_documents
  where tender_id = 'e2732000-0000-4000-8000-000000000001' $$, 'autre entreprise : rien');
select throws_ok($$ select public.artisan_add_tender_document('e2732000-0000-4000-8000-000000000001', 'x',
  'e2731000-0000-4000-8000-000000000002/e2734000-0000-4000-8000-000000000003.pdf', array['a']) $$,
  '22023', null, 'appel d''offres d''une autre entreprise : refusé');
select pg_temp.connecter('e2730000-0000-4000-8000-000000000003', 'particulier');
select is_empty($$ select 1 from public.tender_documents
  where tender_id = 'e2732000-0000-4000-8000-000000000001' $$, 'particulier : rien');
select throws_ok($$ select public.artisan_add_tender_document('e2732000-0000-4000-8000-000000000001', 'x',
  'e2731000-0000-4000-8000-000000000001/e2734000-0000-4000-8000-000000000003.pdf', array['a']) $$,
  '42501', null, 'particulier : refusé');
select pg_temp.connecter('e2730000-0000-4000-8000-000000000004', 'admin', 'aal2');
select isnt_empty($$ select 1 from public.tender_documents
  where tender_id = 'e2732000-0000-4000-8000-000000000001' $$, 'admin : lecture');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select public.artisan_remove_tender_document('e2732000-0000-4000-8000-000000000001') $$,
  '42501', null, 'visiteur : refusé');
reset role;

-- Dix pièces au plus.
insert into public.tender_documents (tender_id, name, path, kind, pages)
select 'e2732000-0000-4000-8000-000000000001', 'Pièce ' || i, 'essai273/' || i || '.pdf', 'pdf', array['texte']
from generate_series(1, 9) i;
set local role authenticated;
select pg_temp.connecter('e2730000-0000-4000-8000-000000000001');
select throws_ok($$ select public.artisan_add_tender_document('e2732000-0000-4000-8000-000000000001', 'x',
  'e2731000-0000-4000-8000-000000000001/e2734000-0000-4000-8000-000000000004.docx', array['a']) $$,
  '22023', null, 'onzième pièce : refusée');

-- Retrait : par l'entreprise seule, avec le chemin du fichier à supprimer.
select pg_temp.connecter('e2730000-0000-4000-8000-000000000002');
select throws_ok(format('select public.artisan_remove_tender_document(%L)', 'e2734000-0000-4000-8000-00000000000f'),
  '22023', null, 'pièce inconnue');
select pg_temp.connecter('e2730000-0000-4000-8000-000000000001');
select is(public.artisan_remove_tender_document(
  (select id from public.tender_documents where path = 'essai273/9.pdf')), 'essai273/9.pdf', 'pièce retirée');

-- Le fichier d'un appel d'offres supprimé part avec lui.
select ok(paths @> array['e2731000-0000-4000-8000-000000000001/e2734000-0000-4000-8000-000000000001.xlsx',
    'e2731000-0000-4000-8000-000000000001/e2734000-0000-4000-8000-000000000002.pdf', 'essai273/8.pdf']
    and cardinality(paths) = 10, 'suppression : DPGF et pièces écrites')
from (select public.artisan_delete_tender('e2732000-0000-4000-8000-000000000001') as paths) x;
select is_empty($$ select 1 from public.tender_documents
  where tender_id = 'e2732000-0000-4000-8000-000000000001' $$, 'plus de texte gardé');

select * from finish();
rollback;
