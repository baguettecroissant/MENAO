-- « Mes notes » (F-481, ADR 0642) : privées à la personne, rangées avec un chantier ou un client,
-- photos posées par la clé serveur seule, corbeille, geste de l'assistante et son annulation.
-- Données fictives (e301…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e3010000-0000-4000-8000-000000000001', 'notes301.patron@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3010000-0000-4000-8000-000000000002', 'notes301.ouvrier@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3010000-0000-4000-8000-000000000003', 'notes301.autre@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('e3010000-0000-4000-8000-000000000004', 'notes301.client@example.test', false, now(), '{"role":"particulier"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode, assujetti_tva) values
  ('e3011000-0000-4000-8000-000000000001', 'e3010000-0000-4000-8000-000000000001', 'valide', 'NOTES 301', 'communes', true),
  ('e3011000-0000-4000-8000-000000000002', 'e3010000-0000-4000-8000-000000000003', 'valide', 'AUTRE 301', 'communes', true);
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e3011000-0000-4000-8000-000000000001', 'entreprise', 'cus_e301a', 'sub_e301a', 'active');
insert into public.artisan_members (artisan_id, user_id, role, invited_by) values
  ('e3011000-0000-4000-8000-000000000001', 'e3010000-0000-4000-8000-000000000002', 'ouvrier', 'e3010000-0000-4000-8000-000000000001');
insert into public.clients (id, artisan_id, kind, first_name, last_name) values
  ('e3012000-0000-4000-8000-000000000001', 'e3011000-0000-4000-8000-000000000001', 'particulier', 'Alice', 'Client 301'),
  ('e3012000-0000-4000-8000-000000000002', 'e3011000-0000-4000-8000-000000000002', 'particulier', 'Bob', 'Autre 301');
set local session_replication_role = replica;
insert into public.chantiers (id, artisan_id, client_id, origin, title, status) values
  ('e3014000-0000-4000-8000-000000000001', 'e3011000-0000-4000-8000-000000000001', 'e3012000-0000-4000-8000-000000000001', 'client', 'Terrasse 301', 'en_cours'),
  ('e3014000-0000-4000-8000-000000000002', 'e3011000-0000-4000-8000-000000000002', 'e3012000-0000-4000-8000-000000000002', 'client', 'Autre 301', 'en_cours');
set local session_replication_role = origin;

create function pg_temp.connecter(uid uuid, p_role text default 'artisan') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1',
    'app_metadata', jsonb_build_object('role', p_role))::text, true);
$$;
create function pg_temp.photo(p_note uuid, p_user uuid, p_path text) returns text
language sql security definer as $$ select public.record_note_photo(p_note, p_user, p_path) $$;
create function pg_temp.corbeille() returns text[] language sql security definer as $$
  select coalesce(array_agg(bucket || ':' || path order by path), '{}') from public.assistant_trash
  where bucket = 'note-photos'
$$;
create temp table g (cle text primary key, id uuid);
grant all on g to authenticated;
set local role authenticated;

-- 1. Écrire, ranger, relire.
select pg_temp.connecter('e3010000-0000-4000-8000-000000000001');
insert into g values
  ('libre', public.save_my_note(E'  Commander des chevilles\n', null)),
  ('chantier', public.save_my_note('Portail : code 4512', null, 'e3014000-0000-4000-8000-000000000001')),
  ('client', public.save_my_note('Préfère être appelée le soir', null, null, 'e3012000-0000-4000-8000-000000000001'));
select is(jsonb_array_length(public.my_notes()), 3, 'trois notes');
select is(jsonb_path_query_first(public.my_notes(), '$[*] ? (@.id == $id).texte', jsonb_build_object('id', (select id from g where cle = 'libre'))),
  '"Commander des chevilles"'::jsonb, 'le texte est nettoyé');
select is(public.my_notes('e3014000-0000-4000-8000-000000000001') -> 0 -> 'chantier' ->> 'titre', 'Terrasse 301', 'le chantier est nommé');
select is(public.my_notes('e3014000-0000-4000-8000-000000000001') -> 0 -> 'chantier' ->> 'client', 'Alice Client 301', 'avec son client');
select is(public.my_notes(null, 'e3012000-0000-4000-8000-000000000001') -> 0 -> 'client' ->> 'nom', 'Alice Client 301', 'le client est nommé');
select is(jsonb_array_length(public.my_notes('e3014000-0000-4000-8000-000000000001')), 1, 'les notes d''un chantier seulement');
select lives_ok($$ select public.pin_my_note((select id from g where cle = 'libre'), true) $$, 'une note s''épingle');
select is(public.my_notes() -> 0 ->> 'texte', 'Commander des chevilles', 'l''épinglée est en tête');
select lives_ok($$ select public.save_my_note('Commander des vis', (select id from g where cle = 'libre'), 'e3014000-0000-4000-8000-000000000001') $$, 'une note se corrige et se range');
select is(jsonb_array_length(public.my_notes('e3014000-0000-4000-8000-000000000001')), 2, 'elle est avec le chantier');

