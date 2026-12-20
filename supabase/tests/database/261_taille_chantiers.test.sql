-- Taille de chantiers (F-334, ADR 0517) : curseur de l'artisan (paliers, minimum sous le maximum,
-- sans limite), reprise de l'ancien budget minimum, estimation écrite par le serveur seulement,
-- variante choisie selon le métier et la surface, chevauchement dans la recherche et à l'envoi,
-- budget du particulier prioritaire, projet sans estimation proposé à tous, artisan choisi par le
-- particulier non écarté, motifs de refus « trop petit » et « trop gros », aperçu de l'artisan,
-- statistiques réservées aux administrateurs. Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Particulier A (envoi), particulier B (autres projets), deux artisans, un administrateur.
insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2610000-0000-4000-8000-000000000001', 'lot261.client.a@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e2610000-0000-4000-8000-000000000002', 'lot261.client.b@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e2610000-0000-4000-8000-000000000011', 'lot261.a1@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2610000-0000-4000-8000-000000000012', 'lot261.a2@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2610000-0000-4000-8000-000000000099', 'lot261.admin@example.test', false, now(), '{"role":"admin"}', '{}');

create function pg_temp.connecter(uid uuid, app_role text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
create function pg_temp.artisan(n int) returns uuid language sql as $$
  select ('e2611000-0000-4000-8000-00000000000' || n)::uuid
$$;
create function pg_temp.projet(n int) returns uuid language sql as $$
  select ('e2612000-0000-4000-8000-00000000000' || n)::uuid
$$;
-- Artisan n proposé pour le projet p (recherche telle que la voit le particulier ou l'équipe).
create function pg_temp.propose(p int, n int) returns boolean language sql as $$
  select exists (
    select 1 from app.match_artisans_core(pg_temp.projet(p), 20) m where m.artisan_id = pg_temp.artisan(n)
  )
$$;
-- Variantes enregistrées par analyze-need (JobSizeVariants, packages/core/src/job-size.ts).
create function pg_temp.estimation(lo int, hi int, classe text) returns jsonb language sql as $$
  select jsonb_build_object('min_cents', lo, 'max_cents', hi, 'size_class', classe,
    'confidence', 'haute', 'basis', 'bareme', 'prestations', '[]'::jsonb)
$$;
create function pg_temp.robinet() returns jsonb language sql as $$
  select jsonb_build_object('version', 1, 'main', 'plombier', 'by_trade', jsonb_build_object(
    'plombier', jsonb_build_object('aucune', pg_temp.estimation(6000, 50000, 'depannage')),
    'couvreur', jsonb_build_object('aucune', pg_temp.estimation(6000, 50000, 'depannage'))))
$$;

-- 1 : entreprise, plombier et couvreur ; 2 : artisan seul, plombier. Tous deux visibles à Nice.
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, connect_charges_enabled)
select pg_temp.artisan(n), ('e2610000-0000-4000-8000-00000000001' || n)::uuid, 'valide', 'TAILLE ' || n, 'communes', true
from generate_series(1, 2) n;
insert into public.artisan_trades (artisan_id, trade_code)
select pg_temp.artisan(n), 'plombier' from generate_series(1, 2) n
union all select pg_temp.artisan(1), 'couvreur';
insert into public.artisan_zones (artisan_id, code_insee, nom) select pg_temp.artisan(n), '06088', 'Nice' from generate_series(1, 2) n;
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status, trial_end)
select pg_temp.artisan(n), 'base', 'cus_l261_' || n, 'sub_l261_' || n, 'trialing', now() + interval '30 days'
from generate_series(1, 2) n;

select is(
  (select array[job_min_cents, coalesce(job_max_cents, -1)] from public.artisans where id = pg_temp.artisan(1)),
  array[0, -1],
  'par défaut : tous les chantiers, de 0 à sans limite'
);

-- ---------- Curseur de l'artisan ----------
select pg_temp.connecter('e2610000-0000-4000-8000-000000000011', 'artisan');
set local role authenticated;
select lives_ok($$ select public.set_artisan_budget_minimum('5000_15000') $$, 'ancien réglage toujours accepté');
select is((select job_min_cents from public.artisans where id = pg_temp.artisan(1)), 500000,
  'ancien réglage : le minimum suit (5 000 €)');
select lives_ok($$ select public.set_artisan_job_range(0, 1000000) $$, 'plage de 0 à 10 000 €');
select is((select array[job_min_cents, job_max_cents] from public.artisans where id = pg_temp.artisan(1)),
  array[0, 1000000], 'plage enregistrée');
