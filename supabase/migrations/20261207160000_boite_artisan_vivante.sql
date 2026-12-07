-- Espace artisan « vivant » (lot 101, F-245, ADR 0443).
-- 1. La boîte de réception de l'artisan donne aussi le métier (tuile sans photo), le budget annoncé
--    par le particulier et la distance, en kilomètres arrondis, entre la base de l'artisan et la
--    ville du chantier (le point de la ville d'abord, pour ne rien dire de l'adresse exacte avant
--    l'acceptation). Patron et chef d'équipe seulement, comme avant (app.my_manager_artisan_id) :
--    l'ouvrier ne voit ni la boîte ni le budget.
-- 2. La liste des chantiers donne le métier et la dernière photo du journal (vignette), mêmes
--    droits qu'avant (app.can_see_chantier).
-- Ajouter des colonnes au résultat impose de recréer les fonctions.

drop function public.artisan_inbox();

create function public.artisan_inbox()
returns table (
  request_id uuid,
  status public.request_status,
  created_at timestamptz,
  expires_at timestamptz,
  urgence boolean,
  trade_label text,
  ville_nom text,
  code_postal text,
  date_mode public.project_date_mode,
  date_souhaitee date,
  summary text,
  client_first_name text,
  photo_path text,
  budget public.project_budget,
  distance_km integer,
  trade_code text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.created_at, r.expires_at, p.urgence, t.label, p.ville_nom, p.code_postal,
    p.date_mode, p.date_souhaitee, app.scrub_contacts(p.summary), cp.first_name,
    (select ph.storage_path from public.project_photos ph where ph.project_id = p.id order by ph.sort_order, ph.created_at limit 1),
    p.budget,
    round(extensions.st_distance(a.base_location, coalesce(p.ville_location, p.location)) / 1000)::integer,
    p.trade_code
  from public.requests r
  join public.projects p on p.id = r.project_id
  join public.artisans a on a.id = r.artisan_id
  left join public.trades t on t.code = p.trade_code
  left join public.profiles cp on cp.user_id = r.particulier_id
  where r.artisan_id = app.my_manager_artisan_id() and r.status <> 'a_verifier'
  order by (r.status = 'envoyee') desc, r.created_at desc
$$;

revoke execute on function public.artisan_inbox() from public, anon;
grant execute on function public.artisan_inbox() to authenticated;

drop function public.artisan_chantiers();

create function public.artisan_chantiers()
returns table (
  chantier_id uuid,
  request_id uuid,
  status public.chantier_status,
  title text,
  particulier_id uuid,
  client_first_name text,
  client_last_name text,
  adresse text,
  ville_nom text,
  code_postal text,
  appointment_at timestamptz,
  created_at timestamptz,
  start_at timestamptz,
  trade_code text,
  photo_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.request_id, c.status, c.title, c.particulier_id, cp.first_name, cp.last_name,
    case when c.status <> 'annule' then c.adresse end, c.ville_nom, c.code_postal,
    (select a.starts_at from public.appointments a where a.chantier_id = c.id and a.status = 'planifie'),
    c.created_at, c.start_at, p.trade_code,
    (select u.storage_path from public.chantier_updates u
      where u.chantier_id = c.id and u.storage_path is not null
      order by u.created_at desc limit 1)
  from public.chantiers c
  left join public.profiles cp on cp.user_id = c.particulier_id
  left join public.requests r on r.id = c.request_id
  left join public.projects p on p.id = r.project_id
  where (c.artisan_id = app.my_artisan_id() and app.can_see_chantier(c.id, c.artisan_id))
  order by c.created_at desc
$$;

revoke execute on function public.artisan_chantiers() from public, anon;
grant execute on function public.artisan_chantiers() to authenticated;
