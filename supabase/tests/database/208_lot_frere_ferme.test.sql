-- Chantier à plusieurs métiers (P2-58, F-266, ADR 0462) : le devis signé d'un artisan ferme ses
-- demandes encore en attente sur les autres métiers du chantier, sans toucher à celles des autres
-- artisans ni aux autres chantiers du client. Données fictives (Nice).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, is_anonymous, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('fa080000-0000-4000-8000-000000000001', 'lot208.client@example.test', false, now(), '{"role":"particulier"}', '{}'),
  ('fa080000-0000-4000-8000-000000000011', 'lot208.ludo@example.test', false, now(), '{"role":"artisan"}', '{}'),
  ('fa080000-0000-4000-8000-000000000012', 'lot208.autre@example.test', false, now(), '{"role":"artisan"}', '{}');
insert into public.artisans (id, user_id, status, raison_sociale, zone_mode) values
  ('fa081000-0000-4000-8000-000000000001', 'fa080000-0000-4000-8000-000000000011', 'valide', 'LOT 208 A', 'communes'),
  ('fa081000-0000-4000-8000-000000000002', 'fa080000-0000-4000-8000-000000000012', 'valide', 'LOT 208 B', 'communes');

-- Chantier : plaquiste (projet principal) et climaticien (lot) ; un autre projet du même client.
insert into public.projects (id, user_id, description, trade_code, ville_code_insee, ville_nom, parent_project_id) values
  ('fa082000-0000-4000-8000-000000000001', 'fa080000-0000-4000-8000-000000000001', 'Création d''une chambre',
   'plaquiste', '06088', 'Nice', null),
  ('fa082000-0000-4000-8000-000000000002', 'fa080000-0000-4000-8000-000000000001', 'Climatisation de la chambre',
   'climaticien', '06088', 'Nice', 'fa082000-0000-4000-8000-000000000001'),
  ('fa082000-0000-4000-8000-000000000003', 'fa080000-0000-4000-8000-000000000001', 'Climatisation du salon',
   'climaticien', '06088', 'Nice', null);
insert into public.requests (id, project_id, artisan_id, particulier_id, contact_phone, status) values
  -- Ludovic : accepté sur le plaquiste, en attente sur la clim du chantier et sur l'autre projet.
  ('fa083000-0000-4000-8000-000000000001', 'fa082000-0000-4000-8000-000000000001',
   'fa081000-0000-4000-8000-000000000001', 'fa080000-0000-4000-8000-000000000001', '+33612345678', 'acceptee'),
  ('fa083000-0000-4000-8000-000000000002', 'fa082000-0000-4000-8000-000000000002',
   'fa081000-0000-4000-8000-000000000001', 'fa080000-0000-4000-8000-000000000001', '+33612345678', 'envoyee'),
  ('fa083000-0000-4000-8000-000000000003', 'fa082000-0000-4000-8000-000000000003',
   'fa081000-0000-4000-8000-000000000001', 'fa080000-0000-4000-8000-000000000001', '+33612345678', 'envoyee'),
  -- Autre artisan, sur la clim du chantier.
  ('fa083000-0000-4000-8000-000000000004', 'fa082000-0000-4000-8000-000000000002',
   'fa081000-0000-4000-8000-000000000002', 'fa080000-0000-4000-8000-000000000001', '+33612345678', 'envoyee');
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, title)
values ('fa084000-0000-4000-8000-000000000001', 'fa082000-0000-4000-8000-000000000001',
  'fa083000-0000-4000-8000-000000000001', 'fa081000-0000-4000-8000-000000000001',
  'fa080000-0000-4000-8000-000000000001', 'Création d''une chambre');

select public.transition_chantier('fa084000-0000-4000-8000-000000000001', 'rdv_fixe');
select public.transition_chantier('fa084000-0000-4000-8000-000000000001', 'devis_envoye');
select is((select status::text from public.requests where id = 'fa083000-0000-4000-8000-000000000002'), 'envoyee',
  'devis seulement envoyé : la demande du lot frère reste ouverte');

select public.transition_chantier('fa084000-0000-4000-8000-000000000001', 'devis_signe');
select results_eq(
  $$ select id::text, status::text, cancelled_at is not null from public.requests
     where id::text like 'fa083000%' order by id $$,
  $$ values ('fa083000-0000-4000-8000-000000000001', 'acceptee', false),
            ('fa083000-0000-4000-8000-000000000002', 'annulee', true),
            ('fa083000-0000-4000-8000-000000000003', 'envoyee', false),
            ('fa083000-0000-4000-8000-000000000004', 'envoyee', false) $$,
  'devis signé : la demande du même artisan sur l''autre métier est fermée, les autres restent');
select is((select count(*)::int from public.notifications
  where user_id = 'fa080000-0000-4000-8000-000000000001' and type = 'demande_sans_reponse'), 0,
  'fermeture silencieuse : aucun « sans réponse » pour le client');

select * from finish();
rollback;
