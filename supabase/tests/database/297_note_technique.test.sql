-- Note technique d'un devis (F-470, ADR 0633) : le patron dès le brouillon, l'équipe une fois le
-- devis signé et sans les montants, jamais le client, une autre entreprise ni l'équipe MENAO.
-- Données fictives (e297…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2970000-0000-4000-8000-000000000001', 'note297.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2970000-0000-4000-8000-000000000002', 'note297.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2970000-0000-4000-8000-000000000003', 'note297.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2970000-0000-4000-8000-000000000004', 'note297.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e2970000-0000-4000-8000-000000000005', 'note297.chef@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e2970000-0000-4000-8000-000000000006', 'note297.admin@example.test', false, now(), '{"role":"admin"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e2971000-0000-4000-8000-000000000001', 'e2970000-0000-4000-8000-000000000001', 'valide', 'NOTE 297', 'communes', true),
  ('e2971000-0000-4000-8000-000000000002', 'e2970000-0000-4000-8000-000000000003', 'valide', 'AUTRE 297', 'communes', true);
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e2971000-0000-4000-8000-000000000001', 'e2970000-0000-4000-8000-000000000002', 'ouvrier', 'e2970000-0000-4000-8000-000000000001'),
  ('e2971000-0000-4000-8000-000000000001', 'e2970000-0000-4000-8000-000000000005', 'chef', 'e2970000-0000-4000-8000-000000000001');
set local session_replication_role = replica;
insert into public.chantiers (id, artisan_id, particulier_id, request_id, project_id, title, status) values
  ('e2974000-0000-4000-8000-000000000001', 'e2971000-0000-4000-8000-000000000001', 'e2970000-0000-4000-8000-000000000004', gen_random_uuid(), gen_random_uuid(), 'Bain 297', 'devis_envoye'),
  ('e2974000-0000-4000-8000-000000000002', 'e2971000-0000-4000-8000-000000000001', 'e2970000-0000-4000-8000-000000000004', gen_random_uuid(), gen_random_uuid(), 'Cuisine 297', 'en_cours');
insert into public.quotes (id, chantier_id, artisan_id, version, status, numero, sent_at, valid_until,
  start_date, duration_days, payment_schedule, document, signed_at, signed_pdf_path) values
  ('e2975000-0000-4000-8000-000000000001', 'e2974000-0000-4000-8000-000000000001', 'e2971000-0000-4000-8000-000000000001',
   1, 'envoye', 'DEVIS-2026-2971', now(), current_date + 30, current_date + 30, 5, '[]', '{}', null, null),
  ('e2975000-0000-4000-8000-000000000002', 'e2974000-0000-4000-8000-000000000002', 'e2971000-0000-4000-8000-000000000001',
   1, 'signe', 'DEVIS-2026-2972', now(), current_date + 30, current_date + 30, 5, '[]', '{}', now(), 'devis-signes/e297/2.pdf');
insert into public.chantier_assignments (chantier_id, user_id) values
  ('e2974000-0000-4000-8000-000000000001', 'e2970000-0000-4000-8000-000000000002');
set local session_replication_role = origin;

create function pg_temp.connecter(uid uuid, role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal2',
    'app_metadata', jsonb_build_object('role', role))::text, true);
$$;

-- Préparation : une seule à la fois, reprise quand elle a été abandonnée.
select ok(public.quote_note_claim('e2975000-0000-4000-8000-000000000001'), 'la note se prépare');
select ok(not public.quote_note_claim('e2975000-0000-4000-8000-000000000001'), 'pas deux fois en même temps');
update public.quote_technical_notes set started_at = now() - interval '4 minutes';
select ok(public.quote_note_claim('e2975000-0000-4000-8000-000000000001'), 'une préparation abandonnée se reprend');
select ok(not public.quote_note_claim('e2975000-0000-4000-8000-00000000000f'), 'pas de note sans devis');
select ok(public.quote_note_claim('e2975000-0000-4000-8000-000000000002'), 'note du devis signé');
select throws_ok(
  $$update public.quote_technical_notes set status = 'prete'$$, '23514', null,
  'une note prête a un contenu');
update public.quote_technical_notes set status = 'prete', note = '{"posts":[]}', fingerprint = 'a'
  where quote_id::text like 'e2975000%';
insert into public.quote_technical_note_costs (quote_id, artisan_id, money)
  select quote_id, artisan_id, '{"saleCents":1}' from public.quote_technical_notes
  where quote_id::text like 'e2975000%';

set local role authenticated;
select pg_temp.connecter('e2970000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.quote_technical_notes), 2, 'le patron lit toutes ses notes');
select is((select count(*)::int from public.quote_technical_note_costs), 2, 'le patron lit les montants');
select throws_ok($$update public.quote_technical_notes set fingerprint = 'x'$$, '42501', null, 'rien ne s''écrit depuis un écran');
select throws_ok($$delete from public.quote_technical_note_costs$$, '42501', null, 'rien ne s''efface depuis un écran');
select throws_ok($$select public.quote_note_claim('e2975000-0000-4000-8000-000000000001')$$, '42501', null, 'la préparation est réservée au serveur');

select pg_temp.connecter('e2970000-0000-4000-8000-000000000005');
select results_eq('select quote_id from public.quote_technical_notes',
  $$values ('e2975000-0000-4000-8000-000000000002'::uuid)$$, 'le chef d''équipe lit la note du devis signé');
select is_empty('select 1 from public.quote_technical_note_costs', 'le chef d''équipe ne voit aucun montant');

select pg_temp.connecter('e2970000-0000-4000-8000-000000000002');
select is_empty('select 1 from public.quote_technical_notes', 'l''ouvrier ne voit ni un devis non signé, ni un chantier qui n''est pas le sien');
reset role;
insert into public.chantier_assignments (chantier_id, user_id) values
  ('e2974000-0000-4000-8000-000000000002', 'e2970000-0000-4000-8000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.quote_technical_notes), 1, 'attribué au chantier, l''ouvrier lit la note');
select is_empty('select 1 from public.quote_technical_note_costs', 'mais aucun montant');

select pg_temp.connecter('e2970000-0000-4000-8000-000000000004', 'particulier');
select is_empty('select 1 from public.quote_technical_notes', 'le client ne voit jamais la note');
select is_empty('select 1 from public.quote_technical_note_costs', 'ni les montants');
select pg_temp.connecter('e2970000-0000-4000-8000-000000000003');
select is_empty('select 1 from public.quote_technical_notes', 'une autre entreprise non plus');
select pg_temp.connecter('e2970000-0000-4000-8000-000000000006', 'admin');
select is_empty('select 1 from public.quote_technical_notes', 'ni l''équipe MENAO');
reset role;
set local role anon;
select throws_ok('select 1 from public.quote_technical_notes', '42501', null, 'ni un visiteur');
reset role;

delete from public.quotes where id = 'e2975000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.quote_technical_notes where quote_id::text like 'e2975000%'), 1, 'la note part avec son devis');

select * from finish();
rollback;
