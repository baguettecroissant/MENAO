-- Bibliothèque MENAO complète (F-378, ADR 0548) : catalogue lu par métier par une entreprise dont
-- l'espace est ouvert, fermé aux autres ; métiers suivis ; reprise d'un ouvrage pour l'adapter ;
-- ouvrages de tous les métiers ; lecture des Edge Functions. Données fictives (identifiants e269…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2690000-0000-4000-8000-000000000001', 'bib269.artisan@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2690000-0000-4000-8000-000000000002', 'bib269.dossier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2690000-0000-4000-8000-000000000003', 'bib269.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode) values
  ('e2691000-0000-4000-8000-000000000001', 'e2690000-0000-4000-8000-000000000001', 'valide', 'ELEC 269', 'communes'),
  ('e2691000-0000-4000-8000-000000000002', 'e2690000-0000-4000-8000-000000000002', 'en_verification', 'DOSSIER 269', 'communes');
insert into public.artisan_trades (artisan_id, trade_code) values
  ('e2691000-0000-4000-8000-000000000001', 'electricien');

-- Un ouvrage de tous les métiers, et un ouvrage peu courant d'électricité.
insert into public.menao_supplies (code, trade_code, designation, unit, price_min_cents, price_max_cents, price_source, price_on) values
  ('com_essai_269', null, 'Bâche de protection fictive 269', 'm2', 40, 60, 'Relevé fictif', '2026-12-25'),
  ('ele_essai_269', 'electricien', 'Borne fictive 269', 'u', 70000, 90000, 'Relevé fictif', '2026-12-25');
insert into public.menao_works (code, trade_code, position, designation, unit, hours_milli, family, keywords, reference) values
  ('com_o_essai_269', null, 1, 'Protection fictive 269', 'm2', 50, 'Protection', array['bâche'], null),
  ('ele_o_essai_269', 'electricien', 900, 'Borne de recharge fictive 269', 'u', 4000, 'Recharge', array['irve', 'borne'], 'NF C 15-100');
insert into public.menao_work_components (work_id, position, supply_id, quantity_milli)
select w.id, 1, s.id, 1100
from public.menao_works w
join public.menao_supplies s on replace(w.code, '_o_', '_') = s.code
where w.code in ('com_o_essai_269', 'ele_o_essai_269');

