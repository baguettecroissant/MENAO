-- Équipe et pilotage des conseillers (F-199, lot 88, ADR 0399) : contacts chauds (inscription pas
-- finie, venu de la pub, demande de rappel), réservés 48 h au secteur, pris puis rendus, prime
-- « venu de nos publicités » à la validation, annonces, défi collectif, pilotage réservé aux
-- admins. Données fictives (c188…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c1880000-0000-4000-8000-000000000001', 'c188.admin@example.test', false, now(), '{"role":"admin"}', '{}'),
  ('c1880000-0000-4000-8000-000000000002', 'c188.sarah@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c1880000-0000-4000-8000-000000000003', 'c188.ines@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c1880000-0000-4000-8000-000000000004', 'c188.marc@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c1880000-0000-4000-8000-000000000005', 'c188.paul@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c1880000-0000-4000-8000-000000000006', 'c188.nadia@example.test', false, now(), '{}', '{}');
insert into public.profiles (user_id, first_name, phone) values
  ('c1880000-0000-4000-8000-000000000004', 'Marc', '+33611111188'),
  ('c1880000-0000-4000-8000-000000000005', 'Paul', '+33622222188')
on conflict (user_id) do update set first_name = excluded.first_name, phone = excluded.phone;

-- Sarah couvre Nice Port (06300), Inès Antibes (06600).
insert into public.commercials (id, user_id, code, nom, status, zone_codes_postaux) values
  ('c1881000-0000-4000-8000-000000000001', 'c1880000-0000-4000-8000-000000000002', 'sarah-188', 'Sarah Exemple', 'actif', '{06300}'),
  ('c1881000-0000-4000-8000-000000000002', 'c1880000-0000-4000-8000-000000000003', 'ines-188', 'Inès Exemple', 'actif', '{06600}');

-- Marc : inscription commencée il y a 2 jours à Nice Port. Paul : venu de la pub Meta.
insert into public.artisans (id, user_id, siret, raison_sociale, status, adresse_code_postal, adresse_commune, created_at) values
  ('c1882000-0000-4000-8000-000000000001', 'c1880000-0000-4000-8000-000000000004', '00000188100002', 'PORT C188', 'brouillon', '06300', 'Nice', now() - interval '2 days'),
  ('c1882000-0000-4000-8000-000000000002', 'c1880000-0000-4000-8000-000000000005', '00000188200000', 'RIQUIER C188', 'brouillon', '06300', 'Nice', now());
insert into public.acquisition_codes (id, code, libelle, canal) values
  ('c1883000-0000-4000-8000-000000000001', 'meta-c188', 'Pub Meta C188', 'meta');
insert into public.acquisition_code_attributions (artisan_id, code_id) values
  ('c1882000-0000-4000-8000-000000000002', 'c1883000-0000-4000-8000-000000000001');
insert into public.tickets (id, type, user_id, contact_email, contact_phone, subject, message) values
  ('c1884000-0000-4000-8000-000000000001', 'rappel_pro', 'c1880000-0000-4000-8000-000000000006', 'nadia@example.test',
   '+33633333188', 'Demande de rappel', E'Prénom : Nadia\nMétier : Façadière\nCommune : Antibes');

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

select ok((select relrowsecurity from pg_class where oid = 'public.commercial_hot_contacts'::regclass), 'RLS : contacts chauds');
select ok((select relrowsecurity from pg_class where oid = 'public.commercial_announcements'::regclass), 'RLS : annonces');
select ok((select relrowsecurity from pg_class where oid = 'public.commercial_announcement_reads'::regclass), 'RLS : lectures');
select ok((select relrowsecurity from pg_class where oid = 'public.commercial_challenges'::regclass), 'RLS : défis');

-- ---------- Arrivée des contacts ----------
select ok(app.refresh_hot_contacts() >= 2, 'les artisans arrivent (pub et inscription pas finie)');
select is((select count(*)::int from public.commercial_hot_contacts where ticket_id = 'c1884000-0000-4000-8000-000000000001'), 1, 'la demande de rappel aussi');
select is((select source from public.commercial_hot_contacts where artisan_id = 'c1882000-0000-4000-8000-000000000002'),
  'pub', 'Paul : venu de la pub');
select ok((select 'c1881000-0000-4000-8000-000000000001'::uuid = any (sector_commercials) from public.commercial_hot_contacts
  where artisan_id = 'c1882000-0000-4000-8000-000000000001'), 'Marc : secteur de Sarah');
select ok((select count(*)::int from public.notifications where user_id = 'c1880000-0000-4000-8000-000000000002'
  and type = 'conseiller_contact') >= 2, 'Sarah prévenue de ses contacts');
select is(app.refresh_hot_contacts(), 0, 'pas deux fois');

-- ---------- Inès : réservé au secteur de Sarah ----------
select pg_temp.connecter('c1880000-0000-4000-8000-000000000003', 'commercial');
set local role authenticated;
select is((select state from public.commercial_hot_contacts()
  where company = 'PORT C188'), 'reserve_secteur', 'Inès : réservé au secteur');
select is((select phone from public.commercial_hot_contacts() where company = 'PORT C188'), null,
  'pas de numéro avant de le prendre');
select throws_like($$ select public.commercial_claim_hot_contact((select id from public.commercial_hot_contacts() where company = 'PORT C188')) $$,
  'Réservé au conseiller du secteur%', 'Inès ne peut pas le prendre avant 48 h');
select is((select count(*)::int from public.commercial_hot_contacts), 0, 'table illisible directement');
reset role;

-- ---------- Sarah prend Paul (pub) et Marc ----------
select pg_temp.connecter('c1880000-0000-4000-8000-000000000002', 'commercial');
set local role authenticated;
select lives_ok($$ select public.commercial_claim_hot_contact((select id from public.commercial_hot_contacts() where company = 'RIQUIER C188')) $$,
  'Sarah prend Paul');
select is((select phone from public.commercial_hot_contacts() where company = 'RIQUIER C188'), '+33622222188',
  'son numéro, maintenant');
select ok((select cardinality(steps) > 0 from public.commercial_hot_contacts() where company = 'RIQUIER C188'),
  'les étapes qui manquent');
select lives_ok($$ select public.commercial_claim_hot_contact((select id from public.commercial_hot_contacts() where company = 'PORT C188')) $$,
  'Sarah prend Marc');
select lives_ok($$ select public.commercial_release_hot_contact((select id from public.commercial_hot_contacts() where company = 'PORT C188')) $$,
  'Sarah rend Marc');
reset role;
select is((select via from public.commercial_attributions where artisan_id = 'c1882000-0000-4000-8000-000000000002'),
  'pub', 'Paul rattaché à Sarah, venu de la pub');
select is((select count(*)::int from public.commercial_attributions where artisan_id = 'c1882000-0000-4000-8000-000000000001'),
  0, 'Marc rendu : plus rattaché');
select is((select cardinality(sector_commercials) from public.commercial_hot_contacts
  where artisan_id = 'c1882000-0000-4000-8000-000000000001'), 0, 'Marc rendu : ouvert à tous');

-- ---------- Prime « venu de nos publicités » ----------
update public.commercial_bonus_settings set prime_validation_centimes = 11000, prime_validation_pub_centimes = 5000,
  prime_abonnement_centimes = 3000, delai_validation_jours = 0;
update public.artisans set status = 'valide' where id = 'c1882000-0000-4000-8000-000000000002';
select is((select app.commercial_bonus_expected_cents(b) from public.commercial_bonuses b
  where b.artisan_id = 'c1882000-0000-4000-8000-000000000002'), 5000, 'prime attendue : 50 €');
select lives_ok($$ select app.validate_commercial_bonuses() $$, 'vérification des primes');
select is((select amount_cents from public.commercial_bonuses where artisan_id = 'c1882000-0000-4000-8000-000000000002'),
  5000, 'prime de 50 € pour un artisan venu de la pub');
select lives_ok($$ select app.refresh_hot_contacts() $$, 'contact suivant');
select ok((select done_at is not null from public.commercial_hot_contacts
  where artisan_id = 'c1882000-0000-4000-8000-000000000002'), 'Paul validé : contact terminé');

-- ---------- Annonces et défi ----------
select pg_temp.connecter('c1880000-0000-4000-8000-000000000001', 'admin');
set local role authenticated;
select throws_ok($$ select public.admin_publish_announcement('Prix', 'Nouveaux prix', '//ailleurs.example', 'Voir', false) $$,
  '22023', null, 'lien invalide refusé');
select lives_ok($$ select public.admin_publish_announcement('Nouveaux prix', 'Base 150 €, Premium 350 €, Ultimate 950 €.',
  '/commercial/guide', 'Voir le guide', true) $$, 'annonce publiée');
select lives_ok($$ select public.admin_create_challenge('50 validés ensemble', 50,
  ((now() at time zone 'Europe/Paris')::date - 1), ((now() at time zone 'Europe/Paris')::date + 10), 'Un dîner d''équipe') $$,
  'défi lancé');
select is((select count(*)::int from jsonb_array_elements(public.admin_commercial_funnel(
  (now() at time zone 'Europe/Paris')::date - 30, (now() at time zone 'Europe/Paris')::date + 1) -> 'rows') e
  where e ->> 'nom' in ('Sarah Exemple', 'Inès Exemple')), 2, 'entonnoir : les deux conseillers');
select is((select (e ->> 'valides')::int from jsonb_array_elements(public.admin_commercial_funnel(
  (now() at time zone 'Europe/Paris')::date - 30, (now() at time zone 'Europe/Paris')::date + 1) -> 'rows') e
  where e ->> 'nom' = 'Sarah Exemple'), 1, 'entonnoir : un validé pour Sarah');
select lives_ok($$ select public.admin_add_commercial_zone('c1881000-0000-4000-8000-000000000002', '06160') $$,
  'commune confiée à Inès');
reset role;
select ok((select '06160' = any (zone_codes_postaux) from public.commercials where id = 'c1881000-0000-4000-8000-000000000002'),
  'zone d''Inès élargie');
select is((select count(*)::int from public.notifications where type = 'conseiller_annonce'
  and user_id in ('c1880000-0000-4000-8000-000000000002', 'c1880000-0000-4000-8000-000000000003')), 2,
  'annonce importante : les deux conseillers prévenus');

select pg_temp.connecter('c1880000-0000-4000-8000-000000000002', 'commercial');
set local role authenticated;
select is((select count(*)::int from public.commercial_announcements() where not read), 1, 'une annonce non lue');
select lives_ok($$ select public.commercial_read_announcement((select id from public.commercial_announcements() limit 1)) $$, 'lue');
select is((select count(*)::int from public.commercial_announcements() where not read), 0, 'plus rien à lire');
select ok((public.commercial_current_challenge() ->> 'done')::int >= 1, 'défi : le validé compte pour l''équipe');
select is((select (e ->> 'valides')::int from jsonb_array_elements(public.commercial_current_challenge() -> 'members') e
  where (e ->> 'me')::boolean), 1, 'défi : sa part');
select is((select array_agg(e ->> 'nom') from jsonb_array_elements(public.commercial_current_challenge() -> 'members') e),
  (select array_agg(n order by n) from (select e ->> 'nom' as n
    from jsonb_array_elements(public.commercial_current_challenge() -> 'members') e) x), 'par ordre alphabétique');
select throws_ok($$ select public.admin_commercial_funnel(current_date - 30, current_date) $$, '42501', null,
  'pilotage réservé aux admins');
select throws_ok($$ select * from public.admin_prospect_coverage('06') $$, '42501', null, 'carte réservée aux admins');
select throws_ok($$ select public.admin_publish_announcement('Test', 'Texte de test') $$, '42501', null,
  'annonces réservées aux admins');
reset role;

select * from finish();
rollback;
