-- Lot 111 · D, retouches (F-289, ADR 0484) : le document figé à l'envoi porte l'origine du
-- chantier, pour adapter la mention de règlement du PDF. Données fictives (e232…).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('e2321000-0000-4000-8000-000000000001', 'place232.particulier@example.test', false, now(), '{}', '{"first_name":"Lucie","last_name":"Exemple"}'),
  ('e2322000-0000-4000-8000-000000000001', 'place232.artisan@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Paul"}'),
  ('e2322000-0000-4000-8000-000000000002', 'place232.autre@example.test', false, now(), '{"role":"artisan"}', '{"first_name":"Sam"}');

create function pg_temp.connecter(uid uuid, app_role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', 'aal1', 'app_metadata', jsonb_build_object('role', app_role)
  )::text, true);
$$;

insert into public.artisans (id, user_id, status, siret, raison_sociale, forme_juridique_code, adresse_ligne,
  adresse_code_postal, adresse_commune, zone_mode, connect_charges_enabled, assujetti_tva) values
  ('e2324000-0000-4000-8000-000000000001', 'e2322000-0000-4000-8000-000000000001', 'valide', '00000002700003',
   'RENOVATION 232', '5710', '4 RUE DE LA PAIX', '06000', 'NICE', 'communes', true, true),
  ('e2324000-0000-4000-8000-000000000002', 'e2322000-0000-4000-8000-000000000002', 'valide', '00000001900000',
   'AUTRE 232', '5710', '8 RUE DU PORT', '06300', 'NICE', 'communes', true, true);
insert into public.artisan_documents (artisan_id, type, storage_path, mime_type, size_bytes, date_fin, numero, assureur, couverture, status) values
  ('e2324000-0000-4000-8000-000000000001', 'decennale', 'e2324000/decennale.pdf', 'application/pdf', 1000,
   current_date + 200, 'DEC-232', 'Assurances Exemple', 'France métropolitaine', 'valide');
-- Premium : clients professionnels du carnet.
insert into public.subscriptions (artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status) values
  ('e2324000-0000-4000-8000-000000000001', 'premium', 'cus_e232', 'sub_e232', 'active');
insert into public.projects (id, user_id, status, description, summary, trade_code, ville_code_insee, ville_nom,
  code_postal, adresse, location, criteria_validated_at) values
  ('e2325000-0000-4000-8000-000000000001', 'e2321000-0000-4000-8000-000000000001', 'demande_envoyee',
   'Rénover la salle de bains.', 'Salle de bains', 'plombier', '06088', 'Nice', '06000',
   '1 Rue de l''Exemple 06000 Nice', 'SRID=4326;POINT(7.26 43.70)', now());
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone) values
  ('e2326000-0000-4000-8000-000000000001', 'e2325000-0000-4000-8000-000000000001',
   'e2324000-0000-4000-8000-000000000001', 'e2321000-0000-4000-8000-000000000001', '+33612345678');

select pg_temp.connecter('e2322000-0000-4000-8000-000000000001', 'artisan');
select set_config('test.menao',
  public.artisan_fix_appointment('e2326000-0000-4000-8000-000000000001', current_date + 2, '10:00')::text, true);
set local role authenticated;
set local role authenticated;

create function pg_temp.devis(p_chantier uuid) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := public.artisan_save_quote_draft(p_chantier, $j$[
    {"type":"autre","designation":"Peinture","quantityMilli":1000,"unit":"forfait","unitPriceHtCents":100000,"vatRateBp":1000}
  ]$j$::jsonb);
  perform public.artisan_send_quote(v, 30, current_date + 10, 2, false, 0);
  return v;
end $$;
select set_config('test.client', public.artisan_save_client(null,
  '{"kind":"particulier","first_name":"Hélène","last_name":"Exemple","adresse":"3 rue du Test","code_postal":"06000","ville_nom":"Nice"}')::text, true);
select set_config('test.chantier', public.artisan_create_client_chantier(
  current_setting('test.client')::uuid, 'Séjour')::text, true);
select set_config('test.devis', pg_temp.devis(current_setting('test.chantier')::uuid)::text, true);
select set_config('test.devis_menao', pg_temp.devis(current_setting('test.menao')::uuid)::text, true);

select is((select document -> 'chantier' ->> 'origin' from public.quotes
  where id = current_setting('test.devis')::uuid), 'client', 'devis du carnet : origine « client »');
select is((select document -> 'chantier' ->> 'origin' from public.quotes
  where id = current_setting('test.devis_menao')::uuid), 'menao', 'devis MENAO : origine « menao »');
select is((select (public.quote_document(current_setting('test.devis')::uuid)) -> 'chantier' ->> 'origin'),
  'client', 'quote_document : origine lisible par l''artisan');

select * from finish();
rollback;
