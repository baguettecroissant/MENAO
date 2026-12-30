-- Manon tient l'entreprise (F-486, ADR 0647) : trésorerie, marge, bilan, conseil et trous du planning.
-- Le patron seul voit ces faits ; rien n'en part jamais. Données fictives (e304…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3040000-0000-4000-8000-000000000001', 'gerante304.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3040000-0000-4000-8000-000000000002', 'gerante304.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3040000-0000-4000-8000-000000000003', 'gerante304.chef@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e3041000-0000-4000-8000-000000000001', 'e3040000-0000-4000-8000-000000000001', 'valide', 'GERANTE 304', 'communes', true),
  ('e3041000-0000-4000-8000-000000000002', 'e3040000-0000-4000-8000-000000000002', 'valide', 'AUTRE 304', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e3041000-0000-4000-8000-000000000001', 'premium', 'cus_e304a', 'sub_e304a', 'active'),
  ('e3041000-0000-4000-8000-000000000002', 'base', 'cus_e304b', 'sub_e304b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e3041000-0000-4000-8000-000000000001', 'e3040000-0000-4000-8000-000000000003', 'chef', 'e3040000-0000-4000-8000-000000000001');
insert into public.clients (id, artisan_id, kind, first_name, last_name) values
  ('e3045000-0000-4000-8000-000000000001', 'e3041000-0000-4000-8000-000000000001', 'particulier', 'Lou', 'Essai'),
  ('e3045000-0000-4000-8000-000000000002', 'e3041000-0000-4000-8000-000000000002', 'particulier', 'Max', 'Essai');
select set_config('menao.transition_chantier', 'on', true);
insert into public.chantiers (id, artisan_id, client_id, origin, title, ville_nom) values
  ('e3044000-0000-4000-8000-000000000001', 'e3041000-0000-4000-8000-000000000001', 'e3045000-0000-4000-8000-000000000001', 'client', 'Bain 304', 'Nice'),
  ('e3044000-0000-4000-8000-000000000002', 'e3041000-0000-4000-8000-000000000001', 'e3045000-0000-4000-8000-000000000001', 'client', 'Cuisine 304', 'Nice'),
  ('e3044000-0000-4000-8000-000000000003', 'e3041000-0000-4000-8000-000000000001', 'e3045000-0000-4000-8000-000000000001', 'client', 'Salon 304', 'Nice'),
  ('e3044000-0000-4000-8000-000000000004', 'e3041000-0000-4000-8000-000000000002', 'e3045000-0000-4000-8000-000000000002', 'client', 'Chez un autre', 'Nice');
insert into public.quotes (id, chantier_id, artisan_id, version, status, total_ht_cents, total_tva_cents, total_ttc_cents,
  sent_at, signed_at, valid_until, duration_days, payment_schedule, numero, start_date, document,
  signed_pdf_path) values
  ('e3046000-0000-4000-8000-000000000001', 'e3044000-0000-4000-8000-000000000001', 'e3041000-0000-4000-8000-000000000001', 1, 'signe',
    100000, 10000, 110000, now() - interval '20 days', now() - interval '18 days', current_date + 30, 3,
    '[{"trigger":"signature","percent":30,"amount_cents":33000},{"trigger":"demarrage","percent":30,"amount_cents":33000},{"trigger":"reception","percent":40,"amount_cents":44000}]', 'DEVIS-2026-3041', current_date + 10, '{}', 'e304/1.pdf'),
  ('e3046000-0000-4000-8000-000000000002', 'e3044000-0000-4000-8000-000000000002', 'e3041000-0000-4000-8000-000000000001', 1, 'signe',
    200000, 20000, 220000, now() - interval '20 days', now() - interval '18 days', current_date + 30, 4,
    '[{"trigger":"signature","percent":0,"amount_cents":0},{"trigger":"reception","percent":100,"amount_cents":220000}]', 'DEVIS-2026-3042', current_date + 10, '{}', 'e304/2.pdf'),
  ('e3046000-0000-4000-8000-000000000003', 'e3044000-0000-4000-8000-000000000003', 'e3041000-0000-4000-8000-000000000001', 1, 'envoye',
    50000, 5000, 55000, now() - interval '3 days', null, current_date + 30, 1, '[]', 'DEVIS-2026-3043', current_date + 10, '{}', null);
update public.chantiers set status = 'planifie' where id = 'e3044000-0000-4000-8000-000000000002';
update public.chantiers set status = 'en_cours' where id = 'e3044000-0000-4000-8000-000000000001';
update public.chantiers set status = 'devis_envoye' where id = 'e3044000-0000-4000-8000-000000000003';
select set_config('menao.transition_chantier', '', true);
insert into public.payments (quote_id, chantier_id, artisan_id, kind, amount_cents, currency, status, method, paid_at) values
  ('e3046000-0000-4000-8000-000000000001', 'e3044000-0000-4000-8000-000000000001', 'e3041000-0000-4000-8000-000000000001', 'acompte', 33000, 'eur', 'paye', 'virement', now());

create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;
create function pg_temp.prep(p_source text) returns public.assistant_preparations language sql security definer as $$
  select * from public.assistant_preparations where source = p_source order by created_at desc limit 1
$$;

-- 1. Solde et charges.
select pg_temp.connecter('e3040000-0000-4000-8000-000000000001');
set local role authenticated;
select is(public.my_cash_facts() ->> 'solde_le', null, 'aucun solde au départ');
select lives_ok($$ select public.save_my_cash(420000, '[{"libelle":" Loyer ","montant_cents":80000,"rythme":"mois","le":"2027-02-05"},
  {"libelle":"TVA","montant_cents":50000,"rythme":"trimestre","le":"2027-04-20"}]') $$, 'solde et charges enregistrés');
select results_eq($$ select label, amount_cents, position::int from public.artisan_cash_costs order by position $$,
  $$ values ('Loyer'::text, 80000::bigint, 1), ('TVA', 50000::bigint, 2) $$, 'dans l''ordre donné');
select lives_ok($$ select public.save_my_cash(-1500) $$, 'solde seul, même négatif');
select is((public.my_cash_facts() ->> 'solde_cents')::int, -1500, 'nouveau solde');
select is(jsonb_array_length(public.my_cash_facts() -> 'charges'), 2, 'charges gardées');
select throws_ok($$ select public.save_my_cash(0, '[{"libelle":"","montant_cents":1,"rythme":"mois","le":"2027-02-05"}]') $$, '23514', null, 'libellé vide refusé');
select throws_ok($$ select public.save_my_cash(0, '{}') $$, '22023', null, 'liste attendue');
select throws_ok($$ insert into public.artisan_cash (artisan_id, balance_cents) values ('e3041000-0000-4000-8000-000000000001', 1) $$, '42501', null, 'pas d''écriture directe');
select throws_ok($$ select app.cash_facts('e3041000-0000-4000-8000-000000000002') $$, '42501', null, 'faits d''un autre : interdits');
reset role;

-- 2. Les faits : rien n'est compté deux fois.
select is((app.cash_facts('e3041000-0000-4000-8000-000000000001') ->> 'inclus')::boolean, true, 'comprise dans Premium');
select is((app.cash_facts('e3041000-0000-4000-8000-000000000002') ->> 'inclus')::boolean, false, 'pas dans Base');
select results_eq($$ select x ->> 'chantier', (x ->> 'demarrage_cents')::int, (x ->> 'solde_cents')::int, x ->> 'debut' is null
  from jsonb_array_elements(app.cash_facts('e3041000-0000-4000-8000-000000000001') -> 'signes') x order by 1 $$,
  $$ values ('Bain 304'::text, 0, 44000, true), ('Cuisine 304', 0, 220000, true) $$, 'reste à venir de chaque chantier signé');
select results_eq($$ select x ->> 'tranche', (x ->> 'montant_cents')::int, x ->> 'client'
  from jsonb_array_elements(app.cash_facts('e3041000-0000-4000-8000-000000000001') -> 'a_encaisser') x $$,
  $$ values ('demarrage'::text, 33000, 'Lou Essai'::text) $$, 'le démarrage est déjà demandé');
select is(jsonb_array_length(app.cash_facts('e3041000-0000-4000-8000-000000000001') -> 'devis'), 1, 'un devis en attente');
update public.artisan_cash set balance_on = current_date - 3 where artisan_id = 'e3041000-0000-4000-8000-000000000001';
select is((app.cash_facts('e3041000-0000-4000-8000-000000000001') ->> 'recu_cents')::int, 33000, 'l''acompte reçu depuis le solde');
-- Le jour même du solde : seul compte ce qui a été noté après.
update public.artisan_cash set balance_on = (now() at time zone 'Europe/Paris')::date, updated_at = now() - interval '1 minute' where artisan_id = 'e3041000-0000-4000-8000-000000000001';
select is((app.cash_facts('e3041000-0000-4000-8000-000000000001') ->> 'recu_cents')::int, 33000, 'payé après le solde du matin : compté');
update public.artisan_cash set updated_at = now() + interval '1 minute' where artisan_id = 'e3041000-0000-4000-8000-000000000001';
select is((app.cash_facts('e3041000-0000-4000-8000-000000000001') ->> 'recu_cents')::int, 0, 'payé avant : déjà dans le solde');
update public.artisan_cash set balance_on = current_date - 3 where artisan_id = 'e3041000-0000-4000-8000-000000000001';
insert into public.expenses (id, artisan_id, title, kind, issued_on, total_ht_cents, total_tva_cents) values
  ('e3047000-0000-4000-8000-000000000009', 'e3041000-0000-4000-8000-000000000001', 'Carburant', 'ticket', current_date, 5000, 1000);
select is((app.cash_facts('e3041000-0000-4000-8000-000000000001') ->> 'paye_cents')::int, 6000, 'un ticket est payé, coché ou non');
select is(jsonb_array_length(app.cash_facts('e3041000-0000-4000-8000-000000000001') -> 'fournisseurs'), 0, 'et n''attend plus rien');
delete from public.expenses where id = 'e3047000-0000-4000-8000-000000000009';

-- 3. Une dépense arrive : elle regarde la marge.
insert into public.expenses (id, artisan_id, chantier_id, title, supplier_name, issued_on, due_on, total_ht_cents, total_tva_cents) values
  ('e3047000-0000-4000-8000-000000000001', 'e3041000-0000-4000-8000-000000000001', 'e3044000-0000-4000-8000-000000000001', 'Faïence', 'Point P', current_date, current_date + 20, 80000, 16000);
insert into public.expense_lines (expense_id, position, designation, quantity_milli, unit, unit_price_ht_cents, total_ht_cents) values
  ('e3047000-0000-4000-8000-000000000001', 1, 'Faïence blanche', 20000, 'm2', 4000, 80000);
select is((pg_temp.prep('marge:e3044000-0000-4000-8000-000000000001')).statut, 'a_preparer', 'à regarder');
select is((app.cash_facts('e3041000-0000-4000-8000-000000000001') #>> '{fournisseurs,0,montant_cents}')::int, 96000, 'à payer au fournisseur');
select is(app.supplier_lines('e3041000-0000-4000-8000-000000000001') #>> '{0,fournisseur}', 'Point P', 'ligne de facture');
insert into public.expenses (artisan_id, chantier_id, title, issued_on, total_ht_cents, total_tva_cents) values
  ('e3041000-0000-4000-8000-000000000002', 'e3044000-0000-4000-8000-000000000004', 'Base', current_date, 100, 20);
select is((pg_temp.prep('marge:e3044000-0000-4000-8000-000000000004')).id, null, 'formule Base : rien');
update public.assistant_preparations set preparer_a = now() where geste = 'marge';
select is((public.assistant_prepare_context((pg_temp.prep('marge:e3044000-0000-4000-8000-000000000001')).id)
  #>> '{faits,chantiers,0,depenses_ht_cents}')::int, 80000, 'contexte : le chantier seul');
select is(jsonb_array_length(public.assistant_prepare_context((pg_temp.prep('marge:e3044000-0000-4000-8000-000000000001')).id)
  #> '{faits,chantiers}'), 1, 'un seul chantier');
select public.assistant_prepare_claim(10);
select public.assistant_prepare_finish((pg_temp.prep('marge:e3044000-0000-4000-8000-000000000001')).id,
  '{"autonome":false,"args":{},"view":{"de":"Marge","titre":"La marge fond","dit":"…"}}');
select pg_temp.connecter('e3040000-0000-4000-8000-000000000001');
set local role authenticated;
select is(public.my_assistant_board() #>> '{pretes,0,geste}', 'marge', 'dans la pile');
select throws_ok($$ select public.assistant_preparation_go((select id from public.assistant_preparations where artisan_id = 'e3041000-0000-4000-8000-000000000001' and geste = 'marge')) $$, '23514', null, 'un conseil ne part jamais');
select lives_ok($$ select public.assistant_preparation_drop((select id from public.assistant_preparations where artisan_id = 'e3041000-0000-4000-8000-000000000001' and geste = 'marge')) $$, 'vu');
reset role;
update public.expenses set total_ht_cents = 90000 where id = 'e3047000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.assistant_preparations where artisan_id = 'e3041000-0000-4000-8000-000000000001' and geste = 'marge'), 1, 'pas redit dans les deux semaines');

-- 4. Trous du planning.
select results_eq($$ select x ->> 'titre', (x ->> 'jours')::int, (x ->> 'attend_acompte')::boolean
  from jsonb_array_elements(app.fill_facts('e3041000-0000-4000-8000-000000000001') -> 'a_planifier') x $$,
  $$ values ('Cuisine 304'::text, 4, false) $$, 'signé sans date');
select is(app.fill_facts('e3041000-0000-4000-8000-000000000001') #>> '{devis,0,titre}', 'Salon 304', 'devis en attente');

-- 5. Balayage : lundi 1er février 2027, 8 h 22.
select set_config('menao.transition_chantier', 'on', true);
insert into public.chantier_events (chantier_id, event, from_status, to_status, actor_role, created_at)
select 'e3044000-0000-4000-8000-000000000002', e.event, 'travaux_termines', 'receptionne', 'system', '2027-01-26 10:00+01'
from (select unnest(enum_range(null::public.chantier_event)) as event limit 1) e;
update public.chantiers set status = 'receptionne' where id = 'e3044000-0000-4000-8000-000000000002';
select set_config('menao.transition_chantier', '', true);
select is(app.assistant_watch_sweep('2027-01-31 08:22+01'), 0, 'dimanche : rien');
select is(app.assistant_watch_sweep('2027-02-01 15:22+01'), 0, 'l''après-midi : rien');
select ok(app.assistant_watch_sweep('2027-02-01 08:22+01') >= 3, 'lundi matin');
select set_eq($$ select geste from public.assistant_preparations where artisan_id = 'e3041000-0000-4000-8000-000000000001' and geste <> 'marge' $$,
  array['tresorerie', 'conseil', 'trous', 'bilan'], 'quatre choses à regarder');
select set_eq($$ select geste from public.assistant_preparations where artisan_id = 'e3041000-0000-4000-8000-000000000002' $$,
  array['trous'], 'formule Base : le planning seul');
select app.assistant_watch_sweep('2027-02-01 09:22+01');
select is((select count(*)::int from public.assistant_preparations where artisan_id = 'e3041000-0000-4000-8000-000000000001' and geste <> 'marge'), 4, 'une heure après : pas en double');
select is((public.assistant_prepare_context((select id from public.assistant_preparations where artisan_id = 'e3041000-0000-4000-8000-000000000001' and geste = 'bilan')) #>> '{faits,chantiers,0,titre}'), 'Cuisine 304', 'bilan de ce chantier');

-- 6. Autres personnes.
select pg_temp.connecter('e3040000-0000-4000-8000-000000000003');
set local role authenticated;
select is(public.my_cash_facts(), null, 'chef d''équipe : pas de trésorerie');
select is(public.my_review_facts(), null, 'ni de marges');
select throws_ok($$ select public.save_my_cash(1) $$, '42501', null, 'ni de solde');
select is((select count(*)::int from public.artisan_cash), 0, 'table fermée');
select pg_temp.connecter('e3040000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.artisan_cash_costs), 0, 'autre artisan : rien');
select is(jsonb_array_length(public.my_review_facts('e3044000-0000-4000-8000-000000000001') -> 'chantiers'), 0, 'ni le chantier d''un autre');
reset role;
select * from finish();
rollback;
