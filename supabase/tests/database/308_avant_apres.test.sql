-- L'avant et l'après sur la fiche (F-490, ADR 0651) : rien sans l'accord du client. Données fictives (e308…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3080000-0000-4000-8000-000000000001', 'vitrine308.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3080000-0000-4000-8000-000000000002', 'vitrine308.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3080000-0000-4000-8000-000000000003', 'vitrine308.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3080000-0000-4000-8000-000000000004', 'vitrine308.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('e3080000-0000-4000-8000-000000000005', 'vitrine308.voisin@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva, connect_charges_enabled) values
  ('e3081000-0000-4000-8000-000000000001', 'e3080000-0000-4000-8000-000000000001', 'valide', 'VITRINE 308', 'communes', true, true),
  ('e3081000-0000-4000-8000-000000000002', 'e3080000-0000-4000-8000-000000000002', 'valide', 'AUTRE 308', 'communes', true, true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e3081000-0000-4000-8000-000000000001', 'premium', 'cus_e308a', 'sub_e308a', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e3081000-0000-4000-8000-000000000001', 'e3080000-0000-4000-8000-000000000003', 'ouvrier', 'e3080000-0000-4000-8000-000000000001');
insert into public.projects (id, user_id, trade_code, description) values
  ('e3083000-0000-4000-8000-000000000001', 'e3080000-0000-4000-8000-000000000004', (select code from public.trades where active order by sort_order limit 1), 'Refaire la salle de bain, essai 308');
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e3082000-0000-4000-8000-000000000001', 'e3083000-0000-4000-8000-000000000001', 'e3081000-0000-4000-8000-000000000001', 'e3080000-0000-4000-8000-000000000004', '+33612345678');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title, ville_nom, adresse) values
  ('e3084000-0000-4000-8000-000000000001', 'e3083000-0000-4000-8000-000000000001', 'e3082000-0000-4000-8000-000000000001',
   'e3081000-0000-4000-8000-000000000001', 'e3080000-0000-4000-8000-000000000004', 'Bain 308', 'Nice', '3 rue Cachée');

