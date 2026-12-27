-- F-428 (ADR 0596) : la consigne pour l'équipe ne se lit jamais dans « Mes échanges avec MENAO ».
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, raw_app_meta_data)
select ('c2860000-0000-4000-9000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'lot286.' || n || '@example.test',
  jsonb_build_object('role', case when n <= 2 then 'particulier' when n = 9 then 'support' else 'artisan' end)
from unnest(array[1, 2, 3, 4, 9]) n;
insert into public.artisans (id, user_id, siret, raison_sociale, status) values
  ('c2860000-0000-4000-8000-000000000003', 'c2860000-0000-4000-9000-000000000003', '28600000500012', 'LOT 286 A', 'valide'),
  ('c2860000-0000-4000-8000-000000000004', 'c2860000-0000-4000-9000-000000000004', '28600001300016', 'LOT 286 B', 'valide');
insert into public.projects (id, user_id, description, trade_code, ville_code_insee, ville_nom) values
  ('c2860000-0000-4000-a000-000000000001', 'c2860000-0000-4000-9000-000000000001', 'Fuite sous évier', 'plombier', '06088', 'Nice'),
  ('c2860000-0000-4000-a000-000000000002', 'c2860000-0000-4000-9000-000000000002', 'Robinet à changer', 'plombier', '06088', 'Nice');
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  ('c2860000-0000-4000-b000-000000000001', 'c2860000-0000-4000-a000-000000000001', 'c2860000-0000-4000-8000-000000000003', 'c2860000-0000-4000-9000-000000000001', '+33612860001', 'envoyee'),
  ('c2860000-0000-4000-b000-000000000002', 'c2860000-0000-4000-a000-000000000001', 'c2860000-0000-4000-8000-000000000004', 'c2860000-0000-4000-9000-000000000001', '+33612860001', 'envoyee'),
  ('c2860000-0000-4000-b000-000000000003', 'c2860000-0000-4000-a000-000000000002', 'c2860000-0000-4000-8000-000000000003', 'c2860000-0000-4000-9000-000000000002', '+33612860002', 'acceptee');
create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal2', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

-- ---------- Demande restée sans réponse ----------
update public.requests set status = 'expiree' where project_id = 'c2860000-0000-4000-a000-000000000001';
select results_eq(
  $$ select message from public.tickets where project_id = 'c2860000-0000-4000-a000-000000000001' $$,
  $$ values ('2 artisans contactés : aucune réponse dans les 72 h.') $$,
  'le dossier garde les faits, sans consigne');
select results_eq(
  $$ select n.body, n.author_id from public.ticket_notes n join public.tickets t on t.id = n.ticket_id
     where t.project_id = 'c2860000-0000-4000-a000-000000000001' $$,
  $$ values ('Proposer d''autres artisans au client, ou élargir la zone.', null::uuid) $$,
  'la consigne est une note interne');

select pg_temp.connecter('c2860000-0000-4000-9000-000000000001', 'particulier');
set local role authenticated;
select is((select count(*)::int from public.tickets), 1, 'le client voit son dossier');
select is((select count(*)::int from public.ticket_notes), 0, 'le client ne lit aucune note interne');
reset role;
select pg_temp.connecter('c2860000-0000-4000-9000-000000000009', 'support');
set local role authenticated;
select ok(exists (select 1 from public.ticket_notes n join public.tickets t on t.id = n.ticket_id
  where t.project_id = 'c2860000-0000-4000-a000-000000000001'), 'l''équipe lit la note');
reset role;

-- ---------- Artisan qui annule après avoir accepté ----------
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title) values
  ('c2860000-0000-4000-c000-000000000001', 'c2860000-0000-4000-a000-000000000002', 'c2860000-0000-4000-b000-000000000003',
   'c2860000-0000-4000-8000-000000000003', 'c2860000-0000-4000-9000-000000000002', 'Robinet à changer');
select set_config('menao.transition_chantier', 'on', true);
update public.chantiers set status = 'rdv_planifie' where id = 'c2860000-0000-4000-c000-000000000001';
select set_config('menao.transition_chantier', '', true);
select pg_temp.connecter('c2860000-0000-4000-9000-000000000003', 'artisan');
set local role authenticated;
select lives_ok($$ select public.artisan_cancel_chantier('c2860000-0000-4000-c000-000000000001', 'Client compliqué') $$,
  'annulation par l''artisan');
reset role;
select ok((select message not like '%compliqué%' and message like '% a annulé après avoir accepté.' from public.tickets
  where project_id = 'c2860000-0000-4000-a000-000000000002'), 'le motif de l''artisan n''est pas dans le dossier du client');
select ok((select n.body like 'Motif donné par l''artisan : Client compliqué%' from public.ticket_notes n
  join public.tickets t on t.id = n.ticket_id where t.project_id = 'c2860000-0000-4000-a000-000000000002'),
  'le motif est dans la note de l''équipe');
select pg_temp.connecter('c2860000-0000-4000-9000-000000000002', 'particulier');
set local role authenticated;
select is((select count(*)::int from public.ticket_notes), 0, 'le second client ne lit pas la note');
reset role;

-- ---------- Droits inchangés ----------
select ok(not has_function_privilege('authenticated', 'app.flag_new_artisans_to_support(timestamptz)', 'execute'),
  'alerte automatique fermée aux comptes');
select ok(not has_function_privilege('anon', 'public.artisan_cancel_chantier(uuid, text, public.artisan_report_kind)', 'execute'),
  'annulation fermée aux visiteurs');
select is((select count(*)::int from public.tickets
  where message ~ '(Proposer d''autres artisans au client|proposer une sélection si besoin|L''appeler pour l''aider)'),
  0, 'plus aucune consigne dans le texte d''un dossier');

select * from finish();
rollback;
