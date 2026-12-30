-- Courriers à en-tête (F-489, ADR 0650) : au patron seul ; écrits, repris et annulés par l'assistante.
-- Données fictives (e307…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3070000-0000-4000-8000-000000000001', 'courrier307.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3070000-0000-4000-8000-000000000002', 'courrier307.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3070000-0000-4000-8000-000000000003', 'courrier307.chef@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e3071000-0000-4000-8000-000000000001', 'e3070000-0000-4000-8000-000000000001', 'valide', 'COURRIER 307', 'communes', true),
  ('e3071000-0000-4000-8000-000000000002', 'e3070000-0000-4000-8000-000000000002', 'valide', 'AUTRE 307', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e3071000-0000-4000-8000-000000000001', 'premium', 'cus_e307a', 'sub_e307a', 'active'),
  ('e3071000-0000-4000-8000-000000000002', 'base', 'cus_e307b', 'sub_e307b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e3071000-0000-4000-8000-000000000001', 'e3070000-0000-4000-8000-000000000003', 'chef', 'e3070000-0000-4000-8000-000000000001');
insert into public.clients (id, artisan_id, kind, first_name, last_name, adresse, code_postal, ville_nom) values
  ('e3075000-0000-4000-8000-000000000001', 'e3071000-0000-4000-8000-000000000001', 'particulier', 'Max', 'Essai', '4 rue Haute', '06000', 'Nice'),
  ('e3075000-0000-4000-8000-000000000002', 'e3071000-0000-4000-8000-000000000002', 'particulier', 'Zoé', 'Ailleurs', null, null, null);
insert into public.chantiers (id, artisan_id, client_id, origin, title, ville_nom, code_postal) values
  ('e3074000-0000-4000-8000-000000000001', 'e3071000-0000-4000-8000-000000000001', 'e3075000-0000-4000-8000-000000000001', 'client', 'Toiture 307', 'Nice', '06000');

create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;

-- 1. Le patron écrit ; le nom et l'adresse du client viennent du carnet.
select pg_temp.connecter('e3070000-0000-4000-8000-000000000001');
set local role authenticated;
select isnt(public.save_letter('{"chantier_id":"e3074000-0000-4000-8000-000000000001","au_client":true,"objet":"Fin des travaux","texte":"Madame, Monsieur,\n\nLes travaux sont finis."}'), null, 'écrit');
select is((select recipient from public.artisan_letters), 'Max Essai', 'le nom du client');
select is((select address from public.artisan_letters), array['4 rue Haute', '06000 Nice'], 'et son adresse');
select isnt(public.save_letter('{"chantier_id":"e3074000-0000-4000-8000-000000000001","nom":"Assurance Exemple","objet":"Sinistre","texte":"Bonjour."}'), null, 'à un tiers');
select is((select address from public.artisan_letters where recipient = 'Assurance Exemple'), '{}'::text[], 'jamais l''adresse du client pour un tiers');
select throws_ok($$ select public.save_letter('{"objet":"x","texte":"y"}') $$, '22023', null, 'sans destinataire : refusé');
select throws_ok($$ select public.save_letter('{"nom":"A","texte":"y"}') $$, '22023', null, 'sans objet : refusé');
select throws_ok($$ select public.save_letter('{"nom":"A","objet":"x","texte":"  "}') $$, '22023', null, 'vide : refusé');
select throws_ok($$ select public.save_letter('{"client_id":"e3075000-0000-4000-8000-000000000002","objet":"x","texte":"y"}') $$, '42501', null, 'client d''un autre');
select throws_ok($$ insert into public.artisan_letters (artisan_id, recipient, subject, body) values ('e3071000-0000-4000-8000-000000000001', 'A', 'x', 'y') $$, '42501', null, 'pas d''écriture directe');
select is(public.letter_document((select id from public.artisan_letters where subject = 'Sinistre')) #>> '{issuer,raison_sociale}', 'COURRIER 307', 'à son en-tête');
select is(jsonb_array_length(public.my_letters() -> 'letters'), 2, 'la page les lit tous');
reset role;

-- 2. Personne d'autre ne les lit : ni le chef d'équipe, ni une autre entreprise.
select pg_temp.connecter('e3070000-0000-4000-8000-000000000003');
set local role authenticated;
select is((select count(*)::int from public.artisan_letters), 0, 'le chef ne les lit pas');
select is(public.my_letters(), null, 'ni par la page');
select throws_ok($$ select public.save_letter('{"nom":"A","objet":"x","texte":"y"}') $$, '42501', null, 'ni n''écrit');
reset role;
select pg_temp.connecter('e3070000-0000-4000-8000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.artisan_letters), 0, 'une autre entreprise non plus');
reset role;
create temp table l as select id from public.artisan_letters where subject = 'Sinistre';
grant select on l to authenticated;
set local role authenticated;
select is(public.letter_document((select id from l)), null, 'ni le PDF');
select throws_ok($$ select public.delete_letter((select id from l)) $$, '22023', null, 'ni la suppression');
reset role;

-- 3. L'assistante : écrit, reprend, revient en arrière.
select pg_temp.connecter('e3070000-0000-4000-8000-000000000001');
create temp table g as select app.assistant_run('courrier', '{"nom":"Fournisseur","objet":"Retard","texte":"Premier jet"}') as fait;
select is((select fait #>> '{resultat,courrier_id}' from g), (select fait ->> 'id' from g), 'le courrier est rendu');
create temp table g2 as select app.assistant_run('courrier', jsonb_build_object('courrier_id', fait ->> 'id', 'nom', 'Fournisseur', 'objet', 'Retard', 'texte', 'Plus ferme')) as fait from g;
select is((select body from public.artisan_letters where subject = 'Retard'), 'Plus ferme', 'repris, pas doublé');
select throws_ok($$ select app.assistant_undo('courrier', (select fait from g)) $$, '22023', null, 'l''ancien geste ne défait pas le nouveau');
select lives_ok($$ select app.assistant_undo('courrier', (select fait from g2)) $$, 'reprise annulée');
select is((select body from public.artisan_letters where subject = 'Retard'), 'Premier jet', 'le premier jet revient');
select lives_ok($$ select app.assistant_undo('courrier', (select fait from g)) $$, 'puis tout le courrier');
select is((select count(*)::int from public.artisan_letters where subject = 'Retard'), 0, 'il n''en reste rien');

select * from finish();
rollback;
