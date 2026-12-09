-- Attestation de décennale consultable par le client (F-269, ADR 0465) : le client d'un chantier
-- qui a reçu un devis lit l'attestation décennale vérifiée de son artisan (fonction et fichier de
-- l'espace privé « artisan-documents ») ; ni la RC Pro, ni une attestation refusée, ni un client
-- sans devis, ni un autre particulier. Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('d2160000-0000-4000-8000-000000000001', 'decennale216.artisan@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('d2160000-0000-4000-8000-000000000002', 'decennale216.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('d2160000-0000-4000-8000-000000000003', 'decennale216.sansdevis@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('d2160000-0000-4000-8000-000000000004', 'decennale216.autre@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode) values
  ('d2161000-0000-4000-8000-000000000001', 'd2160000-0000-4000-8000-000000000001', 'valide', 'DECENNALE 216', 'communes');

-- Un chantier avec devis envoyé (client 2), un sans devis (client 3).
insert into public.projects (id, user_id, description, trade_code, ville_code_insee, ville_nom)
select ('d2162000-0000-4000-8000-00000000000' || n)::uuid, ('d2160000-0000-4000-8000-00000000000' || (n + 1))::uuid,
  'Projet ' || n, 'plaquiste', '06088', 'Nice'
from generate_series(1, 2) n;
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, expires_at, status)
select ('d2163000-0000-4000-8000-00000000000' || n)::uuid, ('d2162000-0000-4000-8000-00000000000' || n)::uuid,
  'd2161000-0000-4000-8000-000000000001', ('d2160000-0000-4000-8000-00000000000' || (n + 1))::uuid,
  '+33612345678', now() + interval '1 day', 'acceptee'
from generate_series(1, 2) n;
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title)
select ('d2164000-0000-4000-8000-00000000000' || n)::uuid, ('d2162000-0000-4000-8000-00000000000' || n)::uuid,
  ('d2163000-0000-4000-8000-00000000000' || n)::uuid, 'd2161000-0000-4000-8000-000000000001',
  ('d2160000-0000-4000-8000-00000000000' || (n + 1))::uuid, 'Cloison ' || n
from generate_series(1, 2) n;
insert into public.quotes (id, chantier_id, artisan_id, status, numero, total_ht_cents, total_tva_cents, total_ttc_cents,
  sent_at, valid_until, start_date, duration_days, payment_schedule, document) values
  ('d2165000-0000-4000-8000-000000000001', 'd2164000-0000-4000-8000-000000000001', 'd2161000-0000-4000-8000-000000000001',
   'envoye', 'DEVIS-2026-2161', 45600, 0, 45600, now(), current_date + 30, current_date + 40, 5, '[]', '{}');

insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_emission, date_fin, status) values
  ('d2161000-0000-4000-8000-000000000001', 'decennale', 'd2161000-0000-4000-8000-000000000001/ancienne.pdf',
   'application/pdf', 1000, current_date - 800, current_date - 400, 'remplace'),
  ('d2161000-0000-4000-8000-000000000001', 'decennale', 'd2161000-0000-4000-8000-000000000001/decennale.pdf',
   'application/pdf', 1000, current_date - 30, current_date + 330, 'valide'),
  ('d2161000-0000-4000-8000-000000000001', 'decennale', 'd2161000-0000-4000-8000-000000000001/refusee.pdf',
   'application/pdf', 1000, current_date - 10, current_date + 350, 'refuse'),
  ('d2161000-0000-4000-8000-000000000001', 'rc_pro', 'd2161000-0000-4000-8000-000000000001/rc.pdf',
   'application/pdf', 1000, current_date - 30, current_date + 330, 'valide');
insert into storage.objects (bucket_id, name) values
  ('artisan-documents', 'd2161000-0000-4000-8000-000000000001/ancienne.pdf'),
  ('artisan-documents', 'd2161000-0000-4000-8000-000000000001/decennale.pdf'),
  ('artisan-documents', 'd2161000-0000-4000-8000-000000000001/refusee.pdf'),
  ('artisan-documents', 'd2161000-0000-4000-8000-000000000001/rc.pdf');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

-- ---------- Client du chantier avec devis ----------
select pg_temp.connecter('d2160000-0000-4000-8000-000000000002', 'particulier');
set local role authenticated;
select results_eq(
  $$ select storage_path, mime_type from public.chantier_decennale_attestation('d2164000-0000-4000-8000-000000000001') $$,
  $$ values ('d2161000-0000-4000-8000-000000000001/decennale.pdf'::text, 'application/pdf'::text) $$,
  'le client lit l''attestation en cours de son artisan');
select results_eq(
  $$ select name from storage.objects where bucket_id = 'artisan-documents' order by name $$,
  $$ values ('d2161000-0000-4000-8000-000000000001/ancienne.pdf'::text),
            ('d2161000-0000-4000-8000-000000000001/decennale.pdf') $$,
  'le client n''ouvre que les attestations décennales vérifiées (ni refusée, ni RC Pro)');
select is_empty(
  $$ select 1 from public.chantier_decennale_attestation('d2164000-0000-4000-8000-000000000002') $$,
  'rien pour le chantier d''un autre client');
reset role;

-- ---------- Client sans devis envoyé ----------
select pg_temp.connecter('d2160000-0000-4000-8000-000000000003', 'particulier');
set local role authenticated;
select is_empty(
  $$ select 1 from public.chantier_decennale_attestation('d2164000-0000-4000-8000-000000000002') $$,
  'sans devis envoyé : pas d''attestation');
select is_empty(
  $$ select 1 from storage.objects where bucket_id = 'artisan-documents' $$,
  'sans devis envoyé : aucun fichier de l''artisan');
reset role;

-- ---------- Autre particulier ----------
select pg_temp.connecter('d2160000-0000-4000-8000-000000000004', 'particulier');
set local role authenticated;
select is_empty(
  $$ select 1 from public.chantier_decennale_attestation('d2164000-0000-4000-8000-000000000001') $$,
  'un autre particulier ne lit pas l''attestation');
select is_empty(
  $$ select 1 from storage.objects where bucket_id = 'artisan-documents' $$,
  'ni les fichiers de l''artisan');
select ok(not app.client_can_read_decennale('d2161000-0000-4000-8000-000000000001/decennale.pdf'),
  'contrôle du fichier refusé pour un autre particulier');
reset role;

-- ---------- Visiteur ----------
set local role anon;
select throws_ok(
  $$ select public.chantier_decennale_attestation('d2164000-0000-4000-8000-000000000001') $$,
  '42501', null, 'visiteur : fonction fermée');
reset role;

select * from finish();
rollback;
