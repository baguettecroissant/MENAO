-- Fiche d'appel de la secrétaire, lot 3 (F-276, ADR 0472).
--
-- Chaque appel pris par la secrétaire devient une ligne, même sans message : l'appelant, l'issue
-- (urgent, rendez-vous, message, démarchage, sans suite), un résumé en deux ou trois phrases,
-- quelques détails (métier, adresse, souhait) et la conversation écrite (jamais l'audio). Le
-- message ou le rendez-vous pris pendant l'appel s'y rattache par `call_id`. L'Edge Function
-- voice-assistant crée la ligne au premier message, puis la complète au rapport de fin d'appel
-- de Vapi (idempotent sur `call_id`). Lecture par le patron et le chef d'équipe ; « Traité » par
-- `secretary_call_done` ; chiffres de la semaine par `my_secretary_week`. Purge à 12 mois, comme
-- les messages.

-- ---------------------------------------------------------------------------
-- Appels
-- ---------------------------------------------------------------------------
create table public.secretary_calls (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  call_id text not null unique check (char_length(call_id) between 1 and 100),
  channel text not null default 'telephone' check (channel in ('essai', 'telephone')),
  -- Numéro à rappeler : celui du message, sinon celui de l'appel (présenté par l'opérateur).
  caller_phone text check (caller_phone ~ '^\+[1-9][0-9]{7,14}$'),
  caller_phone_captured boolean not null default false,
  caller_name text check (char_length(caller_name) between 1 and 80),
  city text check (char_length(city) between 1 and 100),
  started_at timestamptz not null default now(),
  duration_s integer check (duration_s between 0 and 86400),
  outcome text not null default 'sans_suite'
    check (outcome in ('urgent', 'rendez_vous', 'message', 'demarchage', 'sans_suite')),
  summary text check (char_length(summary) between 1 and 1000),
  -- Métier, adresse, souhait (textes courts), lus dans la conversation.
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  -- Tours de la conversation : [{ role: 'secretaire' | 'appelant', text }].
  transcript jsonb not null default '[]'::jsonb check (jsonb_typeof(transcript) = 'array'),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index secretary_calls_artisan_idx on public.secretary_calls (artisan_id, started_at desc);
alter table public.secretary_calls enable row level security;
revoke all on public.secretary_calls from anon;
-- Écriture : rôle service seulement (Edge Function voice-assistant) ; « Traité » par la fonction.
create policy "secretary_calls : lecture par le patron et le chef d'équipe"
  on public.secretary_calls for select to authenticated
  using (artisan_id = (select app.my_manager_artisan_id()));

-- Appels des messages déjà enregistrés : une ligne par appel, issue tirée des messages.
insert into public.secretary_calls (artisan_id, call_id, channel, caller_phone, caller_phone_captured,
  caller_name, city, started_at, outcome, done_at, created_at)
select distinct on (m.call_id)
  m.artisan_id, m.call_id, m.channel, m.caller_phone, m.caller_phone_captured, m.caller_name, m.city,
  first_value(m.created_at) over w,
  case
    when bool_or(m.urgent) over w then 'urgent'
    when bool_or(m.kind = 'rendez_vous') over w then 'rendez_vous'
    else 'message'
  end,
  case when bool_and(m.done_at is not null) over w then max(m.done_at) over w end,
  first_value(m.created_at) over w
from public.secretary_messages m
window w as (partition by m.call_id order by m.created_at
  rows between unbounded preceding and unbounded following)
order by m.call_id, m.created_at;

-- Le message rattaché à son appel.
alter table public.secretary_messages
  add constraint secretary_messages_call_id_fkey foreign key (call_id)
  references public.secretary_calls (call_id) on delete cascade;

-- Rang d'une issue : la plus forte l'emporte (même ordre que mergeCallOutcome de @menao/core).
create function app.secretary_outcome_rank(p_outcome text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_outcome
    when 'urgent' then 5 when 'rendez_vous' then 4 when 'message' then 3
    when 'demarchage' then 2 else 1 end
$$;
revoke execute on function app.secretary_outcome_rank(text) from public, anon, authenticated;

-- Purge : appels de plus de 12 mois (leurs messages partent avec eux).
create function app.purge_secretary_calls()
returns integer
language sql
security definer
set search_path = ''
as $$
  with d as (delete from public.secretary_calls where started_at < now() - interval '12 months' returning 1)
  select count(*)::int from d
$$;
revoke execute on function app.purge_secretary_calls() from public, anon, authenticated;
select cron.schedule('menao-purge-appels-secretaire', '57 3 * * *', 'select app.purge_secretary_calls()');

-- ---------------------------------------------------------------------------
-- Message ou rendez-vous : l'appel est créé (ou complété) avant le message
-- ---------------------------------------------------------------------------
create or replace function public.voice_secretary_record(
  p_artisan_id uuid,
  p_call_id text,
  p_kind text,
  p_caller_name text,
  p_caller_phone text,
  p_reason text,
  p_city text default null,
  p_urgent boolean default false,
  p_starts_at timestamptz default null,
  p_channel text default 'essai',
  p_caller_phone_captured boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(left(coalesce(p_caller_name, ''), 80));
  v_reason text := btrim(left(coalesce(p_reason, ''), 500));
  v_city text := nullif(btrim(left(coalesce(p_city, ''), 100)), '');
  v_settings public.secretary_settings;
  v_minutes int;
  v_end timestamptz;
  v_slot uuid;
  v_id uuid;
  v_user uuid;
  v_outcome text;
begin
  if p_kind not in ('message', 'rendez_vous') then
    raise exception 'Type inconnu' using errcode = '22023';
  end if;
  if coalesce(p_channel, '') not in ('essai', 'telephone') then
    raise exception 'Canal inconnu' using errcode = '22023';
  end if;
  if v_name = '' or v_reason = '' then
    raise exception 'Il manque le nom ou le motif.' using errcode = '22023';
  end if;
  if coalesce(p_caller_phone, '') !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Numéro de téléphone invalide.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.artisans where id = p_artisan_id and status = 'valide') then
    raise exception 'Artisan introuvable' using errcode = '22023';
  end if;
  if (select count(*) from public.secretary_messages where call_id = p_call_id) >= 3 then
    raise exception 'Trop de messages pour cet appel.' using errcode = '22023';
  end if;

  if p_kind = 'rendez_vous' then
    select * into v_settings from public.secretary_settings where artisan_id = p_artisan_id;
    if found and not v_settings.can_book then
      raise exception 'L''artisan ne prend pas de rendez-vous par sa secrétaire.' using errcode = '22023';
    end if;
    if exists (select 1 from public.secretary_messages where call_id = p_call_id and kind = 'rendez_vous') then
      raise exception 'Un rendez-vous est déjà pris pendant cet appel.' using errcode = '22023';
    end if;
    if p_starts_at is null or p_starts_at < now() + interval '1 hour' or p_starts_at > now() + interval '30 days' then
      raise exception 'Créneau invalide.' using errcode = '22023';
    end if;
    v_minutes := coalesce(v_settings.visit_minutes, 60);
    v_end := p_starts_at + make_interval(mins => v_minutes);
    -- Une réservation à la fois par artisan : pas de double rendez-vous sur le même créneau.
    perform pg_advisory_xact_lock(hashtextextended('secretaire:' || p_artisan_id::text, 0));
    if exists (
      select 1 from public.artisan_blocked_slots b
      where b.artisan_id = p_artisan_id and b.starts_at < v_end and b.ends_at > p_starts_at
    ) or exists (
      select 1 from public.appointments ap join public.chantiers c on c.id = ap.chantier_id
      where c.artisan_id = p_artisan_id and ap.status = 'planifie'
        and ap.starts_at < v_end and ap.starts_at + interval '1 hour' > p_starts_at
    ) or exists (
      select 1 from public.artisan_absences x
      where x.artisan_id = p_artisan_id
        and (p_starts_at at time zone 'Europe/Paris')::date between x.starts_on and x.ends_on
    ) then
      raise exception 'Créneau déjà pris.' using errcode = '22023';
    end if;
  end if;

  -- Fiche de l'appel (F-276) : créée au premier message, complétée ensuite ; l'issue la plus forte
  -- l'emporte. Le numéro du message (celui où rappeler) remplace celui de l'appel.
  v_outcome := case when coalesce(p_urgent, false) then 'urgent'
    when p_kind = 'rendez_vous' then 'rendez_vous' else 'message' end;
  insert into public.secretary_calls as c (artisan_id, call_id, channel, caller_phone,
    caller_phone_captured, caller_name, city, outcome)
  values (p_artisan_id, p_call_id, p_channel, p_caller_phone, coalesce(p_caller_phone_captured, false),
    v_name, v_city, v_outcome)
  on conflict (call_id) do update set
    caller_phone = excluded.caller_phone,
    caller_phone_captured = excluded.caller_phone_captured,
    caller_name = coalesce(c.caller_name, excluded.caller_name),
    city = coalesce(c.city, excluded.city),
    outcome = case when app.secretary_outcome_rank(excluded.outcome) > app.secretary_outcome_rank(c.outcome)
      then excluded.outcome else c.outcome end,
    -- Un nouveau message remet l'appel à traiter.
    done_at = null
  where c.artisan_id = excluded.artisan_id;
  if not found then
    raise exception 'Appel inconnu' using errcode = '22023';
  end if;

  if p_kind = 'rendez_vous' then
    insert into public.artisan_blocked_slots (artisan_id, starts_at, ends_at, label)
    values (p_artisan_id, p_starts_at, v_end, left('RDV pris par votre secrétaire : ' || v_name, 80))
    returning id into v_slot;
  end if;

  insert into public.secretary_messages (artisan_id, call_id, kind, caller_name, caller_phone, city, reason,
    urgent, appointment_at, blocked_slot_id, channel, caller_phone_captured)
  values (p_artisan_id, p_call_id, p_kind, v_name, p_caller_phone, v_city, v_reason, coalesce(p_urgent, false),
    case when p_kind = 'rendez_vous' then p_starts_at end, v_slot, p_channel, coalesce(p_caller_phone_captured, false))
  returning id into v_id;

  select a.user_id into v_user from public.artisans a where a.id = p_artisan_id;
  perform app.notify(v_user, 'secretaire_message', jsonb_build_object(
    'message_id', v_id, 'type', p_kind, 'prenom', split_part(v_name, ' ', 1), 'commune', v_city,
    'motif', left(v_reason, 160), 'urgent', coalesce(p_urgent, false),
    'rendez_vous', case when p_kind = 'rendez_vous' then p_starts_at end
  ));
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rapport de fin d'appel (Edge Function voice-assistant, rôle service)
-- ---------------------------------------------------------------------------
-- Idempotent sur `call_id` : un second rapport complète sans dédoubler. Le nom, la commune et le
-- numéro du message passent avant ceux de l'analyse ; l'issue la plus forte l'emporte.
create function public.voice_secretary_call_report(
  p_artisan_id uuid,
  p_call_id text,
  p_channel text,
  p_caller_phone text default null,
  p_caller_phone_captured boolean default false,
  p_started_at timestamptz default null,
  p_duration_s integer default null,
  p_outcome text default 'sans_suite',
  p_summary text default null,
  p_caller_name text default null,
  p_city text default null,
  p_details jsonb default '{}'::jsonb,
  p_transcript jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_phone text := case when coalesce(p_caller_phone, '') ~ '^\+[1-9][0-9]{7,14}$' then p_caller_phone end;
  v_details jsonb := coalesce(p_details, '{}'::jsonb);
  v_transcript jsonb := coalesce(p_transcript, '[]'::jsonb);
begin
  if coalesce(p_channel, '') not in ('essai', 'telephone') then
    raise exception 'Canal inconnu' using errcode = '22023';
  end if;
  if coalesce(p_outcome, '') not in ('urgent', 'rendez_vous', 'message', 'demarchage', 'sans_suite') then
    raise exception 'Issue inconnue' using errcode = '22023';
  end if;
  if coalesce(char_length(p_call_id), 0) not between 1 and 100 then
    raise exception 'Appel inconnu' using errcode = '22023';
  end if;
  if jsonb_typeof(v_details) <> 'object' or jsonb_typeof(v_transcript) <> 'array'
     or jsonb_array_length(v_transcript) > 200 or pg_column_size(v_details) + pg_column_size(v_transcript) > 300000 then
    raise exception 'Fiche d''appel invalide' using errcode = '22023';
  end if;
  if not exists (select 1 from public.artisans where id = p_artisan_id) then
    raise exception 'Artisan introuvable' using errcode = '22023';
  end if;

  insert into public.secretary_calls as c (artisan_id, call_id, channel, caller_phone, caller_phone_captured,
    caller_name, city, started_at, duration_s, outcome, summary, details, transcript)
  values (
    p_artisan_id, p_call_id, p_channel, v_phone, v_phone is not null and coalesce(p_caller_phone_captured, false),
    nullif(btrim(left(coalesce(p_caller_name, ''), 80)), ''), nullif(btrim(left(coalesce(p_city, ''), 100)), ''),
    coalesce(p_started_at, now()),
    case when p_duration_s is not null then greatest(0, least(p_duration_s, 86400)) end, p_outcome,
    nullif(btrim(left(coalesce(p_summary, ''), 1000)), ''), v_details, v_transcript
  )
  on conflict (call_id) do update set
    caller_phone = coalesce(c.caller_phone, excluded.caller_phone),
    caller_phone_captured = case when c.caller_phone is null then excluded.caller_phone_captured
      else c.caller_phone_captured end,
    caller_name = coalesce(c.caller_name, excluded.caller_name),
    city = coalesce(c.city, excluded.city),
    started_at = least(c.started_at, excluded.started_at),
    duration_s = coalesce(excluded.duration_s, c.duration_s),
    outcome = case when app.secretary_outcome_rank(excluded.outcome) > app.secretary_outcome_rank(c.outcome)
      then excluded.outcome else c.outcome end,
    summary = coalesce(excluded.summary, c.summary),
    details = c.details || excluded.details,
    transcript = case when jsonb_array_length(excluded.transcript) > 0 then excluded.transcript
      else c.transcript end
  where c.artisan_id = excluded.artisan_id
  returning id into v_id;
  if v_id is null then
    raise exception 'Appel inconnu' using errcode = '22023';
  end if;
  return v_id;
end;
$$;
revoke execute on function public.voice_secretary_call_report(uuid, text, text, text, boolean, timestamptz,
  integer, text, text, text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.voice_secretary_call_report(uuid, text, text, text, boolean, timestamptz,
  integer, text, text, text, text, jsonb, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Pour l'artisan : « Traité » et chiffres de la semaine (patron et chef d'équipe)
-- ---------------------------------------------------------------------------
-- Appel traité (ou remis à traiter), avec ses messages.
create function public.secretary_call_done(p_id uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_call public.secretary_calls;
begin
  update public.secretary_calls
  set done_at = case when p_done then coalesce(done_at, now()) end
  where id = p_id and artisan_id = app.my_manager_artisan_id()
  returning * into v_call;
  if not found then
    raise exception 'Appel introuvable' using errcode = '42501';
  end if;
  update public.secretary_messages
  set done_at = case when p_done then coalesce(done_at, now()) end
  where call_id = v_call.call_id and artisan_id = v_call.artisan_id;
end;
$$;
revoke execute on function public.secretary_call_done(uuid, boolean) from public, anon;
grant execute on function public.secretary_call_done(uuid, boolean) to authenticated;

-- Semaine en cours (lundi, heure de Paris), vrais appels seulement (pas les essais) : appels pris,
-- rendez-vous posés, démarchages écartés.
create function public.my_secretary_week()
returns table (appels integer, rendez_vous integer, demarchages integer)
language sql
stable
security definer
set search_path = ''
as $$
  with bounds as (
    select app.my_manager_artisan_id() as artisan_id,
      date_trunc('week', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris' as since
  )
  select
    (select count(*)::int from public.secretary_calls c, bounds b
      where c.artisan_id = b.artisan_id and c.channel = 'telephone' and c.started_at >= b.since),
    (select count(*)::int from public.secretary_messages m, bounds b
      where m.artisan_id = b.artisan_id and m.channel = 'telephone' and m.kind = 'rendez_vous'
        and m.created_at >= b.since),
    (select count(*)::int from public.secretary_calls c, bounds b
      where c.artisan_id = b.artisan_id and c.channel = 'telephone' and c.outcome = 'demarchage'
        and c.started_at >= b.since)
$$;
revoke execute on function public.my_secretary_week() from public, anon;
grant execute on function public.my_secretary_week() to authenticated;