-- 2. Refus.
select throws_ok($$ select public.save_my_note('x', null, 'e3014000-0000-4000-8000-000000000002') $$, '42501', null, 'chantier d''un autre refusé');
select throws_ok($$ select public.save_my_note('x', null, null, 'e3012000-0000-4000-8000-000000000002') $$, '42501', null, 'client d''un autre refusé');
select throws_ok($$ select public.save_my_note('x', null, 'e3014000-0000-4000-8000-000000000001', 'e3012000-0000-4000-8000-000000000001') $$, '22023', null, 'un seul rangement');
select throws_ok($$ select public.save_my_note(repeat('a', 5001), null) $$, '22023', null, 'cinq mille caractères au plus');
select throws_ok($$ insert into public.artisan_notes (user_id, artisan_id, body) values ('e3010000-0000-4000-8000-000000000001', 'e3011000-0000-4000-8000-000000000001', 'x') $$, '42501', null, 'aucune écriture directe');
select throws_ok($$ update public.artisan_notes set body = 'x' $$, '42501', null, 'aucune modification directe');
select throws_ok($$ insert into public.artisan_note_photos (note_id, path) values ((select id from g where cle = 'libre'), 'x') $$, '42501', null, 'aucune photo posée directement');
select throws_ok($$ select public.record_note_photo((select id from g where cle = 'libre'), 'e3010000-0000-4000-8000-000000000001', 'x') $$, '42501', null, 'photo : clé serveur seulement');

-- 3. Photos.
select is(pg_temp.photo((select id from g where cle = 'chantier'), 'e3010000-0000-4000-8000-000000000001', 'p301/a.jpg'), 'ok', 'photo rangée');
select is(pg_temp.photo((select id from g where cle = 'chantier'), 'e3010000-0000-4000-8000-000000000002', 'p301/z.jpg'), 'forbidden', 'jamais sur la note d''un autre');
select is((select count(*)::int from generate_series(1, 9) i
  where pg_temp.photo((select id from g where cle = 'chantier'), 'e3010000-0000-4000-8000-000000000001', 'p301/b' || i || '.jpg') = 'ok'), 9, 'dix photos');
select is(pg_temp.photo((select id from g where cle = 'chantier'), 'e3010000-0000-4000-8000-000000000001', 'p301/c.jpg'), 'limit', 'pas onze');
reset role;
insert into storage.objects (bucket_id, name) values ('note-photos', 'p301/a.jpg');
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'note-photos'), 1, 'la personne lit son fichier');
select is(jsonb_path_query_first(public.my_notes(), '$[*].photos[0].path'), '"p301/a.jpg"'::jsonb, 'les photos viennent avec la note');
select lives_ok($$ select public.delete_my_note_photo(id) from public.artisan_note_photos where path = 'p301/a.jpg' $$, 'une photo se retire');
select is(pg_temp.corbeille(), array['note-photos:p301/a.jpg'], 'son fichier part à la corbeille');

-- 4. Geste de l'assistante.
reset role;
insert into g values ('manon', (app.assistant_run('note_carnet', '{"texte":"Prévoir l''échafaudage","chantier_id":"e3014000-0000-4000-8000-000000000001"}') ->> 'id')::uuid);
select is((select body from public.artisan_notes where id = (select id from g where cle = 'manon')), 'Prévoir l''échafaudage', 'l''assistante garde une note');
select lives_ok($$ select app.assistant_undo('note_carnet', jsonb_build_object('id', (select id from g where cle = 'manon'))) $$, 'et la retire');
select is((select count(*)::int from public.artisan_notes where id = (select id from g where cle = 'manon')), 0, 'plus rien');
select throws_ok($$ select app.assistant_run('note_carnet', '{"texte":" "}') $$, '22023', null, 'jamais de note vide');
select throws_ok($$ select app.assistant_undo('note_carnet', jsonb_build_object('id', id)) from
  (update public.artisan_notes set updated_at = now() + interval '1 minute' where id = (select id from g where cle = 'libre') returning id) x $$, null, null, 'une note reprise depuis ne s''efface pas');

-- 5. Personne d'autre : ouvrier de l'entreprise, autre artisan, particulier.
set local role authenticated;
select pg_temp.connecter('e3010000-0000-4000-8000-000000000002');
select is(public.my_notes(), '[]'::jsonb, 'l''ouvrier ne voit pas les notes du patron');
select is((select count(*)::int from public.artisan_notes), 0, 'ni par la table');
select is((select count(*)::int from storage.objects where bucket_id = 'note-photos'), 0, 'ni ses photos');
select throws_ok($$ select public.save_my_note('x', null, 'e3014000-0000-4000-8000-000000000001') $$, '42501', null, 'ouvrier : pas un chantier où il n''est pas');
insert into g values ('ouvrier', public.save_my_note('Ma note d''ouvrier', null));
select throws_ok($$ select public.save_my_note('x', (select id from g where cle = 'client')) $$, '22023', null, 'il ne corrige pas celle du patron');
select lives_ok($$ select public.delete_my_note((select id from g where cle = 'client')) $$, 'sa suppression ne touche rien');
select pg_temp.connecter('e3010000-0000-4000-8000-000000000003');
select is(public.my_notes(), '[]'::jsonb, 'un autre artisan ne voit rien');
select pg_temp.connecter('e3010000-0000-4000-8000-000000000004', 'particulier');
select throws_ok($$ select public.my_notes() $$, '42501', null, 'un particulier n''a pas de carnet');
select is((select count(*)::int from public.artisan_notes), 0, 'et ne lit aucune note');
set local role anon;
select throws_ok($$ select public.my_notes() $$, '42501', null, 'rien sans compte');

-- 6. Suppression, membre retiré.
set local role authenticated;
select pg_temp.connecter('e3010000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.artisan_notes where id = (select id from g where cle = 'client')), 1, 'la note du patron est toujours là');
select lives_ok($$ select public.delete_my_note((select id from g where cle = 'chantier')) $$, 'une note se supprime');
select is(cardinality(pg_temp.corbeille()), 10, 'ses photos partent à la corbeille');
reset role;
delete from public.artisan_members where user_id = 'e3010000-0000-4000-8000-000000000002';
select is((select count(*)::int from public.artisan_notes where user_id = 'e3010000-0000-4000-8000-000000000002'), 0, 'membre retiré : ses notes partent');

select * from finish();
rollback;