select is((select budget_minimum::text from public.artisans where id = pg_temp.artisan(1)), null,
  'minimum à 0 : plus d''ancien budget minimum');
select throws_ok($$ select public.set_artisan_job_range(123, null) $$, '22023', 'Montant hors des paliers proposés.',
  'minimum hors des paliers refusé');
select throws_ok($$ select public.set_artisan_job_range(0, 150000) $$, '22023', 'Montant hors des paliers proposés.',
  'maximum hors des paliers refusé');
select throws_ok($$ select public.set_artisan_job_range(1000000, 1000000) $$, '22023',
  'Le maximum doit être supérieur au minimum.', 'minimum égal au maximum refusé');
select throws_ok($$ select public.set_artisan_job_range(1000000, 500000) $$, '22023',
  'Le maximum doit être supérieur au minimum.', 'minimum au-dessus du maximum refusé');
select throws_ok($$ select public.set_artisan_job_range(null, null) $$, '22023', 'Montant hors des paliers proposés.',
  'minimum obligatoire');
-- L'entreprise ne veut que des chantiers à partir de 1 000 €, sans limite.
select lives_ok($$ select public.set_artisan_job_range(100000, null) $$, 'sans limite : maximum null');
select is((select array[job_min_cents, coalesce(job_max_cents, -1)] from public.artisans where id = pg_temp.artisan(1)),
  array[100000, -1], 'à partir de 1 000 €, sans limite');
select is((select budget_minimum::text from public.artisans where id = pg_temp.artisan(1)), '1000_5000',
  'l''ancien budget minimum suit, pour les applications installées');
select throws_ok($$ update public.artisans set job_min_cents = 0 where id = pg_temp.artisan(1) $$,
  '42501', null, 'modification directe de la plage refusée');
reset role;

select pg_temp.connecter('e2610000-0000-4000-8000-000000000012', 'artisan');
set local role authenticated;
select lives_ok($$ select public.set_artisan_job_range(0, 1000000) $$, 'l''artisan seul : de 0 à 10 000 €');
reset role;

