-- F-270 (lot 9, ADR 0466) : décisions après le test de A à Z. L'argent au patron seul (le chef
-- d'équipe ne lit ni devis, ni paiements, ni dépenses, ni événements chiffrés, et ses copies de
-- notifications sont sans montant) ; visite à venir gardée quand le devis part avant elle, annulable
-- par l'entreprise ; photos de la visite visibles du client ; photos des réserves visibles de
-- l'artisan avant la signature du PV ; métiers au féminin et métier principal. Données fictives (d211…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('d2110000-0000-4000-8000-000000000001', 'lot9.patron@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('d2110000-0000-4000-8000-000000000002', 'lot9.chef@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Chef"}'),
  ('d2110000-0000-4000-8000-000000000003', 'lot9.ouvrier@example.test', false, now(), now(), '{"role":"artisan"}', '{"first_name":"Ouvrier"}'),
  ('d2110000-0000-4000-8000-000000000004', 'lot9.client@example.test', false, now(), now(), '{"role":"particulier"}', '{"first_name":"Camille"}'),
  ('d2110000-0000-4000-8000-000000000005', 'lot9.autre@example.test', false, now(), now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('d2111000-0000-4000-8000-000000000001', 'd2110000-0000-4000-8000-000000000001', 'valide', 'PATRON 211', 'Clim 211', 'communes');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('d2111000-0000-4000-8000-000000000001', 'entreprise', 'cus_d211', 'sub_d211', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('d2111000-0000-4000-8000-000000000001', 'd2110000-0000-4000-8000-000000000002', 'chef', 'd2110000-0000-4000-8000-000000000001'),
  ('d2111000-0000-4000-8000-000000000001', 'd2110000-0000-4000-8000-000000000003', 'ouvrier', 'd2110000-0000-4000-8000-000000000001');
insert into public.artisan_trades (artisan_id, trade_code) values
  ('d2111000-0000-4000-8000-000000000001', 'plombier'),
  ('d2111000-0000-4000-8000-000000000001', 'climaticien');

-- Quatre chantiers : 1 en cours (devis, acompte, dépense), 2 et 3 au rendez-vous (visite à venir,
-- visite passée), 4 aux travaux terminés (PV pas encore signé).
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at)
select ('d2112000-0000-4000-8000-00000000000' || n)::uuid, 'd2110000-0000-4000-8000-000000000004', 'criteres_valides',
  'Projet 211-' || n, 'climaticien', '06088', 'Nice', now()
from generate_series(1, 4) n;
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status)
select ('d2113000-0000-4000-8000-00000000000' || n)::uuid, ('d2112000-0000-4000-8000-00000000000' || n)::uuid,
  'd2111000-0000-4000-8000-000000000001', 'd2110000-0000-4000-8000-000000000004', '+33600002110', 'acceptee'
from generate_series(1, 4) n;
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title)
select ('d2114000-0000-4000-8000-00000000000' || n)::uuid, ('d2112000-0000-4000-8000-00000000000' || n)::uuid,
  ('d2113000-0000-4000-8000-00000000000' || n)::uuid, 'd2111000-0000-4000-8000-000000000001',
  'd2110000-0000-4000-8000-000000000004', 'Chantier 211-' || n
from generate_series(1, 4) n;
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'en_cours' where id = 'd2114000-0000-4000-8000-000000000001';
update public.chantiers set status = 'rdv_planifie'
  where id in ('d2114000-0000-4000-8000-000000000002', 'd2114000-0000-4000-8000-000000000003');
update public.chantiers set status = 'travaux_termines' where id = 'd2114000-0000-4000-8000-000000000004';
select set_config('menao.transition_chantier', '', true);
insert into public.quotes (id, chantier_id, artisan_id, status, numero, total_ht_cents, total_tva_cents, total_ttc_cents,
  sent_at, valid_until, start_date, duration_days, payment_schedule, document) values
  ('d2115000-0000-4000-8000-000000000001', 'd2114000-0000-4000-8000-000000000001', 'd2111000-0000-4000-8000-000000000001',
   'envoye', 'DEVIS-2026-2111', 45600, 0, 45600, now(), current_date + 30, current_date + 40, 5, '[]', '{}');
insert into public.payments (quote_id, chantier_id, artisan_id, kind, amount_cents, status, stripe_account_id, paid_at) values
  ('d2115000-0000-4000-8000-000000000001', 'd2114000-0000-4000-8000-000000000001', 'd2111000-0000-4000-8000-000000000001',
   'acompte', 13700, 'paye', 'acct_d211', now());
insert into public.expenses (artisan_id, title, issued_on, total_ht_cents, total_tva_cents) values
  ('d2111000-0000-4000-8000-000000000001', 'Gaines 211', current_date, 2000, 400);
