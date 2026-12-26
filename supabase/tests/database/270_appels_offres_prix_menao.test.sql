-- Prix de la bibliothèque MENAO dans un appel d'offres (F-378, ADR 0548) : la source « menao » est
-- gardée telle quelle, depuis un DPGF Excel comme depuis un plan, et ne passe jamais pour un prix
-- de l'entreprise. Données fictives (e270…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2700000-0000-4000-8000-000000000001', 'menao270.entreprise@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2700000-0000-4000-8000-000000000002', 'menao270.autre@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2701000-0000-4000-8000-000000000001', 'e2700000-0000-4000-8000-000000000001', 'valide', 'MENAO 270', 'communes', true),
  ('e2701000-0000-4000-8000-000000000002', 'e2700000-0000-4000-8000-000000000002', 'valide', 'AUTRE 270', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2701000-0000-4000-8000-000000000001', 'entreprise', 'cus_e270a', 'sub_e270a', 'active'),
  ('e2701000-0000-4000-8000-000000000002', 'entreprise', 'cus_e270b', 'sub_e270b', 'active');

create function pg_temp.ao(p_name text) returns uuid language sql as
  $$ select id from public.tenders where name = p_name $$;
create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;

set local role authenticated;
select pg_temp.connecter('e2700000-0000-4000-8000-000000000001');

-- Depuis le fichier Excel de l'architecte.
select lives_ok($$ select public.artisan_create_tender('École 270', null, null,
  'e2701000-0000-4000-8000-000000000001/0b6f3c4e-1d2a-4b5c-8d9e-0f1a2b3c2700.xlsx', 'DPGF.xlsx') $$,
  'appel d''offres créé depuis un fichier Excel');
select is(public.artisan_import_tender_lines(pg_temp.ao('École 270'), '{"sheet":"DPGF"}'::jsonb,
  '[{"kind":"poste","code":"1","designation":"Prise 16 A","unit":"u","unitPriceHtCents":10126,"priceSource":"menao","priceReference":"Création d''une prise 16 A"},
    {"kind":"poste","code":"2","designation":"Tableau","unit":"u","unitPriceHtCents":90000,"priceSource":"bibliotheque","priceReference":"Mon tableau"},
    {"kind":"poste","code":"3","designation":"Câble","unit":"ml","unitPriceHtCents":700,"priceSource":"devis"},
    {"kind":"poste","code":"4","designation":"Goulotte","unit":"ml","unitPriceHtCents":3000,"priceSource":"autre"},
    {"kind":"poste","code":"5","designation":"Consuel","unit":"forfait","priceSource":"menao"}]'::jsonb),
  5, 'cinq postes importés');
select results_eq(
  $$ select code, price_source, price_reference from public.tender_lines
     where tender_id = pg_temp.ao('École 270') order by position $$,
  $$ values ('1'::text, 'menao'::text, 'Création d''une prise 16 A'::text),
     ('2', 'bibliotheque', 'Mon tableau'), ('3', 'devis', null), ('4', 'devis', null),
     ('5', null, null) $$,
  'chaque prix garde sa source ; sans prix, aucune source');

-- Depuis un plan.
select lives_ok($$ select public.artisan_create_plan_tender('Maison 270',
  '[{"path":"e2701000-0000-4000-8000-000000000001/0b6f3c4e-1d2a-4b5c-8d9e-0f1a2b3c2701.jpg","name":"plan.jpg"}]'::jsonb,
  array['plaquiste']) $$, 'appel d''offres créé depuis un plan');
select is(public.artisan_import_plan_lines(pg_temp.ao('Maison 270'),
  '[{"kind":"poste","code":"1.1","designation":"Cloison 72/48","unit":"m2","quantityMilli":17750,"unitPriceHtCents":4575,"priceSource":"menao","priceReference":"Cloison de distribution 72/48","source":"calcul"},
    {"kind":"poste","code":"1.2","designation":"Faux plafond","unit":"m2","quantityMilli":9000,"unitPriceHtCents":5000,"priceSource":"manuel","source":"calcul"}]'::jsonb),
  2, 'deux postes importés');
select results_eq(
  $$ select price_source from public.tender_lines
     where tender_id = pg_temp.ao('Maison 270') order by position $$,
  $$ values ('menao'::text), ('manuel') $$, 'même source depuis un plan');

-- Corrigé par l'artisan, le prix devient le sien.
select lives_ok($$ select public.artisan_save_tender(pg_temp.ao('Maison 270'), 2000,
  jsonb_build_array(jsonb_build_object('id', (select id from public.tender_lines
    where tender_id = pg_temp.ao('Maison 270') and code = '1.1'),
    'quantityMilli', 17750, 'unitPriceHtCents', 5200))) $$, 'prix corrigé');
select is((select price_source from public.tender_lines
  where tender_id = pg_temp.ao('Maison 270') and code = '1.1'), 'manuel',
  'un prix corrigé n''est plus celui de MENAO');

-- Une autre entreprise ne peut rien importer dans cet appel d'offres.
select pg_temp.connecter('e2700000-0000-4000-8000-000000000002');
select is((select count(*)::integer from public.tender_lines), 0, 'autre entreprise : aucun poste lu');
reset role;

select throws_ok($$ update public.tender_lines set price_source = 'inconnue' where price_source = 'menao' $$,
  '23514', null, 'source inconnue : refusée par la table');
select ok(not has_function_privilege('anon', 'public.artisan_import_tender_lines(uuid, jsonb, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.artisan_import_plan_lines(uuid, jsonb)', 'execute'),
  'import fermé aux visiteurs');

select * from finish();
rollback;