select pg_temp.connecter('e2610000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select throws_ok($$ select public.set_artisan_job_range(0, null) $$, '42501', null, 'réglage réservé aux artisans');
reset role;

select throws_ok($$ update public.artisans set job_min_cents = 150000 where id = pg_temp.artisan(2) $$,
  '23514', null, 'contrainte en base : paliers');
select throws_ok($$ update public.artisans set job_min_cents = 500000, job_max_cents = 300000 where id = pg_temp.artisan(2) $$,
  '23514', null, 'contrainte en base : minimum sous le maximum');

-- Reprise (artisanJobRangeFromBudgetMinimum) : ancien réglage, même correspondance que la migration.
select pg_temp.connecter('e2610000-0000-4000-8000-000000000012', 'artisan');
set local role authenticated;
select lives_ok($$ select public.set_artisan_budget_minimum('15000_50000') $$, 'reprise : 15 000 à 50 000 €');
select is((select array[job_min_cents, coalesce(job_max_cents, -1)] from public.artisans where id = pg_temp.artisan(2)),
  array[1000000, -1], 'à partir de 10 000 € ; le maximum de 10 000 € devenu trop bas est levé');
select lives_ok($$ select public.set_artisan_budget_minimum('plus_50000') $$, 'reprise : plus de 50 000 €');
select is((select job_min_cents from public.artisans where id = pg_temp.artisan(2)), 5000000, 'à partir de 50 000 €');
select lives_ok($$ select public.set_artisan_budget_minimum('') $$, 'tous les budgets');
select is((select job_min_cents from public.artisans where id = pg_temp.artisan(2)), 0, 'minimum remis à 0');
select lives_ok($$ select public.set_artisan_job_range(0, 1000000) $$, 'retour à 0 – 10 000 €');
reset role;

-- ---------- Estimation écrite par le serveur ----------
-- P1 : robinet du particulier A ; P2 : robinet du particulier B ; P3 : sans estimation ni budget ;
-- P5 : petite réparation de toiture (seul couvreur : l'entreprise) ; P6 : robinet, entreprise
-- choisie par le particulier.
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom,
  criteria_validated_at, size_variants, preferred_artisan_id) values
  (pg_temp.projet(1), 'e2610000-0000-4000-8000-000000000001', 'criteres_valides', 'Robinet qui fuit',
   'plombier', '06088', 'Nice', now(), pg_temp.robinet(), null),
  (pg_temp.projet(2), 'e2610000-0000-4000-8000-000000000002', 'criteres_valides', 'Changer un mitigeur',
   'plombier', '06088', 'Nice', now(), pg_temp.robinet(), null),
  (pg_temp.projet(3), 'e2610000-0000-4000-8000-000000000002', 'criteres_valides', 'Ancien projet',
   'plombier', '06088', 'Nice', now(), null, null),
  (pg_temp.projet(5), 'e2610000-0000-4000-8000-000000000002', 'criteres_valides', 'Une tuile à replacer',
   'couvreur', '06088', 'Nice', now(), jsonb_set(pg_temp.robinet(), '{main}', '"couvreur"'), null),
  (pg_temp.projet(6), 'e2610000-0000-4000-8000-000000000002', 'criteres_valides', 'Robinet, artisan choisi',
   'plombier', '06088', 'Nice', now(), pg_temp.robinet(), pg_temp.artisan(1));

select is(
  (select array[size_min_cents, size_max_cents] from public.projects where id = pg_temp.projet(1)),
  array[6000, 50000], 'fourchette tirée des variantes enregistrées'
);
select is((select size_class || '/' || size_confidence || '/' || size_basis from public.projects where id = pg_temp.projet(1)),
  'depannage/haute/bareme', 'classe, confiance et source');
select ok((select size_estimated_at is not null from public.projects where id = pg_temp.projet(1)), 'date d''estimation');
select is((select size_min_cents from public.projects where id = pg_temp.projet(3)), null, 'sans variantes : pas d''estimation');

select pg_temp.connecter('e2610000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
do $$
begin
  update public.projects set size_min_cents = 0, size_max_cents = null, size_class = null,
    size_variants = null where id = pg_temp.projet(1);
exception when insufficient_privilege then null;
end;
$$;
reset role;
select is((select array[size_min_cents, size_max_cents] from public.projects where id = pg_temp.projet(1)),
  array[6000, 50000], 'le particulier ne peut pas écrire l''estimation');

select pg_temp.connecter('e2610000-0000-4000-8000-000000000011', 'artisan');
set local role authenticated;
do $$
begin
  update public.projects set size_min_cents = 500000 where id = pg_temp.projet(1);
exception when insufficient_privilege then null;
end;
$$;
reset role;
select is((select size_min_cents from public.projects where id = pg_temp.projet(1)), 6000,
  'l''artisan ne peut pas écrire l''estimation');

-- ---------- Recherche : chevauchement ----------
select ok(not pg_temp.propose(1, 1), 'robinet : jamais proposé à l''entreprise à partir de 1 000 €');
select ok(pg_temp.propose(1, 2), 'robinet : proposé à l''artisan de 0 à 10 000 €');
select ok(pg_temp.propose(3, 1) and pg_temp.propose(3, 2), 'projet sans estimation ni budget : proposé à tous');
select ok(pg_temp.propose(6, 1), 'artisan choisi par le particulier : pas écarté par la taille');

select pg_temp.connecter('e2610000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select ok(not exists (
  select 1 from public.match_artisans(pg_temp.projet(1), 20) m where m.artisan_id = pg_temp.artisan(1)
), 'match_artisans : même filtre pour le particulier');
select throws_ok(
  $$ select public.send_project_requests(pg_temp.projet(1),
       array[pg_temp.artisan(1)], null, '+33612345678', 'des_que_possible', null, null) $$,
  '22023', 'Un des artisans choisis n''est plus disponible pour ce projet',
  'contrôle à l''envoi : demande impossible à l''entreprise écartée');
reset role;

-- Budget du particulier prioritaire, même donné après l'estimation.
update public.projects set budget = '15000_50000' where id = pg_temp.projet(1);
select ok(pg_temp.propose(1, 1), 'budget de 15 000 à 50 000 € : proposé à l''entreprise');
select ok(not pg_temp.propose(1, 2), 'budget de 15 000 à 50 000 € : plus proposé à l''artisan jusqu''à 10 000 €');
update public.projects set budget = 'moins_1000' where id = pg_temp.projet(1);
select ok(not pg_temp.propose(1, 1) and pg_temp.propose(1, 2), 'budget de moins de 1 000 € : l''inverse');
update public.projects set budget = null where id = pg_temp.projet(1);

select is(
  (select array[r.min_cents, coalesce(r.max_cents, -1)] from app.project_size_range('plus_50000', 6000, 50000) r),
  array[5000000, -1], 'budget prioritaire sur l''estimation'
);
select is(
  (select array[r.min_cents, r.max_cents] from app.project_size_range('5000_15000', 1000, 2000, true) r),
  array[0, 1500000], 'lot d''un chantier à plusieurs métiers : de 0 au haut du budget du chantier'
);
select is(
  (select array[r.min_cents, coalesce(r.max_cents, -1)] from app.project_size_range(null, null, null) r),
  array[0, -1], 'rien de connu : toutes les tailles'
);
select ok(not app.job_ranges_overlap(100000, 500000, 500000, null), 'se toucher ne suffit pas');
select ok(app.job_ranges_overlap(500000, 1500000, 500000, null), 'chevauchement');

-- ---------- Variantes : surface, métier, lots ----------
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom,
  criteria_validated_at, size_variants) values
  (pg_temp.projet(7), 'e2610000-0000-4000-8000-000000000002', 'criteres_valides', 'Salle de bains à refaire',
   'plombier', '06088', 'Nice', now(), jsonb_build_object('version', 1, 'main', 'plombier', 'by_trade', jsonb_build_object(
     'plombier', jsonb_build_object(
       'aucune', pg_temp.estimation(380000, 3500000, 'renovation'),
       'moins_10', pg_temp.estimation(190000, 4400000, 'renovation')),
     'carreleur', jsonb_build_object('aucune', pg_temp.estimation(40000, 450000, 'petits_travaux')))));
