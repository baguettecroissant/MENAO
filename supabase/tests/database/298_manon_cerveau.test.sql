-- Manon, cerveau de l'artisan (F-472, ADR 0635) : mémoire privée et corrigeable, corrections apprises,
-- mission en plusieurs passages, nouveaux gestes annulables, points du matin et du soir.
-- Données fictives (e298…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2980000-0000-4000-8000-000000000001', 'cerveau298.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2980000-0000-4000-8000-000000000002', 'cerveau298.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2980000-0000-4000-8000-000000000003', 'cerveau298.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e2980000-0000-4000-8000-000000000004', 'cerveau298.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2980000-0000-4000-8000-000000000005', 'cerveau298.equipe@example.test', false, now(), '{"role":"admin"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva, presentation) values
  ('e2981000-0000-4000-8000-000000000001', 'e2980000-0000-4000-8000-000000000001', 'valide', 'CERVEAU 298', 'communes', true, 'Ancienne présentation'),
  ('e2981000-0000-4000-8000-000000000002', 'e2980000-0000-4000-8000-000000000002', 'valide', 'AUTRE 298', 'communes', true, null);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2981000-0000-4000-8000-000000000001', 'premium', 'cus_e298a', 'sub_e298a', 'active'),
  ('e2981000-0000-4000-8000-000000000002', 'premium', 'cus_e298b', 'sub_e298b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2981000-0000-4000-8000-000000000001', 'e2980000-0000-4000-8000-000000000004', 'ouvrier', 'e2980000-0000-4000-8000-000000000001');
insert into public.clients (id, artisan_id, kind, first_name, last_name, email, phone) values
  ('e2985000-0000-4000-8000-000000000001', 'e2981000-0000-4000-8000-000000000001', 'particulier', 'Lou', 'Essai', 'lou298@example.test', '+33600000001'),
  ('e2985000-0000-4000-8000-000000000002', 'e2981000-0000-4000-8000-000000000002', 'particulier', 'Max', 'Ailleurs', null, null);
select set_config('menao.transition_chantier', 'on', true);
insert into public.chantiers (id, artisan_id, client_id, origin, title) values
  ('e2984000-0000-4000-8000-000000000001', 'e2981000-0000-4000-8000-000000000001', 'e2985000-0000-4000-8000-000000000001', 'client', 'Cuisine 298'),
  ('e2984000-0000-4000-8000-000000000002', 'e2981000-0000-4000-8000-000000000002', 'e2985000-0000-4000-8000-000000000002', 'client', 'Ailleurs 298'),
  ('e2984000-0000-4000-8000-000000000003', 'e2981000-0000-4000-8000-000000000001', 'e2985000-0000-4000-8000-000000000001', 'client', 'Terrasse 298');
update public.chantiers set status = case when title = 'Terrasse 298' then 'devis_envoye' else 'en_cours' end::public.chantier_status
where id::text like 'e2984000%';
select set_config('menao.transition_chantier', '', true);
insert into public.chantier_work_slots (id, chantier_id, artisan_id, starts_at, ends_at) values
  ('e2986000-0000-4000-8000-000000000001', 'e2984000-0000-4000-8000-000000000001', 'e2981000-0000-4000-8000-000000000001',
   (current_date + 10 + time '08:00') at time zone 'Europe/Paris', (current_date + 10 + time '17:00') at time zone 'Europe/Paris'),
  ('e2986000-0000-4000-8000-000000000002', 'e2984000-0000-4000-8000-000000000001', 'e2981000-0000-4000-8000-000000000001',
   (current_date + 11 + time '08:00') at time zone 'Europe/Paris', (current_date + 11 + time '17:00') at time zone 'Europe/Paris');
insert into public.expenses (id, artisan_id, chantier_id, title, kind, category, origin, issued_on, total_ht_cents, total_tva_cents) values
  ('e2987000-0000-4000-8000-000000000001', 'e2981000-0000-4000-8000-000000000001', 'e2984000-0000-4000-8000-000000000001',
   'Colle 298', 'ticket', 'materiaux', 'manuelle', current_date, 10000, 2000);

create function pg_temp.connecter(uid uuid, p_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;
create function pg_temp.geste(p_kind text, p_args jsonb) returns uuid language sql security definer as $$
  insert into public.assistant_actions (message_id, user_id, artisan_id, kind, args, view)
  select m.id, m.user_id, m.artisan_id, p_kind, p_args,
    jsonb_strip_nulls(jsonb_build_object('titre', 'essai', 'texte', p_args -> 'texte'))
  from public.assistant_messages m
  where m.user_id = 'e2980000-0000-4000-8000-000000000001' and m.role = 'assistante' order by m.created_at desc limit 1
  returning id
$$;
create temp table g (cle text primary key, id uuid);
grant all on g to authenticated;
-- Fait un geste et garde son identifiant.
create function pg_temp.faire(p_cle text, p_kind text, p_args jsonb) returns jsonb language plpgsql as $$
declare v uuid := pg_temp.geste(p_kind, p_args);
begin
  insert into g values (p_cle, v);
  return public.assistant_run_action(v);
end $$;
create function pg_temp.defaire(p_cle text) returns void language sql as $$
  select public.assistant_undo_action((select id from g where cle = p_cle))
$$;

set local role authenticated;
select pg_temp.connecter('e2980000-0000-4000-8000-000000000001');
select ok(public.assistant_ask('Prépare ma semaine') ? 'reponse_id', 'question posée');

-- 1. Mémoire : privée, corrigeable, liée au bon client.
select lives_ok($$ select public.assistant_save_note(null, '  Je pose   toujours du Weber ', 'fournisseur') $$, 'écrite à la main');
select results_eq($$ select body, sujet, origine from public.assistant_notes $$,
  $$ values ('Je pose toujours du Weber'::text, 'fournisseur'::text, 'ecrit'::text) $$, 'mise au propre');
select lives_ok($$ select public.assistant_save_note(null, 'je pose toujours du weber', 'fournisseur') $$, 'la même, redite');
select is((select count(*)::int from public.assistant_notes), 1, 'pas de doublon');
select lives_ok($$ select public.assistant_save_note((select id from public.assistant_notes), 'Je pose du Parex') $$, 'corrigée');
select is((select body from public.assistant_notes), 'Je pose du Parex', 'nouveau texte');
select throws_ok($$ select public.assistant_save_note(null, '  ') $$, '22023', null, 'vide : refusée');
select throws_ok($$ select public.assistant_save_note(null, 'x', 'client') $$, '22023', null, 'client sans fiche : refusé');
select is(pg_temp.faire('retenir', 'retenir', '{"texte": "Code du portail 4 chiffres, sonner deux fois", "sujet": "client", "client_id": "e2985000-0000-4000-8000-000000000001"}') ->> 'reversible',
  'true', 'retenue pour un client');
select throws_ok($$ select pg_temp.faire('x1', 'retenir', '{"texte": "x", "sujet": "client", "client_id": "e2985000-0000-4000-8000-000000000002"}') $$,
  '42501', null, 'jamais sur le client d''une autre entreprise');
select throws_ok($$ select pg_temp.faire('x2', 'retenir', '{"texte": "x", "sujet": "chantier", "chantier_id": "e2984000-0000-4000-8000-000000000002"}') $$,
  '42501', null, 'ni sur son chantier');
select is((select n ->> 'nom' from jsonb_array_elements(public.my_assistant_thread() -> 'memoire') n where n ->> 'sujet' = 'client'),
  'Lou Essai', 'le fil donne le nom du client');
select lives_ok($$ select pg_temp.faire('oublier', 'oublier', jsonb_build_object('id', (select id from public.assistant_notes where sujet = 'client'))) $$, 'oubliée');
select is((select count(*)::int from public.assistant_notes where sujet = 'client'), 0, 'partie');
select lives_ok($$ select pg_temp.defaire('oublier') $$, 'oubli annulé');
select is((select client_id from public.assistant_notes where sujet = 'client'), 'e2985000-0000-4000-8000-000000000001'::uuid, 'revenue avec son client');
select throws_ok($$ insert into public.assistant_notes (user_id, artisan_id, body) values
  ('e2980000-0000-4000-8000-000000000001', 'e2981000-0000-4000-8000-000000000001', 'x') $$, '42501', null, 'pas d''écriture directe');
select pg_temp.connecter('e2980000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.assistant_notes), 0, 'un autre artisan ne la lit pas');
select pg_temp.connecter('e2980000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.assistant_notes), 0, 'ni l''ouvrier de l''entreprise');
select pg_temp.connecter('e2980000-0000-4000-8000-000000000005', 'admin');
select is((select count(*)::int from public.assistant_notes), 0, 'ni l''équipe MENAO');
select throws_ok($$ select public.assistant_save_note(null, 'x') $$, '42501', null, 'qui n''en écrit pas');
select pg_temp.connecter('e2980000-0000-4000-8000-000000000003', 'particulier');
select throws_ok($$ select public.set_assistant_settings(true, true, true, 7) $$, '42501', null, 'réglages : artisans seulement');

-- 2. Ce qu'elle comprend seule : par la fonction serveur, et seulement si c'est permis.
select pg_temp.connecter('e2980000-0000-4000-8000-000000000001');
select throws_ok($$ select public.assistant_learn('e2980000-0000-4000-8000-000000000001', 'e2981000-0000-4000-8000-000000000001', '[]') $$,
  '42501', null, 'fermée aux navigateurs');
insert into g values ('message', pg_temp.geste('message', '{"chantier_id": "e2984000-0000-4000-8000-000000000001", "texte": "Bonjour Madame"}'));
insert into g values ('refus', pg_temp.geste('pause', '{"en_pause": true}'));
select public.assistant_edit_action((select id from g where cle = 'message'), 'Salut Lou');
select is((select propose from public.assistant_actions where id = (select id from g where cle = 'message')), 'Bonjour Madame', 'premier texte gardé');
select public.assistant_drop_action((select id from g where cle = 'refus'));
select is((select jsonb_agg(l ->> 'geste') from jsonb_array_elements(public.assistant_lessons()) l), '["pause"]'::jsonb,
  'carte refusée : à apprendre ; message pas encore parti : non');
reset role;
select is(public.assistant_learn('e2980000-0000-4000-8000-000000000001', 'e2981000-0000-4000-8000-000000000001',
  '[{"texte": "Tutoie ses clients", "sujet": "ecriture"}, {"texte": "", "sujet": "prix"},
    {"texte": "Vol", "sujet": "client", "client_id": "e2985000-0000-4000-8000-000000000002"}]',
  array[(select id from g where cle = 'refus')]), 1, 'une bonne chose apprise, les mauvaises laissées');
select is(public.assistant_learn('e2980000-0000-4000-8000-000000000001', 'e2981000-0000-4000-8000-000000000002', '[{"texte": "x"}]'), 0,
  'rien pour une entreprise qui n''est pas la sienne');
set local role authenticated;
select is(public.assistant_lessons(), '[]'::jsonb, 'corrections digérées');
select is((select origine from public.assistant_notes where body = 'Tutoie ses clients'), 'appris', 'marquée comme apprise');
select lives_ok($$ select public.set_assistant_settings(false, true, true, 8) $$, 'apprentissage coupé');
reset role;
select is(public.assistant_learn('e2980000-0000-4000-8000-000000000001', 'e2981000-0000-4000-8000-000000000001', '[{"texte": "Autre chose"}]'), 0, 'plus rien d''appris');
set local role authenticated;
select is((public.my_assistant_thread() -> 'reglages') - 'confiance' - 'delai' - 'seule_ouverte' - 'clients' - 'points', '{"apprendre": false, "matin": true, "soir": true, "heure": 8}'::jsonb, 'réglages dans le fil');
select throws_ok($$ select public.set_assistant_settings(true, true, true, 23) $$, '22023', null, 'heure hors limites');

-- 3. Mission : passages dans l'ordre, un seul à la fois ; sans signe de vie, la place se libère.
select is(public.assistant_continue((select id from public.assistant_messages where status = 'en_cours'), 3), null, 'pas de passage sauté');
select is(public.assistant_continue((select id from public.assistant_messages where status = 'en_cours'), 2) ->> 'question', 'Prépare ma semaine', 'deuxième passage');
select is(public.assistant_continue((select id from public.assistant_messages where status = 'en_cours'), 2), null, 'pas deux fois le même');
select throws_ok($$ select public.assistant_ask('Autre') $$, '55P03', null, 'toujours une réponse à la fois');
reset role;
update public.assistant_messages set created_at = now() - interval '9 minutes', vu_at = now() - interval '1 minute' where status = 'en_cours';
set local role authenticated;
select throws_ok($$ select public.assistant_ask('Autre') $$, '55P03', null, 'longue mission encore en vie');
select pg_temp.connecter('e2980000-0000-4000-8000-000000000002');
select is(public.assistant_continue((select m.id from public.assistant_messages m limit 1), 3), null, 'jamais celle d''un autre');
reset role;
update public.assistant_messages set status = 'terminee', content = 'Fini' where status = 'en_cours' and user_id = 'e2980000-0000-4000-8000-000000000001';
set local role authenticated;
select pg_temp.connecter('e2980000-0000-4000-8000-000000000001');

-- 4. Gestes : faits, puis défaits.
select lives_ok($$ select pg_temp.faire('decaler', 'decaler_travaux', jsonb_build_object('chantier_id', 'e2984000-0000-4000-8000-000000000001',
  'jours', jsonb_build_array(
    jsonb_build_object('id', 'e2986000-0000-4000-8000-000000000001', 'date', (current_date + 11)::text, 'debut', '08:00', 'fin', '17:00'),
    jsonb_build_object('id', 'e2986000-0000-4000-8000-000000000002', 'date', (current_date + 12)::text, 'debut', '08:00', 'fin', '17:00')))) $$, 'travaux décalés d''un jour, sans se croiser');
select is((select max((starts_at at time zone 'Europe/Paris')::date) from public.chantier_work_slots), current_date + 12, 'dernier jour déplacé');
select lives_ok($$ select pg_temp.defaire('decaler') $$, 'décalage annulé');
select is((select min((starts_at at time zone 'Europe/Paris')::date) from public.chantier_work_slots), current_date + 10, 'jours remis');
select throws_ok($$ select pg_temp.faire('x3', 'decaler_travaux', jsonb_build_object('chantier_id', 'e2984000-0000-4000-8000-000000000002', 'jours', '[]'::jsonb)) $$,
  '42501', null, 'jamais le chantier d''une autre entreprise');
select lives_ok($$ select pg_temp.faire('payee', 'depense_payee', jsonb_build_object('id', 'e2987000-0000-4000-8000-000000000001', 'le', current_date::text)) $$, 'dépense payée');
select is((select paid_on from public.expenses where id = 'e2987000-0000-4000-8000-000000000001'), current_date, 'date notée');
select lives_ok($$ select pg_temp.defaire('payee') $$, 'annulée');
select is((select paid_on from public.expenses where id = 'e2987000-0000-4000-8000-000000000001'), null, 'plus payée');
select lives_ok($$ select pg_temp.faire('corriger', 'corriger_depense', '{"id": "e2987000-0000-4000-8000-000000000001", "depense": {"title": "Mortier 298"}}') $$, 'dépense corrigée');
select results_eq($$ select title, total_ht_cents from public.expenses where id = 'e2987000-0000-4000-8000-000000000001' $$,
  $$ values ('Mortier 298'::text, 10000::bigint) $$, 'le reste ne bouge pas');
select lives_ok($$ select pg_temp.defaire('corriger') $$, 'correction annulée');
select lives_ok($$ select pg_temp.faire('supprimer', 'supprimer_depense', '{"id": "e2987000-0000-4000-8000-000000000001"}') $$, 'dépense supprimée');
select throws_ok($$ select pg_temp.defaire('supprimer') $$, '22023', null, 'qui ne revient pas');
select lives_ok($$ select pg_temp.faire('vitrine', 'vitrine', '{"texte": "Nouvelle présentation"}') $$, 'présentation changée');
select lives_ok($$ select pg_temp.defaire('vitrine') $$, 'annulée');
select is((select presentation from public.artisans where id = 'e2981000-0000-4000-8000-000000000001'), 'Ancienne présentation', 'texte d''avant');
select lives_ok($$ select pg_temp.faire('journal', 'journal_client', '{"chantier_id": "e2984000-0000-4000-8000-000000000001", "texte": "Meubles posés"}') $$, 'suivi du chantier');
select lives_ok($$ select pg_temp.defaire('journal') $$, 'retiré : le client n''a pas de compte');
select is((select count(*)::int from public.chantier_updates where chantier_id = 'e2984000-0000-4000-8000-000000000001'), 0, 'plus rien');
select pg_temp.connecter('e2980000-0000-4000-8000-000000000004');
select throws_ok($$ select app.assistant_run_more('vitrine', '{"texte": "x"}') $$, '42501', null, 'fermée hors de la conversation');
select pg_temp.connecter('e2980000-0000-4000-8000-000000000001');
select lives_ok($$ select public.assistant_forget_all() $$, 'tout oublier');
select is((select count(*)::int from public.assistant_notes), 0, 'mémoire vide');

-- 5. Points du matin et du soir : une fois par jour, à l'heure choisie, jamais le dimanche.
reset role;
insert into public.quotes (id, chantier_id, artisan_id, version, status, numero, total_ht_cents, total_tva_cents, total_ttc_cents, sent_at, valid_until, start_date, duration_days, payment_schedule, document) values
  ('e2988000-0000-4000-8000-000000000001', 'e2984000-0000-4000-8000-000000000003', 'e2981000-0000-4000-8000-000000000001', 1, 'envoye', 'DEVIS-2027-0298', 100000, 20000, 120000,
   '2027-03-01 10:00+01', '2027-04-30', '2027-05-03', 3, '[]', '{}');
delete from public.assistant_messages;
-- Mardi 16 mars 2027 : un jour de travaux dans la journée.
update public.chantier_work_slots set starts_at = '2027-03-16 08:00+01', ends_at = '2027-03-16 17:00+01' where id = 'e2986000-0000-4000-8000-000000000001';
create function pg_temp.points(p_at timestamptz) returns integer language sql as $$
  select app.send_assistant_briefs(p_at);
  select count(*)::int from public.assistant_messages where user_id = 'e2980000-0000-4000-8000-000000000001'
$$;
select is(pg_temp.points('2027-03-14 08:02+01'), 0, 'rien le dimanche');
select is(pg_temp.points('2027-03-16 07:02+01'), 0, 'rien avant l''heure choisie');
select is(pg_temp.points('2027-03-16 08:02+01'), 1, 'point du matin');
select is(pg_temp.points('2027-03-16 08:05+01'), 1, 'une seule fois');
select matches((select content from public.assistant_messages where user_id = 'e2980000-0000-4000-8000-000000000001'), '8 h, travaux : Cuisine 298', 'la journée dedans');
select results_eq($$ select kind, status, view ->> 'titre' from public.assistant_actions
  where user_id = 'e2980000-0000-4000-8000-000000000001' $$,
  $$ values ('relance_devis'::text, 'a_confirmer'::text, 'Relancer Lou Essai pour son devis'::text) $$, 'relance prête, rien n''est parti');
select results_eq($$ select status::text, data ->> 'moment' from public.notifications where type = 'assistante_message' and user_id = 'e2980000-0000-4000-8000-000000000001' $$,
  $$ values ('ignoree'::text, 'matin'::text) $$, 'prévenue sans e-mail');
select is(pg_temp.points('2027-03-16 18:32+01'), 2, 'point du soir');
select matches((select content from public.assistant_messages where moment = 'soir' and user_id = 'e2980000-0000-4000-8000-000000000001'), 'ni photo ni ticket', 'ce qui manque');
insert into public.assistant_settings (user_id, artisan_id, matin, soir) values
  ('e2980000-0000-4000-8000-000000000001', 'e2981000-0000-4000-8000-000000000001', false, false)
  on conflict (user_id) do update set matin = false, soir = false;
select is(pg_temp.points('2027-03-17 08:02+01'), 2, 'coupé : plus rien');
select is(app.assistant_euros(123456789), '1 234 567,89 €', 'montant lisible');

select * from finish();
rollback;