create function pg_temp.connecter(uid uuid, app_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
create function pg_temp.ouvrage(catalogue jsonb, code text) returns jsonb language sql as $$
  select w from jsonb_array_elements(catalogue -> 'works') w where w ->> 'code' = code;
$$;

-- ---------- Première version du catalogue ----------
select is((select count(*)::int from public.menao_works where not essential and code not like '%_essai_269'), 0,
  'les ouvrages de la première version sont tous courants');
select is((select count(*)::int from public.menao_works where family is null), 0, 'chaque ouvrage a sa famille');

-- ---------- Droits ----------
select pg_temp.connecter('e2690000-0000-4000-8000-000000000003', 'particulier');
set local role authenticated;
select throws_ok($$ select public.artisan_menao_catalogue('electricien') $$, '42501', null, 'particulier : catalogue fermé');
select throws_ok($$ select * from public.artisan_menao_trades() $$, '42501', null, 'particulier : métiers fermés');
select throws_ok($$ select * from public.artisan_adopt_menao_works(array['ele_o_essai_269']) $$, '42501', null,
  'particulier : pas de reprise');
select throws_ok($$ select public.artisan_open_menao_library(array['electricien']) $$, '42501', null,
  'particulier : pas de premier passage');
select throws_ok($$ select public.artisan_set_menao_supply_price('ele_essai_269', 100) $$, '42501', null,
  'particulier : pas de prix d''achat');
select throws_ok($$ select public.menao_catalogue_for(array['electricien']) $$, '42501', null,
  'lecture des Edge Functions fermée aux utilisateurs');
select throws_ok($$ select count(*) from public.menao_work_components $$, '42501', null, 'compositions fermées');
reset role;
select pg_temp.connecter('e2690000-0000-4000-8000-000000000002');
set local role authenticated;
select throws_ok($$ select public.artisan_menao_catalogue('electricien') $$, '42501', null,
  'dossier pas encore validé : catalogue fermé');
reset role;
set local role anon;
select throws_ok($$ select public.artisan_menao_catalogue('electricien') $$, '42501', null, 'visiteur : catalogue fermé');
reset role;

-- ---------- Lecture par métier ----------
select pg_temp.connecter('e2690000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select count(*)::int from public.menao_works where code = 'ele_o_essai_269'), 0,
  'lecture directe : ouvrages courants seulement');
select is(jsonb_array_length(public.artisan_menao_catalogue('electricien') -> 'works'), 8,
  'électricité : les sept ouvrages courants et la borne');
select is(pg_temp.ouvrage(public.artisan_menao_catalogue('electricien'), 'ele_o_essai_269') - 'parts',
  '{"code":"ele_o_essai_269","designation":"Borne de recharge fictive 269","description":null,"unit":"u","vatRateBp":1000,"hoursMilli":4000,"family":"Recharge","keywords":["irve","borne"],"reference":"NF C 15-100","essential":false}'::jsonb,
  'ouvrage complet');
select is(
  (select c -> 'supplies' -> ((pg_temp.ouvrage(c, 'ele_o_essai_269') #>> '{parts,0,0}')::int)
   from (select public.artisan_menao_catalogue('electricien') as c) x),
  '{"code":"ele_essai_269","designation":"Borne fictive 269","unit":"u","min":70000,"max":90000}'::jsonb,
  'composition : la bonne fourniture, avec sa fourchette');
select is(pg_temp.ouvrage(public.artisan_menao_catalogue('electricien'), 'ele_o_essai_269') #>> '{parts,0,1}', '1100',
  'composition : la quantité');
select is(public.artisan_menao_catalogue('electricien') ->> 'pricesOn', '2026-12-25', 'date du relevé');
select is(public.artisan_menao_catalogue('commun') #>> '{works,0,code}', 'com_o_essai_269', 'ouvrages de tous les métiers');
select is(jsonb_array_length(public.artisan_menao_catalogue('inconnu') -> 'works'), 0, 'métier inconnu : vide');

-- ---------- Métiers suivis ----------
select results_eq($$ select code, works, mine from public.artisan_menao_trades() where mine $$,
  $$ values ('electricien'::text, 8, true) $$, 'au départ : les métiers de la fiche');
select throws_ok($$ select public.artisan_open_menao_library(array['etancheur']) $$, '22023',
  'Choisissez au moins un métier.', 'métier sans ouvrage refusé');
select lives_ok($$ select public.artisan_open_menao_library(array['plombier', 'carreleur', 'etancheur']) $$,
  'premier passage : métiers choisis');
select is((select count(*)::int from public.artisan_works), 0, 'premier passage : rien n''est copié');
select ok((select library_onboarded_at is not null from public.artisan_pricing_settings), 'premier passage enregistré');
select is((select array_agg(code) from public.artisan_menao_trades() where mine), array['plombier', 'carreleur'],
  'métiers suivis, sans celui qui n''a pas d''ouvrage');

-- ---------- Mettre son prix d'achat sur une fourniture du catalogue ----------
select lives_ok($$ select public.artisan_set_menao_supply_price('com_essai_269', 45) $$, 'premier prix d''achat');
select lives_ok($$ select public.artisan_set_menao_supply_price('com_essai_269', 48) $$, 'prix changé');
select results_eq(
  $$ select designation, purchase_price_cents, price_on = (now() at time zone 'Europe/Paris')::date
     from public.artisan_supplies $$,
  $$ values ('Bâche de protection fictive 269'::text, 48, true) $$,
  'une seule fourniture, au dernier prix, datée du jour');
select lives_ok($$ select public.artisan_set_menao_supply_price('com_essai_269', null) $$, 'prix retiré');
select is((select purchase_price_cents from public.artisan_supplies), null, 'retour au relevé public');
select throws_ok($$ select public.artisan_set_menao_supply_price('com_essai_269', 0) $$, '22023',
  'Prix d''achat invalide.', 'prix nul refusé');
select throws_ok($$ select public.artisan_set_menao_supply_price('inconnu', 100) $$, '22023',
  'Fourniture introuvable.', 'code inconnu refusé');

-- ---------- Reprendre un ouvrage pour l'adapter ----------
select is((select count(*)::int from public.artisan_adopt_menao_works(array['ele_o_essai_269', 'com_o_essai_269'])
  where work_id is not null), 2, 'deux ouvrages repris');
select results_eq(
  $$ select w.designation, w.source, c.kind, c.quantity_milli, s.purchase_price_cents is null
     from public.artisan_works w
     join public.artisan_work_components c on c.work_id = w.id
     left join public.artisan_supplies s on s.id = c.supply_id
     where w.designation = 'Borne de recharge fictive 269' order by c.position $$,
  $$ values ('Borne de recharge fictive 269'::text, 'menao'::text, 'heures'::text, 4000, true),
            ('Borne de recharge fictive 269', 'menao', 'fourniture', 1100, true) $$,
  'temps de pose, puis fournitures sans prix d''achat');
select is((select work_id from public.artisan_adopt_menao_works(array['ele_o_essai_269'])),
  (select id from public.artisan_works where designation = 'Borne de recharge fictive 269'),
  'déjà repris : le même ouvrage est rendu');
select is((select count(*)::int from public.artisan_works), 2, 'aucun doublon');
select is((select price_max_cents from public.menao_supplies where code = 'ele_essai_269'), 90000,
  'fourchette lisible une fois la fourniture reprise');
select is((select trade_code from public.menao_works where code = 'ele_o_essai_269'), 'electricien',
  'métier lisible une fois l''ouvrage repris');
select throws_ok($$ select * from public.artisan_adopt_menao_works(array['inconnu']) $$, '22023',
  'Ouvrage introuvable.', 'code inconnu refusé');
select throws_ok($$ select * from public.artisan_adopt_menao_works(array[]::text[]) $$, '22023',
  'Choisissez de 1 à 100 ouvrages.', 'liste vide refusée');
-- Versions de l'application déjà publiées : ouvrages courants seulement.
select is(public.artisan_adopt_menao_library(array['electricien']), 7, 'copie par métier : les ouvrages courants');
reset role;

-- ---------- Edge Functions ----------
set local role service_role;
select is((select array_agg(c ->> 'trade' order by c ->> 'trade') from jsonb_array_elements(
  public.menao_catalogue_for(array['plombier', 'electricien', null])) c),
  array['commun', 'electricien', 'plombier'], 'métiers demandés, et tous métiers');
reset role;

select * from finish();
rollback;
