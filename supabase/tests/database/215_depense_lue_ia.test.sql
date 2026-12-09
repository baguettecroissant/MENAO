-- Origine d'une dépense (F-269, ADR 0465) : « lecture_ia » quand la pièce a été lue par l'IA,
-- jamais rétrogradée à la modification ; « facture_electronique » ne vient jamais du formulaire ;
-- sans origine, « manuelle » comme avant. Données fictives.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('dd215000-0000-4000-8000-000000000001', 'depense215.a@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode) values
  ('dd215100-0000-4000-8000-000000000001', 'dd215000-0000-4000-8000-000000000001', 'valide', 'DEPENSE 215', 'communes');

select set_config('request.jwt.claims', jsonb_build_object(
  'sub', 'dd215000-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1',
  'app_metadata', jsonb_build_object('role', 'artisan')
)::text, true);
set local role authenticated;

select set_config('d215.lue', public.artisan_save_expense(null, '{
  "title": "Plaques de plâtre", "kind": "ticket", "issued_on": "2026-12-08", "paid_on": "2026-12-08",
  "total_ht_cents": 21200, "total_tva_cents": 4240, "origin": "lecture_ia"
}', null)::text, true);
select set_config('d215.saisie', public.artisan_save_expense(null, '{
  "title": "Carburant", "kind": "ticket", "issued_on": "2026-12-08",
  "total_ht_cents": 7000, "total_tva_cents": 1400
}', null)::text, true);
select set_config('d215.efacture', public.artisan_save_expense(null, '{
  "title": "Location", "issued_on": "2026-12-08", "total_ht_cents": 100, "total_tva_cents": 20,
  "origin": "facture_electronique"
}', null)::text, true);

select is((select origin::text from public.expenses where id = current_setting('d215.lue')::uuid),
  'lecture_ia', 'pièce lue par l''IA : origine « lecture_ia »');
select is((select origin::text from public.expenses where id = current_setting('d215.saisie')::uuid),
  'manuelle', 'sans origine : « manuelle »');
select is((select origin::text from public.expenses where id = current_setting('d215.efacture')::uuid),
  'manuelle', '« facture_electronique » ne vient pas du formulaire');

select lives_ok($$
  select public.artisan_save_expense(current_setting('d215.lue')::uuid, '{
    "title": "Plaques de plâtre BA13", "kind": "ticket", "issued_on": "2026-12-08",
    "total_ht_cents": 21200, "total_tva_cents": 4240, "origin": "manuelle"
  }', null)
$$, 'modification sans nouvelle lecture');
select is((select origin::text from public.expenses where id = current_setting('d215.lue')::uuid),
  'lecture_ia', 'une dépense lue reste lue après modification');

select public.artisan_save_expense(current_setting('d215.saisie')::uuid, '{
  "title": "Carburant", "kind": "ticket", "issued_on": "2026-12-08",
  "total_ht_cents": 7000, "total_tva_cents": 1400, "origin": "lecture_ia"
}', null);
select is((select origin::text from public.expenses where id = current_setting('d215.saisie')::uuid),
  'lecture_ia', 'pièce ajoutée puis lue à la modification : « lecture_ia »');

select * from finish();
rollback;