insert into public.chantier_events (chantier_id, event, from_status, to_status, actor_role, details) values
  ('d2114000-0000-4000-8000-000000000001', 'acompte_paye', 'devis_signe', 'acompte_paye', 'systeme',
   '{"payment_id": "d2116000-0000-4000-8000-000000000001", "montant": 13700}'),
  ('d2114000-0000-4000-8000-000000000001', 'demarrage', 'planifie', 'en_cours', 'systeme', '{}');
insert into public.appointments (chantier_id, starts_at) values
  ('d2114000-0000-4000-8000-000000000002', now() + interval '3 days'),
  ('d2114000-0000-4000-8000-000000000003', now() - interval '2 hours');

-- ---------- Visite : gardée si elle est à venir, close si elle a commencé ----------
select public.transition_chantier('d2114000-0000-4000-8000-000000000002', 'devis_envoye', '{}');
select public.transition_chantier('d2114000-0000-4000-8000-000000000003', 'devis_envoye', '{}');
select is((select status::text from public.appointments where chantier_id = 'd2114000-0000-4000-8000-000000000002'),
  'planifie', 'devis envoyé avant la visite : elle reste dans l''agenda');
select is((select status::text from public.appointments where chantier_id = 'd2114000-0000-4000-8000-000000000003'),
  'effectue', 'visite commencée : faite');

-- ---------- Photos de la visite ----------
select is(public.record_visit_photo('d2114000-0000-4000-8000-000000000002', 'd2110000-0000-4000-8000-000000000001',
  'd2114000-0000-4000-8000-000000000002/visite/a.jpg'), 'ok', 'photo de visite enregistrée par le patron');
select is(public.record_visit_photo('d2114000-0000-4000-8000-000000000002', 'd2110000-0000-4000-8000-000000000005',
  'd2114000-0000-4000-8000-000000000002/visite/b.jpg'), 'forbidden', 'photo de visite : refusée à un inconnu');
select is(public.record_visit_photo('d2114000-0000-4000-8000-000000000001', 'd2110000-0000-4000-8000-000000000001',
  'd2114000-0000-4000-8000-000000000001/visite/c.jpg'), 'locked', 'photo de visite : pas pendant les travaux (journal)');
select throws_ok($$ insert into public.visit_photos (chantier_id, storage_path)
  values ('d2114000-0000-4000-8000-000000000002', 'd2114000-0000-4000-8000-000000000003/visite/d.jpg') $$,
  '23514', null, 'photo de visite : rangée dans le dossier de son chantier');

-- Photo des réserves, PV pas encore signé.
select is(public.record_reception_photo('d2114000-0000-4000-8000-000000000004', 'd2110000-0000-4000-8000-000000000004',
  'reserve', 'd2114000-0000-4000-8000-000000000004/reception/r.jpg'), 'ok', 'photo de réserve du client');

select app.notify('d2110000-0000-4000-8000-000000000001', 'acompte_paye', jsonb_build_object(
  'destinataire', 'artisan', 'chantier_id', 'd2114000-0000-4000-8000-000000000001', 'titre', 'Chantier 211-1',
  'montant', 13700));
select is((select bool_and(data ? 'montant') from public.notifications
  where user_id = 'd2110000-0000-4000-8000-000000000001' and type = 'acompte_paye'), true, 'patron : notification avec le montant');
select is((select bool_or(data ? 'montant') from public.notifications
  where user_id = 'd2110000-0000-4000-8000-000000000002' and type = 'acompte_paye'), false, 'chef : la même notification, sans montant');

-- Garde-fou : plus aucune fonction d'argent ouverte à l'encadrement.
select is((
  select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'app') and p.prosrc ~ 'my_manager_(pro_)?artisan_id\(\)'
    and p.proname = any (array[
      'artisan_delete_dictation', 'artisan_delete_tender', 'artisan_previous_lines', 'artisan_price_history',
      'artisan_quotes', 'artisan_renew_quote', 'artisan_save_dictation', 'artisan_save_quote_draft',
      'artisan_send_payment_reminder', 'artisan_send_quote', 'invoice_document', 'my_money_overview',
      'quote_document', 'set_payment_defaults', 'set_payment_reminders_auto', 'settle_voice_quote_drafts',
      'tender_document', 'library_artisan', 'tender_artisan', 'artisan_delete_expense', 'artisan_save_expense',
      'artisan_set_expense_paid'])
), 0, 'fonctions d''argent : patron seul');