create function pg_temp.connecter(uid uuid, p_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;
create function pg_temp.demande(p jsonb default '{}') returns uuid language sql as $$
  select public.ask_showcase(jsonb_build_object('chantier_id', 'e3084000-0000-4000-8000-000000000001',
    'titre', 'Une douche à la place du bain', 'message', 'Je peux montrer les photos ?') || p);
$$;

-- 1. Travaux finis, avec des photos de ce chantier.
select pg_temp.connecter('e3080000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ select pg_temp.demande() $$, '22023', 'Les travaux doivent être finis', 'pas avant la fin');
reset role;
alter table public.chantiers disable trigger user;
update public.chantiers set status = 'cloture' where id = 'e3084000-0000-4000-8000-000000000001';
alter table public.chantiers enable trigger user;
set local role authenticated;
select throws_ok($$ select pg_temp.demande() $$, '22023', 'Ajoutez d''abord une photo au chantier', 'sans photo, rien à montrer');
reset role;
insert into public.visit_photos (chantier_id, storage_path, created_at) values
  ('e3084000-0000-4000-8000-000000000001', 'e3084000-0000-4000-8000-000000000001/visite/avant.jpg', now() - interval '20 days');
insert into public.chantier_updates (chantier_id, kind, storage_path, created_at) values
  ('e3084000-0000-4000-8000-000000000001', 'photo', 'e3084000-0000-4000-8000-000000000001/milieu.jpg', now() - interval '10 days'),
  ('e3084000-0000-4000-8000-000000000001', 'photo', 'e3084000-0000-4000-8000-000000000001/apres.jpg', now() - interval '1 day');
set local role authenticated;
select throws_ok($$ select pg_temp.demande('{"apres":"autre/photo.jpg"}') $$, '22023', 'Photo introuvable sur ce chantier', 'une photo d''ailleurs est refusée');
select throws_ok($$ select pg_temp.demande('{"titre":"A"}') $$, '22023', null, 'un titre lisible');

-- 2. Le patron seul demande ; le message part à son client.
select pg_temp.connecter('e3080000-0000-4000-8000-000000000003', 'artisan');
select throws_ok($$ select pg_temp.demande() $$, '42501', null, 'pas l''ouvrier');
select pg_temp.connecter('e3080000-0000-4000-8000-000000000002', 'artisan');
select throws_ok($$ select pg_temp.demande() $$, '42501', null, 'pas un autre artisan');
select pg_temp.connecter('e3080000-0000-4000-8000-000000000001', 'artisan');
select lives_ok($$ select pg_temp.demande() $$, 'le patron demande');
select results_eq($$ select status, before_path, after_path from public.chantier_showcases $$,
  $$ values ('demandee', 'e3084000-0000-4000-8000-000000000001/visite/avant.jpg', 'e3084000-0000-4000-8000-000000000001/apres.jpg') $$,
  'la première et la dernière photo d''office');
select is((select count(*)::int from public.messages where chantier_id = 'e3084000-0000-4000-8000-000000000001' and body = 'Je peux montrer les photos ?'), 1, 'message dans la conversation');
select throws_ok($$ select pg_temp.demande() $$, '22023', 'La demande est déjà faite', 'une seule demande');
select is(public.artisan_showcases('e3081000-0000-4000-8000-000000000001'), '[]'::jsonb, 'rien de public sans réponse');
select throws_ok($$ insert into public.chantier_showcases (chantier_id, artisan_id, title, after_path) values
  ('e3084000-0000-4000-8000-000000000001', 'e3081000-0000-4000-8000-000000000001', 'Direct', 'x') $$, '42501', null, 'aucune écriture directe');
select throws_ok($$ select public.answer_showcase((select id from public.chantier_showcases), true) $$, '42501', null, 'l''artisan ne répond pas à la place du client');
select throws_ok($$ select public.showcase_published((select id from public.chantier_showcases), null, 'x') $$, '42501', null, 'ni ne publie lui-même');

-- 3. Seuls le client et l'artisan voient la demande.
select pg_temp.connecter('e3080000-0000-4000-8000-000000000005', 'particulier');
select is((select count(*)::int from public.chantier_showcases), 0, 'le voisin ne voit rien');
select pg_temp.connecter('e3080000-0000-4000-8000-000000000003', 'artisan');
select is((select count(*)::int from public.chantier_showcases), 0, 'l''ouvrier non plus');
select pg_temp.connecter('e3080000-0000-4000-8000-000000000002', 'artisan');
select is((select count(*)::int from public.chantier_showcases), 0, 'ni l''autre artisan');
reset role;
create temp table quoi as select id from public.chantier_showcases where artisan_id = 'e3081000-0000-4000-8000-000000000001';
grant select on quoi to public;
select is(public.showcase_to_publish((select id from quoi), 'e3080000-0000-4000-8000-000000000001'), null, 'rien à copier sans accord');

-- 4. Le client dit oui.
select pg_temp.connecter('e3080000-0000-4000-8000-000000000005', 'particulier');
set local role authenticated;
select throws_ok($$ select public.answer_showcase((select id from quoi), true) $$, '42501', null, 'le voisin ne répond pas');
select pg_temp.connecter('e3080000-0000-4000-8000-000000000004', 'particulier');
select is((select count(*)::int from public.chantier_showcases), 1, 'le client lit la demande');
select lives_ok($$ select public.answer_showcase((select id from quoi), true, 'D''accord.') $$, 'il accepte');
select throws_ok($$ select public.answer_showcase((select id from quoi), false) $$, '22023', 'Vous avez déjà répondu', 'une seule réponse');
reset role;
select is((select count(*)::int from public.messages where body = 'D''accord.' and author_id = 'e3080000-0000-4000-8000-000000000004'), 1, 'son oui dans la conversation');
select is(public.showcase_to_publish((select id from quoi), 'e3080000-0000-4000-8000-000000000005'), null, 'pas copiée pour un tiers');
select is(public.showcase_to_publish((select id from quoi), 'e3080000-0000-4000-8000-000000000004') ->> 'artisan_id', 'e3081000-0000-4000-8000-000000000001', 'à copier chez son artisan');
select is(public.showcase_published((select id from quoi), null, 'ailleurs/apres.jpg'), false, 'jamais dans le dossier d''un autre');
select is(public.showcase_published((select id from quoi), 'e3081000-0000-4000-8000-000000000001/a.jpg', 'e3081000-0000-4000-8000-000000000001/b.jpg'), true, 'publiée');

-- 5. La fiche publique : ni nom, ni adresse.
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is(public.artisan_showcases('e3081000-0000-4000-8000-000000000001') -> 0 ->> 'ville', 'Nice', 'visible par tous, avec la ville');
select ok(public.artisan_showcases('e3081000-0000-4000-8000-000000000001')::text !~ 'Cachée|visite|e3084', 'ni adresse, ni photo privée, ni chantier');
select is(public.artisan_showcases('e3081000-0000-4000-8000-000000000002'), '[]'::jsonb, 'rien chez l''autre');
reset role;
update public.artisans set connect_charges_enabled = false where id = 'e3081000-0000-4000-8000-000000000001';
set local role anon;
select is(public.artisan_showcases('e3081000-0000-4000-8000-000000000001'), '[]'::jsonb, 'fiche cachée : photos cachées');
reset role;
update public.artisans set connect_charges_enabled = true where id = 'e3081000-0000-4000-8000-000000000001';

-- 6. Le client retire ; l'artisan ne redemande pas.
select is(public.showcase_withdraw((select id from quoi), 'e3080000-0000-4000-8000-000000000005'), null, 'pas par un tiers');
select is(public.showcase_withdraw((select id from quoi), 'e3080000-0000-4000-8000-000000000004'),
  array['e3081000-0000-4000-8000-000000000001/a.jpg', 'e3081000-0000-4000-8000-000000000001/b.jpg'], 'copies à effacer');
select is(public.artisan_showcases('e3081000-0000-4000-8000-000000000001'), '[]'::jsonb, 'plus rien de public');
select pg_temp.connecter('e3080000-0000-4000-8000-000000000001', 'artisan');
set local role authenticated;
select throws_ok($$ select pg_temp.demande() $$, '22023', 'Ces photos ont été retirées', 'pas de nouvelle demande');
reset role;

-- 7. Un non est un non ; retirée avant la réponse, la demande peut se refaire.
update public.chantier_showcases set status = 'refusee' where id = (select id from quoi);
set local role authenticated;
select throws_ok($$ select pg_temp.demande() $$, '22023', 'Votre client a déjà dit non', 'jamais redemandé');
reset role;
update public.chantier_showcases set status = 'demandee', answered_at = null where id = (select id from quoi);
select is(public.showcase_withdraw((select id from quoi), 'e3080000-0000-4000-8000-000000000001'), '{}'::text[], 'l''artisan annule sa demande');
set local role authenticated;
select lives_ok($$ select pg_temp.demande('{"avant":"e3084000-0000-4000-8000-000000000001/milieu.jpg","apres":"e3084000-0000-4000-8000-000000000001/apres.jpg"}') $$, 'et la refait avec d''autres photos');
reset role;

-- 8. Client du carnet, sans espace : l'artisan certifie son accord.
delete from public.chantier_showcases;
alter table public.chantiers disable trigger user;
insert into public.clients (id, artisan_id, last_name) values ('e3085000-0000-4000-8000-000000000001', 'e3081000-0000-4000-8000-000000000001', 'Carnet');
insert into public.chantiers (id, artisan_id, client_id, origin, title, status) values
  ('e3084000-0000-4000-8000-000000000002', 'e3081000-0000-4000-8000-000000000001', 'e3085000-0000-4000-8000-000000000001', 'client', 'Carnet 308', 'cloture');
alter table public.chantiers enable trigger user;
insert into public.chantier_updates (chantier_id, kind, storage_path) values
  ('e3084000-0000-4000-8000-000000000002', 'photo', 'e3084000-0000-4000-8000-000000000002/seule.jpg');
set local role authenticated;
select throws_ok($$ select pg_temp.demande('{"chantier_id":"e3084000-0000-4000-8000-000000000002"}') $$, '22023', 'L''accord de votre client est nécessaire', 'sans accord : non');
select lives_ok($$ select pg_temp.demande('{"chantier_id":"e3084000-0000-4000-8000-000000000002","accord":true}') $$, 'accord certifié');
select results_eq($$ select status, declared, before_path from public.chantier_showcases $$, $$ values ('accordee', true, null::text) $$, 'prête à publier, une seule photo');
reset role;

select * from finish();
rollback;
