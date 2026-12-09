-- « Ajouter au DPGF » depuis le chat des plans (F-269, ADR 0465) : les lignes choisies deviennent
-- des ouvrages du relevé, une seule fois par réponse, pour l'entreprise seule. Données fictives
-- (e214…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2140000-0000-4000-8000-000000000001', 'chat214.entreprise@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2140000-0000-4000-8000-000000000002', 'chat214.autre@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2141000-0000-4000-8000-000000000001', 'e2140000-0000-4000-8000-000000000001', 'valide', 'CHAT 214', 'communes', true),
  ('e2141000-0000-4000-8000-000000000002', 'e2140000-0000-4000-8000-000000000002', 'valide', 'AUTRE 214', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2141000-0000-4000-8000-000000000001', 'entreprise', 'cus_e214a', 'sub_e214a', 'active'),
  ('e2141000-0000-4000-8000-000000000002', 'entreprise', 'cus_e214b', 'sub_e214b', 'active');

create function pg_temp.ao() returns uuid language sql as
  $$ select id from public.tenders where name = 'Maison 214' $$;
create function pg_temp.reponse() returns uuid language sql as
  $$ select id from public.tender_chat_messages where tender_id = pg_temp.ao() and role = 'menao' $$;
create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;

set local role authenticated;
select pg_temp.connecter('e2140000-0000-4000-8000-000000000001');
select lives_ok($$ select public.artisan_create_plan_tender('Maison 214',
  '[{"path":"e2141000-0000-4000-8000-000000000001/0b6f3c4e-1d2a-4b5c-8d9e-0f1a2b3c2141.jpg","name":"cloisons.jpg"}]'::jsonb,
  array['plaquiste']) $$, 'création');
select lives_ok($$ select public.artisan_save_plan_chat(pg_temp.ao(), 'Combien de cloisons ?',
  'Deux cloisons, 13 plaques.', '{"titre": "Cloisons", "lignes": []}'::jsonb) $$, 'réponse enregistrée');

select throws_ok($$ select public.artisan_add_plan_chat_works(pg_temp.ao(), pg_temp.reponse(),
  '[{"name": "Cloison", "kind": "surface", "quantityMilli": 17750, "trade": "peintre"}]'::jsonb) $$,
  '22023', null, 'lot absent de l''appel d''offres : refusé');
select throws_ok($$ select public.artisan_add_plan_chat_works(pg_temp.ao(), pg_temp.reponse(),
  '[{"name": "Cloison", "kind": "surface", "trade": "plaquiste"}]'::jsonb) $$,
  '22023', null, 'sans quantité : refusé');
select throws_ok($$ select public.artisan_add_plan_chat_works(pg_temp.ao(),
  (select id from public.tender_chat_messages where tender_id = pg_temp.ao() and role = 'artisan'),
  '[{"name": "Cloison", "kind": "surface", "quantityMilli": 17750, "trade": "plaquiste"}]'::jsonb) $$,
  '22023', null, 'question de l''artisan : pas une réponse');

select is(public.artisan_add_plan_chat_works(pg_temp.ao(), pg_temp.reponse(),
  '[{"name": "Cloison 72/48", "kind": "surface", "quantityMilli": 17750, "trade": "plaquiste",
     "detail": "7,1 ml × 2,5 m", "room": "Chambre"},
    {"name": "Plaques BA13", "kind": "nombre", "quantityMilli": 13000, "trade": "plaquiste"}]'::jsonb),
  2, 'deux ouvrages ajoutés');
select results_eq(
  $$ select name, kind, quantity_milli, source, detail, trade_code, room
     from public.tender_works where tender_id = pg_temp.ao() order by position $$,
  $$ values ('Cloison 72/48'::text, 'surface'::text, 17750::bigint, 'calcul'::text,
       '7,1 ml × 2,5 m'::text, 'plaquiste'::text, 'Chambre'::text),
     ('Plaques BA13', 'nombre', 13000, 'calcul', null, 'plaquiste', null) $$,
  'ouvrages du relevé, d''origine calcul');
select ok((select result ? 'ajoute_au_dpgf' from public.tender_chat_messages where id = pg_temp.reponse()),
  'réponse marquée ajoutée');
select throws_ok($$ select public.artisan_add_plan_chat_works(pg_temp.ao(), pg_temp.reponse(),
  '[{"name": "Cloison 72/48", "kind": "surface", "quantityMilli": 17750, "trade": "plaquiste"}]'::jsonb) $$,
  '23505', null, 'deuxième ajout de la même réponse : refusé');

-- DPGF recalculé : un prix saisi par l'artisan garde son origine « manuel ».
select is(public.artisan_import_plan_lines(pg_temp.ao(),
  '[{"kind": "titre", "lot": "LOT 01 PLAQUISTE", "code": "LOT 01", "designation": "PLAQUISTE"},
    {"kind": "poste", "lot": "LOT 01 PLAQUISTE", "code": "1.1", "designation": "Cloison 72/48 — Chambre",
     "unit": "m2", "unitLabel": "m²", "quantityMilli": 17750, "unitPriceHtCents": 4500,
     "priceSource": "manuel", "source": "calcul"}]'::jsonb), 2, 'DPGF recalculé');
select is((select price_source from public.tender_lines where tender_id = pg_temp.ao() and kind = 'poste'),
  'manuel', 'prix saisi gardé comme tel');

-- Une autre entreprise ne peut rien ajouter.
select pg_temp.connecter('e2140000-0000-4000-8000-000000000002');
select throws_ok($$ select public.artisan_add_plan_chat_works(
  (select id from public.tenders where name = 'Maison 214'), gen_random_uuid(),
  '[{"name": "Cloison", "kind": "surface", "quantityMilli": 1000, "trade": "plaquiste"}]'::jsonb) $$,
  '22023', null, 'autre entreprise : appel d''offres introuvable');
reset role;

set local role anon;
select throws_ok($$ select public.artisan_add_plan_chat_works(gen_random_uuid(), gen_random_uuid(),
  '[]'::jsonb) $$, '42501', null, 'visiteur : refusé');
reset role;

select * from finish();
rollback;
