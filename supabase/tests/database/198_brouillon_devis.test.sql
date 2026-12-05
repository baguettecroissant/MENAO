-- Brouillon de devis prêt dès l'acceptation (F-235, ADR 0433) : file créée quand la demande est
-- acceptée (Premium et Ultimate, interrupteur allumé), prise et fin par le rôle service,
-- notification, lecture par l'entreprise seule, « Réessayer » et « Devis vide », lignes ajoutées à
-- chaque brouillon, origine des lignes gardée avec leur coût, envoi bloqué tant qu'une ligne
-- « À chiffrer » est à 0 €. Données fictives (identifiants c198…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c1980000-0000-4000-8000-000000000001', 'brouillon198.premium@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c1980000-0000-4000-8000-000000000002', 'brouillon198.base@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c1980000-0000-4000-8000-000000000003', 'brouillon198.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('c1980000-0000-4000-8000-000000000004', 'brouillon198.coupe@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.profiles (user_id, first_name) values
  ('c1980000-0000-4000-8000-000000000003', 'Camille')
  on conflict (user_id) do update set first_name = excluded.first_name;
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('c1981000-0000-4000-8000-000000000001', 'c1980000-0000-4000-8000-000000000001', 'valide', 'PREMIUM 198', 'communes', true),
  ('c1981000-0000-4000-8000-000000000002', 'c1980000-0000-4000-8000-000000000002', 'valide', 'BASE 198', 'communes', true),
  ('c1981000-0000-4000-8000-000000000004', 'c1980000-0000-4000-8000-000000000004', 'valide', 'COUPE 198', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c1981000-0000-4000-8000-000000000001', 'premium', 'cus_c198a', 'sub_c198a', 'active'),
  ('c1981000-0000-4000-8000-000000000004', 'entreprise', 'cus_c198d', 'sub_c198d', 'active');
insert into public.artisan_pricing_settings (artisan_id, auto_draft) values
  ('c1981000-0000-4000-8000-000000000004', false);

select is((select (limites -> 'agents' ->> 'brouillon_devis')::boolean from public.plans where code = 'premium'),
  true, 'droit : Premium');
select is((select (limites -> 'agents' ->> 'brouillon_devis')::boolean from public.plans where code = 'entreprise'),
  true, 'droit : Ultimate');
select is((select (limites -> 'agents' ->> 'brouillon_devis')::boolean from public.plans where code = 'base'),
  false, 'droit : pas en Base');

insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at) values
  ('c1982000-0000-4000-8000-000000000001', 'c1980000-0000-4000-8000-000000000003', 'criteres_valides',
   'Salle de bains de 6 m² à refaire entièrement, douche à l''italienne.', 'plombier', '06088', 'Nice', now()),
  ('c1982000-0000-4000-8000-000000000002', 'c1980000-0000-4000-8000-000000000003', 'criteres_valides',
   'Remplacer un ballon d''eau chaude.', 'plombier', '06088', 'Nice', now()),
  ('c1982000-0000-4000-8000-000000000004', 'c1980000-0000-4000-8000-000000000003', 'criteres_valides',
   'Repeindre un séjour.', 'peintre', '06088', 'Nice', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('c1983000-0000-4000-8000-000000000001', 'c1982000-0000-4000-8000-000000000001',
   'c1981000-0000-4000-8000-000000000001', 'c1980000-0000-4000-8000-000000000003', '+33600001980', 'envoyee'),
  ('c1983000-0000-4000-8000-000000000002', 'c1982000-0000-4000-8000-000000000002',
   'c1981000-0000-4000-8000-000000000002', 'c1980000-0000-4000-8000-000000000003', '+33600001980', 'envoyee'),
  ('c1983000-0000-4000-8000-000000000004', 'c1982000-0000-4000-8000-000000000004',
   'c1981000-0000-4000-8000-000000000004', 'c1980000-0000-4000-8000-000000000003', '+33600001980', 'envoyee');
select is((select count(*)::int from public.quote_auto_drafts where request_id::text like 'c1983000-%'),
  0, 'demande envoyée : pas encore de brouillon');

-- ---------- Acceptation (visite fixée ou créneaux proposés) : la file ----------
update public.requests set status = 'acceptee', responded_at = now() where id::text like 'c1983000-%';

select is((select status::text from public.quote_auto_drafts where request_id = 'c1983000-0000-4000-8000-000000000001'),
  'a_preparer', 'Premium : brouillon à préparer dès l''acceptation');
select is((select count(*)::int from public.quote_auto_drafts where request_id = 'c1983000-0000-4000-8000-000000000002'),
  0, 'Base : pas de brouillon automatique');
select is((select count(*)::int from public.quote_auto_drafts where request_id = 'c1983000-0000-4000-8000-000000000004'),
  0, 'interrupteur coupé : pas de brouillon automatique');

-- ---------- Rôle service : prise, fin, notification ----------
set local role service_role;
select is((select count(*)::int from public.quote_draft_claim(5)), 1, 'prise : un brouillon');
select is((select count(*)::int from public.quote_draft_claim(5)), 0, 'déjà pris : rien de plus');
reset role;
select is((select status::text || ' ' || attempts from public.quote_auto_drafts
           where request_id = 'c1983000-0000-4000-8000-000000000001'), 'en_cours 1', 'en cours, essai compté');

set local role service_role;
select lives_ok($$ select public.quote_draft_finish('c1983000-0000-4000-8000-000000000001', null, null,
  'indisponible', 0, 1200) $$, 'panne passagère');
reset role;
select is((select status::text from public.quote_auto_drafts where request_id = 'c1983000-0000-4000-8000-000000000001'),
  'a_preparer', 'panne avant le troisième essai : reprise plus tard');

-- Traitement bloqué depuis 10 minutes : repris par le filet.
update public.quote_auto_drafts set status = 'en_cours', locked_at = now() - interval '10 minutes'
where request_id = 'c1983000-0000-4000-8000-000000000001';
select is(app.retry_quote_drafts(), 1, 'filet : un brouillon à reprendre');
select is((select status::text from public.quote_auto_drafts where request_id = 'c1983000-0000-4000-8000-000000000001'),
  'a_preparer', 'filet : bloqué, remis à préparer');

set local role service_role;
select is((select count(*)::int from public.quote_draft_claim(1)), 1, 'reprise');
select lives_ok($$ select public.quote_draft_finish('c1983000-0000-4000-8000-000000000001',
  '[{"type":"main_oeuvre","designation":"Faïence murale toute hauteur","description":"","quantityMilli":18000,"unit":"m2","unitPriceHtCents":6800,"vatRateBp":1000,"unitCostCents":5240,"workId":null,"origin":{"source":"bibliotheque","group":"Carrelage","estimated":true,"verified":false}},
    {"type":"materiel","designation":"Mitigeur thermostatique","description":"","quantityMilli":1000,"unit":"u","unitPriceHtCents":0,"vatRateBp":1000,"unitCostCents":null,"workId":null,"origin":{"source":"a_chiffrer","group":"Plomberie","estimated":false,"verified":false}}]',
  '["Hauteur de la faïence"]', null, 3, 28000) $$, 'brouillon prêt');
reset role;
select is((select status::text || ' ' || jsonb_array_length(lines) || ' ' || photos
           from public.quote_auto_drafts where request_id = 'c1983000-0000-4000-8000-000000000001'),
  'pret 2 3', 'prêt : lignes et photos gardées');
select is((select data ->> 'lignes' || ' ' || (data ->> 'a_chiffrer') || ' ' || (data ->> 'total_ht_centimes') || ' ' || (data ->> 'client')
           || ' ' || (data ->> 'demande_id') || ' ' || coalesce(data ->> 'chantier_id', 'sans chantier')
           from public.notifications where type = 'brouillon_devis_pret' and user_id = 'c1980000-0000-4000-8000-000000000001'),
  '2 1 122400 Camille c1983000-0000-4000-8000-000000000001 sans chantier',
  'notification : lignes, à chiffrer, total HT, prénom du client, avant le choix du créneau');

-- Le client choisit son créneau : le chantier naît, le brouillon reste celui de la demande.
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('c1984000-0000-4000-8000-000000000001', 'c1982000-0000-4000-8000-000000000001', 'c1983000-0000-4000-8000-000000000001',
   'c1981000-0000-4000-8000-000000000001', 'c1980000-0000-4000-8000-000000000003', 'Salle de bains à rénover');
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'rdv_planifie' where id = 'c1984000-0000-4000-8000-000000000001';
select set_config('menao.transition_chantier', '', true);
select is((select count(*)::int || ' ' || min(status::text) from public.quote_auto_drafts
           where artisan_id = 'c1981000-0000-4000-8000-000000000001'), '1 pret', 'chantier né : même brouillon, toujours prêt');

-- ---------- Lecture : l'entreprise seule ----------
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c1980000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.quote_auto_drafts), 0, 'autre artisan : aucun brouillon');
select throws_ok($$ select public.artisan_prepare_quote_draft('c1983000-0000-4000-8000-000000000002') $$,
  '42501', 'Le brouillon de devis est compris dans les formules Premium et Ultimate.', 'Base : préparation refusée');
