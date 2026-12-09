-- F-262 (test de A à Z, lot 1) : confirmer le démarrage bloque les jours du chantier dans l'agenda.
-- Avant, seul un bloc d'une heure apparaissait le premier jour : un rendez-vous pouvait être pris
-- sur les jours suivants. À la première confirmation, si aucun jour de travaux n'est encore posé,
-- la base pose la durée prévue au devis (jours ouvrés du lundi au vendredi, le jour du démarrage
-- toujours compris), de l'heure de démarrage à 17 h. Si la date change ensuite et qu'aucun jour
-- n'est encore passé, les jours de travaux se décalent d'autant. L'artisan ajuste dans l'agenda.

-- Fin d'une journée de travaux posée d'office : 17 h, ou une heure après un démarrage tardif.
create function app.work_day_end(p_start time)
returns time
language sql
immutable
set search_path = ''
as $$
  select case
    when p_start < time '16:00' then time '17:00'
    when p_start >= time '22:59' then time '23:59'
    else p_start + interval '1 hour'
  end;
$$;

-- Jours ouvrés d'un chantier : p_days jours du lundi au vendredi à partir de p_first (compris même
-- un samedi ou un dimanche), 60 au plus.
create function app.chantier_work_dates(p_first date, p_days integer)
returns setof date
language sql
immutable
set search_path = ''
as $$
  select d::date from (
    select d, row_number() over (order by d) as n
    from generate_series(p_first, p_first + 120, interval '1 day') d
    where d::date = p_first or extract(isodow from d) < 6
  ) s
  where n <= least(greatest(coalesce(p_days, 1), 1), 60)
  order by d;
$$;

create or replace function public.artisan_confirm_start(p_chantier_id uuid, p_date date, p_time time)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.chantiers;
  v_start timestamptz;
  v_days integer;
  v_shift integer;
begin
  select * into v from public.chantiers
  where id = p_chantier_id and artisan_id = app.my_manager_artisan_id()
  for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if v.status in ('rdv_planifie', 'devis_envoye', 'devis_en_revision', 'devis_signe') then
    raise exception 'La date de démarrage se confirme après le paiement de l''acompte' using errcode = '22023';
  end if;
  if v.status not in ('acompte_paye', 'planifie') then
    raise exception 'La date de démarrage ne peut plus être modifiée' using errcode = '22023';
  end if;
  v_start := app.chantier_start(p_date, p_time);
  update public.chantiers set start_at = v_start where id = p_chantier_id;

  if not exists (select 1 from public.chantier_work_slots w where w.chantier_id = p_chantier_id) then
    -- Jours de travaux prévus au devis signé (durée en jours), posés une fois.
    select (q.document #>> '{terms,duration_days}')::integer into v_days
    from public.quotes q
    where q.chantier_id = p_chantier_id and q.status = 'signe'
    order by q.version desc
    limit 1;
    insert into public.chantier_work_slots (chantier_id, artisan_id, starts_at, ends_at, created_by)
    select p_chantier_id, v.artisan_id,
      (d + p_time) at time zone 'Europe/Paris',
      (d + app.work_day_end(p_time)) at time zone 'Europe/Paris',
      auth.uid()
    from app.chantier_work_dates(p_date, coalesce(v_days, 1)) d;
  elsif v.start_at is not null and v.start_at is distinct from v_start
    and not exists (select 1 from public.chantier_work_slots w
                    where w.chantier_id = p_chantier_id and w.starts_at <= now()) then
    -- Nouvelle date : les jours de travaux suivent, à la même heure locale.
    v_shift := p_date - (v.start_at at time zone 'Europe/Paris')::date;
    update public.chantier_work_slots w
    set starts_at = ((w.starts_at at time zone 'Europe/Paris') + make_interval(days => v_shift))
                    at time zone 'Europe/Paris',
        ends_at = ((w.ends_at at time zone 'Europe/Paris') + make_interval(days => v_shift))
                  at time zone 'Europe/Paris'
    where w.chantier_id = p_chantier_id;
  end if;

  if v.status = 'acompte_paye' then
    perform public.transition_chantier(p_chantier_id, 'date_confirmee',
      jsonb_build_object('demarrage', v_start));
  elsif v.start_at is distinct from v_start then
    perform app.notify(v.particulier_id, 'demarrage_modifie', jsonb_build_object(
      'chantier_id', v.id,
      'titre', v.title,
      'artisan', app.artisan_display_name(v.artisan_id),
      'demarrage', v_start
    ));
  end if;
end;
$$;
revoke execute on function public.artisan_confirm_start(uuid, date, time) from public, anon;
grant execute on function public.artisan_confirm_start(uuid, date, time) to authenticated;
revoke execute on function app.work_day_end(time) from public, anon, authenticated;
revoke execute on function app.chantier_work_dates(date, integer) from public, anon, authenticated;
