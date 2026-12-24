-- Suppression des comptes de démonstration des magasins d'applications (demo-stores.sql). Ne touche
-- qu'à leurs deux identifiants fixes. Mode normal : les suppressions en cascade doivent jouer.
begin;
delete from public.projects where user_id = '5e000000-0000-4000-8000-000000000001';
delete from public.expenses where artisan_id = '5e100000-0000-4000-8000-000000000001';
delete from auth.users
where id in ('5e000000-0000-4000-8000-000000000001', '5e000000-0000-4000-8000-000000000002')
  and raw_app_meta_data ->> 'demo' = 'true';
commit;
