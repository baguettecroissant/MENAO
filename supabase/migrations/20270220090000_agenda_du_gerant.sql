-- Agenda : « Toute l'entreprise » et « Mes rendez-vous » (F-493, ADR 0654).
--
-- Un rendez-vous personnel du patron peut rester à lui seul : ni le chef d'équipe ni l'ouvrier ne le
-- voient, et son heure reste prise pour les créneaux proposés aux clients et pour l'assistante.

alter table public.artisan_blocked_slots
  add column prive boolean not null default false;
comment on column public.artisan_blocked_slots.prive is
  'Vu du patron seulement (F-493) ; l''heure reste prise pour toute l''entreprise.';

-- Un ouvrier voit ses chantiers, pas les créneaux personnels du patron ; un chef d'équipe voit ceux
-- que le patron n'a pas gardés pour lui.
drop policy "artisan_blocked_slots : lecture par l'artisan" on public.artisan_blocked_slots;
create policy "artisan_blocked_slots : lecture par l'encadrement"
  on public.artisan_blocked_slots for select to authenticated
  using (
    artisan_id = (select app.my_manager_artisan_id())
    and (not prive or artisan_id = (select app.my_owned_artisan_id()))
  );

-- Un paramètre de plus : l'ancienne signature disparaît, les appels qui l'ignorent restent valables.
drop function public.save_artisan_blocked_slot(date, time, time, text, text, date, uuid);
create function public.save_artisan_blocked_slot(p_date date, p_start time without time zone, p_end time without time zone, p_label text DEFAULT NULL::text, p_place text DEFAULT NULL::text, p_repeat_until date DEFAULT NULL::date, p_id uuid DEFAULT NULL::uuid, p_prive boolean DEFAULT NULL::boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_artisan uuid := app.my_manager_artisan_id();
  v_label text := nullif(btrim(p_label), '');
  v_place text := nullif(btrim(p_place), '');
  v_patron boolean := app.my_owned_artisan_id() is not null;
  -- Non dit à l'ajout (ancienne application, assistante) : gardé pour lui dès qu'il a une équipe.
  v_equipe boolean := exists (select 1 from public.artisan_members m where m.artisan_id = app.my_owned_artisan_id());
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
    insert into public.artisan_blocked_slots (artisan_id, starts_at, ends_at, label, place, repeat_until, prive)
    values (v_artisan, v_start, v_end, v_label, v_place, p_repeat_until, v_patron and coalesce(p_prive, v_equipe))
    returning id into v_id;
  else
    update public.artisan_blocked_slots
    set starts_at = v_start, ends_at = v_end, label = v_label, place = v_place,
        repeat_until = p_repeat_until,
        -- Non dit (ancienne application, déplacement) : inchangé. Seul le patron en décide.
        prive = case when v_patron then coalesce(p_prive, prive) else prive end
    where id = p_id and artisan_id = v_artisan and (v_patron or not prive)
    returning id into v_id;
    if v_id is null then
      raise exception 'Créneau introuvable' using errcode = '42501';
    end if;
  end if;
  return v_id;
end;
$function$;
revoke all on function public.save_artisan_blocked_slot(date, time, time, text, text, date, uuid, boolean) from public, anon;
grant execute on function public.save_artisan_blocked_slot(date, time, time, text, text, date, uuid, boolean) to authenticated;

CREATE OR REPLACE FUNCTION public.delete_artisan_blocked_slot(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.artisan_blocked_slots where id = p_id and artisan_id = app.my_manager_artisan_id()
    and (not prive or artisan_id = app.my_owned_artisan_id());
  if not found then
    raise exception 'Créneau introuvable' using errcode = '42501';
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.skip_artisan_blocked_slot_day(p_id uuid, p_day date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  b public.artisan_blocked_slots;
  v_first date;
begin
  select * into b from public.artisan_blocked_slots
  where id = p_id and artisan_id = app.my_manager_artisan_id()
    and (not prive or artisan_id = app.my_owned_artisan_id())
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
$function$;

-- L'assistante parle aussi aux chefs d'équipe, et le lien d'agenda se partage : l'heure, sans le
-- motif ni le lieu.
CREATE OR REPLACE FUNCTION app.assistant_agenda_rows(p_artisan uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'chantiers', coalesce((select jsonb_agg(jsonb_build_object('chantier_id', c.id, 'status', c.status, 'title', c.title,
        'code_postal', c.code_postal, 'ville_nom', c.ville_nom, 'start_at', c.start_at,
        'visite', (select a.starts_at from public.appointments a where a.chantier_id = c.id and a.status = 'planifie'
          order by a.starts_at desc limit 1),
        'visite_min', (select a.duration_minutes from public.appointments a where a.chantier_id = c.id and a.status = 'planifie'
          order by a.starts_at desc limit 1),
        'equipe', (select coalesce(jsonb_agg(t.user_id), '[]'::jsonb) from public.chantier_assignments t where t.chantier_id = c.id)))
      from public.chantiers c where c.artisan_id = p_artisan
        and c.status not in ('annule', 'devis_refuse', 'cloture')), '[]'::jsonb),
    'travaux', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'chantier_id', w.chantier_id,
        'starts_at', w.starts_at, 'ends_at', w.ends_at))
      from public.chantier_work_slots w join public.chantiers c on c.id = w.chantier_id
      where w.artisan_id = p_artisan and c.status <> 'annule' and w.ends_at > now() - interval '1 day'), '[]'::jsonb),
    'bloques', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'starts_at', b.starts_at, 'ends_at', b.ends_at,
        'label', case when not b.prive then b.label end, 'place', case when not b.prive then b.place end, 'repeat_until', b.repeat_until, 'skipped_dates', b.skipped_dates))
      from public.artisan_blocked_slots b where b.artisan_id = p_artisan
        and (b.ends_at > now() or b.repeat_until >= current_date)), '[]'::jsonb),
    'telephone', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'starts_at', e.starts_at, 'ends_at', e.ends_at))
      from public.artisan_external_busy e where e.artisan_id = p_artisan and e.ends_at > now()), '[]'::jsonb),
    -- Proposés aux clients, ou réservés par ce qui est prêt ou va partir.
    'proposes', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'request_id', x.request_id, 'slots', x.slots))
      from (
        select ap.id, ap.request_id, to_jsonb(ap.slots) as slots from public.appointment_proposals ap
        where ap.artisan_id = p_artisan and ap.status = 'proposee' and ap.created_at > now() - interval '14 days'
        union all
        select o.id, o.request_id, o.args -> 'creneaux' from public.assistant_preparations o
        where o.artisan_id = p_artisan and o.geste = 'creneaux' and o.statut in ('prete', 'programmee')
          and jsonb_typeof(o.args -> 'creneaux') = 'array') x), '[]'::jsonb),
    'horaires', coalesce((select jsonb_agg(jsonb_build_object('weekday', h.weekday,
        'start', to_char(h.start_time, 'HH24:MI'), 'end', to_char(h.end_time, 'HH24:MI')))
      from public.artisan_hours h where h.artisan_id = p_artisan), '[]'::jsonb),
    'absences', coalesce((select jsonb_agg(jsonb_build_object('starts_on', b.starts_on, 'ends_on', b.ends_on))
      from public.artisan_absences b where b.artisan_id = p_artisan and b.ends_on >= current_date), '[]'::jsonb))
$function$;

CREATE OR REPLACE FUNCTION public.artisan_calendar_events(p_token text)
 RETURNS TABLE(kind text, item_id uuid, chantier_id uuid, starts_at timestamp with time zone, ends_at timestamp with time zone, starts_on date, ends_on date, title text, place text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  select 'creneau'::text, o.id, null::uuid, o.starts_at, o.ends_at, null::date, null::date,
    case when not b.prive then o.label end, case when not b.prive then o.place end
  from app.blocked_slot_occurrences(v_artisan, v_since, now() + interval '400 days') o
  join public.artisan_blocked_slots b on b.id = o.id
  union all
  select 'absence'::text, a.id, null::uuid, null::timestamptz, null::timestamptz, a.starts_on, a.ends_on, a.label,
    null::text
  from public.artisan_absences a
  where a.artisan_id = v_artisan and a.ends_on >= (v_since at time zone 'Europe/Paris')::date;
end;
$function$;
