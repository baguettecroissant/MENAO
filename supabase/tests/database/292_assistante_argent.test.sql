-- F-458 (ADR 0620) : l'assistante écrit le devis, prépare factures, règlements et avenants, change
-- les réglages, le carnet et les horaires. Droits, une seule carte par devis, retour en arrière sûr,
-- case à cocher avant l'envoi. Données fictives (e292…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2920000-0000-4000-8000-000000000001', 'argent292.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2920000-0000-4000-8000-000000000002', 'argent292.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2920000-0000-4000-8000-000000000003', 'argent292.chef@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2921000-0000-4000-8000-000000000001', 'e2920000-0000-4000-8000-000000000001', 'valide', '00000002920007',
   'ARGENT 292', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2921000-0000-4000-8000-000000000002', 'e2920000-0000-4000-8000-000000000002', 'valide', '00000002920015',
   'AUTRE 292', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2921000-0000-4000-8000-000000000001', 'decennale', 'e2921000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-292', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2921000-0000-4000-8000-000000000001', 'premium', 'cus_e292a', 'sub_e292a', 'active'),
  ('e2921000-0000-4000-8000-000000000002', 'premium', 'cus_e292b', 'sub_e292b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2921000-0000-4000-8000-000000000001', 'e2920000-0000-4000-8000-000000000003', 'chef', 'e2920000-0000-4000-8000-000000000001');

