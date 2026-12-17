-- Lot 119, facture électronique lot C « réception » (F-312, ADR 0503) : arrivée d'une facture
-- reçue dans « À vérifier », registre, montants verrouillés, avoir négatif, refus, droits.
-- Données fictives (e249…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2492000-0000-4000-8000-000000000001', 'fr249.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2492000-0000-4000-8000-000000000002', 'fr249.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, assujetti_tva) values
  ('e2494000-0000-4000-8000-000000000001', 'e2492000-0000-4000-8000-000000000001', 'valide', '00000002700011',
   'PLATRERIE 249', '1000', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true),
  ('e2494000-0000-4000-8000-000000000002', 'e2492000-0000-4000-8000-000000000002', 'valide', '00000001900018',
   'AUTRE 249', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true);

create function pg_temp.recevoir(p_id text, p_buyer text, p_avoir boolean default false) returns text language sql as $$
  select public.add_received_einvoice(
    'e2494000-0000-4000-8000-000000000001', 'test', p_id, 'facturx',
    'e2494000-0000-4000-8000-000000000001/' || p_id || '/facture.pdf', 'application/pdf',
    'e2494000-0000-4000-8000-000000000001/a-verifier/' || p_id || '/facture.pdf',
    jsonb_build_object('syntax', 'cii', 'is_credit_note', p_avoir, 'number', 'FA-' || p_id,
      'supplier_name', 'Négoce Exemple', 'supplier_siren', '000000035', 'buyer_siren', p_buyer,
      'issued_on', '2027-01-12', 'total_ttc_cents', case when p_avoir then 5760 else 128460 end),
    jsonb_build_object('supplier_name', 'Négoce Exemple', 'reference', 'FA-' || p_id,
      'kind', case when p_avoir then 'avoir' else 'facture' end, 'issued_on', '2027-01-12',
      'due_on', case when p_avoir then null else '2027-02-11' end, 'paid', false,
      'total_ht_cents', case when p_avoir then -4800 else 107050 end,
      'total_tva_cents', case when p_avoir then -960 else 21410 end,
      'lines', jsonb_build_array(jsonb_build_object('designation', 'Plaque de plâtre BA13', 'reference', null,
        'quantity_milli', 60000, 'unit', 'u', 'unit_price_ht_cents', 742, 'total_ht_cents', 44520)),
      'chantier_hint', jsonb_build_object('reference', 'SEJOUR DUPONT')));
$$;

-- ---------- 1. Arrivée ----------
update public.platform_settings set value = 'false' where key = 'factures_electroniques_actives';
select is(pg_temp.recevoir('t1', '000000027'), 'fermee', 'interrupteur fermé : rien n''arrive');
update public.platform_settings set value = 'true' where key = 'factures_electroniques_actives';
select is(pg_temp.recevoir('t1', '000000027'), 'nouvelle', 'facture reçue');
select is(pg_temp.recevoir('t1', '000000027'), 'deja', 'la même, rejouée : rien de plus');
select is(pg_temp.recevoir('t2', '000000019'), 'autre_destinataire', 'acheteur d''une autre entreprise : écartée');
select is(pg_temp.recevoir('t3', null), 'nouvelle', 'sans SIREN d''acheteur : acceptée');
select throws_ok($$ select public.add_received_einvoice('e2494000-0000-4000-8000-000000000001', 'test', 'x9',
  'ubl', 'ailleurs/x9.xml', 'application/xml', 'ailleurs/x9.pdf', '{}', '{}') $$, '22023', 'piece_invalide',
  'fichiers hors du dossier de l''entreprise : refusés');
select results_eq(
  $$ select p.source::text, p.kind::text, p.total_ht_cents, p.total_tva_cents, p.is_read, p.chantier_hint ->> 'reference'
     from public.expense_pieces p join public.received_einvoices r on r.piece_id = p.id
     where r.platform_invoice_id = 't1' $$,
  $$ values ('facture_electronique'::text, 'facture'::text, 107050::bigint, 21410::bigint, true, 'SEJOUR DUPONT'::text) $$,
  'pièce « À vérifier » déjà lue, montants du fournisseur');
select results_eq(
  $$ select status, status_to_send, number, supplier_siren from public.received_einvoices where platform_invoice_id = 't1' $$,
  $$ values ('recue'::text, 'recue'::text, 'FA-t1'::text, '000000035'::text) $$,
  'registre : reçue, statut « Reçue » à renvoyer');

-- ---------- 2. Droits ----------
select pg_temp.connecter('e2492000-0000-4000-8000-000000000002', 'artisan');
set local role authenticated;
select throws_ok($$ select public.notify_received_einvoices('e2494000-0000-4000-8000-000000000001', 1, 100, '{}') $$,
  '42501', null, 'un artisan ne déclenche pas de notification');
select is((select count(*)::int from public.received_einvoices), 0, 'un autre artisan ne voit rien du registre');
select throws_ok($$ select public.add_received_einvoice('e2494000-0000-4000-8000-000000000001', 'test', 'x1',
  'cii', 'a', 'b', 'c', '{}', '{}') $$, '42501', null, 'un artisan ne dépose pas de facture reçue');
select throws_ok(
  $$ select public.artisan_refuse_einvoice((select piece_id from public.received_einvoices limit 1), 'prix', null) $$,
  'P0002', null, 'ni ne refuse celle d''un autre (introuvable pour lui)');
