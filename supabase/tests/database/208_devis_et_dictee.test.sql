-- F-265 (lot 4 du test de A à Z) : titre du chantier d'un lot limité à son métier, TVA des
-- ouvrages repris d'anciens devis (entreprise à la TVA ou en franchise), lien d'une ligne avec
-- son ouvrage gardé sans coût connu. Personnes et entreprises fictives (e208…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2081000-0000-4000-8000-000000000001', 'lot4.client@example.test', false, now(), '{}', '{}'),
  ('e2082000-0000-4000-8000-000000000001', 'lot4.tva@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2082000-0000-4000-8000-000000000002', 'lot4.franchise@example.test', false, now(), '{"role":"artisan"}', '{}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', app_role))::text, true);
$$;

insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2083000-0000-4000-8000-000000000001', 'e2082000-0000-4000-8000-000000000001', 'valide', 'PLAQUISTE TVA', 'communes', true, true),
  ('e2083000-0000-4000-8000-000000000002', 'e2082000-0000-4000-8000-000000000002', 'valide', 'PLAQUISTE FRANCHISE', 'communes', true, false);
insert into public.artisan_pricing_settings (artisan_id, default_vat_bp) values
  ('e2083000-0000-4000-8000-000000000001', 1000);

-- Chantier à deux métiers (plaquiste + climaticien), son lot de climatisation, et une demande simple.
insert into public.projects (id, user_id, parent_project_id, description, summary, trade_code, lot_trades,
  work_type_codes, ville_code_insee, ville_nom) values
  ('e2084000-0000-4000-8000-000000000001', 'e2081000-0000-4000-8000-000000000001', null,
   'Doublage du séjour et climatisation réversible.', 'Doublage du séjour et climatisation',
   'plaquiste', '{plaquiste,climaticien}', '{cloisons,faux-plafond,climatisation}', '06088', 'Nice'),
  ('e2084000-0000-4000-8000-000000000002', 'e2081000-0000-4000-8000-000000000001',
   'e2084000-0000-4000-8000-000000000001',
   'Doublage du séjour et climatisation réversible.', 'Doublage du séjour et climatisation',
   'climaticien', '{}', '{climatisation}', '06088', 'Nice'),
  ('e2084000-0000-4000-8000-000000000003', 'e2081000-0000-4000-8000-000000000001', null,
   'Repeindre le salon.', 'Peinture du salon', 'plaquiste', '{}', '{cloisons}', '06088', 'Nice'),
  ('e2084000-0000-4000-8000-000000000004', 'e2081000-0000-4000-8000-000000000001', null,
   'Cloison de la chambre.', 'Cloison de la chambre', 'plaquiste', '{}', '{cloisons}', '06088', 'Nice');
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2085000-0000-4000-8000-000000000001', 'e2084000-0000-4000-8000-000000000001',
   'e2083000-0000-4000-8000-000000000001', 'e2081000-0000-4000-8000-000000000001', '+33612345678'),
  ('e2085000-0000-4000-8000-000000000003', 'e2084000-0000-4000-8000-000000000003',
   'e2083000-0000-4000-8000-000000000001', 'e2081000-0000-4000-8000-000000000001', '+33612345678'),
  ('e2085000-0000-4000-8000-000000000004', 'e2084000-0000-4000-8000-000000000004',
   'e2083000-0000-4000-8000-000000000002', 'e2081000-0000-4000-8000-000000000001', '+33612345678');

-- ---------- Titre du chantier (P2-19) ----------
select is(app.chantier_title('e2084000-0000-4000-8000-000000000002'), 'Climaticien : climatisation',
  'lot rattaché : son métier et ses travaux, sans le reste du chantier');
select is(app.chantier_title('e2084000-0000-4000-8000-000000000003'), 'Peinture du salon',
  'demande à un seul métier : le résumé, comme avant');

select pg_temp.connecter('e2082000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.lot', public.artisan_fix_appointment('e2085000-0000-4000-8000-000000000001',
  current_date + 2, '10:00')::text, true);
select set_config('test.simple', public.artisan_fix_appointment('e2085000-0000-4000-8000-000000000003',
  current_date + 3, '10:00')::text, true);
reset role;
select is((select title from public.chantiers where id = current_setting('test.lot')::uuid),
  'Plaquiste / staffeur : cloisons et doublages, faux plafonds',
  'chantier principal à deux métiers : le titre ne parle que des travaux du plaquiste');
select is((select title from public.chantiers where id = current_setting('test.simple')::uuid),
  'Peinture du salon', 'chantier à un métier : titre inchangé');

-- ---------- TVA des ouvrages repris d'anciens devis (43, P2-21) ----------
select pg_temp.connecter('e2082000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.simple')::uuid, $j$[
  {"type":"main_oeuvre","designation":"Pose de cloison","quantityMilli":1000,"unit":"m2","unitPriceHtCents":4500,"vatRateBp":1000}
]$j$::jsonb)::text, true);
reset role;
-- Ligne d'un devis d'avant, restée à 0 %.
update public.quote_lines set vat_rate_bp = 0 where quote_id = current_setting('test.devis')::uuid;
select pg_temp.connecter('e2082000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is(public.artisan_seed_library(), 1, 'entreprise à la TVA : un ouvrage repris du devis');
reset role;
select is((select vat_rate_bp::int from public.artisan_works
  where artisan_id = 'e2083000-0000-4000-8000-000000000001' and designation = 'Pose de cloison'), 1000,
  'ligne à 0 % : l''ouvrage prend la TVA proposée par les réglages, pas 0 %');

select pg_temp.connecter('e2082000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select set_config('test.franchise', public.artisan_fix_appointment('e2085000-0000-4000-8000-000000000004',
  current_date + 2, '11:00')::text, true);
select lives_ok(format($$ select public.artisan_save_quote_draft(%L, '[
  {"type":"main_oeuvre","designation":"Pose de cloison","quantityMilli":1000,"unit":"m2","unitPriceHtCents":4000,"vatRateBp":0}
]'::jsonb) $$, current_setting('test.franchise')), 'franchise : devis à 0 %');
select is(public.artisan_seed_library(), 1, 'franchise : un ouvrage repris du devis');
reset role;
select is((select vat_rate_bp::int from public.artisan_works
  where artisan_id = 'e2083000-0000-4000-8000-000000000002'), 0,
  'entreprise en franchise : l''ouvrage reste à 0 %');

-- ---------- Lien d'une ligne avec son ouvrage sans coût connu (45) ----------
select pg_temp.connecter('e2082000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(format($$ select public.artisan_save_quote_costs(%L, jsonb_build_array(jsonb_build_object(
  'position', 1, 'unitCostCents', null,
  'workId', (select id from public.artisan_works where designation = 'Pose de cloison')))) $$,
  current_setting('test.devis')), 'coût inconnu enregistré avec son ouvrage');
reset role;
select is((select count(*)::int from public.quote_line_costs c
  join public.artisan_works w on w.id = c.work_id
  where c.quote_id = current_setting('test.devis')::uuid and c.position = 1 and c.unit_cost_cents is null
    and w.designation = 'Pose de cloison'), 1,
  'la ligne garde son ouvrage : le coût ajouté plus tard à l''ouvrage la rejoindra');

select * from finish();
rollback;
