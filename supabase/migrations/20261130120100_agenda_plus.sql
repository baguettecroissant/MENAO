-- Agenda idéal, lot 89d (F-203, ADR 0403) : trajets, « En route », vue par membre de l'équipe.

-- Contexte de l'agenda : point de départ de l'artisan, lieu de chaque chantier visible (arrondi à
-- une centaine de mètres, pour estimer les temps de route), et pour le patron ou le chef d'équipe,
-- les membres et les chantiers attribués à chacun (vue « Équipe »).
create function public.artisan_agenda_context()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_artisan_id();
  v_manager boolean := app.my_manager_artisan_id() is not null;
begin
  if v_artisan is null then
    raise exception 'Fiche artisan introuvable' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'depart', (
      select jsonb_build_object(
        'lat', round(extensions.st_y(coalesce(a.base_location, co.location)::extensions.geometry)::numeric, 3),
        'lng', round(extensions.st_x(coalesce(a.base_location, co.location)::extensions.geometry)::numeric, 3))
      from public.artisans a
      left join public.communes co on co.code_insee = a.adresse_code_insee
      where a.id = v_artisan and coalesce(a.base_location, co.location) is not null
    ),
    'lieux', coalesce((
      select jsonb_agg(jsonb_build_object(
        'chantier_id', c.id,
        'lat', round(extensions.st_y(coalesce(p.location, p.ville_location)::extensions.geometry)::numeric, 3),
        'lng', round(extensions.st_x(coalesce(p.location, p.ville_location)::extensions.geometry)::numeric, 3)))
      from public.chantiers c
      join public.projects p on p.id = c.project_id
      where c.artisan_id = v_artisan
        and c.status not in ('annule', 'cloture')
        and coalesce(p.location, p.ville_location) is not null
        and app.can_see_chantier(c.id, c.artisan_id)
    ), '[]'::jsonb),
    'equipe', case when v_manager then jsonb_build_object(
      'patron', (
        select jsonb_build_object('user_id', a.user_id, 'prenom', pr.first_name)
        from public.artisans a
        left join public.profiles pr on pr.user_id = a.user_id
        where a.id = v_artisan
      ),
      'membres', coalesce((
        select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'prenom', pr.first_name, 'role', m.role)
          order by m.created_at, m.user_id)
        from public.artisan_members m
        left join public.profiles pr on pr.user_id = m.user_id
        where m.artisan_id = v_artisan and m.suspended_at is null
      ), '[]'::jsonb),
      'attributions', coalesce((
        select jsonb_agg(jsonb_build_object('chantier_id', ca.chantier_id, 'user_id', ca.user_id))
        from public.chantier_assignments ca
        join public.chantiers c on c.id = ca.chantier_id
        where c.artisan_id = v_artisan and c.status not in ('annule', 'cloture')
      ), '[]'::jsonb)
    ) end
  );
end;
$$;
revoke execute on function public.artisan_agenda_context() from public, anon;
grant execute on function public.artisan_agenda_context() to authenticated;

-- « En route » : prévient le client que l'artisan (ou l'ouvrier attribué) arrive dans N minutes.
-- Une fois toutes les 20 minutes par chantier au plus.
create function public.artisan_on_my_way(p_chantier_id uuid, p_minutes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.chantiers;
begin
  select * into v from public.chantiers
  where id = p_chantier_id and artisan_id = app.my_artisan_id() and app.can_see_chantier(id, artisan_id);
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if v.status not in ('rdv_planifie', 'planifie', 'en_cours', 'reserves_a_lever') then
    raise exception 'Aucun rendez-vous en cours pour ce chantier' using errcode = '22023';
  end if;
  if p_minutes is null or p_minutes not between 5 and 180 then
    raise exception 'Indiquez une arrivée entre 5 minutes et 3 heures' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.notifications n
    where n.user_id = v.particulier_id and n.type = 'artisan_en_route'
      and n.data ->> 'chantier_id' = v.id::text and n.created_at > now() - interval '20 minutes'
  ) then
    raise exception 'Le client a déjà été prévenu il y a moins de 20 minutes' using errcode = '22023';
  end if;
  perform app.notify(v.particulier_id, 'artisan_en_route', jsonb_build_object(
    'chantier_id', v.id,
    'titre', v.title,
    'artisan', app.artisan_display_name(v.artisan_id),
    'minutes', p_minutes,
    'arrivee', now() + make_interval(mins => p_minutes)
  ));
end;
$$;
revoke execute on function public.artisan_on_my_way(uuid, integer) from public, anon;
grant execute on function public.artisan_on_my_way(uuid, integer) to authenticated;
