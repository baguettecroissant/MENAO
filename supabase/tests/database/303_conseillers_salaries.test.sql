-- Conseillers salariés (F-484, ADR 0645) : aucune prime, aucun relevé et aucun barème, mais l'alerte
-- quand un artisan est validé ou s'abonne ; un indépendant ne change pas ; statut réglé par l'équipe
-- seulement, refusé tant qu'une prime est en cours. Données fictives (identifiants c302…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('c3020000-0000-4000-8000-000000000001', 'c302.admin@example.test', false, now(), '{"role":"admin"}', '{}'),
  ('c3020000-0000-4000-8000-000000000002', 'c302.salarie@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c3020000-0000-4000-8000-000000000003', 'c302.independant@example.test', false, now(), '{"role":"commercial"}', '{}'),
  ('c3020000-0000-4000-8000-000000000004', 'c302.artisan1@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('c3020000-0000-4000-8000-000000000005', 'c302.artisan2@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.commercials (id, user_id, code, nom, status) values
  ('c3021000-0000-4000-8000-000000000001', 'c3020000-0000-4000-8000-000000000002', 'salarie-302', 'Salarié Exemple', 'actif'),
  ('c3021000-0000-4000-8000-000000000002', 'c3020000-0000-4000-8000-000000000003', 'independant-302', 'Indépendant Exemple', 'actif');
insert into public.artisans (id, user_id, siret, raison_sociale, status) values
  ('c3022000-0000-4000-8000-000000000001', 'c3020000-0000-4000-8000-000000000004', '00000302100011', 'ATELIER C302 UN', 'en_verification'),
  ('c3022000-0000-4000-8000-000000000002', 'c3020000-0000-4000-8000-000000000005', '00000302200019', 'ATELIER C302 DEUX', 'en_verification')
on conflict (user_id) do update set id = excluded.id, siret = excluded.siret,
  raison_sociale = excluded.raison_sociale, status = excluded.status;
insert into public.commercial_attributions (artisan_id, commercial_id, via) values
  ('c3022000-0000-4000-8000-000000000001', 'c3021000-0000-4000-8000-000000000001', 'code'),
  ('c3022000-0000-4000-8000-000000000002', 'c3021000-0000-4000-8000-000000000002', 'code');
update public.commercial_bonus_settings set prime_validation_centimes = 11000, prime_abonnement_centimes = 3000;

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

select is((select emploi from public.commercials where code = 'salarie-302'), 'independant', 'indépendant par défaut');
select throws_ok($$ update public.commercials set emploi = 'autre' where code = 'salarie-302' $$, '23514', null, 'statut inconnu refusé en base');

-- ---------- Le statut se règle dans l'administration seulement ----------
select pg_temp.connecter('c3020000-0000-4000-8000-000000000002', 'commercial');
set local role authenticated;
select throws_ok($$ select public.admin_set_commercial_emploi('c3021000-0000-4000-8000-000000000001', 'salarie') $$,
  '42501', null, 'un conseiller ne change pas son statut');
select throws_ok($$ update public.commercials set emploi = 'salarie' where code = 'salarie-302' $$,
  '42501', null, 'aucune écriture directe');
reset role;
select pg_temp.connecter('c3020000-0000-4000-8000-000000000001', 'admin');
set local role authenticated;
select throws_ok($$ select public.admin_set_commercial_emploi('c3021000-0000-4000-8000-000000000001', 'autre') $$,
  '22023', 'Statut inconnu.', 'statut inconnu refusé');
select lives_ok($$ select public.admin_set_commercial_emploi('c3021000-0000-4000-8000-000000000001', 'salarie') $$, 'passé en salarié');
reset role;
select is((select count(*)::int from public.audit_logs where action = 'commercial.emploi'
  and target_id = 'c3021000-0000-4000-8000-000000000001'), 1, 'changement journalisé');

-- ---------- Un artisan de chacun est validé ----------
update public.artisans set status = 'valide' where id in ('c3022000-0000-4000-8000-000000000001', 'c3022000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.commercial_bonuses where commercial_id = 'c3021000-0000-4000-8000-000000000001'), 0,
  'salarié : aucune prime');
select is((select count(*)::int from public.commercial_bonuses where commercial_id = 'c3021000-0000-4000-8000-000000000002'), 1,
  'indépendant : sa prime, comme avant');
select is((select data - 'artisan_id' from public.notifications where user_id = 'c3020000-0000-4000-8000-000000000002'
    and type = 'conseiller_prime'),
  '{"kind": "validation", "entreprise": "ATELIER C302 UN", "salarie": true}'::jsonb, 'salarié : prévenu, sans montant');
select is((select (data ->> 'montant_centimes')::int from public.notifications where user_id = 'c3020000-0000-4000-8000-000000000003'
    and type = 'conseiller_prime'), 11000, 'indépendant : prévenu avec sa prime');

-- Suspendu puis validé de nouveau : pas de deuxième annonce.
update public.artisans set status = 'suspendu' where id = 'c3022000-0000-4000-8000-000000000001';
update public.artisans set status = 'valide' where id = 'c3022000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.notifications where user_id = 'c3020000-0000-4000-8000-000000000002'
  and type = 'conseiller_prime'), 1, 'prévenu une seule fois');

