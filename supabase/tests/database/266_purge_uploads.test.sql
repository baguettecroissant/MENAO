-- Purge des fichiers bruts abandonnés dans « uploads » (F-43, ADR 0528) : liste des fichiers de plus
-- de 24 heures, réservée à la clé serveur, et appel quotidien de purge-uploads. Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Fichiers écrits directement, hors RLS : deux abandonnés, un récent, un ancien déjà rangé ailleurs.
insert into storage.objects (bucket_id, name, created_at) values
  ('uploads', 'e2660000-0000-4000-8000-000000000001/hier', now() - interval '24 hours 1 minute'),
  ('uploads', 'e2660000-0000-4000-8000-000000000002/avant-hier', now() - interval '3 days'),
  ('uploads', 'e2660000-0000-4000-8000-000000000001/en-cours', now() - interval '23 hours 59 minutes'),
  ('artisan-documents', 'e2660000-0000-4000-8000-000000000003/kbis.pdf', now() - interval '3 days');

-- ---------- La liste : clé serveur seulement ----------
set local role service_role;
select results_eq(
  $$ select name from public.stale_uploads() $$,
  $$ values ('e2660000-0000-4000-8000-000000000002/avant-hier'::text),
            ('e2660000-0000-4000-8000-000000000001/hier'::text) $$,
  'plus de 24 heures dans « uploads » seulement, les plus anciens d''abord');
select is((select count(*)::int from public.stale_uploads(1)), 1, 'taille du lot respectée');
select is((select count(*)::int from public.stale_uploads(0)), 1, 'lot d''un fichier au moins');
reset role;

set local role authenticated;
select throws_ok($$ select * from public.stale_uploads() $$, '42501', null, 'compte connecté : refusé');
select throws_ok($$ select app.dispatch_uploads_purge() $$, '42501', null, 'et ne lance pas la purge');
reset role;
set local role anon;
select throws_ok($$ select * from public.stale_uploads() $$, '42501', null, 'visiteur : refusé');
reset role;

-- ---------- L'appel quotidien ----------
select is(app.dispatch_uploads_purge(), false, 'sans adresse configurée : aucun appel');
select vault.create_secret('https://exemple.test/functions/v1/notify', 'menao_notify_url');
select vault.create_secret('secret-fictif', 'menao_notify_secret');
select is(app.dispatch_uploads_purge(), true, 'fichiers à retirer : purge demandée');
-- La demande n'est jamais envoyée : la transaction du test est annulée.
select results_eq(
  $$ select url, headers ->> 'x-menao-secret', convert_from(body, 'UTF8')::jsonb
     from net.http_request_queue where url like 'https://exemple.test/%' $$,
  $$ values ('https://exemple.test/functions/v1/purge-uploads'::text, 'secret-fictif'::text, '{}'::jsonb) $$,
  'purge-uploads appelée avec le secret partagé, sans nom de fichier');
update storage.objects set created_at = now() where bucket_id = 'uploads';
select is_empty($$ select * from public.stale_uploads() $$, 'fichiers récents seulement : liste vide');
select is(app.dispatch_uploads_purge(), false, 'rien à retirer : aucun appel');
select is((select schedule from cron.job where jobname = 'menao-purge-uploads'), '5 4 * * *',
  'purge planifiée chaque nuit');

select * from finish();
rollback;
