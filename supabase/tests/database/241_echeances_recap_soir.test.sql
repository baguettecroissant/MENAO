-- Lot 115 D (F-303, ADR 0496) : échéances fournisseurs dans le récapitulatif du soir. Le patron a
-- ses échéances (à payer dans les 7 jours, en retard) ; le chef d'équipe reçoit son récapitulatif
-- sans échéance ni montant ; une dépense payée, sans échéance ou trop lointaine n'apparaît pas ;
-- une autre entreprise n'apparaît pas ; les pièces « À vérifier » sont comptées, jamais listées ;
-- rien de dû : le récapitulatif d'avant ; une échéance seule ne déclenche aucun envoi.
-- Aucun état de chantier n'est modifié. Données fictives (e241…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;
-- Instant à l'heure de Paris.
create function pg_temp.paris(p text) returns timestamptz language sql as $$
  select p::timestamp at time zone 'Europe/Paris';
$$;

insert into auth.users (id, email, is_anonymous, email_confirmed_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2410000-0000-4000-8000-000000000001', 'echeances241.patron@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('e2410000-0000-4000-8000-000000000002', 'echeances241.chef@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('e2410000-0000-4000-8000-000000000003', 'echeances241.ouvrier@example.test', false, now(), now(), '{"role":"artisan"}', '{}'),
  ('e2410000-0000-4000-8000-000000000005', 'echeances241.client@example.test', false, now(), now(), '{"role":"particulier"}', '{}'),
  ('e2410000-0000-4000-8000-000000000006', 'echeances241.autre@example.test', false, now(), now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, nom_commercial, zone_mode) values
  ('e2411000-0000-4000-8000-000000000001', 'e2410000-0000-4000-8000-000000000001', 'valide', 'PATRON 241', 'Plomberie 241', 'communes'),
  ('e2411000-0000-4000-8000-000000000006', 'e2410000-0000-4000-8000-000000000006', 'valide', 'AUTRE 241', null, 'communes');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2411000-0000-4000-8000-000000000001', 'e2410000-0000-4000-8000-000000000002', 'chef', 'e2410000-0000-4000-8000-000000000001'),
  ('e2411000-0000-4000-8000-000000000001', 'e2410000-0000-4000-8000-000000000003', 'ouvrier', 'e2410000-0000-4000-8000-000000000001');

-- Un chantier par entreprise, laissé dans son état de départ : des rendez-vous suffisent à remplir
-- le lendemain.
insert into public.projects (id, user_id, status, description, trade_code, ville_code_insee, ville_nom, criteria_validated_at)
select ('e2412000-0000-4000-8000-00000000000' || n)::uuid, 'e2410000-0000-4000-8000-000000000005', 'criteres_valides',
  'Projet 241-' || n, 'plombier', '06088', 'Nice', now()
from generate_series(1, 4) n;
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status, expires_at)
select ('e2413000-0000-4000-8000-00000000000' || n)::uuid, ('e2412000-0000-4000-8000-00000000000' || n)::uuid,
  case when n % 2 = 0 then 'e2411000-0000-4000-8000-000000000006' else 'e2411000-0000-4000-8000-000000000001' end::uuid,
  'e2410000-0000-4000-8000-000000000005', '+33600002410', 'acceptee', pg_temp.paris('2028-01-01 12:00')
from generate_series(1, 4) n;
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title, code_postal, ville_nom)
select ('e2414000-0000-4000-8000-00000000000' || n)::uuid, ('e2412000-0000-4000-8000-00000000000' || n)::uuid,
  ('e2413000-0000-4000-8000-00000000000' || n)::uuid,
  case when n % 2 = 0 then 'e2411000-0000-4000-8000-000000000006' else 'e2411000-0000-4000-8000-000000000001' end::uuid,
  'e2410000-0000-4000-8000-000000000005', 'Chantier 241-' || n, '06000', 'Nice'
from generate_series(1, 4) n;

-- Rendez-vous le mardi 2 et le mercredi 3 mars 2027 pour les deux entreprises ; rien le jeudi 4.
-- Des travaux le mercredi 10 pour la première (semaine du dimanche 7).
insert into public.appointments (chantier_id, starts_at, reminder_sent_at) values
  ('e2414000-0000-4000-8000-000000000001', pg_temp.paris('2027-03-02 09:00'), now()),
  ('e2414000-0000-4000-8000-000000000003', pg_temp.paris('2027-03-03 09:00'), now()),
  ('e2414000-0000-4000-8000-000000000002', pg_temp.paris('2027-03-02 10:00'), now()),
  ('e2414000-0000-4000-8000-000000000004', pg_temp.paris('2027-03-03 10:00'), now());