-- ---------- Ce que lit chacun ----------
insert into public.commercial_tours (id, commercial_id, duree, distance_m) values
  ('c3023000-0000-4000-8000-000000000001', 'c3021000-0000-4000-8000-000000000001', 'court', 1000),
  ('c3023000-0000-4000-8000-000000000002', 'c3021000-0000-4000-8000-000000000002', 'court', 1000);
select pg_temp.connecter('c3020000-0000-4000-8000-000000000002', 'commercial');
set local role authenticated;
select is(public.commercial_onboarding_state() ->> 'emploi', 'salarie', 'son statut dans « Bien démarrer »');
select is(public.commercial_results() -> 'prime_validation_centimes', 'null'::jsonb, 'salarié : pas de barème');
select is(public.commercial_results() -> 'prime_abonnement_entreprise_centimes', 'null'::jsonb, 'salarié : pas de barème par formule');
select is((public.commercial_results() ->> 'validated')::int, 1, 'salarié : ses artisans validés restent comptés');
select is(public.commercial_gains(), '{"mois_centimes": 0, "validations_mois": 0, "abonnements_mois": 0, "payes_annee_centimes": 0, "mois": [], "a_venir": []}'::jsonb,
  'salarié : aucun gain ni prime à venir');
select is(public.commercial_tour('c3023000-0000-4000-8000-000000000001') -> 'prime_validation_centimes', 'null'::jsonb,
  'salarié : aucune prime en jeu dans une tournée');
reset role;
select pg_temp.connecter('c3020000-0000-4000-8000-000000000003', 'commercial');
set local role authenticated;
select is(public.commercial_onboarding_state() ->> 'emploi', 'independant', 'indépendant : statut inchangé');
select is((public.commercial_results() ->> 'prime_validation_centimes')::int, 11000, 'indépendant : son barème');
select is((public.commercial_gains() ->> 'mois_centimes')::int, 11000, 'indépendant : ses gains');
select is((public.commercial_tour('c3023000-0000-4000-8000-000000000002') ->> 'prime_validation_centimes')::int, 11000,
  'indépendant : prime en jeu dans une tournée');
reset role;

-- ---------- Une prime en cours bloque le passage en salarié ----------
select pg_temp.connecter('c3020000-0000-4000-8000-000000000001', 'admin');
set local role authenticated;
select throws_ok($$ select public.admin_set_commercial_emploi('c3021000-0000-4000-8000-000000000002', 'salarie') $$, '22023',
  'Des primes sont en cours : payez-les ou annulez-les avant de passer ce conseiller en salarié.', 'prime en cours : refusé');
select lives_ok($$ select public.admin_set_commercial_emploi('c3021000-0000-4000-8000-000000000001', 'independant') $$, 'retour en indépendant possible');
reset role;

-- ---------- Attestation Urssaf : rappel aux seuls indépendants ----------
update public.commercials set emploi = 'salarie' where id = 'c3021000-0000-4000-8000-000000000001';
insert into public.commercial_onboarding (commercial_id, urssaf_deposee_le) values
  ('c3021000-0000-4000-8000-000000000001', (now() - interval '6 months')::date),
  ('c3021000-0000-4000-8000-000000000002', (now() - interval '6 months')::date);
select app.send_urssaf_reminders();
select is((select count(*)::int from public.notifications where type = 'conseiller_urssaf' and user_id = 'c3020000-0000-4000-8000-000000000002'), 0, 'salarié : pas de rappel');
select is((select count(*)::int from public.notifications where type = 'conseiller_urssaf' and user_id = 'c3020000-0000-4000-8000-000000000003'), 1, 'indépendant : rappelé');

-- ---------- Page de la carte de visite ----------
select is(public.commercial_card('salarie-302') ->> 'emploi', 'salarie', 'carte : salarié');
select is(public.commercial_card('independant-302') ->> 'emploi', 'independant', 'carte : indépendant');

select * from finish();
rollback;
