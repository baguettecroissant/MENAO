-- Reprise des données d'un autre logiciel (F-519, ADR 0676). Données fictives (identifiants c321…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c3210000-0000-4000-8000-000000000001', 'reprise321.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c3210000-0000-4000-8000-000000000002', 'reprise321.chef@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c3210000-0000-4000-8000-000000000003', 'reprise321.autre@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, regime_tva) values
  ('c3211000-0000-4000-8000-000000000001', 'c3210000-0000-4000-8000-000000000001', 'valide', 'PATRON 321', 'communes', 'reel_normal'),
  ('c3211000-0000-4000-8000-000000000003', 'c3210000-0000-4000-8000-000000000003', 'valide', 'AUTRE 321', 'communes', 'reel_normal');
-- La plus petite formule : la reprise est ouverte à tous.
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('c3211000-0000-4000-8000-000000000001', 'base', 'cus_c321', 'sub_c321', 'active'),
  ('c3211000-0000-4000-8000-000000000003', 'logiciel', 'cus_c321b', 'sub_c321b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('c3211000-0000-4000-8000-000000000001', 'c3210000-0000-4000-8000-000000000002', 'chef', 'c3210000-0000-4000-8000-000000000001');
insert into public.clients (id, artisan_id, kind, first_name, last_name, email, phone) values
  ('c3215000-0000-4000-8000-000000000001', 'c3211000-0000-4000-8000-000000000001', 'particulier', 'Marc', 'Santini', 'marc321@example.test', null),
  ('c3215000-0000-4000-8000-000000000003', 'c3211000-0000-4000-8000-000000000003', 'particulier', 'Autre', 'Client', null, '06 00 03 21 99');
insert into public.artisan_works (id, artisan_id, designation, unit, manual_price_cents, source) values
  ('c3216000-0000-4000-8000-000000000001', 'c3211000-0000-4000-8000-000000000001', 'Pose mitigeur 321', 'u', 9000, 'manuel');

create function pg_temp.connecte(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'c3210000-0000-4000-8000-00000000000' || p_user,
    'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true)
$$;
create function pg_temp.f(p_n text) returns uuid language sql as $$
  select ('c3213000-0000-4000-8000-0000000000' || p_n)::uuid
$$;
create function pg_temp.reprise(p_user text default '1') returns uuid language sql as $$
  select id from public.data_imports where artisan_id = ('c3211000-0000-4000-8000-00000000000' || p_user)::uuid
  order by (status = 'en_cours') desc, created_at desc limit 1
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------- Ouvrir une reprise, déposer ----------
select pg_temp.connecte('1');
set local role authenticated;
select lives_ok($$ insert into public.data_imports (artisan_id, source) values ('c3211000-0000-4000-8000-000000000001', 'obat') $$,
  'Base : le patron ouvre une reprise');
select throws_ok($$ insert into public.data_imports (artisan_id, source) values ('c3211000-0000-4000-8000-000000000001', 'excel') $$,
  '23505', null, 'une seule reprise en cours');
select throws_ok($$ insert into public.data_imports (artisan_id, source) values ('c3211000-0000-4000-8000-000000000003', 'obat') $$,
  '42501', null, 'jamais pour un autre artisan');
select lives_ok($$ insert into public.data_import_files (id, import_id, artisan_id, path, name, lot, size_bytes)
  select pg_temp.f(n), pg_temp.reprise(), 'c3211000-0000-4000-8000-000000000001',
    'c3211000-0000-4000-8000-000000000001/' || pg_temp.reprise() || '/' || n || '.pdf', n || '.pdf', 'tout.zip', 1000
  from unnest(array['01', '02', '03', '04', '05', '06', '07']) n $$, 'il dépose ses fichiers');
select throws_ok($$ insert into public.data_import_files (import_id, artisan_id, path, name, lot, size_bytes)
  values (pg_temp.reprise(), 'c3211000-0000-4000-8000-000000000001', 'c3211000-0000-4000-8000-000000000003/x/y.pdf', 'y.pdf', 'y.pdf', 10) $$,
  '42501', null, 'jamais dans le dossier d''un autre');
select throws_ok($$ update public.data_import_files set kind = 'devis', status = 'lu' $$, '42501', null, 'il ne range pas lui-même ce qui est lu');
select lives_ok($$ update public.data_import_files set answers = '{"checked": true}' where id = pg_temp.f('01') $$, 'il répond');

reset role;
select pg_temp.connecte('2');
set local role authenticated;
select is((select count(*)::int from public.data_import_files), 0, 'un chef ne voit pas la reprise');
select is((select count(*)::int from public.data_imports), 0, 'ni son existence');
reset role;
select pg_temp.connecte('3');
set local role authenticated;
select is((select count(*)::int from public.data_import_files), 0, 'un autre artisan ne voit rien');
select throws_ok($$ select public.artisan_import_clients(pg_temp.f('01'), '[]', true) $$, '42501', null, 'ni ne reprend ses fichiers');
select lives_ok($$ insert into public.data_imports (artisan_id, source) values ('c3211000-0000-4000-8000-000000000003', 'excel') $$,
  'logiciel seul : reprise ouverte aussi');
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.archived_invoices $$, '42501', null, 'visiteur : rien');
reset role;

-- Ce que la fonction de lecture range.
update public.data_import_files set status = 'lu', kind = case id
  when pg_temp.f('01') then 'clients' when pg_temp.f('02') then 'prix' when pg_temp.f('03') then 'devis'
  when pg_temp.f('04') then 'devis' when pg_temp.f('05') then 'factures' when pg_temp.f('06') then 'factures' else 'devis' end
where id in (select pg_temp.f(n) from unnest(array['01', '02', '03', '04', '05', '06', '07']) n);
insert into storage.objects (bucket_id, name) values
  ('quote-signatures', 'reprises/c3211000-0000-4000-8000-000000000001/' || pg_temp.f('04') || '.pdf');

-- ---------- Clients ----------
select pg_temp.connecte('1');
set local role authenticated;
select is(public.artisan_import_clients(pg_temp.f('01'), '[
  {"line": 2, "kind": "particulier", "firstName": "Lucie", "lastName": "Roussel", "email": "Lucie321@example.test", "phone": "06 00 03 21 01", "codePostal": "06200", "ville": "Nice"},
  {"line": 3, "kind": "pro", "companyName": "SCI Les Tilleuls 321", "phone": "04 00 03 21 02"},
  {"line": 4, "kind": "particulier", "clientId": "c3215000-0000-4000-8000-000000000001", "lastName": "Santini", "email": "autre@example.test", "phone": "06 00 03 21 03"},
  {"line": 5, "kind": "particulier", "clientId": "c3215000-0000-4000-8000-000000000003", "lastName": "Volé", "email": "vole@example.test"}]', false),
  '{"added": 2, "completed": 1}'::jsonb, 'deux fiches ajoutées, une complétée');
select results_eq($$ select email::text, phone from public.clients where id = 'c3215000-0000-4000-8000-000000000001' $$,
  $$ values ('marc321@example.test', '06 00 03 21 03') $$, 'la fiche déjà là est complétée, jamais écrasée');
select is(public.artisan_import_clients(pg_temp.f('01'), '[
  {"line": 2, "kind": "particulier", "lastName": "Roussel", "email": "lucie321@example.test"},
  {"line": 6, "kind": "particulier", "lastName": "Brun", "phone": "06 00 03 21 06"}]', true),
  '{"added": 1, "completed": 0}'::jsonb, 'finir plus tard n''ajoute rien deux fois');
select throws_ok($$ select public.artisan_import_clients(pg_temp.f('02'), '[]', true) $$, '42501', null, 'un fichier de prix n''est pas un fichier de clients');
reset role;
select is((select email from public.clients where id = 'c3215000-0000-4000-8000-000000000003'), null, 'la fiche d''un autre artisan ne bouge pas');

-- ---------- Prix ----------
set local role authenticated;
select is(public.artisan_import_prices(pg_temp.f('02'), 'ouvrages', '[
  {"designation": "Pose mitigeur 321", "unit": "u", "priceCents": 14500, "vatRateBp": 1000},
  {"designation": "Dépose lavabo 321", "unit": "u", "priceCents": 6000, "vatRateBp": 1000}]', true) ->> 'added', '1', 'un prix ajouté');
select is((select manual_price_cents from public.artisan_works where id = 'c3216000-0000-4000-8000-000000000001'), 14500, 'un prix remplacé à sa demande');
select is((select price_cents from public.artisan_works where designation = 'Dépose lavabo 321'), 6000, 'son prix calculé est posé : le calcul qui suit ne le touche pas');
select is(public.artisan_import_prices(pg_temp.f('02'), 'ouvrages', '[{"designation": "Encore 321", "unit": "u", "priceCents": 1}]', true) ->> 'added', '0',
  'un fichier de prix ne passe qu''une fois');

-- ---------- Devis en attente ----------
select lives_ok($$ select public.artisan_import_quote(pg_temp.f('03'), jsonb_build_object('state', 'attente', 'numero', 'D-2026-118',
  'title', 'Salle d''eau', 'clientId', (select id from public.clients where last_name = 'Roussel'), 'discountCents', 1000,
  'lines', '[{"type": "materiel", "designation": "Lavabo", "quantityMilli": 2000, "unit": "u", "unitPriceHtCents": 10000, "vatRateBp": 1000}]'::jsonb)) $$,
  'un devis en attente');
select results_eq($$ select q.status::text, q.numero, q.total_ht_cents::int, c.status::text, c.title
  from public.quotes q join public.chantiers c on c.id = q.chantier_id
  where c.id = (select chantier_id from public.data_import_files where id = pg_temp.f('03')) $$,
  $$ values ('brouillon', null::text, 19000, 'rdv_planifie', 'Salle d''eau') $$, 'devient un brouillon à renvoyer, remise comprise');

-- ---------- Devis signé ----------
select throws_ok($$ select public.artisan_import_quote(pg_temp.f('07'), jsonb_build_object('state', 'signe', 'numero', 'D-2026-100',
  'clientId', (select id from public.clients where last_name = 'Roussel'),
  'lines', '[{"type": "main_oeuvre", "designation": "Pose", "quantityMilli": 1000, "unit": "h", "unitPriceHtCents": 5000, "vatRateBp": 1000}]'::jsonb)) $$,
  '22023', 'Le devis signé d''origine manque.', 'signé : l''original est obligatoire');
select throws_ok($$ select public.artisan_import_quote(pg_temp.f('04'), jsonb_build_object('state', 'signe', 'numero', 'D-2026-121',
  'clientId', (select id from public.clients where company_name = 'SCI Les Tilleuls 321'),
  'lines', '[{"type": "main_oeuvre", "designation": "Pose", "quantityMilli": 1000, "unit": "h", "unitPriceHtCents": 5000, "vatRateBp": 1000}]'::jsonb)) $$,
  '22023', 'Ajoutez d''abord le SIREN de ce client, dans sa fiche.', 'signé : le SIREN d''un professionnel est demandé');
select lives_ok($$ select public.artisan_import_quote(pg_temp.f('04'), jsonb_build_object('state', 'signe', 'numero', 'D-2026-121',
  'issuedOn', '2026-12-10', 'signedOn', '2026-12-15', 'title', 'Colonne', 'siren', '732829320',
  'clientId', (select id from public.clients where company_name = 'SCI Les Tilleuls 321'), 'depositCents', 33000, 'depositRef', 'F-2026-090',
  'lines', '[{"type": "main_oeuvre", "designation": "Pose", "quantityMilli": 20000, "unit": "h", "unitPriceHtCents": 5000, "vatRateBp": 1000}]'::jsonb)) $$,
  'un devis signé ailleurs');
select results_eq($$ select q.status::text, q.numero, q.total_ttc_cents::int, c.status::text, (q.signed_at at time zone 'Europe/Paris')::date::text
  from public.quotes q join public.chantiers c on c.id = q.chantier_id
  where c.id = (select chantier_id from public.data_import_files where id = pg_temp.f('04')) $$,
  $$ values ('signe', 'D-2026-121', 110000, 'acompte_paye', '2026-12-15') $$, 'garde son numéro et sa date, le chantier est prêt');
select results_eq($$ select amount_cents::int, status::text, reference from public.payments where import_id = pg_temp.reprise() $$,
  $$ values (33000, 'paye', 'F-2026-090') $$, 'l''acompte déjà reçu est noté');
reset role;
select is((select count(*)::int from public.invoices where artisan_id = 'c3211000-0000-4000-8000-000000000001'), 0, 'aucune facture MENAO n''est créée');
select is((select count(*)::int from public.notifications n where n.created_at = now()
  and n.user_id in ('c3210000-0000-4000-8000-000000000001', 'c3210000-0000-4000-8000-000000000002')), 0, 'personne n''est prévenu');

-- La facture finale déduit l'acompte facturé ailleurs.
select is((select app.imported_deposits(q.id) from public.quotes q where q.numero = 'D-2026-121' and q.import_id is not null),
  '[{"numero": "F-2026-090", "kind": "acompte", "paid_on": "2026-12-15", "total_ttc_cents": 33000, "avenant": null}]'::jsonb,
  'l''acompte repris figure parmi les déductions');
select is((select app.quote_balance(q.id)::int from public.quotes q where q.numero = 'D-2026-121' and q.import_id is not null), 77000, 'reste à facturer');

-- Jusqu'à la facture finale : le solde payé, ses travaux moins l'acompte, sa TVA sur le reste. L'essai
-- défait ce qu'il fait, pour la suite.
create function pg_temp.solde() returns jsonb language plpgsql as $$
declare v jsonb; v_pay uuid; v_invoice uuid; i public.invoices; q public.quotes;
begin
  begin
    select * into q from public.quotes where numero = 'D-2026-121' and import_id is not null;
    insert into public.payments (chantier_id, quote_id, artisan_id, kind, status, method, amount_cents, paid_at)
    values (q.chantier_id, q.id, q.artisan_id, 'solde', 'paye', 'virement', 77000, now())
    returning id into v_pay;
    v_invoice := app.create_payment_invoice(v_pay);
    select * into i from public.invoices where id = v_invoice;
    v := jsonb_build_object('ttc', i.total_ttc_cents, 'ht', i.total_ht_cents, 'tva', i.total_tva_cents,
      'acompte', i.document -> 'deposits' -> 0 ->> 'numero', 'menao', i.numero is not null);
    raise exception using errcode = 'ZZ001', message = v::text;
  exception when sqlstate 'ZZ001' then
    return sqlerrm::jsonb;
  end;
end $$;
select is(pg_temp.solde(), '{"ht": 70000, "ttc": 77000, "tva": 7000, "menao": true, "acompte": "F-2026-090"}'::jsonb,
  'la facture finale déduit l''acompte, TVA juste');

-- ---------- Factures rangées ----------
set local role authenticated;
select is(public.artisan_archive_invoices(pg_temp.reprise(), jsonb_build_array(
  jsonb_build_object('fileId', pg_temp.f('05'), 'kind', 'facture', 'numero', 'F-2026-147', 'issuedOn', '2026-12-19', 'clientName', 'Lucie Roussel', 'totalCents', 38500,
    'clientId', (select id from public.clients where last_name = 'Roussel')),
  jsonb_build_object('fileId', pg_temp.f('06'), 'kind', 'facture', 'numero', 'F-2026-147', 'issuedOn', '2026-12-19', 'totalCents', 38500))),
  '{"added": 1}'::jsonb, 'la même facture ne se range qu''une fois');
select is(jsonb_array_length(public.artisan_archived_invoices()), 1, 'le patron la retrouve');
reset role;
select pg_temp.connecte('2');
set local role authenticated;
select is(jsonb_array_length(public.artisan_archived_invoices()), 0, 'un chef ne la voit pas');
reset role;

-- ---------- Fermer, annuler ----------
select pg_temp.connecte('1');
set local role authenticated;
select is(public.artisan_close_import(pg_temp.reprise()), false, 'un devis reste à vérifier : la reprise reste ouverte');
select is(public.artisan_close_import(pg_temp.reprise(), true), true, 'il choisit d''en rester là');
select is((select count(*)::int from public.data_import_files), 2, 'seuls les devis repris gardent leur fichier');
select throws_ok($$ select public.artisan_import_clients(pg_temp.f('01'), '[]', true) $$, '42501', null, 'une reprise fermée n''ajoute plus rien');
reset role;
select is((select count(*)::int from public.assistant_trash where bucket = 'data-imports' and path like '%/05.pdf'), 0, 'la facture rangée garde son fichier');
select is((select count(*)::int from public.assistant_trash where bucket = 'data-imports' and path like '%/01.pdf'), 1, 'le tableur part à la corbeille');

-- Il a modifié une fiche depuis : elle reste.
update public.clients set created_at = created_at - interval '1 hour' where last_name = 'Brun' and artisan_id = 'c3211000-0000-4000-8000-000000000001';
set local role authenticated;
select is(public.artisan_cancel_import(pg_temp.reprise()), '{"clients": 1, "prix": 0, "devis": 0}'::jsonb, 'annuler retire tout, sauf ce qu''il a modifié');
select results_eq($$ select coalesce(last_name, company_name) from public.clients order by 1 $$, $$ values ('Brun'), ('Santini') $$, 'les autres fiches sont parties');
select is((select phone from public.clients where last_name = 'Santini'), null, 'la fiche complétée redevient comme avant');
select is((select manual_price_cents from public.artisan_works where id = 'c3216000-0000-4000-8000-000000000001'), 9000, 'l''ancien prix revient');
select is((select count(*)::int from public.artisan_works where designation = 'Dépose lavabo 321'), 0, 'le prix ajouté est retiré');
select is(jsonb_array_length(public.artisan_archived_invoices()), 0, 'les factures rangées aussi');
select is(public.artisan_cancel_import(pg_temp.reprise()), '{}'::jsonb, 'annuler deux fois ne fait rien');
reset role;
select is((select count(*)::int from public.quotes where import_id is not null and artisan_id = 'c3211000-0000-4000-8000-000000000001'), 0, 'les devis repris aussi');
select is((select count(*)::int from public.assistant_trash where bucket = 'quote-signatures' and path like 'reprises/c3211000-%'), 1, 'avec leur original');
select pg_temp.connecte('3');
set local role authenticated;
select throws_ok($$ select public.artisan_cancel_import((select id from public.data_imports where source = 'obat')) $$, '42501', null, 'jamais la reprise d''un autre');

-- ---------- Un client professionnel sans SIREN, hors reprise ----------
reset role;
select throws_ok($$ insert into public.clients (artisan_id, kind, company_name) values ('c3211000-0000-4000-8000-000000000003', 'pro', 'Sans SIREN 321') $$,
  '23514', null, 'hors reprise, le SIREN reste obligatoire');

select * from finish();
rollback;