reset role;
select pg_temp.connecter('e2492000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select is((select count(*)::int from public.received_einvoices), 2, 'le patron voit son registre');

-- ---------- 3. Écarter, valider, verrou ----------
select throws_ok(
  $$ select public.artisan_dismiss_expense_piece((select piece_id from public.received_einvoices where platform_invoice_id = 't1')) $$,
  '22023', 'Une facture électronique ne s''écarte pas : refusez-la', 'une facture électronique ne s''écarte pas');
select lives_ok(
  $$ select public.artisan_validate_expense_piece(
       (select piece_id from public.received_einvoices where platform_invoice_id = 't1'), null,
       '{"title":"Plâtre","supplier_name":"Autre","reference":"X","kind":"ticket","issued_on":"2027-01-01",
         "total_ht_cents":1,"total_tva_cents":0,"category":"materiaux"}'::jsonb, '[]'::jsonb) $$,
  'validée depuis le formulaire');
reset role;
select results_eq(
  $$ select e.origin::text, e.supplier_name, e.reference, e.kind::text, e.issued_on, e.total_ht_cents, e.total_tva_cents,
            e.category::text, (select count(*)::int from public.expense_lines l where l.expense_id = e.id)
     from public.expenses e join public.received_einvoices r on r.expense_id = e.id where r.platform_invoice_id = 't1' $$,
  $$ values ('facture_electronique'::text, 'Négoce Exemple'::text, 'FA-t1'::text, 'facture'::text, '2027-01-12'::date,
            107050::bigint, 21410::bigint, 'materiaux'::text, 1) $$,
  'montants, fournisseur, numéro, date et lignes repris de la facture ; catégorie choisie gardée');
select is((select status from public.received_einvoices where platform_invoice_id = 't1'), 'validee',
  'registre : validée, reliée à la dépense');
select throws_ok(
  $$ update public.expenses set total_ht_cents = 1 where id = (select expense_id from public.received_einvoices where platform_invoice_id = 't1') $$,
  '42501', null, 'montant d''une facture électronique : verrouillé');
select lives_ok(
  $$ update public.expenses set category = 'outillage' where id = (select expense_id from public.received_einvoices where platform_invoice_id = 't1') $$,
  'catégorie et chantier restent modifiables');

-- ---------- 4. Avoir du fournisseur ----------
select is(pg_temp.recevoir('t4', '000000027', true), 'nouvelle', 'avoir reçu');
select pg_temp.connecter('e2492000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select lives_ok(
  $$ select public.artisan_validate_expense_piece((select piece_id from public.received_einvoices where platform_invoice_id = 't4'), null, null, null) $$,
  'avoir validé');
reset role;
select results_eq(
  $$ select e.kind::text, e.total_ht_cents, e.total_tva_cents, e.total_ttc_cents
     from public.expenses e join public.received_einvoices r on r.expense_id = e.id where r.platform_invoice_id = 't4' $$,
  $$ values ('avoir'::text, -4800::bigint, -960::bigint, -5760::bigint) $$,
  'avoir : dépense négative');
select throws_ok(
  $$ insert into public.expenses (artisan_id, title, kind, issued_on, total_ht_cents, total_tva_cents)
     values ('e2494000-0000-4000-8000-000000000001', 'Négatif', 'facture', '2027-01-12', -100, 0) $$,
  '23514', null, 'montant négatif : seulement pour un avoir');

-- ---------- 5. Refus ----------
select pg_temp.connecter('e2492000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok(
  $$ select public.artisan_refuse_einvoice((select piece_id from public.received_einvoices where platform_invoice_id = 't3'), 'humeur', null) $$,
  '22023', 'Choisissez pourquoi vous refusez cette facture', 'motif obligatoire');
select is(
  public.artisan_refuse_einvoice((select piece_id from public.received_einvoices where platform_invoice_id = 't3'), 'prix', ' Prix du devis '),
  'e2494000-0000-4000-8000-000000000001/a-verifier/t3/facture.pdf', 'refusée : le PDF lisible est à retirer');
reset role;
select results_eq(
  $$ select status, refusal_reason, refusal_note, status_to_send, piece_id is null
     from public.received_einvoices where platform_invoice_id = 't3' $$,
  $$ values ('refusee'::text, 'prix'::text, 'Prix du devis'::text, 'refusee'::text, true) $$,
  'registre : refusée, motif gardé, statut « Refusée » à renvoyer, plus dans « À vérifier »');

-- ---------- 6. Notification ----------
select ok(public.notify_received_einvoices('e2494000-0000-4000-8000-000000000001', 2, 133260, array['Négoce Exemple', 'Négoce Exemple']),
  'patron prévenu');
select results_eq(
  $$ select data ->> 'nombre', data -> 'fournisseurs' from public.notifications
     where user_id = 'e2492000-0000-4000-8000-000000000001' and type = 'factures_electroniques_recues' $$,
  $$ values ('2'::text, '["Négoce Exemple"]'::jsonb) $$,
  'une notification, fournisseurs sans doublon');
select ok(not app.email_wanted('e2492000-0000-4000-8000-000000000001', 'factures_electroniques_recues'),
  'jamais par e-mail');

select * from finish();
rollback;
