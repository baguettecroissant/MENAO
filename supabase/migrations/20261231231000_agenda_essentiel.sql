-- Lot 2 de la refonte de l'espace artisan (F-323, ADR 0509) : agenda essentiel.
-- 1. Un créneau répété perd un seul jour (« ce jour seulement ») sans supprimer la série.
-- 2. Une visite se fixe aussi pour un client du carnet (chantier « client », hors MENAO).

-- ---------------------------------------------------------------------------
-- 1. Jours retirés d'une série
-- ---------------------------------------------------------------------------
alter table public.artisan_blocked_slots
  add column skipped_dates date[] not null default '{}';

create or replace function app.blocked_slot_occurrences(p_artisan_id uuid, p_from timestamptz, p_to timestamptz)
returns table (id uuid, starts_at timestamptz, ends_at timestamptz, label text, place text)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, o.starts_at, o.starts_at + (b.ends_at - b.starts_at), b.label, b.place
  from public.artisan_blocked_slots b
  cross join lateral (
    select (((b.starts_at at time zone 'Europe/Paris')::date + 7 * k)
            + (b.starts_at at time zone 'Europe/Paris')::time) at time zone 'Europe/Paris' as starts_at
    from generate_series(0, coalesce(
      (b.repeat_until - (b.starts_at at time zone 'Europe/Paris')::date) / 7, 0)) k
  ) o
  where b.artisan_id = p_artisan_id
    and o.starts_at < p_to
    and o.starts_at + (b.ends_at - b.starts_at) > p_from
    and not ((o.starts_at at time zone 'Europe/Paris')::date = any (b.skipped_dates))
$$;
revoke execute on function app.blocked_slot_occurrences(uuid, timestamptz, timestamptz) from public, anon, authenticated;

/** Retire un jour d'un créneau répété (les autres semaines restent). */
create function public.skip_artisan_blocked_slot_day(p_id uuid, p_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.artisan_blocked_slots;
  v_first date;
begin
  select * into b from public.artisan_blocked_slots
  where id = p_id and artisan_id = app.my_artisan_id()
  for update;
  if not found then
    raise exception 'Créneau introuvable' using errcode = '42501';
  end if;
  v_first := (b.starts_at at time zone 'Europe/Paris')::date;
  if b.repeat_until is null or p_day is null or p_day < v_first or p_day > b.repeat_until
     or (p_day - v_first) % 7 <> 0 then
    raise exception 'Ce jour ne fait pas partie de la série' using errcode = '22023';
  end if;
  update public.artisan_blocked_slots
  set skipped_dates = (select array_agg(distinct d order by d) from unnest(skipped_dates || p_day) d),
      updated_at = now()
  where id = p_id;
end;
$$;
revoke execute on function public.skip_artisan_blocked_slot_day(uuid, date) from public, anon;
grant execute on function public.skip_artisan_blocked_slot_day(uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Visite pour un client du carnet
-- ---------------------------------------------------------------------------
/**
 * Fixe la visite d'un chantier « client » (créé depuis le carnet, ADR 0480) : le client n'est pas
 * sur MENAO, rien ne lui est envoyé. Ensuite, la visite se déplace comme les autres
 * (artisan_update_appointment).
 */
create function public.artisan_plan_client_visit(p_chantier_id uuid, p_date date, p_time time,
  p_duration_minutes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
begin
  select * into c from public.chantiers
  where id = p_chantier_id and artisan_id = app.my_manager_artisan_id()
  for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if c.origin <> 'client' or c.status <> 'rdv_planifie' then
    raise exception 'La visite de ce chantier se fixe depuis sa demande' using errcode = '22023';
  end if;
  if p_duration_minutes is null or p_duration_minutes not between 15 and 480 then
    raise exception 'Une visite dure de 15 minutes à 8 heures' using errcode = '22023';
  end if;
  if exists (select 1 from public.appointments a where a.chantier_id = c.id and a.status = 'planifie') then
    raise exception 'Une visite est déjà prévue : déplacez-la' using errcode = '22023';
  end if;
  insert into public.appointments (chantier_id, starts_at, duration_minutes)
  values (c.id, app.appointment_start(p_date, p_time), p_duration_minutes);
end;
$$;
revoke execute on function public.artisan_plan_client_visit(uuid, date, time, integer) from public, anon;
grant execute on function public.artisan_plan_client_visit(uuid, date, time, integer) to authenticated;