select is((select size_min_cents from public.projects where id = pg_temp.projet(7)), 380000, 'surface inconnue');
update public.projects set surface = 'moins_10' where id = pg_temp.projet(7);
select is((select array[size_min_cents, size_max_cents] from public.projects where id = pg_temp.projet(7)),
  array[190000, 4400000], 'surface changée : variante de la nouvelle surface');
update public.projects set surface = '10_20' where id = pg_temp.projet(7);
select is((select array[size_min_cents, size_max_cents] from public.projects where id = pg_temp.projet(7)),
  array[0, null]::integer[], 'surface sans variante : de 0 à sans limite, toutes les tailles');
update public.projects set surface = null, trade_code = 'macon' where id = pg_temp.projet(7);
select is((select size_min_cents from public.projects where id = pg_temp.projet(7)), 380000,
  'métier corrigé : même chantier, estimation du métier principal');
update public.projects set trade_code = 'plombier' where id = pg_temp.projet(7);

insert into public.projects (id, user_id, parent_project_id, status, description, trade_code, ville_code_insee,
  ville_nom, criteria_validated_at) values
  (pg_temp.projet(8), 'e2610000-0000-4000-8000-000000000002', pg_temp.projet(7), 'criteres_valides',
   'Salle de bains à refaire', 'carreleur', '06088', 'Nice', now()),
  (pg_temp.projet(9), 'e2610000-0000-4000-8000-000000000002', pg_temp.projet(7), 'criteres_valides',
   'Salle de bains à refaire', 'electricien', '06088', 'Nice', now());
select is((select array[size_min_cents, size_max_cents] from public.projects where id = pg_temp.projet(8)),
  array[40000, 450000], 'lot : variante de son métier');
select is((select array[size_min_cents, size_max_cents] from public.projects where id = pg_temp.projet(9)),
  array[0, 3500000], 'lot sans estimation propre : de 0 au plafond du chantier');
select is((select size_basis from public.projects where id = pg_temp.projet(9)), 'inconnu', 'source inconnue');

-- ---------- Refus « trop petit » ----------
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2613000-0000-4000-8000-000000000001', pg_temp.projet(2), pg_temp.artisan(2),
   'e2610000-0000-4000-8000-000000000002', '+33600000261');
select pg_temp.connecter('e2610000-0000-4000-8000-000000000012', 'artisan');
set local role authenticated;
select lives_ok(
  $$ select public.artisan_respond_request('e2613000-0000-4000-8000-000000000001', false, 'trop_petit') $$,
  'refus « trop petit » accepté');
reset role;
select is((select refusal_reason::text from public.requests where id = 'e2613000-0000-4000-8000-000000000001'),
  'trop_petit', 'motif enregistré');
select ok('trop_gros'::public.refusal_reason is not null, 'motif « trop gros » connu');

