-- Liste des métiers (F-272, ADR 0468) : 14 métiers actifs, étancheur ajouté, chauffagiste replié
-- sur le plombier et charpentier sur le couvreur (codes désactivés, sans données), nouveaux
-- intitulés, lecture publique (RLS) ; fusion d'un métier dans un autre (app.merge_trade) sur des
-- données d'essai : métiers des artisans sans doublon, métier principal, types de travaux, projets
-- et lots, lots proposés, dates par lot, décennale, inscriptions préparées. Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------- Liste après la migration ----------
select is((select count(*)::int from public.trades where active), 14, '14 métiers actifs');
select results_eq(
  $$ select code, label from public.trades
     where code in ('plombier', 'couvreur', 'plaquiste', 'paysagiste', 'menuisier', 'etancheur')
     order by code $$,
  $$ values ('couvreur', 'Couvreur / charpentier'), ('etancheur', 'Étancheur'),
            ('menuisier', 'Menuisier / fermetures'), ('paysagiste', 'Jardinier / paysagiste'),
            ('plaquiste', 'Plaquiste / staffeur'), ('plombier', 'Plombier / chauffagiste') $$,
  'nouveaux intitulés'
);
select results_eq(
  $$ select code, active from public.trades where code in ('chauffagiste', 'charpentier') order by code $$,
  $$ values ('charpentier', false), ('chauffagiste', false) $$,
  'anciens codes gardés mais désactivés'
);
select ok((select count(*) from public.work_types where trade_code = 'etancheur' and active) >= 3,
  'types de travaux de l''étancheur');
select results_eq(
  $$ select code, trade_code from public.work_types
     where code in ('pompe-a-chaleur', 'chaudiere', 'charpente') order by code $$,
  $$ values ('charpente', 'couvreur'), ('chaudiere', 'plombier'), ('pompe-a-chaleur', 'plombier') $$,
  'types de travaux des métiers fusionnés rattachés au métier gardé'
);
select is((select count(*)::int from public.work_types where trade_code in ('chauffagiste', 'charpentier')), 0,
  'plus aucun type de travaux sur les anciens codes');
select is((select count(*)::int from public.artisan_trades where trade_code in ('chauffagiste', 'charpentier')), 0,
  'plus aucun artisan sur les anciens codes');
select is((select count(*)::int from (select trade_code, sort_order from public.work_types where trade_code = 'plombier'
  group by 1, 2 having count(*) > 1) d), 0, 'ordre des travaux du plombier sans doublon');

-- Lecture publique : le visiteur voit l'étancheur, plus les métiers fusionnés.
set local role anon;
select is((select count(*)::int from public.trades where code = 'etancheur'), 1, 'visiteur : étancheur visible');
select is((select count(*)::int from public.trades where code in ('chauffagiste', 'charpentier')), 0,
  'visiteur : anciens métiers masqués');
select is((select count(*)::int from public.trades), 14, 'visiteur : 14 métiers');
reset role;

-- Fusion réservée aux migrations.
set local role authenticated;
select throws_ok($$ select app.merge_trade('peintre', 'plombier') $$, '42501', null,
  'fusion interdite à un utilisateur');
reset role;
select throws_ok($$ select app.merge_trade('plombier', 'plombier') $$, '22023', null, 'fusion sur soi-même refusée');
select throws_ok($$ select app.merge_trade('inconnu', 'plombier') $$, '22023', null, 'métier inconnu refusé');

-- ---------- Fusion sur des données d'essai ----------
insert into public.trades (code, label, sort_order) values
  ('essai-ancien', 'Ancien 218', 900), ('essai-garde', 'Gardé 218', 910);