create function pg_temp.connecter(uid uuid, p_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;
create temp table g (cle text primary key, id uuid);
grant all on g to authenticated;
-- Geste préparé par la fonction serveur, comme le fait artisan-agent.
create function pg_temp.geste(p_cle text, p_kind text, p_args jsonb, uid uuid default 'e2920000-0000-4000-8000-000000000001')
returns uuid language sql security definer as $$
  with a as (
    insert into public.assistant_actions (message_id, user_id, artisan_id, position, kind, args, view)
    select m.id, m.user_id, m.artisan_id,
      1 + (select count(*) from public.assistant_actions x where x.message_id = m.id)::int, p_kind, p_args,
      jsonb_build_object('titre', 'essai', 'fait', p_cle)
    from public.assistant_messages m
    where m.user_id = uid and m.role = 'assistante' order by m.created_at desc limit 1
    returning id)
  insert into g select p_cle, a.id from a returning id
$$;
create function pg_temp.fait(p_cle text, p_text text default null) returns jsonb language sql as $$
  select public.assistant_run_action((select id from g where cle = p_cle), p_text)
$$;
create function pg_temp.annule(p_cle text) returns void language sql as $$
  select public.assistant_undo_action((select id from g where cle = p_cle))
$$;
-- Nouvelle demande de l'artisan.
create function pg_temp.demande(uid uuid default 'e2920000-0000-4000-8000-000000000001') returns void language sql security definer as $$
  update public.assistant_messages set status = 'terminee', content = 'Réponse' where user_id = uid and status = 'en_cours';
  insert into public.assistant_messages (user_id, artisan_id, role, status, created_at)
  select uid, 'e2921000-0000-4000-8000-000000000001', 'assistante', 'en_cours',
    now() + interval '1 second' * (1 + (select count(*) from public.assistant_messages where user_id = uid))
$$;
-- Devis tel que l'assistante l'envoie, à partir de ce qui est en base.
create function pg_temp.devis(p_chantier uuid, p_lignes jsonb, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('chantier_id', p_chantier, 'devis_id', q.id, 'base', q.updated_at,
    'lignes', p_lignes, 'couts', '[]'::jsonb, 'remise_bp', null, 'remise_cents', null, 'note', null) || extra
  from (select 1) u
  left join public.quotes q on q.chantier_id = p_chantier and q.status = 'brouillon'
$$;
create function pg_temp.ligne(p_nom text, p_prix int) returns jsonb language sql as $$
  select jsonb_build_object('type', 'autre', 'designation', p_nom, 'description', null, 'quantityMilli', 1000,
    'unit', 'forfait', 'unitLabel', null, 'unitPriceHtCents', p_prix, 'vatRateBp', 1000, 'section', null, 'isOption', false)
$$;
-- Une transaction garde la même heure : le geste est vieilli pour jouer un changement fait depuis.
create function pg_temp.vieillir(p_cle text) returns void language sql security definer as $$
  update public.assistant_actions
  set undo = undo || jsonb_build_object('pose', (undo ->> 'pose')::timestamptz - interval '1 minute')
  where id = (select id from g where cle = p_cle)
$$;

set local role authenticated;
select pg_temp.connecter('e2920000-0000-4000-8000-000000000001');

-- ---------- 1. Client, chantier et devis dans la même demande ----------
select pg_temp.demande();
select pg_temp.geste('chantier', 'nouveau_chantier', '{"client": {"kind": "particulier", "last_name": "Martin292",
  "phone": "0600000000"}, "titre": "Mur de clôture", "ville": "Nice"}');
select set_config('test.r', pg_temp.fait('chantier')::text, true);
select ok((current_setting('test.r')::jsonb ->> 'reversible')::boolean, 'chantier ouvert, annulable');
select set_config('test.c', current_setting('test.r')::jsonb #>> '{resultat,chantier_id}', true);
select results_eq(
  $$ select c.title, c.status::text, cl.last_name from public.chantiers c join public.clients cl on cl.id = c.client_id
     where c.id = current_setting('test.c')::uuid $$,
  $$ values ('Mur de clôture'::text, 'rdv_planifie'::text, 'Martin292'::text) $$, 'le chantier et la fiche existent, avec leur repère rendu');
select is((select view ->> 'chantier' from public.assistant_actions where id = (select id from g where cle = 'chantier')),
  current_setting('test.c'), 'la carte ouvre le chantier créé');

select pg_temp.geste('devis1', 'devis', pg_temp.devis(current_setting('test.c')::uuid,
  jsonb_build_array(pg_temp.ligne('Démolition', 120000), pg_temp.ligne('Fondation', 0)),
  '{"couts": [{"position": 2, "unitCostCents": null, "workId": null, "origin": {"source": "a_chiffrer"}}], "note": "Merci"}'));
select set_config('test.r', pg_temp.fait('devis1')::text, true);
select results_eq(
  $$ select q.status::text, q.total_ttc_cents, q.note, (select count(*)::int from public.quote_lines l where l.quote_id = q.id)
     from public.quotes q where q.chantier_id = current_setting('test.c')::uuid $$,
  $$ values ('brouillon'::text, 132000::bigint, 'Merci'::text, 2) $$, 'le devis est écrit, avec sa note');
select is((select origin ->> 'source' from public.quote_line_costs c join public.quotes q on q.id = c.quote_id
  where q.chantier_id = current_setting('test.c')::uuid and c.position = 2), 'a_chiffrer', 'une ligne sans prix reste à chiffrer');

-- Repris dans la même réponse : une seule carte.
select pg_temp.geste('devis2', 'devis', pg_temp.devis(current_setting('test.c')::uuid,
  jsonb_build_array(pg_temp.ligne('Démolition', 120000), pg_temp.ligne('Fondation', 80000))));
select set_config('test.r', pg_temp.fait('devis2')::text, true);
select is(current_setting('test.r')::jsonb ->> 'id', (select id::text from g where cle = 'devis1'), 'la première carte est mise à jour');
select is((select count(*)::int from public.assistant_actions where kind = 'devis'), 1, 'une seule carte pour ce devis');
select is((select view ->> 'fait' from public.assistant_actions where kind = 'devis'), 'devis1', 'elle dit toujours « écrit »');
select is((select total_ttc_cents from public.quotes where chantier_id = current_setting('test.c')::uuid), 220000::bigint, 'le devis suit');

-- Le chantier ne s'annule pas sous un devis ; le devis s'annule d'un coup, puis le chantier et la fiche.
select throws_ok($$ select pg_temp.annule('chantier') $$, '22023', null, 'chantier avec un devis : pas annulé');
select lives_ok($$ select pg_temp.annule('devis1') $$, 'devis annulé');
select is((select count(*)::int from public.quotes where chantier_id = current_setting('test.c')::uuid), 0, 'plus de devis');
-- Une note rangée ou une visite déplacée depuis : l'annulation les perdrait.
reset role;
insert into public.chantier_notes (chantier_id, author_id, body)
values (current_setting('test.c')::uuid, 'e2920000-0000-4000-8000-000000000001', 'Clé chez la voisine');
set local role authenticated;
select throws_ok($$ select pg_temp.annule('chantier') $$, '22023', null, 'chantier avec une note : pas annulé');
reset role;
delete from public.chantier_notes where chantier_id = current_setting('test.c')::uuid;
set local role authenticated;
select public.artisan_plan_client_visit(current_setting('test.c')::uuid, current_date + 5, '09:00', 60);
select throws_ok($$ select pg_temp.annule('chantier') $$, '22023', null, 'une visite prise depuis : pas annulé');
reset role;
delete from public.appointments where chantier_id = current_setting('test.c')::uuid;
set local role authenticated;
select lives_ok($$ select pg_temp.annule('chantier') $$, 'chantier annulé');
select is((select count(*)::int from public.chantiers where id = current_setting('test.c')::uuid), 0, 'plus de chantier');
select is((select count(*)::int from public.clients where last_name = 'Martin292'), 0, 'ni de fiche créée pour lui');

-- ---------- 2. Devis déjà commencé : ses lignes reviennent, un changement fait ailleurs reste ----------
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Inès","last_name":"Exemple","email":"ines292@example.test","phone":"0611111111"}')::text, true);
select set_config('test.c', public.artisan_create_client_chantier(current_setting('test.client')::uuid, 'Salle de bain')::text, true);
select public.artisan_save_quote_draft(current_setting('test.c')::uuid, jsonb_build_array(pg_temp.ligne('Dépose', 50000)));
select pg_temp.demande();
select pg_temp.geste('devis3', 'devis', pg_temp.devis(current_setting('test.c')::uuid,
  jsonb_build_array(pg_temp.ligne('Dépose', 60000), pg_temp.ligne('Douche', 200000)), '{"remise_bp": 1000}'));
select ok(((pg_temp.fait('devis3')) ->> 'reversible')::boolean, 'devis repris');
select results_eq($$ select total_ht_cents, discount_percent_bp::int from public.quotes where chantier_id = current_setting('test.c')::uuid $$,
  $$ values (234000::bigint, 1000) $$, 'lignes et remise de 10 %');
select lives_ok($$ select pg_temp.annule('devis3') $$, 'annulé');
select results_eq($$ select q.total_ht_cents, q.discount_percent_bp::int, l.designation from public.quotes q
     join public.quote_lines l on l.quote_id = q.id where q.chantier_id = current_setting('test.c')::uuid $$,
  $$ values (50000::bigint, null::int, 'Dépose'::text) $$, 'le devis d''avant est revenu');

select pg_temp.demande();
select pg_temp.geste('perime', 'devis', pg_temp.devis(current_setting('test.c')::uuid,
  jsonb_build_array(pg_temp.ligne('Écrasé', 1)), '{"base": "2026-01-01T00:00:00Z"}'));
select throws_ok($$ select pg_temp.fait('perime') $$, '22023', 'Ce devis vient de changer ailleurs : relisez-le, puis redemandez',
  'un devis modifié ailleurs ne s''écrase pas');
select pg_temp.geste('devis4', 'devis', pg_temp.devis(current_setting('test.c')::uuid, jsonb_build_array(pg_temp.ligne('Dépose', 70000))));
select pg_temp.fait('devis4');
select pg_temp.vieillir('devis4');
select public.artisan_save_quote_draft(current_setting('test.c')::uuid, jsonb_build_array(pg_temp.ligne('Dépose', 75000)));
select throws_ok($$ select pg_temp.annule('devis4') $$, '22023', null, 'retouché à la main depuis : pas de retour en arrière');

-- ---------- 3. Envoi : la case à cocher, et le devis que montre la carte ----------
select pg_temp.demande();
select pg_temp.geste('envoi', 'envoyer_devis', jsonb_build_object('chantier_id', current_setting('test.c'),
  'devis_id', q.id, 'base', q.updated_at, 'acompte', 30, 'demarrage', 0, 'debut', current_date + 10, 'duree', 3,
  'valable', current_date + 30, 'accord', true)) from public.quotes q where q.chantier_id = current_setting('test.c')::uuid;
select throws_ok($$ select pg_temp.fait('envoi') $$, '22023', null, 'sans la case cochée : pas envoyé');
select throws_ok($$ select pg_temp.fait('envoi', 'oui') $$, '22023', null, 'un « oui » ne suffit pas');
select is((select status::text from public.quotes where chantier_id = current_setting('test.c')::uuid), 'brouillon', 'toujours en brouillon');
select matches(pg_temp.fait('envoi', 'verifie') #>> '{resultat,numero}', '^DEVIS-', 'envoyé, avec son numéro');
select is((select verified_at from public.quotes where chantier_id = current_setting('test.c')::uuid), now(), 'case de la carte : date gardée');
select is((select status::text from public.chantiers where id = current_setting('test.c')::uuid), 'devis_envoye', 'le chantier suit');
select ok((select view ->> 'numero' like 'DEVIS-%' from public.assistant_actions where id = (select id from g where cle = 'envoi')), 'le numéro est sur la carte');
select throws_ok($$ select pg_temp.annule('envoi') $$, '22023', null, 'un devis parti ne s''annule pas');

-- ---------- 4. Acompte, situation, avenant ----------
reset role;
select public.transition_chantier(current_setting('test.c')::uuid, 'devis_signe', '{}');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = 'e2921000/signe.pdf'
where chantier_id = current_setting('test.c')::uuid;
set local role authenticated;
select pg_temp.demande();
select pg_temp.geste('acompte', 'reglement', jsonb_build_object('id', 'e2929000-0000-4000-8000-000000000001',
  'chantier_id', current_setting('test.c'), 'tranche', 'acompte', 'moyen', 'virement', 'recu_le', current_date, 'reference', null));
select ok(pg_temp.fait('acompte') #> '{resultat}' ?& array['facture_id', 'numero'], 'acompte noté, sa facture est faite');
select is((select amount_cents::bigint from public.payments where id = 'e2929000-0000-4000-8000-000000000001'), 24750::bigint, '30 % de 825 €');
reset role;
select public.transition_chantier(current_setting('test.c')::uuid, 'date_confirmee', '{}');
select public.transition_chantier(current_setting('test.c')::uuid, 'demarrage', '{}');
set local role authenticated;
select pg_temp.geste('situation', 'situation', jsonb_build_object('id', 'e2929000-0000-4000-8000-000000000002',
  'chantier_id', current_setting('test.c'), 'avancement', '{"": 50}'::jsonb));
select ok(pg_temp.fait('situation') #> '{resultat}' ? 'numero', 'facture d''avancement créée');
select is((select total_ttc_cents from public.invoices where id = 'e2929000-0000-4000-8000-000000000002'), 28875::bigint, 'moitié du devis, acompte repris');

select pg_temp.geste('avenant', 'avenant', jsonb_build_object('chantier_id', current_setting('test.c'), 'avenant_id', null,
  'lignes', jsonb_build_array(pg_temp.ligne('Sèche-serviettes', 35000) || '{"direction": "plus"}'), 'jours', 1, 'mode', 'solde', 'acompte', null));
select set_config('test.r', pg_temp.fait('avenant')::text, true);
select results_eq($$ select status::text, extra_days, plus_ht_cents from public.quote_amendments where chantier_id = current_setting('test.c')::uuid $$,
  $$ values ('brouillon'::text, 1, 35000::bigint) $$, 'avenant écrit, pas envoyé');
select set_config('test.a', current_setting('test.r')::jsonb #>> '{resultat,avenant_id}', true);

-- Complété dans la même réponse : une carte, et un seul retour en arrière.
create function pg_temp.avenant(p_lignes jsonb, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('chantier_id', am.chantier_id, 'avenant_id', am.id, 'base', am.updated_at,
    'lignes', p_lignes, 'jours', am.extra_days, 'mode', am.payment_mode, 'acompte', am.deposit_percent) || extra
  from public.quote_amendments am where am.id = current_setting('test.a')::uuid
$$;
select pg_temp.geste('avenant2', 'avenant', pg_temp.avenant(jsonb_build_array(
  pg_temp.ligne('Sèche-serviettes', 35000) || '{"direction": "plus"}', pg_temp.ligne('Miroir', 9000) || '{"direction": "plus"}')));
select is(pg_temp.fait('avenant2') ->> 'id', (select id::text from g where cle = 'avenant'), 'avenant complété sur sa carte');
select pg_temp.geste('avenant3', 'avenant', pg_temp.avenant('[]', '{"avenant_id": null, "base": null}'));
select throws_ok($$ select pg_temp.fait('avenant3') $$, '22023', 'Cet avenant vient de changer ailleurs : relisez-le, puis redemandez',
  'un avenant commencé ailleurs ne s''écrase pas');
select pg_temp.geste('avenant4', 'avenant', pg_temp.avenant('[]', '{"base": "2026-01-01T00:00:00Z"}'));
select throws_ok($$ select pg_temp.fait('avenant4') $$, '22023', null, 'ni un avenant retouché depuis');
select pg_temp.geste('avenant5', 'envoyer_avenant', pg_temp.avenant('[]', '{"base": "2026-01-01T00:00:00Z"}'));
select throws_ok($$ select pg_temp.fait('avenant5') $$, '22023', 'Cet avenant a changé depuis cette carte : redemandez l''envoi',
  'la carte n''envoie que ce qu''elle montre');
select is((select plus_ht_cents from public.quote_amendments where id = current_setting('test.a')::uuid), 44000::bigint, 'rien n''a bougé');
select pg_temp.geste('avenant6', 'envoyer_avenant', pg_temp.avenant('[]', '{"accord": true}'));
select throws_ok($$ select pg_temp.fait('avenant6') $$, '22023', null, 'avenant : sans la case cochée, pas envoyé');
select throws_ok($$ select pg_temp.fait('avenant6', 'oui') $$, '22023', null, 'avenant : un « oui » ne suffit pas');
select lives_ok($$ select pg_temp.annule('avenant') $$, 'avenant annulé');
select is((select count(*)::int from public.quote_amendments where chantier_id = current_setting('test.c')::uuid), 0, 'plus d''avenant');

-- ---------- 5. Facture directe, règlement, avoir ----------
select pg_temp.geste('facture', 'facture', jsonb_build_object('id', 'e2929000-0000-4000-8000-000000000003',
  'client', '{"kind": "particulier", "last_name": "Roux292"}'::jsonb, 'titre', 'Dépannage',
  'lignes', jsonb_build_array(pg_temp.ligne('Dépannage', 18000)), 'echeance', current_date + 30));
select matches(pg_temp.fait('facture') #>> '{resultat,numero}', '^F', 'facture créée pour un nouveau client');
select pg_temp.fait('facture');
select is((select count(*)::int from public.invoices where kind = 'libre'), 1, 'deux touchers, une seule facture');
select pg_temp.geste('regle', 'reglement_facture', jsonb_build_object('facture_id', 'e2929000-0000-4000-8000-000000000003',
  'moyen', 'cheque', 'recu_le', current_date, 'reference', '1234'));
select is(pg_temp.fait('regle') ->> 'status', 'faite', 'règlement noté');
select is((select paid_on from public.invoices where id = 'e2929000-0000-4000-8000-000000000003'), current_date, 'facture réglée');
select pg_temp.geste('avoir', 'avoir', jsonb_build_object('id', 'e2929000-0000-4000-8000-000000000004',
  'facture_id', 'e2929000-0000-4000-8000-000000000003', 'montant_cents', null, 'motif', 'Erreur'));
select ok(pg_temp.fait('avoir') #> '{resultat}' ? 'numero', 'avoir fait');

-- ---------- 6. Réglages, prix, carnet, horaires ----------
select pg_temp.demande();
select pg_temp.geste('reglages', 'reglages_devis', '{"acompte": 40, "validite": 60, "prix_heure_cents": 5500}');
select pg_temp.fait('reglages');
select results_eq($$ select a.default_deposit_percent::int, s.validity_days::int, s.hour_price_cents, s.quote_reminder_days::int
     from public.artisans a join public.artisan_pricing_settings s on s.artisan_id = a.id
     where a.id = 'e2921000-0000-4000-8000-000000000001' $$,
  $$ values (40, 60, 5500, 3) $$, 'réglages changés, les autres gardés');
select lives_ok($$ select pg_temp.annule('reglages') $$, 'réglages annulés');
select results_eq($$ select a.default_deposit_percent::int, s.validity_days::int, s.hour_price_cents
     from public.artisans a join public.artisan_pricing_settings s on s.artisan_id = a.id
     where a.id = 'e2921000-0000-4000-8000-000000000001' $$,
  $$ values (30, 30, null::int) $$, 'comme avant, prix de l''heure vide compris');

select pg_temp.geste('prix', 'ouvrage', '{"designation": "Faïence posée", "unite": "m2", "prix_cents": 6500}');
select pg_temp.geste('prix2', 'ouvrage', '{"designation": "faïence POSÉE", "unite": "m2", "prix_cents": 7000}');
select pg_temp.fait('prix');
select pg_temp.fait('prix2');
select results_eq($$ select designation, price_cents, manual_price_cents from public.artisan_works $$,
  $$ values ('Faïence posée'::text, 7000, 7000) $$, 'le même ouvrage change de prix, sans doublon');
select throws_ok($$ select pg_temp.annule('prix') $$, '22023', null, 'prix changé depuis : le premier geste ne s''annule plus');
select lives_ok($$ select pg_temp.annule('prix2') $$, 'le second oui');
select lives_ok($$ select pg_temp.annule('prix') $$, 'puis le premier');
select is_empty($$ select 1 from public.artisan_works $$, 'bibliothèque comme avant');

select pg_temp.geste('fiche', 'modifier_client', jsonb_build_object('client_id', current_setting('test.client'),
  'champs', '{"phone": "0622222222"}'::jsonb));
select pg_temp.fait('fiche');
select results_eq($$ select phone, email, first_name from public.clients where id = current_setting('test.client')::uuid $$,
  $$ values ('0622222222'::text, 'ines292@example.test'::text, 'Inès'::text) $$, 'le téléphone change, le reste non');
select lives_ok($$ select pg_temp.annule('fiche') $$, 'fiche annulée');
select is((select phone from public.clients where id = current_setting('test.client')::uuid), '0611111111', 'ancien numéro revenu');

select pg_temp.geste('carnet', 'client', '{"client": {"kind": "particulier", "last_name": "Nouveau292"}}');
select set_config('test.nouveau', pg_temp.fait('carnet') #>> '{resultat,client_id}', true);
select is(current_setting('test.nouveau')::uuid,
  (select id from public.clients where last_name = 'Nouveau292'), 'client ajouté : son repère est rendu, pour enchaîner');

select pg_temp.geste('horaires', 'horaires', '{"horaires": [{"weekday": 5, "start": "08:00", "end": "12:00"}]}');
select pg_temp.fait('horaires');
select results_eq($$ select weekday::int, end_time from public.artisan_hours where artisan_id = 'e2921000-0000-4000-8000-000000000001' $$,
  $$ values (5, '12:00'::time) $$, 'horaires changés');
select lives_ok($$ select pg_temp.annule('horaires') $$, 'horaires annulés');

-- ---------- 7. Droits ----------
select pg_temp.geste('interdit', 'reglages_devis', '{"acompte": 50}');
select pg_temp.connecter('e2920000-0000-4000-8000-000000000002');
select throws_ok($$ select pg_temp.fait('interdit') $$, '42501', null, 'un autre artisan ne fait pas ce geste');
select pg_temp.connecter('e2920000-0000-4000-8000-000000000003');
select pg_temp.demande('e2920000-0000-4000-8000-000000000003');
select pg_temp.geste('chef_reglages', 'reglages_devis', '{"acompte": 50}', 'e2920000-0000-4000-8000-000000000003');
select pg_temp.geste('chef_facture', 'facture', '{"titre": "x"}', 'e2920000-0000-4000-8000-000000000003');
select throws_ok($$ select pg_temp.fait('chef_reglages') $$, '42501', null, 'un chef d''équipe ne change pas les réglages');
select throws_ok($$ select pg_temp.fait('chef_facture') $$, '42501', null, 'ni ne facture');
select throws_ok($$ select app.assistant_run_office('reglages_devis', '{"acompte": 50}') $$, '42501', null, 'pas d''appel direct');
select throws_ok($$ select app.assistant_quote(gen_random_uuid()) $$, '42501', null, 'ni de lecture directe');

-- ---------- 8. Demande longue ----------
select pg_temp.connecter('e2920000-0000-4000-8000-000000000002');
select ok(public.assistant_ask(repeat('a', 5000)) ? 'reponse_id', 'une dictée de 5 000 caractères passe');
select throws_ok($$ select public.assistant_ask(repeat('a', 5001)) $$, '22023', null, 'pas plus');
select ok(not (public.my_assistant_thread() #> '{messages,0,actions}' @> '[{"args": {"lignes": []}}]'), 'fil allégé');

-- ---------- Envoi d'un avenant, case cochée (F-504) ----------
reset role;
select pg_temp.connecter('e2920000-0000-4000-8000-000000000001');
set local role authenticated;
select pg_temp.demande();
select set_config('test.a', public.artisan_save_amendment(null, current_setting('test.c')::uuid,
  jsonb_build_array(pg_temp.ligne('Miroir', 9000) || '{"direction": "plus"}'), 0)::text, true);
select pg_temp.geste('avenant7', 'envoyer_avenant', pg_temp.avenant('[]', '{"accord": true}'));
select lives_ok($$ select pg_temp.fait('avenant7', 'verifie') $$, 'avenant envoyé, case cochée');
select results_eq($$ select status::text, verified_at from public.quote_amendments where id = current_setting('test.a')::uuid $$,
  $$ values ('envoye'::text, now()) $$, 'avenant : date de la case gardée');

select * from finish();
rollback;
