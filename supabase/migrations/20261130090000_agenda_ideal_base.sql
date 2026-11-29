-- Agenda idéal, lot 89a (F-200, ADR 0400) : la base de l'agenda.
-- 1. Les visites ont une vraie durée (60 minutes par défaut, comme avant).
-- 2. Un chantier se planifie sur plusieurs jours : une plage horaire par jour de travaux.
-- 3. Les créneaux bloqués (« perso / bureau ») ont un lieu, se modifient et se répètent chaque
--    semaine jusqu'à une date.
-- L'abonnement .ics et l'agenda lu par la secrétaire (Manon) tiennent compte des trois.

-- ---------------------------------------------------------------------------
-- 1. Durée des visites
-- ---------------------------------------------------------------------------
alter table public.appointments
  add column duration_minutes smallint not null default 60
  check (duration_minutes between 15 and 480);

-- Heure et durée d'une visite planifiée (glisser-déposer, allonger dans l'agenda). Le client est
-- prévenu par la notification existante quand l'heure change (app.notify_appointment_moved).
create function public.artisan_update_appointment(p_chantier_id uuid, p_date date, p_time time,
  p_duration_minutes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.chantier_status;
  v_start timestamptz;
begin
  select status into v_status from public.chantiers
  where id = p_chantier_id and artisan_id = app.my_manager_artisan_id()
  for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if v_status <> 'rdv_planifie' then
    raise exception 'Le rendez-vous ne peut plus être modifié' using errcode = '22023';
  end if;
  if p_duration_minutes is null or p_duration_minutes not between 15 and 480 then
    raise exception 'Une visite dure de 15 minutes à 8 heures' using errcode = '22023';
  end if;
  v_start := app.appointment_start(p_date, p_time);
  update public.appointments
  set duration_minutes = p_duration_minutes,
      reminder_sent_at = case when starts_at = v_start then reminder_sent_at end,
      starts_at = v_start
  where chantier_id = p_chantier_id and status = 'planifie';
  if not found then
    raise exception 'Le rendez-vous ne peut plus être modifié' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function public.artisan_update_appointment(uuid, date, time, integer) from public, anon;
grant execute on function public.artisan_update_appointment(uuid, date, time, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Jours de travaux d'un chantier
-- ---------------------------------------------------------------------------
create table public.chantier_work_slots (
  id uuid primary key default gen_random_uuid(),
  chantier_id uuid not null references public.chantiers (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '16 hours')
);
create index chantier_work_slots_chantier_idx on public.chantier_work_slots (chantier_id, starts_at);
create index chantier_work_slots_artisan_idx on public.chantier_work_slots (artisan_id, starts_at);
create trigger chantier_work_slots_set_updated_at before update on public.chantier_work_slots
  for each row execute function app.set_updated_at();

alter table public.chantier_work_slots enable row level security;
revoke all on public.chantier_work_slots from anon, authenticated;
grant select on public.chantier_work_slots to authenticated;
-- L'entreprise (patron, chef, ouvrier attribué au chantier), le client du chantier (ses dates de
-- travaux) et l'équipe MENAO (litiges). Écriture par les fonctions ci-dessous seulement.
create policy "chantier_work_slots : lecture par l'entreprise, le client ou l'équipe MENAO"
  on public.chantier_work_slots for select to authenticated
  using (
    (artisan_id = (select app.my_artisan_id()) and app.can_see_chantier(chantier_id, artisan_id))
    or exists (select 1 from public.chantiers c
               where c.id = chantier_work_slots.chantier_id and c.particulier_id = (select auth.uid()))
    or (select app.is_staff())
  );

-- Ajoute (p_id absent) ou modifie un jour de travaux : patron ou chef d'équipe.
create function public.artisan_save_work_slot(p_chantier_id uuid, p_date date, p_start time,
  p_end time, p_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
  v_status public.chantier_status;
  v_start timestamptz;
  v_end timestamptz;
  v_id uuid;
begin
  if v_artisan is null then
    raise exception 'Fiche artisan introuvable' using errcode = '42501';
  end if;
  select status into v_status from public.chantiers
  where id = p_chantier_id and artisan_id = v_artisan;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if v_status in ('annule', 'cloture', 'devis_refuse') then
    raise exception 'Ce chantier ne se planifie plus' using errcode = '22023';
  end if;
  if p_date is null or p_start is null or p_end is null then
    raise exception 'Indiquez le jour et les heures de travaux' using errcode = '22023';
  end if;
  if p_end <= p_start then
    raise exception 'L''heure de fin doit suivre l''heure de début' using errcode = '22023';
  end if;
  v_start := (p_date + p_start) at time zone 'Europe/Paris';
  v_end := (p_date + p_end) at time zone 'Europe/Paris';
  if v_end - v_start > interval '16 hours' then
    raise exception 'Une journée de travaux dure au plus 16 heures' using errcode = '22023';
  end if;
  if v_end <= now() then
    raise exception 'Ce jour de travaux est déjà passé' using errcode = '22023';
  end if;
  if v_start > now() + interval '365 days' then
    raise exception 'Un chantier se planifie au plus un an à l''avance' using errcode = '22023';
  end if;
  if p_id is null then
    if (select count(*) from public.chantier_work_slots w
        where w.chantier_id = p_chantier_id and w.ends_at > now()) >= 120 then
      raise exception 'Cent vingt jours de travaux à venir au plus' using errcode = '22023';
    end if;
    insert into public.chantier_work_slots (chantier_id, artisan_id, starts_at, ends_at, created_by)
    values (p_chantier_id, v_artisan, v_start, v_end, auth.uid())
    returning id into v_id;
  else
    update public.chantier_work_slots set starts_at = v_start, ends_at = v_end
    where id = p_id and chantier_id = p_chantier_id and artisan_id = v_artisan
    returning id into v_id;
    if v_id is null then
      raise exception 'Jour de travaux introuvable' using errcode = '42501';
    end if;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.artisan_save_work_slot(uuid, date, time, time, uuid) from public, anon;
grant execute on function public.artisan_save_work_slot(uuid, date, time, time, uuid) to authenticated;

-- Plusieurs jours d'un coup, mêmes horaires (« du 8 au 10 déc. 8 h – 17 h ») : 60 jours au plus.
create function public.artisan_plan_work_days(p_chantier_id uuid, p_days date[], p_start time,
  p_end time)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date;
  v_count integer := 0;
begin
  if p_days is null or cardinality(p_days) = 0 then
    raise exception 'Choisissez au moins un jour' using errcode = '22023';
  end if;
  if cardinality(p_days) > 60 then
    raise exception 'Soixante jours au plus à la fois' using errcode = '22023';
  end if;
  for v_day in select distinct d from unnest(p_days) d where d is not null order by d loop
    perform public.artisan_save_work_slot(p_chantier_id, v_day, p_start, p_end);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke execute on function public.artisan_plan_work_days(uuid, date[], time, time) from public, anon;
grant execute on function public.artisan_plan_work_days(uuid, date[], time, time) to authenticated;

create function public.artisan_delete_work_slot(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.chantier_work_slots where id = p_id and artisan_id = app.my_manager_artisan_id();
  if not found then
    raise exception 'Jour de travaux introuvable' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.artisan_delete_work_slot(uuid) from public, anon;
grant execute on function public.artisan_delete_work_slot(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Créneaux « perso / bureau » : lieu, modification, répétition chaque semaine
-- ---------------------------------------------------------------------------
alter table public.artisan_blocked_slots
  add column place text check (char_length(place) between 1 and 120),
  add column repeat_until date;

-- Ajoute (p_id absent) ou modifie un créneau : patron ou chef d'équipe. Mêmes contrôles que
-- add_artisan_blocked_slot, plus le lieu (120 caractères) et la répétition (un an au plus).
create function public.save_artisan_blocked_slot(p_date date, p_start time, p_end time,
  p_label text default null, p_place text default null, p_repeat_until date default null,
  p_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
  v_label text := nullif(btrim(p_label), '');
  v_place text := nullif(btrim(p_place), '');
  v_start timestamptz;
  v_end timestamptz;
  v_id uuid;
begin
  if v_artisan is null then
    raise exception 'Fiche artisan introuvable' using errcode = '42501';
  end if;
  if p_date is null or p_start is null or p_end is null then
    raise exception 'Indiquez la date et les heures du créneau' using errcode = '22023';
  end if;
  if p_end <= p_start then
    raise exception 'L''heure de fin doit suivre l''heure de début' using errcode = '22023';
  end if;
  v_start := (p_date + p_start) at time zone 'Europe/Paris';
  v_end := (p_date + p_end) at time zone 'Europe/Paris';
  if v_end <= now() and (p_repeat_until is null or p_repeat_until < (now() at time zone 'Europe/Paris')::date) then
    raise exception 'Ce créneau est déjà passé' using errcode = '22023';
  end if;
  if v_start > now() + interval '365 days' then
    raise exception 'Un créneau se bloque au plus un an à l''avance' using errcode = '22023';
  end if;
  if char_length(v_label) > 80 then
    raise exception 'Motif trop long (80 caractères au plus)' using errcode = '22023';
  end if;
  if char_length(v_place) > 120 then
    raise exception 'Lieu trop long (120 caractères au plus)' using errcode = '22023';
  end if;
  if p_repeat_until is not null and (p_repeat_until < p_date or p_repeat_until > p_date + 365) then
    raise exception 'La répétition s''arrête entre le premier jour et un an plus tard' using errcode = '22023';
  end if;
  if p_id is null then
    if (select count(*) from public.artisan_blocked_slots b
        where b.artisan_id = v_artisan and b.ends_at > now()) >= 200 then
      raise exception 'Deux cents créneaux bloqués à venir au plus' using errcode = '22023';
    end if;
    insert into public.artisan_blocked_slots (artisan_id, starts_at, ends_at, label, place, repeat_until)
    values (v_artisan, v_start, v_end, v_label, v_place, p_repeat_until)
    returning id into v_id;
  else
    update public.artisan_blocked_slots
    set starts_at = v_start, ends_at = v_end, label = v_label, place = v_place,
        repeat_until = p_repeat_until
    where id = p_id and artisan_id = v_artisan
    returning id into v_id;
    if v_id is null then
      raise exception 'Créneau introuvable' using errcode = '42501';
    end if;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.save_artisan_blocked_slot(date, time, time, text, text, date, uuid) from public, anon;
grant execute on function public.save_artisan_blocked_slot(date, time, time, text, text, date, uuid) to authenticated;

-- Occurrences des créneaux d'un artisan qui touchent une période (répétition chaque semaine à la
-- même heure de Paris, changement d'heure compris).
create function app.blocked_slot_occurrences(p_artisan_id uuid, p_from timestamptz, p_to timestamptz)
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
$$;
revoke execute on function app.blocked_slot_occurrences(uuid, timestamptz, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Abonnement .ics : durée des visites, jours de travaux, créneaux répétés
-- ---------------------------------------------------------------------------
create or replace function public.artisan_calendar_events(p_token text)
returns table (kind text, item_id uuid, chantier_id uuid, starts_at timestamptz, ends_at timestamptz,
  starts_on date, ends_on date, title text, place text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_artisan uuid;
  v_since timestamptz := now() - interval '60 days';
begin
  if p_token ~ '^[0-9a-f]{48}$' then
    select f.artisan_id into v_artisan from public.artisan_calendar_feeds f where f.token = p_token;
  end if;
  if v_artisan is null then
    raise exception 'Lien d''abonnement inconnu' using errcode = 'PT404';
  end if;
  update public.artisan_calendar_feeds f set last_read_at = now()
  where f.artisan_id = v_artisan and (f.last_read_at is null or f.last_read_at < now() - interval '15 minutes');

  return query
  select 'visite'::text, ap.id, c.id, ap.starts_at, ap.starts_at + make_interval(mins => ap.duration_minutes),
    null::date, null::date, c.title, nullif(concat_ws(' ', c.code_postal, c.ville_nom), '')
  from public.chantiers c
  join public.appointments ap on ap.chantier_id = c.id and ap.status = 'planifie'
  where c.artisan_id = v_artisan and c.status <> 'annule' and ap.starts_at >= v_since
  union all
  -- Démarrage : seulement pour un chantier sans jours de travaux.
  select 'demarrage'::text, c.id, c.id, c.start_at, null::timestamptz, null::date, null::date, c.title,
    nullif(concat_ws(' ', c.code_postal, c.ville_nom), '')
  from public.chantiers c
  where c.artisan_id = v_artisan and c.status <> 'annule' and c.start_at >= v_since
    and not exists (select 1 from public.chantier_work_slots w where w.chantier_id = c.id)
  union all
  select 'chantier'::text, w.id, c.id, w.starts_at, w.ends_at, null::date, null::date, c.title,
    nullif(concat_ws(' ', c.code_postal, c.ville_nom), '')
  from public.chantier_work_slots w
  join public.chantiers c on c.id = w.chantier_id
  where w.artisan_id = v_artisan and c.status <> 'annule' and w.ends_at >= v_since
  union all
  select 'creneau'::text, o.id, null::uuid, o.starts_at, o.ends_at, null::date, null::date, o.label, o.place
  from app.blocked_slot_occurrences(v_artisan, v_since, now() + interval '400 days') o
  union all
  select 'absence'::text, a.id, null::uuid, null::timestamptz, null::timestamptz, a.starts_on, a.ends_on, a.label,
    null::text
  from public.artisan_absences a
  where a.artisan_id = v_artisan and a.ends_on >= (v_since at time zone 'Europe/Paris')::date;
end;
$$;

-- ---------------------------------------------------------------------------
-- Agenda lu par la secrétaire : visites à leur vraie durée, jours de travaux, créneaux répétés
-- ---------------------------------------------------------------------------
create or replace function public.voice_secretary_agenda(p_artisan_id uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'horaires', coalesce((
      select jsonb_agg(jsonb_build_object('weekday', h.weekday, 'start', to_char(h.start_time, 'HH24:MI'),
        'end', to_char(h.end_time, 'HH24:MI')))
      from public.artisan_hours h where h.artisan_id = p_artisan_id
    ), '[]'::jsonb),
    'absences', coalesce((
      select jsonb_agg(jsonb_build_object('startsOn', x.starts_on, 'endsOn', x.ends_on))
      from public.artisan_absences x
      where x.artisan_id = p_artisan_id and x.ends_on >= p_from::date
    ), '[]'::jsonb),
    'occupe', coalesce((
      select jsonb_agg(jsonb_build_object('debut', o.debut, 'fin', o.fin))
      from (
        select b.starts_at as debut, b.ends_at as fin
        from app.blocked_slot_occurrences(p_artisan_id, p_from, p_to) b
        union all
        select ap.starts_at, ap.starts_at + make_interval(mins => ap.duration_minutes)
        from public.appointments ap
        join public.chantiers c on c.id = ap.chantier_id
        where c.artisan_id = p_artisan_id and ap.status = 'planifie'
          and ap.starts_at between p_from - interval '8 hours' and p_to
        union all
        select w.starts_at, w.ends_at
        from public.chantier_work_slots w
        join public.chantiers c on c.id = w.chantier_id
        where w.artisan_id = p_artisan_id and c.status <> 'annule'
          and w.ends_at > p_from and w.starts_at < p_to
      ) o
    ), '[]'::jsonb)
  )
$$;