insert into public.work_types (code, trade_code, label, sort_order) values
  ('essai-218-g', 'essai-garde', 'Travail gardé', 10),
  ('essai-218-a', 'essai-ancien', 'Travail ancien', 10);

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2180000-0000-4000-8000-000000000001', 'm218.deux@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2180000-0000-4000-8000-000000000002', 'm218.un@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2180000-0000-4000-8000-000000000003', 'm218.client@example.test', false, now(), '{}', '{}'),
  ('e2180000-0000-4000-8000-000000000004', 'm218.conseil@example.test', false, now(), '{"role":"commercial"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, metier_principal) values
  ('e2181000-0000-4000-8000-000000000001', 'e2180000-0000-4000-8000-000000000001', 'brouillon', 'DEUX 218', 'communes', 'essai-ancien'),
  ('e2181000-0000-4000-8000-000000000002', 'e2180000-0000-4000-8000-000000000002', 'brouillon', 'UN 218', 'communes', null);
insert into public.artisan_trades (artisan_id, trade_code) values
  ('e2181000-0000-4000-8000-000000000001', 'essai-ancien'), ('e2181000-0000-4000-8000-000000000001', 'essai-garde'),
  ('e2181000-0000-4000-8000-000000000002', 'essai-ancien');
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, covered_trades) values
  ('e2181000-0000-4000-8000-000000000001', 'decennale', 'e2181000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, array['essai-ancien', 'essai-garde', 'peintre']);

-- Chantier principal (gardé) avec un lot sur l'ancien code ; second chantier dont les deux lots
-- feraient doublon : l'ancien reste sur son code.
insert into public.projects (id, user_id, parent_project_id, description, trade_code, lot_trades, suggested_lots, lot_dates) values
  ('e2182000-0000-4000-8000-000000000001', 'e2180000-0000-4000-8000-000000000003', null, 'Chantier 218', 'peintre',
   array['essai-ancien', 'essai-garde', 'carreleur'],
   '[{"trade_code": "essai-ancien", "work_type_codes": ["essai-218-a"]}, {"trade_code": "essai-garde", "work_type_codes": []}, {"trade_code": "carreleur", "work_type_codes": []}]',
   '{"essai-ancien": {"date_mode": "inconnue"}, "carreleur": {"date_mode": "inconnue"}}'),
  ('e2182000-0000-4000-8000-000000000002', 'e2180000-0000-4000-8000-000000000003', 'e2182000-0000-4000-8000-000000000001',
   'Chantier 218', 'essai-ancien', '{}', '[]', '{}'),
  ('e2182000-0000-4000-8000-000000000003', 'e2180000-0000-4000-8000-000000000003', 'e2182000-0000-4000-8000-000000000001',
   'Chantier 218', 'essai-garde', '{}', '[]', '{}'),
  ('e2182000-0000-4000-8000-000000000004', 'e2180000-0000-4000-8000-000000000003', null, 'Projet 218', 'essai-garde', '{}',
   '[{"trade_code": "essai-ancien", "work_type_codes": []}, {"trade_code": "peintre", "work_type_codes": []}]', '{}'),
  ('e2182000-0000-4000-8000-000000000005', 'e2180000-0000-4000-8000-000000000003', null, 'Projet seul 218', 'essai-ancien',
   '{}', '[]', '{}');

insert into public.commercials (id, user_id, code, nom, status) values
  ('e2183000-0000-4000-8000-000000000001', 'e2180000-0000-4000-8000-000000000004', 'conseil-218', 'Conseil Exemple', 'actif');
insert into public.prepared_signups (id, commercial_id, siret, draft) values
  ('e2184000-0000-4000-8000-000000000001', 'e2183000-0000-4000-8000-000000000001', '00000218000011',
   '{"tradeCodes": ["essai-ancien", "essai-garde"]}');

select lives_ok($$ select app.merge_trade('essai-ancien', 'essai-garde') $$, 'fusion des métiers d''essai');

select results_eq(
  $$ select artisan_id::text, trade_code from public.artisan_trades
     where artisan_id in ('e2181000-0000-4000-8000-000000000001', 'e2181000-0000-4000-8000-000000000002')
     order by artisan_id $$,
  $$ values ('e2181000-0000-4000-8000-000000000001', 'essai-garde'), ('e2181000-0000-4000-8000-000000000002', 'essai-garde') $$,
  'métiers des artisans : un seul, sans doublon'
);
select is((select metier_principal from public.artisans where id = 'e2181000-0000-4000-8000-000000000001'),
  'essai-garde', 'métier principal reporté');
select is((select trade_code from public.work_types where code = 'essai-218-a'), 'essai-garde', 'type de travaux rattaché');
select is((select sort_order::int from public.work_types where code = 'essai-218-a'), 20, 'rangé après ceux du métier gardé');
select is((select covered_trades from public.artisan_documents where artisan_id = 'e2181000-0000-4000-8000-000000000001'),
  array['essai-garde', 'peintre'], 'décennale : métiers couverts sans doublon');
select results_eq(
  $$ select id::text, trade_code from public.projects
     where id::text like 'e2182000-%' order by id $$,
  $$ values ('e2182000-0000-4000-8000-000000000001', 'peintre'),
            ('e2182000-0000-4000-8000-000000000002', 'essai-ancien'),
            ('e2182000-0000-4000-8000-000000000003', 'essai-garde'),
            ('e2182000-0000-4000-8000-000000000004', 'essai-garde'),
            ('e2182000-0000-4000-8000-000000000005', 'essai-garde') $$,
  'projets reportés ; le lot qui ferait doublon garde l''ancien code'
);
select is((select lot_trades from public.projects where id = 'e2182000-0000-4000-8000-000000000001'),
  array['essai-garde', 'carreleur'], 'lots choisis sans doublon, ordre gardé');
select is((select suggested_lots from public.projects where id = 'e2182000-0000-4000-8000-000000000001'),
  '[{"trade_code": "essai-garde", "work_type_codes": ["essai-218-a"]}, {"trade_code": "carreleur", "work_type_codes": []}]'::jsonb,
  'lots proposés reportés, sans doublon');
select is((select suggested_lots from public.projects where id = 'e2182000-0000-4000-8000-000000000004'),
  '[{"trade_code": "peintre", "work_type_codes": []}]'::jsonb, 'lot proposé égal au métier principal retiré');
select is((select lot_dates from public.projects where id = 'e2182000-0000-4000-8000-000000000001'),
  '{"essai-garde": {"date_mode": "inconnue"}, "carreleur": {"date_mode": "inconnue"}}'::jsonb, 'dates par lot reportées');
select is((select draft -> 'tradeCodes' from public.prepared_signups where id = 'e2184000-0000-4000-8000-000000000001'),
  '["essai-garde"]'::jsonb, 'inscription préparée reportée');
select is((select active from public.trades where code = 'essai-ancien'), false, 'ancien métier désactivé');

select * from finish();
rollback;