select throws_ok($$ select public.quote_draft_claim(1) $$, '42501', null, 'prise réservée au serveur');
select throws_ok($$ insert into public.quote_auto_drafts (request_id, artisan_id)
  values ('c1983000-0000-4000-8000-000000000002', 'c1981000-0000-4000-8000-000000000002') $$,
  '42501', null, 'écriture directe refusée');

select set_config('request.jwt.claims', jsonb_build_object('sub', 'c1980000-0000-4000-8000-000000000003',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'particulier'))::text, true);
select is((select count(*)::int from public.quote_auto_drafts), 0, 'client : aucun brouillon');

select set_config('request.jwt.claims', jsonb_build_object('sub', 'c1980000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.quote_auto_drafts), 1, 'artisan : son brouillon');
select lives_ok($$ select public.artisan_settle_quote_draft('c1983000-0000-4000-8000-000000000001') $$, '« Devis vide »');
select ok((select settled_at is not null from public.quote_auto_drafts), 'brouillon écarté');
select lives_ok($$ select public.artisan_prepare_quote_draft('c1983000-0000-4000-8000-000000000001') $$, '« Réessayer »');
select is((select status::text || ' ' || runs || ' ' || (settled_at is null) from public.quote_auto_drafts),
  'a_preparer 2 true', 'nouvelle préparation comptée, brouillon rouvert');

-- ---------- Réglages ----------
select lives_ok($$ select public.artisan_set_auto_draft(false) $$, 'interrupteur coupé');
select is((select auto_draft from public.artisan_pricing_settings), false, 'réglage enregistré');
select lives_ok($$ select public.artisan_save_draft_lines('[
  {"designation":"Protection et nettoyage du chantier","type":"autre","unit":"forfait","quantityMilli":1000,"unitPriceHtCents":9000,"unitCostCents":4000},
  {"designation":"Déplacement","unitPriceHtCents":3500,"active":false}]') $$, 'lignes ajoutées à chaque brouillon');
select is((select string_agg(designation || ':' || active, ', ' order by position) from public.artisan_draft_lines),
  'Protection et nettoyage du chantier:true, Déplacement:false', 'lignes lues dans l''ordre');
select throws_ok($$ select public.artisan_save_draft_lines('[{"designation":" ","unitPriceHtCents":1}]') $$,
  '22023', null, 'désignation vide refusée');
select throws_ok($$ select public.artisan_save_draft_lines(
  (select jsonb_agg(jsonb_build_object('designation', 'L' || i, 'unitPriceHtCents', 100)) from generate_series(1, 11) i)) $$,
  '22023', 'Dix lignes au plus.', 'onze lignes refusées');

select set_config('request.jwt.claims', jsonb_build_object('sub', 'c1980000-0000-4000-8000-000000000002',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select is((select count(*)::int from public.artisan_draft_lines), 0, 'autre artisan : lignes invisibles');
reset role;

set local role anon;
select throws_ok($$ select count(*) from public.quote_auto_drafts $$, '42501', null, 'visiteur : aucun accès');
reset role;

-- ---------- Origine des lignes et envoi ----------
insert into public.quotes (id, chantier_id, artisan_id) values
  ('c1985000-0000-4000-8000-000000000001', 'c1984000-0000-4000-8000-000000000001', 'c1981000-0000-4000-8000-000000000001');
insert into public.quote_lines (quote_id, position, type, designation, quantity_milli, unit, unit_price_ht_cents, vat_rate_bp, total_ht_cents) values
  ('c1985000-0000-4000-8000-000000000001', 1, 'main_oeuvre', 'Faïence murale', 18000, 'm2', 6800, 1000, 122400),
  ('c1985000-0000-4000-8000-000000000001', 2, 'materiel', 'Mitigeur thermostatique', 1000, 'u', 0, 1000, 0);

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', 'c1980000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
select lives_ok($$ select public.artisan_save_quote_costs('c1985000-0000-4000-8000-000000000001', '[
  {"position":1,"unitCostCents":5240,"workId":null,"origin":{"source":"bibliotheque","verified":false}},
  {"position":2,"unitCostCents":null,"workId":null,"origin":{"source":"a_chiffrer","verified":false}}]') $$,
  'coûts et origines enregistrés');
select is((select count(*)::int from public.quote_line_costs where unit_cost_cents is null and origin is not null),
  1, 'ligne sans coût gardée pour son origine');
reset role;

select throws_ok($$ update public.quotes set status = 'envoye', numero = 'DEVIS-2026-0198', sent_at = now(),
  valid_until = current_date + 30, start_date = current_date + 10, duration_days = 2,
  payment_schedule = '[]', document = '{}' where id = 'c1985000-0000-4000-8000-000000000001' $$,
  '22023', 'Chiffrez les lignes à 0 € avant d''envoyer le devis, ou retirez-les.', 'envoi bloqué : ligne à chiffrer à 0 €');
update public.quote_line_costs set origin = origin || '{"verified": true}'
where quote_id = 'c1985000-0000-4000-8000-000000000001' and position = 2;
select lives_ok($$ update public.quotes set status = 'envoye', numero = 'DEVIS-2026-0198', sent_at = now(),
  valid_until = current_date + 30, start_date = current_date + 10, duration_days = 2,
  payment_schedule = '[]', document = '{}' where id = 'c1985000-0000-4000-8000-000000000001' $$,
  'ligne relue par l''artisan : envoi possible');

-- ---------- Journal de l'IA ----------
select lives_ok($$ insert into public.ai_runs (function_name, model, outcome, latency_ms)
  values ('quote-draft', 'claude-sonnet-5-5', 'ok', 1) $$, 'journal : quote-draft accepté');

select * from finish();
rollback;