insert into public.chantier_work_slots (chantier_id, artisan_id, starts_at, ends_at) values
  ('e2414000-0000-4000-8000-000000000001', 'e2411000-0000-4000-8000-000000000001',
   pg_temp.paris('2027-03-10 08:00'), pg_temp.paris('2027-03-10 12:00'));

-- Dépenses de la première entreprise, vues du lundi 1er mars 2027 :
--   Kiloutou      186,00 €  échéance 20 février      → en retard
--   (sans fournisseur) 60,00 € échéance 1er mars     → à payer (aujourd'hui), citée par son titre
--   Point P     1 284,60 €  échéance vendredi 5 mars → à payer
--   Rexel         240,00 €  échéance lundi 8 mars    → à payer (7 jours, borne comprise)
--   Loxam         120,00 €  échéance mardi 9 mars    → trop loin (8 jours)
--   Cedeo          90,00 €  échéance 3 mars, payée   → rien
--   Leroy          48,00 €  sans échéance            → rien
insert into public.expenses (id, artisan_id, title, supplier_name, issued_on, due_on, paid_on, total_ht_cents, total_tva_cents) values
  ('e2415000-0000-4000-8000-000000000001', 'e2411000-0000-4000-8000-000000000001', 'Location nacelle', 'Kiloutou', '2027-01-20', '2027-02-20', null, 15500, 3100),
  ('e2415000-0000-4000-8000-000000000002', 'e2411000-0000-4000-8000-000000000001', 'Sacs de ciment', null, '2027-02-01', '2027-03-01', null, 5000, 1000),
  ('e2415000-0000-4000-8000-000000000003', 'e2411000-0000-4000-8000-000000000001', 'Plaques', 'Point P', '2027-02-05', '2027-03-05', null, 107050, 21410),
  ('e2415000-0000-4000-8000-000000000004', 'e2411000-0000-4000-8000-000000000001', 'Câbles', 'Rexel', '2027-02-08', '2027-03-08', null, 20000, 4000),
  ('e2415000-0000-4000-8000-000000000005', 'e2411000-0000-4000-8000-000000000001', 'Location', 'Loxam', '2027-02-09', '2027-03-09', null, 10000, 2000),
  ('e2415000-0000-4000-8000-000000000006', 'e2411000-0000-4000-8000-000000000001', 'Raccords', 'Cedeo', '2027-02-03', '2027-03-03', '2027-02-28', 7500, 1500),
  ('e2415000-0000-4000-8000-000000000007', 'e2411000-0000-4000-8000-000000000001', 'Peinture', 'Leroy', '2027-02-10', null, null, 4000, 800),
  -- Autre entreprise.
  ('e2415000-0000-4000-8000-000000000008', 'e2411000-0000-4000-8000-000000000006', 'Tuiles', 'Autre Fournisseur', '2027-02-04', '2027-03-04', null, 30000, 6000);
-- Pièces « À vérifier » : deux pour la première entreprise (avec ce que l'IA a lu), une pour l'autre.
insert into public.expense_pieces (artisan_id, source, supplier_name, due_on, total_ht_cents, total_tva_cents, document_path, document_mime) values
  ('e2411000-0000-4000-8000-000000000001', 'depot_groupe', 'Piece Secrete', '2027-03-03', 77777, 0, 'e2411000/a-verifier/1/p.pdf', 'application/pdf'),
  ('e2411000-0000-4000-8000-000000000001', 'depot_groupe', null, null, null, null, 'e2411000/a-verifier/2/p.pdf', 'application/pdf'),
  ('e2411000-0000-4000-8000-000000000006', 'depot_groupe', null, null, null, null, 'e2411006/a-verifier/1/p.pdf', 'application/pdf');

create function pg_temp.recap(uid uuid, t text, jour text) returns jsonb language sql as $$
  select data from public.notifications where user_id = uid and type::text = t and data ->> 'jour' = jour;
$$;

-- ---------- Le calcul ----------
select is(
  jsonb_path_query_array(app.recap_dues('e2411000-0000-4000-8000-000000000001', '2027-03-01'), '$.echeances[*].fournisseur'),
  '["Kiloutou", "Sacs de ciment", "Point P", "Rexel"]'::jsonb,
  'en retard puis à payer dans les 7 jours (borne comprise) ; ni payée, ni sans échéance, ni à 8 jours ; sans fournisseur : le titre');
select is(
  app.recap_dues('e2411000-0000-4000-8000-000000000001', '2027-03-01') -> 'echeances' -> 2,
  '{"fournisseur": "Point P", "montant_cents": 128460, "echeance": "2027-03-05"}'::jsonb,
  'fournisseur, montant TTC en centimes, échéance');
select is(
  app.recap_dues('e2411000-0000-4000-8000-000000000001', '2027-03-01') - 'echeances',
  '{"echeances_semaine": 3, "echeances_retard": 1, "a_verifier": 2}'::jsonb,
  'totaux par groupe, pièces en attente comptées');
select is(app.recap_dues('e2410000-0000-4000-8000-000000000099', '2027-03-01'), '{}'::jsonb,
  'rien de dû, rien en attente : objet vide');
select pg_temp.connecter('e2410000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ select app.recap_dues('e2411000-0000-4000-8000-000000000001', '2027-03-01') $$,
  '42501', null, 'fonction fermée, même au patron');
reset role;

-- ---------- Lundi 1er mars, 18 h : le soir ----------
select is(app.enqueue_recaps(pg_temp.paris('2027-03-01 18:10')), 3,
  'lundi à 18 h : le patron, le chef d''équipe, le patron de l''autre entreprise');
select is(
  jsonb_path_query_array(pg_temp.recap('e2410000-0000-4000-8000-000000000001', 'recap_demain', '2027-03-02'), '$.echeances[*].fournisseur'),
  '["Kiloutou", "Sacs de ciment", "Point P", "Rexel"]'::jsonb, 'patron : ses échéances');
select is(
  (pg_temp.recap('e2410000-0000-4000-8000-000000000001', 'recap_demain', '2027-03-02') #>> '{echeances,0,montant_cents}')::bigint,
  18600::bigint, 'patron : le montant TTC');
select is(
  (pg_temp.recap('e2410000-0000-4000-8000-000000000001', 'recap_demain', '2027-03-02') ->> 'a_verifier')::int,
  2, 'patron : deux pièces à vérifier');
select ok(
  pg_temp.recap('e2410000-0000-4000-8000-000000000001', 'recap_demain', '2027-03-02')::text
    !~ 'Piece Secrete|77777|Cedeo|Leroy|Loxam|Autre Fournisseur',
  'patron : ni pièce en attente listée, ni dépense payée, sans échéance ou lointaine, ni autre entreprise');
select is(
  jsonb_array_length(pg_temp.recap('e2410000-0000-4000-8000-000000000001', 'recap_demain', '2027-03-02') -> 'evenements'),
  1, 'patron : le rendez-vous du lendemain est toujours là');

-- Chef d'équipe : son récapitulatif, sans rien de l'argent.
select is(
  jsonb_array_length(pg_temp.recap('e2410000-0000-4000-8000-000000000002', 'recap_demain', '2027-03-02') -> 'evenements'),
  1, 'chef : le rendez-vous du lendemain');
select ok(
  not (pg_temp.recap('e2410000-0000-4000-8000-000000000002', 'recap_demain', '2027-03-02')
    ?| array['echeances', 'echeances_semaine', 'echeances_retard', 'a_verifier']),
  'chef : aucune échéance, aucun compte de pièces');
select ok(
  pg_temp.recap('e2410000-0000-4000-8000-000000000002', 'recap_demain', '2027-03-02')::text
    !~ 'Kiloutou|Point P|Rexel|Sacs de ciment|18600|128460',
  'chef : ni fournisseur ni montant');
select is((select count(*)::int from public.notifications
  where user_id = 'e2410000-0000-4000-8000-000000000003' and type::text like 'recap_%'), 0, 'ouvrier : rien');

-- Autre entreprise : les siennes seulement.
select is(
  pg_temp.recap('e2410000-0000-4000-8000-000000000006', 'recap_demain', '2027-03-02') -> 'echeances',
  '[{"fournisseur": "Autre Fournisseur", "montant_cents": 36000, "echeance": "2027-03-04"}]'::jsonb,
  'autre entreprise : sa seule échéance');
select is(
  (pg_temp.recap('e2410000-0000-4000-8000-000000000006', 'recap_demain', '2027-03-02') ->> 'a_verifier')::int,
  1, 'autre entreprise : sa seule pièce');

-- ---------- Mardi 2 mars : une dépense payée par le patron, plus rien de dû pour l'autre ----------
select pg_temp.connecter('e2410000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select ok(public.artisan_set_expense_paid('e2415000-0000-4000-8000-000000000001', '2027-03-02'),
  'patron : Kiloutou indiquée payée');
reset role;
update public.expenses set paid_on = '2027-03-02' where artisan_id = 'e2411000-0000-4000-8000-000000000006';
delete from public.expense_pieces where artisan_id = 'e2411000-0000-4000-8000-000000000006';

select is(app.enqueue_recaps(pg_temp.paris('2027-03-02 18:10')), 3, 'mardi à 18 h : les trois mêmes');
select is(
  jsonb_path_query_array(pg_temp.recap('e2410000-0000-4000-8000-000000000001', 'recap_demain', '2027-03-03'), '$.echeances[*].fournisseur'),
  '["Sacs de ciment", "Point P", "Rexel", "Loxam"]'::jsonb,
  'patron : la dépense payée a disparu, celle d''hier est en retard, celle du 9 entre dans les 7 jours');
select is(
  (pg_temp.recap('e2410000-0000-4000-8000-000000000001', 'recap_demain', '2027-03-03') ->> 'echeances_retard')::int,
  1, 'patron : une en retard');
select ok(
  not (pg_temp.recap('e2410000-0000-4000-8000-000000000006', 'recap_demain', '2027-03-03')
    ?| array['echeances', 'echeances_semaine', 'echeances_retard', 'a_verifier']),
  'rien de dû, rien en attente : le récapitulatif d''avant, sans aucune clé en plus');
select ok(
  pg_temp.recap('e2410000-0000-4000-8000-000000000006', 'recap_demain', '2027-03-03') ? 'evenements',
  'rien de dû : le récapitulatif part quand même, comme avant');

-- ---------- Mercredi 3 mars : rien de prévu jeudi ----------
select is(app.enqueue_recaps(pg_temp.paris('2027-03-03 18:10')), 0,
  'lendemain vide : des échéances seules ne déclenchent aucun récapitulatif');

-- ---------- Dimanche 7 mars : la semaine remplace le récapitulatif du soir ----------
select is(app.enqueue_recaps(pg_temp.paris('2027-03-07 18:05')), 2,
  'dimanche à 18 h : le patron et le chef (travaux mercredi) ; rien pour l''autre entreprise');
select is(
  (select jsonb_build_object('echeances_semaine', d -> 'echeances_semaine', 'echeances_retard', d -> 'echeances_retard',
     'a_verifier', d -> 'a_verifier')
   from (select pg_temp.recap('e2410000-0000-4000-8000-000000000001', 'recap_semaine', '2027-03-08') as d) x),
  '{"echeances_semaine": 2, "echeances_retard": 2, "a_verifier": 2}'::jsonb,
  'patron, le dimanche : deux en retard, deux à payer, deux pièces');
select ok(
  not (pg_temp.recap('e2410000-0000-4000-8000-000000000002', 'recap_semaine', '2027-03-08')
    ?| array['echeances', 'echeances_semaine', 'echeances_retard', 'a_verifier']),
  'chef, le dimanche : toujours rien de l''argent');

-- ---------- Liste coupée à 12 par groupe, totaux entiers ----------
insert into public.expenses (artisan_id, title, supplier_name, issued_on, due_on, total_ht_cents, total_tva_cents)
select 'e2411000-0000-4000-8000-000000000006', 'Achat ' || n, 'Fournisseur ' || n, '2027-03-10', '2027-04-01'::date + n, 1000, 200
from generate_series(1, 15) n;
select is(
  jsonb_array_length(app.recap_dues('e2411000-0000-4000-8000-000000000006', '2027-05-01') -> 'echeances'),
  12, 'quinze en retard : douze listées');
select is(
  (app.recap_dues('e2411000-0000-4000-8000-000000000006', '2027-05-01') ->> 'echeances_retard')::int,
  15, 'quinze en retard : toutes comptées');
select is(
  app.recap_dues('e2411000-0000-4000-8000-000000000006', '2027-05-01') #>> '{echeances,0,echeance}',
  '2027-04-02', 'la plus ancienne d''abord');

select * from finish();
rollback;
