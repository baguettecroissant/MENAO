-- Conseiller d'essai (F-462, ADR 0625) : il voit ses propres chiffres, ne compte pas dans ceux de
-- l'équipe et ne réserve aucune entreprise aux vrais conseillers. Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c2940000-0000-4000-8000-000000000001', 'com294.essai@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c2940000-0000-4000-8000-000000000002', 'com294.vrai@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c2940000-0000-4000-8000-000000000003', 'com294.collegue@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c2940000-0000-4000-8000-000000000004', 'com294.artisan@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.commercials (id, user_id, code, nom, status, compte_essai, zone_codes_postaux) values
  ('c2941000-0000-4000-8000-000000000001', 'c2940000-0000-4000-8000-000000000001', 'essai-294', 'Essai Exemple', 'actif', true, array['20137']),
  ('c2941000-0000-4000-8000-000000000002', 'c2940000-0000-4000-8000-000000000002', 'vrai-294', 'Vrai Exemple', 'actif', false, array['20137']),
  ('c2941000-0000-4000-8000-000000000003', 'c2940000-0000-4000-8000-000000000003', 'collegue-294', 'Collègue Exemple', 'actif', false, '{}');
insert into public.prospects (id, siret, denomination, ape_code, code_postal, commune, code_insee, departement, location) values
  ('c2943000-0000-4000-8000-000000000001', '00000294100011', 'PLOMBERIE C294 UN', '43.22A', '20137', 'PORTO-VECCHIO', '2A247', '2A',
   extensions.st_setsrid(extensions.st_makepoint(9.2795, 41.5912), 4326)::extensions.geography);

create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal2', 'app_metadata', jsonb_build_object('role', 'commercial')
  )::text, true);
$$;

-- ---------- Rythme : ses artisans d'essai, pour lui seul ----------
insert into public.artisans (id, user_id, status, siret, raison_sociale, compte_essai) values
  ('c2942000-0000-4000-8000-000000000001', 'c2940000-0000-4000-8000-000000000004', 'valide', '00000294200019', 'ARTISAN C294', true);
insert into public.artisan_reviews (artisan_id, decision, created_at) values
  ('c2942000-0000-4000-8000-000000000001', 'valide', now());
insert into public.commercial_attributions (artisan_id, commercial_id) values
  ('c2942000-0000-4000-8000-000000000001', 'c2941000-0000-4000-8000-000000000001');
select is((select sum(valides)::int from app.pace_validations()
  where commercial_id = 'c2941000-0000-4000-8000-000000000001'), 1, 'son rythme compte son artisan d''essai');
select is((select count(*)::int from app.launch_artisans()
  where artisan_id = 'c2942000-0000-4000-8000-000000000001'), 0, 'les chiffres de l''équipe l''ignorent');
update public.commercial_attributions set commercial_id = 'c2941000-0000-4000-8000-000000000002'
  where artisan_id = 'c2942000-0000-4000-8000-000000000001';
select is((select count(*)::int from app.pace_validations()
  where commercial_id = 'c2941000-0000-4000-8000-000000000002'), 0,
  'un artisan d''essai ne compte pas pour un vrai conseiller');

-- ---------- Secteur : contacts chauds pour les vrais conseillers ----------
select is(app.sector_commercials('20137'), array['c2941000-0000-4000-8000-000000000002']::uuid[],
  'contacts chauds du secteur : le vrai conseiller seulement');

-- ---------- Le conseiller d'essai suit une entreprise ----------
select pg_temp.connecter('c2940000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.commercial_follow_prospect('c2943000-0000-4000-8000-000000000001') $$, 'essai : suit');
select ok((select mine from public.commercial_prospect('c2943000-0000-4000-8000-000000000001')), 'essai : elle est à lui');
reset role;

-- ---------- Pour un vrai conseiller, elle est libre ----------
select pg_temp.connecter('c2940000-0000-4000-8000-000000000002');
set local role authenticated;
select ok(not (select followed_by_other from public.commercial_prospect('c2943000-0000-4000-8000-000000000001')),
  'vrai conseiller : fiche libre');
select is((select count(*)::int from public.commercial_prospects('C294', 'libres')), 1, 'vrai conseiller : dans les libres');
select is((public.commercial_prospect_map('libres', 'C294') -> 'counts' ->> 'free')::int, 1, 'vrai conseiller : libre sur la carte');
select lives_ok($$ select public.commercial_follow_prospect('c2943000-0000-4000-8000-000000000001') $$,
  'vrai conseiller : la prend');
select ok((select mine from public.commercial_prospect('c2943000-0000-4000-8000-000000000001')), 'vrai conseiller : elle est à lui');
reset role;

-- ---------- Le conseiller d'essai ne reprend rien, un collègue non plus ----------
select pg_temp.connecter('c2940000-0000-4000-8000-000000000001');
set local role authenticated;
select throws_ok($$ select public.commercial_follow_prospect('c2943000-0000-4000-8000-000000000001') $$, '22023',
  'Déjà suivi par un collègue.', 'essai : ne reprend pas l''entreprise d''un vrai conseiller');
reset role;
select pg_temp.connecter('c2940000-0000-4000-8000-000000000003');
set local role authenticated;
select throws_ok($$ select public.commercial_follow_prospect('c2943000-0000-4000-8000-000000000001') $$, '22023',
  'Déjà suivi par un collègue.', 'entre vrais conseillers, le suivi reste exclusif');
select throws_ok($$ select app.release_trial_follow('c2943000-0000-4000-8000-000000000001', 'c2941000-0000-4000-8000-000000000003') $$,
  '42501', null, 'l''aide interne n''est pas appelable');
reset role;

select * from finish();
rollback;