-- ---------- Détail de la demande pour l'artisan ----------
select pg_temp.connecter('e2610000-0000-4000-8000-000000000012', 'artisan');
set local role authenticated;
select is(
  (select d ->> 'size_class' || ' ' || (d ->> 'size_min_cents') || '-' || (d ->> 'size_max_cents') || ' ' || (d ->> 'size_basis')
   from public.artisan_request_detail('e2613000-0000-4000-8000-000000000001') d),
  'depannage 6000-50000 bareme', 'l''artisan lit la taille estimée de la demande'
);
reset role;
update public.projects set budget = '1000_5000' where id = pg_temp.projet(2);
select pg_temp.connecter('e2610000-0000-4000-8000-000000000012', 'artisan');
set local role authenticated;
select is(
  (select d ->> 'size_basis' || ' ' || (d ->> 'size_min_cents') || '-' || (d ->> 'size_max_cents')
   from public.artisan_request_detail('e2613000-0000-4000-8000-000000000001') d),
  'budget 100000-500000', 'budget du particulier prioritaire dans le détail'
);
reset role;
update public.projects set budget = null where id = pg_temp.projet(2);

-- ---------- Aperçu pour l'artisan ----------
select pg_temp.connecter('e2610000-0000-4000-8000-000000000011', 'artisan');
set local role authenticated;
select ok(
  (public.artisan_job_range_preview(100000, null) ->> 'excluded_small')::int
    - (public.artisan_job_range_preview(0, null) ->> 'excluded_small')::int >= 4,
  'à partir de 1 000 € : les petites demandes de la zone sont comptées écartées'
);
select is((public.artisan_job_range_preview(0, null) ->> 'excluded_big')::int, 0, 'sans limite : rien de trop gros');
select ok((public.artisan_job_range_preview(0, 300000) ->> 'excluded_big')::int >= 1,
  'jusqu''à 3 000 € : la salle de bains est trop grosse');
select ok((public.artisan_job_range_preview(0, null) ->> 'total')::int >= 6, 'demandes de ses métiers dans sa zone');
select throws_ok($$ select public.artisan_job_range_preview(0, 123) $$, '22023', 'Montant hors des paliers proposés.',
  'aperçu : paliers seulement');
reset role;
select pg_temp.connecter('e2610000-0000-4000-8000-000000000001', 'particulier');
set local role authenticated;
select throws_ok($$ select public.artisan_job_range_preview(0, null) $$, '42501', null, 'aperçu réservé aux artisans');
reset role;

-- ---------- Tour de contrôle ----------
select ok(app.project_lacks_sized_match(pg_temp.projet(5)),
  'petite toiture : un couvreur aurait correspondu sans le filtre de taille, aucun avec');
select ok(not app.project_lacks_sized_match(pg_temp.projet(3)), 'projet sans estimation : des artisans conviennent');

select pg_temp.connecter('e2610000-0000-4000-8000-000000000011', 'artisan');
set local role authenticated;
select throws_ok($$ select public.admin_job_size_stats(30) $$, '42501', null, 'statistiques réservées aux administrateurs');
reset role;
select pg_temp.connecter('e2610000-0000-4000-8000-000000000099', 'admin', 'aal1');
set local role authenticated;
select throws_ok($$ select public.admin_job_size_stats(30) $$, '42501', null, 'double authentification requise');
reset role;

select pg_temp.connecter('e2610000-0000-4000-8000-000000000099', 'admin', 'aal2');
set local role authenticated;
select throws_ok($$ select public.admin_job_size_stats(0) $$, '22023', 'Période : de 1 à 365 jours.', 'période bornée');
select ok(public.admin_job_size_stats(30) ?& array['estimated', 'with_quote', 'in_range', 'grave', 'refused_small',
  'refused_big', 'no_match', 'by_work_type'], 'statistiques complètes');
select ok((public.admin_job_size_stats(30) ->> 'estimated')::int >= 7, 'demandes estimées comptées');
select ok((public.admin_job_size_stats(30) ->> 'refused_small')::int >= 1, 'refus « trop petit » comptés');
select ok(public.admin_job_size_stats(30) -> 'no_match' @> jsonb_build_array(jsonb_build_object(
  'project_id', pg_temp.projet(5), 'trade_code', 'couvreur', 'commune', 'Nice', 'size_class', 'depannage')),
  'demande sans artisan à la bonne taille signalée, sans donnée personnelle');
select ok(not (public.admin_job_size_stats(30) -> 'no_match' @> jsonb_build_array(jsonb_build_object(
  'project_id', pg_temp.projet(3)))), 'projet servi : pas signalé');
select ok(public.admin_job_size_stats(30)::text !~ 'lot261|Robinet qui fuit',
  'aucun e-mail ni description dans les statistiques');
reset role;

select * from finish();
rollback;