-- ---------- Patron ----------
select pg_temp.connecter('d2110000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.quotes), 1, 'patron : devis');
select is((select count(*)::int from public.payments), 1, 'patron : paiements');
select is((select count(*)::int from public.expenses), 1, 'patron : dépenses');
select is((select count(*)::int from public.chantier_events where chantier_id = 'd2114000-0000-4000-8000-000000000001'), 2,
  'patron : tout le journal du chantier, montants compris');
select ok(public.my_money_overview(now())::text like '%13700%', 'patron : suivi de l''argent');
select is((select count(*)::int from public.reception_photos where chantier_id = 'd2114000-0000-4000-8000-000000000004'), 1,
  'patron : photo de réserve visible avant la signature du PV');
select is((select count(*)::int from public.visit_photos), 1, 'patron : photos de la visite');
select throws_ok($$ select public.set_artisan_trade_display(true, 'macon') $$, '22023', null,
  'métier principal : un de ses métiers');
select lives_ok($$ select public.set_artisan_trade_display(true, 'climaticien') $$, 'métiers au féminin, climaticienne en tête');
select lives_ok($$ select public.artisan_cancel_visit('d2114000-0000-4000-8000-000000000002') $$,
  'patron : annule la visite à venir');
select throws_ok($$ select public.artisan_cancel_visit('d2114000-0000-4000-8000-000000000002') $$, '22023', null,
  'plus de visite à venir à annuler');
reset role;
select is((select status::text from public.appointments where chantier_id = 'd2114000-0000-4000-8000-000000000002'),
  'annule', 'visite annulée');
select is((select count(*)::int from public.notifications
  where user_id = 'd2110000-0000-4000-8000-000000000004' and type = 'rdv_annule'), 1, 'client prévenu de l''annulation');
select is(app.artisan_profile_json('d2111000-0000-4000-8000-000000000001') -> 'trades' -> 0 ->> 'code', 'climaticien',
  'fiche : métier principal en tête');
select is((app.artisan_profile_json('d2111000-0000-4000-8000-000000000001') ->> 'feminine')::boolean, true,
  'fiche : intitulés au féminin');
select is((select array_agg(x)::text from public.artisans_feminine_trades(array['d2111000-0000-4000-8000-000000000001']::uuid[]) x),
  '{d2111000-0000-4000-8000-000000000001}', 'résultats : féminin connu');

-- ---------- Chef d'équipe : chantiers et agenda, sans l'argent ----------
select pg_temp.connecter('d2110000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.chantiers), 4, 'chef : tous les chantiers');
select is((select count(*)::int from public.quotes), 0, 'chef : aucun devis');
select is((select count(*)::int from public.payments), 0, 'chef : aucun paiement');
select is((select count(*)::int from public.invoices), 0, 'chef : aucune facture');
select is((select count(*)::int from public.expenses), 0, 'chef : aucune dépense');
select is((select count(*)::int from public.artisan_quotes()), 0, 'chef : liste des devis vide');
select ok(coalesce(public.my_money_overview(now())::text, '') not like '%13700%', 'chef : aucun montant dans le suivi');
select is((select array_agg(event::text) from public.chantier_events where chantier_id = 'd2114000-0000-4000-8000-000000000001'),
  '{demarrage}', 'chef : journal du chantier sans les événements chiffrés');
select throws_ok($$ select app.library_artisan() $$, '42501', null, 'chef : pas la bibliothèque d''ouvrages');
select throws_ok($$ select public.set_artisan_trade_display(false, null) $$, '42501', null, 'chef : pas les réglages de la vitrine');
select is((select count(*)::int from public.visit_photos), 1, 'chef : photos de la visite');
select is((select count(*)::int from public.reception_photos), 1, 'chef : photo de réserve');

-- ---------- Ouvrier sans chantier attribué ----------
select pg_temp.connecter('d2110000-0000-4000-8000-000000000003', 'artisan');
select is((select count(*)::int from public.visit_photos), 0, 'ouvrier : pas les photos d''un chantier non attribué');
select throws_ok($$ select public.artisan_cancel_visit('d2114000-0000-4000-8000-000000000002') $$, '42501', null,
  'ouvrier : pas d''annulation de visite');

-- ---------- Client du chantier et autre client ----------
select pg_temp.connecter('d2110000-0000-4000-8000-000000000004', 'particulier');
select is((select array_agg(storage_path)::text from public.visit_photos),
  '{d2114000-0000-4000-8000-000000000002/visite/a.jpg}', 'client : photos de la visite dans son suivi');
select is((select count(*)::int from public.chantier_events where chantier_id = 'd2114000-0000-4000-8000-000000000001'), 2,
  'client : tout le journal de son chantier');
select pg_temp.connecter('d2110000-0000-4000-8000-000000000005', 'particulier');
select is((select count(*)::int from public.visit_photos), 0, 'autre client : aucune photo de visite');
reset role;
set local role anon;
select throws_ok('select 1 from public.visit_photos', '42501', null, 'visiteur : aucun accès aux photos de visite');
reset role;

select * from finish();
rollback;
