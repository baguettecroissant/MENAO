-- F-263 : tables suivies en direct par l'application (notifications, factures, avis), toutes
-- protégées par la RLS (chacun ne reçoit que ce qu'il peut lire).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

select ok(
  (select count(*) = 3 from pg_publication_tables where pubname = 'supabase_realtime'
     and schemaname = 'public' and tablename in ('notifications', 'invoices', 'reviews'))
  or not exists (select 1 from pg_publication where pubname = 'supabase_realtime'),
  'notifications, factures et avis publiés en direct');
select ok(
  (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname in ('notifications', 'invoices', 'reviews')),
  'RLS active sur les tables publiées');

select * from finish();
rollback;
