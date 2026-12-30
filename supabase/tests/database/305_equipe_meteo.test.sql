-- L'équipe et la météo (F-487, ADR 0648) : consignes, journée de chacun, chantiers dehors menacés.
-- Données fictives (e305…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3050000-0000-4000-8000-000000000001', 'equipe305.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3050000-0000-4000-8000-000000000002', 'equipe305.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3050000-0000-4000-8000-000000000003', 'equipe305.chef@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000001', 'valide', 'EQUIPE 305', 'communes', true),
  ('e3051000-0000-4000-8000-000000000002', 'e3050000-0000-4000-8000-000000000002', 'valide', 'AUTRE 305', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e3051000-0000-4000-8000-000000000001', 'premium', 'cus_e305a', 'sub_e305a', 'active'),
  ('e3051000-0000-4000-8000-000000000002', 'base', 'cus_e305b', 'sub_e305b', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000003', 'chef', 'e3050000-0000-4000-8000-000000000001');
insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3050000-0000-4000-8000-000000000004', 'equipe305.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3050000-0000-4000-8000-000000000005', 'equipe305.ouvrier2@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000004', 'ouvrier', 'e3050000-0000-4000-8000-000000000001'),
  ('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000005', 'ouvrier', 'e3050000-0000-4000-8000-000000000001');
insert into public.profiles (user_id, first_name, last_name) values
  ('e3050000-0000-4000-8000-000000000001', 'Pat', 'Essai'), ('e3050000-0000-4000-8000-000000000004', 'Lou', 'Essai')
  on conflict (user_id) do update set first_name = excluded.first_name;
insert into public.clients (id, artisan_id, kind, first_name, last_name) values
  ('e3055000-0000-4000-8000-000000000001', 'e3051000-0000-4000-8000-000000000001', 'particulier', 'Max', 'Essai');
select set_config('menao.transition_chantier', 'on', true);
insert into public.chantiers (id, artisan_id, client_id, origin, title, ville_nom, code_postal) values
  ('e3054000-0000-4000-8000-000000000001', 'e3051000-0000-4000-8000-000000000001', 'e3055000-0000-4000-8000-000000000001', 'client', 'Réfection de la toiture', 'Nice', '06000'),
  ('e3054000-0000-4000-8000-000000000002', 'e3051000-0000-4000-8000-000000000001', 'e3055000-0000-4000-8000-000000000001', 'client', 'Peinture du salon', 'Nice', '06000');
update public.chantiers set status = 'en_cours' where id::text like 'e3054%';
select set_config('menao.transition_chantier', '', true);
insert into public.chantier_assignments (chantier_id, user_id) values
  ('e3054000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000004');
create temp table j as select (now() at time zone 'Europe/Paris')::date as auj;
grant select on j to authenticated;
insert into public.chantier_work_slots (chantier_id, artisan_id, starts_at, ends_at)
select c.id::uuid, 'e3051000-0000-4000-8000-000000000001', (auj + n + time '08:00') at time zone 'Europe/Paris', (auj + n + time '17:00') at time zone 'Europe/Paris'
from j, (values ('e3054000-0000-4000-8000-000000000001'), ('e3054000-0000-4000-8000-000000000002')) c (id), generate_series(0, 2) n;

create function pg_temp.connecter(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
$$;

-- 1. Les consignes.
select pg_temp.connecter('e3050000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ select public.save_team_instruction('e3050000-0000-4000-8000-000000000004', ' Bâcher avant de partir ', (select auj from j), 'e3054000-0000-4000-8000-000000000001') $$, 'consigne donnée');
select is((select body from public.team_instructions), 'Bâcher avant de partir', 'gardée, sans espaces');
select throws_ok($$ select public.save_team_instruction('e3050000-0000-4000-8000-000000000005', 'x', (select auj from j), 'e3054000-0000-4000-8000-000000000001') $$, '22023', null, 'pas sur ce chantier');
select throws_ok($$ select public.save_team_instruction('e3050000-0000-4000-8000-000000000002', 'x', (select auj from j)) $$, '22023', null, 'pas de l''équipe');
select throws_ok($$ select public.save_team_instruction('e3050000-0000-4000-8000-000000000004', 'x', (select auj - 1 from j)) $$, '22023', null, 'pas hier');
select throws_ok($$ select public.save_team_instruction('e3050000-0000-4000-8000-000000000004', ' ', (select auj from j)) $$, '22023', null, 'pas vide');
select throws_ok($$ insert into public.team_instructions (artisan_id, user_id, body, due_on) values ('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000004', 'x', current_date) $$, '42501', null, 'pas d''écriture directe');
select is(jsonb_array_length(public.my_team_days() #> '{0,personnes}'), 3, 'le patron voit toute l''équipe');
select is(jsonb_array_length(public.my_team_days(null, 30)), 7, 'sept jours au plus');
select is(jsonb_array_length(public.chantier_instructions('e3054000-0000-4000-8000-000000000001')), 1, 'sur la fiche du chantier');
select pg_temp.connecter('e3050000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.team_instructions), 1, 'le chef la voit');
select pg_temp.connecter('e3050000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.team_instructions), 0, 'un autre ouvrier non');
select throws_ok($$ select public.save_team_instruction('e3050000-0000-4000-8000-000000000004', 'x', (select auj from j)) $$, '42501', null, 'un ouvrier n''en donne pas');
select is(jsonb_array_length(public.my_team_days() #> '{0,personnes}'), 1, 'il ne voit que lui');
select is(jsonb_array_length(public.chantier_instructions('e3054000-0000-4000-8000-000000000001')), 0, 'ni celles des autres sur un chantier');
select pg_temp.connecter('e3050000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.team_instructions), 0, 'une autre entreprise non plus');
select throws_ok($$ select public.set_instruction_done((select id from public.team_instructions limit 1), true) $$, '42501', null, 'et ne coche rien');
select throws_ok($$ select app.member_day('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000004', current_date) $$, '42501', null, 'la journée d''un autre : interdite');

-- 2. La journée de l'ouvrier.
select pg_temp.connecter('e3050000-0000-4000-8000-000000000004');
select results_eq($$ select x ->> 'titre' from jsonb_array_elements(public.my_team_days() #> '{0,personnes,0,travaux}') x $$, $$ values ('Réfection de la toiture'::text) $$, 'son chantier, pas les autres');
select is(public.my_team_days() #>> '{0,personnes,0,consignes,0,de}', 'Pat', 'de qui vient la consigne');
reset role;
select matches(app.assistant_worker_morning('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000004', now()) ->> 'texte',
  'Réfection de la toiture.*À faire :.- Bâcher avant de partir', 'son point du matin');
select is(app.assistant_worker_morning('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000005', now()), null, 'rien de prévu : silence');
select matches(app.assistant_team_said('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000001', 'matin', now()), 'Lou : Réfection de la toiture, 1 consigne', 'le matin du patron');
select matches(app.assistant_team_said('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000001', 'soir', now()), 'pas coché', 'son soir');

-- 3. Prévenue une fois, aux bonnes heures.
select is(app.team_notify_at('2027-01-06 10:00+01'), '2027-01-06 10:02+01'::timestamptz, 'deux minutes');
select is(app.team_notify_at('2027-01-06 21:00+01'), '2027-01-07 07:45+01'::timestamptz, 'le soir : demain matin');
select is(app.team_notify_at('2027-01-09 20:00+01'), '2027-01-11 07:45+01'::timestamptz, 'le samedi soir : lundi');
select is(app.team_notify_at('2027-01-06 05:00+01'), '2027-01-06 07:45+01'::timestamptz, 'avant l''aube : 7 h 45');
update public.team_instructions set notify_at = now() - interval '1 minute' where artisan_id = 'e3051000-0000-4000-8000-000000000001';
select lives_ok($$ select app.send_team_instructions(now()) $$, 'envoi');
select is((select notify_at from public.team_instructions where artisan_id = 'e3051000-0000-4000-8000-000000000001'), null, 'une seule fois');
select pg_temp.connecter('e3050000-0000-4000-8000-000000000004');
set local role authenticated;
select lives_ok($$ select public.set_instruction_done((select id from public.team_instructions), true, 'Il manque une bâche') $$, 'cochée avec un mot');
select throws_ok($$ select public.delete_team_instruction((select id from public.team_instructions)) $$, '42501', null, 'mais pas supprimée');
reset role;
select matches(app.assistant_team_said('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000001', 'soir', now()), 'Il manque une bâche', 'le mot remonte');

-- 4. Manon donne une consigne, et la reprend.
select pg_temp.connecter('e3050000-0000-4000-8000-000000000001');
select lives_ok($$ select app.assistant_undo('consigne', app.assistant_run('consigne', jsonb_build_object('user_id', 'e3050000-0000-4000-8000-000000000005', 'texte', 'Passer chez Point P', 'pour_le', (select auj from j)))) $$, 'donnée puis annulée');
select is((select count(*)::int from public.team_instructions where artisan_id = 'e3051000-0000-4000-8000-000000000001'), 1, 'il n''en reste rien');
select throws_ok($$ select app.assistant_undo('consigne', jsonb_build_object('id', (select id from public.team_instructions where artisan_id = 'e3051000-0000-4000-8000-000000000001'))) $$, '22023', null, 'faite : elle reste');

-- 5. La météo.
select is(app.outdoor_risks('Réfection de la toiture', null), array['pluie', 'vent'], 'un toit : pluie et vent');
select is(app.outdoor_risks('Ravalement', 'peintre'), array['pluie', 'vent', 'gel'], 'une façade : gel aussi');
select is(app.outdoor_risks('Dalle de terrasse', 'macon'), array['pluie', 'gel'], 'du béton');
select is(app.outdoor_risks('Peinture du salon', 'peintre'), null, 'à l''intérieur : rien');
select is(app.outdoor_risks('Salle de bain complète', 'plombier'), null, 'ni la salle de bain');
select is(app.outdoor_risks('Sol en béton ciré', 'macon'), null, 'le béton ciré est dedans');
select is(app.outdoor_risks('Façades de cuisine', 'menuisier'), null, 'des façades de meubles aussi');
select is(app.outdoor_risks('Enduit de lissage et peinture', 'peintre'), null, 'un enduit avant peinture');
select is(app.outdoor_risks('Enduit monocouche', 'macon'), array['pluie', 'vent', 'gel'], 'un enduit de façade');
select is(app.outdoor_risks('Création d''une douche, dalle béton', 'plombier'), null, 'une dalle sous la douche');
select is(app.outdoor_risks('Restauration d''une porte', 'menuisier'), null, 'un mot qui ressemble ne compte pas');
select is(app.outdoor_risks('Pose de volets roulants', 'menuisier'), array['pluie', 'vent'], 'des volets');
select is(app.chantier_station('e3054000-0000-4000-8000-000000000001'), '07690', 'Nice : sa station');
select ok(public.weather_wanted() ? '07690', 'station utile');
select public.weather_store('07690', (select jsonb_agg(jsonb_build_object('jour', auj + n, 'pluie_mm', case when n = 1 then 12.4 else 0 end, 'pluie_pct', case when n = 1 then 90 else 5 end,
  'pluie_de', case when n = 1 then 10 end, 'pluie_a', case when n = 1 then 16 end, 'rafales', 30, 't_min', 6, 't_max', 13,
  'risques', case when n = 1 then '["pluie"]'::jsonb else '[]'::jsonb end)) from j, generate_series(0, 8) n));
select is(app.weather_threats('e3051000-0000-4000-8000-000000000001', (select auj from j), (select auj + 4 from j)) #>> '{0,titre}', 'Réfection de la toiture', 'le toit est menacé');
select is(jsonb_array_length(app.weather_threats('e3051000-0000-4000-8000-000000000001', (select auj from j), (select auj + 4 from j))), 1, 'demain seulement, et pas le salon');
select is(app.weather_said(app.weather_threats('e3051000-0000-4000-8000-000000000001', (select auj from j), (select auj + 4 from j)) -> 0), 'pluie de 10 h à 16 h', 'dit simplement');
select cmp_ok(app.assistant_weather_sweep(now()), '>=', 1, 'elle prépare');
select is(app.assistant_weather_sweep(now()), 0, 'une seule fois');
select is((select geste from public.assistant_preparations where source = 'meteo:e3054000-0000-4000-8000-000000000001:' || (select auj + 1 from j)), 'meteo', 'un avis météo');
select matches(app.assistant_weather_said('e3051000-0000-4000-8000-000000000001', 'matin', (((select auj + 1 from j) + time '07:00') at time zone 'Europe/Paris')), '^Météo, aujourd''hui :', 'le jour est dit');
update public.assistant_preparations set statut = 'prete', view = '{"titre":"Hier"}' where source like 'meteo:e3054%';
select is(app.assistant_weather_sweep(now()), 0, 'relevé suivant : pas un second avis');
select is((select statut from public.assistant_preparations where source like 'meteo:e3054%'), 'a_preparer', 'mais il est refait');
update public.assistant_preparations set statut = 'ecartee' where source like 'meteo:e3054%';
select is(app.assistant_weather_sweep(now()), 0, 'écarté : elle n''insiste pas');
update public.assistant_preparations set statut = 'perimee' where source like 'meteo:e3054%';
select is(app.assistant_weather_sweep(now()), 1, 'le mauvais temps revient : elle prévient de nouveau');
delete from public.assistant_preparations where source like 'meteo:e3054%' and statut = 'perimee';
select is(jsonb_array_length(app.assistant_watch_context((select p from public.assistant_preparations p where p.source like 'meteo:e3054000-0000-4000-8000-000000000001:%')) #> '{faits,jours}'), 8, 'les jours autour, pour décaler');
update public.weather_days set risques = '{}' where station = '07690';
select is(app.assistant_watch_good((select p from public.assistant_preparations p where p.source like 'meteo:e3054000-0000-4000-8000-000000000001:%'), now()), false, 'le beau temps revient : l''avis tombe');
select pg_temp.connecter('e3050000-0000-4000-8000-000000000004');
set local role authenticated;
select is(jsonb_array_length(public.my_weather('e3054000-0000-4000-8000-000000000001')), 9, 'la météo de son chantier');
select is(jsonb_array_length(public.my_weather('e3054000-0000-4000-8000-000000000002')), 0, 'pas celle d''un autre');
select is(jsonb_array_length(public.my_weather_threats()), 0, 'rien ne menace plus');
select throws_ok($$ select * from public.weather_days $$, '42501', null, 'tables fermées');
select throws_ok($$ select public.weather_store('07690', '[]') $$, '42501', null, 'relevé réservé au serveur');
reset role;

-- 6. Les points du matin partent toujours.
insert into public.team_instructions (artisan_id, user_id, author_id, body, due_on, notify_at) values
  ('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000003', 'e3050000-0000-4000-8000-000000000001', 'Passer voir le toit', (select auj from j), now() + interval '9 hours'),
  ('e3051000-0000-4000-8000-000000000001', 'e3050000-0000-4000-8000-000000000005', 'e3050000-0000-4000-8000-000000000001', 'Ranger le camion', (select auj from j), now() + interval '9 hours');
-- Le premier jour qui n'est pas un dimanche.
create temp table m as select auj + case when extract(isodow from auj + 1) = 7 then 2 else 1 end as jour from j;
select cmp_ok(app.send_assistant_briefs((select (jour + time '07:00') at time zone 'Europe/Paris' from m)), '>=', 3, 'matin');
select isnt((select notify_at from public.team_instructions where body = 'Passer voir le toit'), null, 'la consigne du chef sonnera');
select is((select notify_at from public.team_instructions where body = 'Ranger le camion'), null, 'celle de l''ouvrier est dans son point');
delete from public.team_instructions where body in ('Passer voir le toit', 'Ranger le camion');
select lives_ok($$ select app.send_assistant_briefs((((now() at time zone 'Europe/Paris')::date + 1) + time '18:30') at time zone 'Europe/Paris') $$, 'soir');

-- 7. Membre retiré : ses consignes partent.
delete from public.artisan_members where user_id = 'e3050000-0000-4000-8000-000000000004';
select is((select count(*)::int from public.team_instructions where artisan_id = 'e3051000-0000-4000-8000-000000000001'), 0, 'consignes oubliées');

select * from finish();
rollback;
