-- F-305 : refus d'un avenant par le client et annulation par le patron inscrits au journal du
-- chantier (chantier_events, via transition_chantier), sans changer l'état, y compris après la
-- réception ; lecture du journal par chaque rôle. Données fictives (e243…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2431000-0000-4000-8000-000000000001', 'avenant243.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie","last_name":"Exemple"}'),
  ('e2432000-0000-4000-8000-000000000001', 'avenant243.patron@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2432000-0000-4000-8000-000000000002', 'avenant243.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2434000-0000-4000-8000-000000000001', 'e2432000-0000-4000-8000-000000000001', 'valide', '00000002700003',
   'RENOVATION 243', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2434000-0000-4000-8000-000000000002', 'e2432000-0000-4000-8000-000000000002', 'valide', '00000001900000',
   'AUTRE 243', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2434000-0000-4000-8000-000000000001', 'decennale', 'e2434000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-243', 'Assurances Exemple', 'France métropolitaine', 'valide');
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2434000-0000-4000-8000-000000000001', 'premium', 'cus_e243', 'sub_e243', 'active');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2435000-0000-4000-8000-000000000001', 'e2431000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Refaire le sol du séjour.', 'Sol du séjour', 'carreleur', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2436000-0000-4000-8000-000000000001', 'e2435000-0000-4000-8000-000000000001',
   'e2434000-0000-4000-8000-000000000001', 'e2431000-0000-4000-8000-000000000001', '+33612345678');

-- Devis de 1 000 € HT (TVA 10 %) envoyé puis signé.
select pg_temp.connecter('e2432000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.chantier',
  public.artisan_fix_appointment('e2436000-0000-4000-8000-000000000001', current_date + 2, '10:00')::text, true);
set local role authenticated;
select set_config('test.devis', public.artisan_save_quote_draft(current_setting('test.chantier')::uuid, $j$[
  {"type":"main_oeuvre","designation":"Pose du carrelage","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":100000,"vatRateBp":1000}
]$j$::jsonb)::text, true);
select lives_ok(format('select public.artisan_send_quote(%L, 30, %L, 5)', current_setting('test.devis'), current_date + 10),
  'devis envoyé');
reset role;
select public.transition_chantier(current_setting('test.chantier')::uuid, 'devis_signe');
update public.quotes set status = 'signe', signed_at = now(), signed_pdf_path = artisan_id || '/signe.pdf'
where id = current_setting('test.devis')::uuid;

-- Trois avenants envoyés (+50 €, +60 €, +70 € HT).
select pg_temp.connecter('e2432000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select set_config('test.av' || n, public.artisan_save_amendment(null, current_setting('test.chantier')::uuid,
  format('[{"direction":"plus","type":"autre","designation":"Ajout %s","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":%s,"vatRateBp":1000}]',
    n, 4000 + n * 1000)::jsonb, 0)::text, true)
from generate_series(1, 3) n;
select is((public.artisan_send_amendment(current_setting('test.av' || n)::uuid) ->> 'number')::int, n,
  format('avenant n° %s envoyé', n))
from generate_series(1, 3) n;

-- ---------- Annulation par le patron : journalisée ----------
select lives_ok(format('select public.artisan_cancel_amendment(%L)', current_setting('test.av1')), 'avenant n° 1 annulé');
reset role;
select results_eq(
  $$ select from_status::text, to_status::text, actor_id::text, details ->> 'amendment_id', details ->> 'numero',
       (details ->> 'montant_ttc')::bigint, details ->> 'quote_id'
     from public.chantier_events
     where chantier_id = current_setting('test.chantier')::uuid and event::text = 'avenant_annule' $$,
  $$ values ('devis_signe'::text, 'devis_signe'::text, 'e2432000-0000-4000-8000-000000000001'::text,
       current_setting('test.av1'), 'Avenant n° 1'::text, 5500::bigint, current_setting('test.devis')) $$,
  'journal : avenant annulé par le patron, sans changer l''état');

-- ---------- Refus par le particulier : journalisé ----------
select pg_temp.connecter('e2431000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select lives_ok(format('select public.particulier_refuse_amendment(%L)', current_setting('test.av2')), 'avenant n° 2 refusé');
reset role;
select results_eq(
  $$ select from_status::text, to_status::text, actor_id::text, details ->> 'numero', (details ->> 'montant_ttc')::bigint,
       details ->> 'par'
     from public.chantier_events
     where chantier_id = current_setting('test.chantier')::uuid and event::text = 'avenant_refuse' $$,
  $$ values ('devis_signe'::text, 'devis_signe'::text, 'e2431000-0000-4000-8000-000000000001'::text,
       'Avenant n° 2'::text, 6600::bigint, 'espace'::text) $$,
  'journal : avenant refusé par le client depuis son espace');
select is((select count(*)::int from public.notifications
  where user_id = 'e2432000-0000-4000-8000-000000000001' and type::text = 'avenant_refuse'), 1,
  'l''artisan est toujours prévenu du refus');

-- ---------- Après la réception : le refus reste journalisé ----------
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'receptionne' where id = current_setting('test.chantier')::uuid;
select set_config('menao.transition_chantier', '', true);
select pg_temp.connecter('e2431000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select lives_ok(format('select public.particulier_refuse_amendment(%L)', current_setting('test.av3')),
  'avenant n° 3 refusé après la réception');
reset role;
select results_eq(
  $$ select (select status::text from public.chantiers where id = current_setting('test.chantier')::uuid),
       (select array_agg(from_status::text || '>' || to_status::text order by created_at, details ->> 'numero')
        from public.chantier_events
        where chantier_id = current_setting('test.chantier')::uuid and event::text = 'avenant_refuse') $$,
  $$ values ('receptionne'::text, array['devis_signe>devis_signe', 'receptionne>receptionne']) $$,
  'refus journalisé après la réception, chantier toujours réceptionné');

-- ---------- Plus de réponse possible : rien n'est journalisé deux fois ----------
select pg_temp.connecter('e2432000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok(format('select public.artisan_cancel_amendment(%L)', current_setting('test.av2')), '22023',
  'Seul un avenant envoyé et pas encore signé s''annule', 'avenant refusé : plus d''annulation');
select throws_ok(format('select public.artisan_cancel_amendment(%L)', current_setting('test.av1')), '22023',
  'Seul un avenant envoyé et pas encore signé s''annule', 'avenant annulé : pas deux fois');

-- ---------- Lecture du journal par chaque rôle ----------
select is((select count(*)::int from public.chantier_events
  where event::text in ('avenant_refuse', 'avenant_annule')), 3, 'patron : refus et annulation au journal');
select pg_temp.connecter('e2431000-0000-4000-8000-000000000001', 'particulier');
select is((select count(*)::int from public.chantier_events
  where event::text in ('avenant_refuse', 'avenant_annule')), 3, 'particulier : refus et annulation au journal');
select pg_temp.connecter('e2432000-0000-4000-8000-000000000002', 'artisan');
select is((select count(*)::int from public.chantier_events), 0, 'autre entreprise : rien');
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok('select 1 from public.chantier_events', '42501', null, 'anonyme : aucun accès au journal');
select throws_ok(format('select public.artisan_cancel_amendment(%L)', current_setting('test.av3')), '42501', null,
  'anonyme : aucune annulation');

select * from finish();
rollback;
