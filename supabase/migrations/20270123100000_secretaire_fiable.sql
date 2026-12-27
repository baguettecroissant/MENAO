-- Secrétaire au téléphone : plus aucun appel perdu, un agenda fiable (F-423, ADR 0591).
--
-- 1. Un seul calcul des plages occupées, pour proposer un créneau comme pour le réserver : créneaux
--    bloqués (répétés compris), visites à leur vraie durée, jours de travaux, calendrier du
--    téléphone et créneaux déjà proposés à d'autres clients. Un rendez-vous tient dans les horaires.
-- 2. Tout appel laisse une trace : en pause, hors formule ou raccroché avant de parler, il devient
--    « à rappeler » ; un appel utile sans message enregistré prévient l'artisan.
-- 3. L'adresse de la visite va dans l'agenda ; un rendez-vous d'essai s'efface le lendemain.
-- 4. La nuit (22 h à 7 h), une urgence prévient l'artisan sans faire sonner, sauf s'il le demande.

-- ---------------------------------------------------------------------------
-- Appels : issue « manque » (à rappeler) et alerte envoyée une seule fois
-- ---------------------------------------------------------------------------
alter table public.secretary_calls drop constraint secretary_calls_outcome_check;
alter table public.secretary_calls add constraint secretary_calls_outcome_check
  check (outcome in ('urgent', 'rendez_vous', 'message', 'demarchage', 'manque', 'sans_suite'));
alter table public.secretary_calls add column alerted_at timestamptz;

create or replace function app.secretary_outcome_rank(p_outcome text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_outcome
    when 'urgent' then 6 when 'rendez_vous' then 5 when 'message' then 4
    when 'demarchage' then 3 when 'manque' then 2 else 1 end
$$;

-- ---------------------------------------------------------------------------
-- Agenda : une seule lecture des plages occupées
-- ---------------------------------------------------------------------------
create function app.artisan_busy(p_artisan_id uuid, p_from timestamptz, p_to timestamptz)
returns table (debut timestamptz, fin timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select b.starts_at, b.ends_at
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
  union all
  -- Calendrier du téléphone (ADR 0203) : l'agenda promet que ces plages ne sont plus proposées.
  select e.starts_at, e.ends_at
  from public.artisan_external_busy e
  where e.artisan_id = p_artisan_id and e.ends_at > p_from and e.starts_at < p_to
  union all
  -- Créneaux proposés depuis moins de deux semaines à un client qui n'a pas encore choisi : pour une
  -- demande, ou dans une conversation (la dernière proposition seulement).
  select s.at, s.at + interval '1 hour'
  from public.appointment_proposals p
  cross join lateral unnest(p.slots) as s (at)
  where p.artisan_id = p_artisan_id and p.status = 'proposee' and p.created_at > now() - interval '14 days'
    and s.at > p_from - interval '1 hour' and s.at < p_to
  union all
  select s.at, s.at + interval '1 hour'
  from (
    select distinct on (m.chantier_id) m.slots, m.chosen_slot
    from public.messages m
    join public.chantiers c on c.id = m.chantier_id
    where c.artisan_id = p_artisan_id and m.kind = 'creneaux' and m.hidden_at is null
      and m.created_at > now() - interval '14 days'
    order by m.chantier_id, m.created_at desc
  ) latest
  cross join lateral unnest(latest.slots) as s (at)
  where latest.chosen_slot is null and s.at > p_from - interval '1 hour' and s.at < p_to
$$;
revoke execute on function app.artisan_busy(uuid, timestamptz, timestamptz) from public, anon, authenticated;

-- Un rendez-vous peut-il se poser là ? Même règle que les créneaux proposés : dans les horaires,
-- hors congés, sur une plage libre. Une heure d'avance (deux à la proposition) : l'appel dure.
create function app.secretary_slot_free(p_artisan_id uuid, p_starts_at timestamptz, p_minutes integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with v as (
    select p_starts_at at time zone 'Europe/Paris' as local,
      p_starts_at + make_interval(mins => p_minutes) as ends_at
  )
  select exists (
      select 1 from public.artisan_hours h, v
      where h.artisan_id = p_artisan_id and h.weekday = extract(isodow from v.local)
        and h.start_time <= v.local::time
        and v.local::date + h.end_time >= v.local + make_interval(mins => p_minutes)
    )
    and not exists (
      select 1 from public.artisan_absences x, v
      where x.artisan_id = p_artisan_id and v.local::date between x.starts_on and x.ends_on
    )
    and not exists (
      select 1 from v cross join lateral app.artisan_busy(p_artisan_id, p_starts_at, v.ends_at) o
      where o.debut < v.ends_at and o.fin > p_starts_at
    )
$$;
revoke execute on function app.secretary_slot_free(uuid, timestamptz, integer) from public, anon, authenticated;

create or replace function public.voice_secretary_agenda(
  p_artisan_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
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
      from app.artisan_busy(p_artisan_id, p_from, p_to) o
    ), '[]'::jsonb)
  )
$$;

-- Lieu écrit dans l'agenda (« Itinéraire ») : l'adresse et la commune, ou la commune seule.
create function app.secretary_place(p_address text, p_city text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(left(concat_ws(', ', nullif(btrim(p_address), ''),
    case when position(lower(btrim(coalesce(p_city, ''))) in lower(coalesce(p_address, ''))) = 0
      then nullif(btrim(p_city), '') end), 120)), '')
$$;
revoke execute on function app.secretary_place(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Message ou rendez-vous pris pendant l'appel
-- ---------------------------------------------------------------------------
-- En plus : l'adresse de la visite (dans l'agenda et sur la fiche), la même demande renvoyée par
-- Vapi ou répétée par le modèle ne crée rien de plus, une urgence passe toujours, et un rendez-vous
-- d'essai se reconnaît dans l'agenda.
drop function public.voice_secretary_record(uuid, text, text, text, text, text, text, boolean, timestamptz, text, boolean);
create function public.voice_secretary_record(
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
  p_caller_phone_captured boolean default false,
  p_address text default null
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
  v_address text := nullif(btrim(left(regexp_replace(coalesce(p_address, ''), '\s+', ' ', 'g'), 200)), '');
  v_settings public.secretary_settings;
  v_minutes int;
  v_end timestamptz;
  v_slot uuid;
  v_id uuid;
  v_call uuid;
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
  -- Une demande à la fois par appel : la même, renvoyée, rend la première.
  perform pg_advisory_xact_lock(hashtextextended('appel:' || coalesce(p_call_id, ''), 0));
  select m.id into v_id from public.secretary_messages m
  where m.call_id = p_call_id and m.artisan_id = p_artisan_id and m.kind = p_kind
    and m.caller_phone = p_caller_phone and m.reason = v_reason
    and m.appointment_at is not distinct from (case when p_kind = 'rendez_vous' then p_starts_at end)
  limit 1;
  if found then
    return v_id;
  end if;
  if (select count(*) from public.secretary_messages where call_id = p_call_id)
     >= (case when coalesce(p_urgent, false) then 6 else 3 end) then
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
    if not app.secretary_slot_free(p_artisan_id, p_starts_at, v_minutes) then
      raise exception 'Créneau déjà pris.' using errcode = '22023';
    end if;
  end if;

  -- Fiche de l'appel (F-276) : créée au premier message, complétée ensuite ; l'issue la plus forte
  -- l'emporte. Le numéro du message (celui où rappeler) remplace celui de l'appel.
  v_outcome := case when coalesce(p_urgent, false) then 'urgent'
    when p_kind = 'rendez_vous' then 'rendez_vous' else 'message' end;
  insert into public.secretary_calls as c (artisan_id, call_id, channel, caller_phone,
    caller_phone_captured, caller_name, city, outcome, details)
  values (p_artisan_id, p_call_id, p_channel, p_caller_phone, coalesce(p_caller_phone_captured, false),
    v_name, v_city, v_outcome,
    case when v_address is null then '{}'::jsonb else jsonb_build_object('adresse', v_address) end)
  on conflict (call_id) do update set
    caller_phone = excluded.caller_phone,
    caller_phone_captured = excluded.caller_phone_captured,
    caller_name = coalesce(c.caller_name, excluded.caller_name),
    city = coalesce(c.city, excluded.city),
    outcome = case when app.secretary_outcome_rank(excluded.outcome) > app.secretary_outcome_rank(c.outcome)
      then excluded.outcome else c.outcome end,
    details = c.details || excluded.details,
    -- Un nouveau message remet l'appel à traiter.
    done_at = null
  where c.artisan_id = excluded.artisan_id
  returning c.id into v_call;
  if v_call is null then
    raise exception 'Appel inconnu' using errcode = '22023';
  end if;

  if p_kind = 'rendez_vous' then
    insert into public.artisan_blocked_slots (artisan_id, starts_at, ends_at, label, place)
    values (p_artisan_id, p_starts_at, v_end,
      left(case when p_channel = 'essai' then 'Essai de votre secrétaire : '
        else 'RDV pris par votre secrétaire : ' end || v_name, 80),
      app.secretary_place(v_address, v_city))
    returning id into v_slot;
  end if;

  insert into public.secretary_messages (artisan_id, call_id, kind, caller_name, caller_phone, city, reason,
    urgent, appointment_at, blocked_slot_id, channel, caller_phone_captured)
  values (p_artisan_id, p_call_id, p_kind, v_name, p_caller_phone, v_city, v_reason, coalesce(p_urgent, false),
    case when p_kind = 'rendez_vous' then p_starts_at end, v_slot, p_channel, coalesce(p_caller_phone_captured, false))
  returning id into v_id;

  select a.user_id into v_user from public.artisans a where a.id = p_artisan_id;
  perform app.notify(v_user, 'secretaire_message', jsonb_build_object(
    'message_id', v_id, 'appel_id', v_call, 'type', p_kind, 'prenom', split_part(v_name, ' ', 1), 'commune', v_city,
    'motif', left(v_reason, 160), 'urgent', coalesce(p_urgent, false),
    'rendez_vous', case when p_kind = 'rendez_vous' then p_starts_at end
  ));
  return v_id;
end;
$$;
revoke execute on function public.voice_secretary_record(uuid, text, text, text, text, text, text, boolean, timestamptz, text, boolean,
  text) from public, anon, authenticated;
grant execute on function public.voice_secretary_record(uuid, text, text, text, text, text, text, boolean, timestamptz, text, boolean,
  text) to service_role;

-- ---------------------------------------------------------------------------
-- Rapport de fin d'appel : l'artisan est prévenu d'un appel utile, message enregistré ou non
-- ---------------------------------------------------------------------------
-- Un vrai appel « urgent » ou « message » sans aucun message enregistré (la personne a raccroché
-- avant) prévient l'artisan, une seule fois. Un appel « à rappeler » (raccroché avant de parler) ne
-- le prévient que si son téléphone n'a pas sonné (renvoi permanent). L'adresse entendue complète le
-- rendez-vous posé dans l'agenda.

-- Renvoi permanent : le téléphone de l'artisan ne sonne pas et n'affiche aucun appel manqué.
create function app.secretary_phone_silent(p_artisan_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.secretary_settings s
    where s.artisan_id = p_artisan_id and s.forward_mode = 'toujours')
$$;
revoke execute on function app.secretary_phone_silent(uuid) from public, anon, authenticated;

-- Une seule ligne « à rappeler » par numéro : la plus récente. Un nouvel appel du même numéro (à
-- rappeler encore, ou message laissé cette fois) classe les précédentes ; `fois` compte les essais.
create function app.secretary_settle_missed(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.secretary_calls;
  v_before integer;
begin
  select * into c from public.secretary_calls where id = p_id;
  if c.caller_phone is null or c.outcome not in ('manque', 'message', 'rendez_vous', 'urgent') then
    return;
  end if;
  with settled as (
    update public.secretary_calls o set done_at = now()
    where o.artisan_id = c.artisan_id and o.id <> c.id and o.caller_phone = c.caller_phone
      and o.outcome = 'manque' and o.done_at is null and o.started_at <= c.started_at
    returning o.details
  )
  select sum(case when details ->> 'fois' ~ '^[0-9]{1,4}$' then (details ->> 'fois')::int else 1 end)::int
  into v_before from settled;
  if v_before > 0 and c.outcome = 'manque' then
    update public.secretary_calls set details = details || jsonb_build_object('fois', v_before + 1) where id = c.id;
  end if;
end;
$$;
revoke execute on function app.secretary_settle_missed(uuid) from public, anon, authenticated;

-- Prévient l'artisan d'un appel sans message enregistré. Jamais le numéro dans la notification ; un
-- même numéro « à rappeler » ne prévient qu'une fois en douze heures.
create function app.secretary_alert(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.secretary_calls;
  v_user uuid;
begin
  update public.secretary_calls set alerted_at = now() where id = p_id and alerted_at is null returning * into c;
  if c.id is null then
    return;
  end if;
  if c.outcome = 'manque' and exists (
    select 1 from public.secretary_calls o
    where o.artisan_id = c.artisan_id and o.id <> c.id and o.outcome = 'manque'
      and o.caller_phone is not distinct from c.caller_phone and o.alerted_at > now() - interval '12 hours'
  ) then
    return;
  end if;
  select a.user_id into v_user from public.artisans a where a.id = c.artisan_id;
  perform app.notify(v_user, 'secretaire_message', jsonb_build_object(
    'appel_id', c.id, 'type', case when c.outcome = 'manque' then 'manque' else 'message' end,
    'prenom', split_part(coalesce(c.caller_name, ''), ' ', 1), 'commune', c.city,
    'motif', left(coalesce(c.summary, ''), 160), 'urgent', c.outcome = 'urgent',
    'raison', c.details ->> 'raison'));
end;
$$;
revoke execute on function app.secretary_alert(uuid) from public, anon, authenticated;

create or replace function public.voice_secretary_call_report(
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
  v_call public.secretary_calls;
begin
  if coalesce(p_channel, '') not in ('essai', 'telephone') then
    raise exception 'Canal inconnu' using errcode = '22023';
  end if;
  if coalesce(p_outcome, '') not in ('urgent', 'rendez_vous', 'message', 'demarchage', 'manque', 'sans_suite') then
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

  perform app.secretary_settle_missed(v_id);
  select * into v_call from public.secretary_calls where id = v_id for update;
  update public.artisan_blocked_slots b
  set place = app.secretary_place(v_call.details ->> 'adresse', v_call.city)
  from public.secretary_messages m
  where m.call_id = p_call_id and m.blocked_slot_id = b.id and v_call.details ->> 'adresse' is not null
    and (b.place is null or b.place = v_call.city);

  if v_call.channel = 'telephone' and v_call.alerted_at is null
     and not exists (select 1 from public.secretary_messages m where m.call_id = p_call_id)
     and (v_call.outcome in ('urgent', 'message')
       or (v_call.outcome = 'manque' and app.secretary_phone_silent(p_artisan_id))) then
    perform app.secretary_alert(v_id);
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Appel non pris : en pause, ou formule sans secrétaire
-- ---------------------------------------------------------------------------
-- La résolution dit maintenant quel artisan est concerné (au serveur seulement).
create or replace function public.voice_secretary_resolve(
  p_called text,
  p_forwarded text,
  p_caller text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_number public.secretary_numbers;
  v_artisan uuid;
  v_via text;
  v_settings public.secretary_settings;
  v_caller text := btrim(coalesce(p_caller, ''));
  v_caller_menao boolean;
begin
  select * into v_number from public.secretary_numbers
  where e164 = btrim(coalesce(p_called, '')) and active;
  if not found then
    return jsonb_build_object('statut', 'numero_inconnu');
  end if;
  v_caller_menao := exists (select 1 from public.secretary_numbers n where n.e164 = v_caller and n.active);

  if coalesce(p_forwarded, '') ~ '^\+[1-9][0-9]{7,14}$' then
    select s.artisan_id into v_artisan from public.secretary_settings s where s.forward_line = p_forwarded;
    if v_artisan is not null then
      v_via := 'renvoi';
      update public.secretary_settings set line_verified_at = now() where artisan_id = v_artisan;
    end if;
  end if;
  if v_artisan is null and v_number.kind = 'dedie' and v_number.artisan_id is not null then
    v_artisan := v_number.artisan_id;
    v_via := 'dedie';
  end if;

  if v_artisan is not null and exists (
    select 1 from public.secretary_transfers t
    where t.artisan_id = v_artisan and t.status = 'lance'
      and t.launched_at > now() - interval '90 seconds'
      and (v_caller_menao or (v_caller <> '' and t.caller_phone = v_caller))
  ) then
    return jsonb_build_object('statut', 'transfert_retour');
  end if;
  if v_via = 'renvoi' and v_caller_menao then
    return jsonb_build_object('statut', 'verification');
  end if;
  if v_artisan is null then
    return jsonb_build_object('statut', 'non_attribue');
  end if;

  if not app.secretary_line_included(v_artisan) then
    return jsonb_build_object('statut', 'non_inclus', 'artisan_id', v_artisan);
  end if;
  select * into v_settings from public.secretary_settings where artisan_id = v_artisan;
  if found and v_settings.paused then
    return jsonb_build_object('statut', 'pause', 'artisan_id', v_artisan);
  end if;

  return jsonb_build_object(
    'statut', 'ok',
    'artisan_id', v_artisan,
    'via', v_via,
    'contexte', public.voice_secretary_context(v_artisan)
  );
end;
$$;

-- L'appel est gardé « à rappeler ». En pause, l'artisan est prévenu si son téléphone n'a pas sonné.
-- Formule sans secrétaire alors que sa ligne est toujours renvoyée : prévenu une fois par jour, avec
-- le code qui remet sa ligne en service.
create function public.voice_secretary_missed(p_artisan_id uuid, p_call_id text, p_caller text, p_status text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := case when btrim(coalesce(p_caller, '')) ~ '^\+[1-9][0-9]{7,14}$' then btrim(p_caller) end;
  v_id uuid;
  v_user uuid;
begin
  if coalesce(p_status, '') not in ('pause', 'non_inclus') then
    raise exception 'Statut inconnu' using errcode = '22023';
  end if;
  if coalesce(char_length(p_call_id), 0) not between 1 and 100
     or not exists (select 1 from public.artisans where id = p_artisan_id) then
    raise exception 'Appel inconnu' using errcode = '22023';
  end if;
  insert into public.secretary_calls (artisan_id, call_id, channel, caller_phone, caller_phone_captured,
    outcome, details)
  -- Numéro masqué : personne à rappeler, l'appel reste seulement dans la liste complète.
  values (p_artisan_id, p_call_id, 'telephone', v_phone, v_phone is not null,
    case when v_phone is null then 'sans_suite' else 'manque' end, jsonb_build_object('raison', p_status))
  on conflict (call_id) do nothing
  returning id into v_id;
  if v_id is null then
    return null;
  end if;
  perform app.secretary_settle_missed(v_id);
  if p_status = 'pause' then
    if v_phone is not null and app.secretary_phone_silent(p_artisan_id) then
      perform app.secretary_alert(v_id);
    end if;
  elsif not exists (
    select 1 from public.secretary_calls c
    where c.artisan_id = p_artisan_id and c.details ->> 'raison' = 'non_inclus'
      and c.alerted_at > now() - interval '1 day'
  ) then
    update public.secretary_calls set alerted_at = now() where id = v_id;
    select a.user_id into v_user from public.artisans a where a.id = p_artisan_id;
    -- Code qui débranche la ligne : celui du renvoi choisi, sinon celui qui les annule tous.
    perform app.notify(v_user, 'secretaire_message', jsonb_build_object('appel_id', v_id, 'type', 'ligne',
      'code', coalesce((select case s.forward_mode when 'sans_reponse' then '##004#' when 'toujours' then '##21#' end
        from public.secretary_settings s where s.artisan_id = p_artisan_id), '##002#')));
  end if;
  return v_id;
end;
$$;
revoke execute on function public.voice_secretary_missed(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.voice_secretary_missed(uuid, text, text, text) to service_role;

-- « Appels pris » de la semaine : sans ceux que personne n'a pris. Suivi des pilotes : l'issue en plus.
create or replace function public.my_secretary_week()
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
      where c.artisan_id = b.artisan_id and c.channel = 'telephone' and c.outcome <> 'manque'
        and c.started_at >= b.since),
    (select count(*)::int from public.secretary_messages m, bounds b
      where m.artisan_id = b.artisan_id and m.channel = 'telephone' and m.kind = 'rendez_vous'
        and m.created_at >= b.since),
    (select count(*)::int from public.secretary_calls c, bounds b
      where c.artisan_id = b.artisan_id and c.channel = 'telephone' and c.outcome = 'demarchage'
        and c.started_at >= b.since)
$$;

create or replace function public.admin_secretary_pilots()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', (now() at time zone 'Europe/Paris'))::date;
  v_month_start timestamptz := v_month::timestamp at time zone 'Europe/Paris';
  v_week timestamptz := now() - interval '7 days';
  v_recent timestamptz := now() - interval '30 days';
begin
  perform app.require_staff();
  return coalesce((
    with pilots as (
      select a.id as artisan_id,
        coalesce(s.display_name, a.nom_commercial, a.raison_sociale) as entreprise,
        s.forward_line is not null as ligne_branchee,
        s.forward_mode as mode_renvoi,
        s.line_verified_at as verifiee_le,
        coalesce(s.paused, false) as en_pause
      from public.artisans a
      left join public.secretary_settings s on s.artisan_id = a.id
      where s.forward_line is not null
        or exists (select 1 from public.secretary_numbers n
                   where n.artisan_id = a.id and n.kind = 'dedie' and n.active)
        or exists (select 1 from public.secretary_calls c
                   where c.artisan_id = a.id and c.channel = 'telephone' and c.started_at >= v_recent)
    ),
    calls as (
      select c.artisan_id,
        count(*) filter (where c.started_at >= v_week)::integer as appels_7j,
        count(*)::integer as appels_30j,
        count(*) filter (where c.outcome = 'urgent')::integer as urgent,
        count(*) filter (where c.outcome = 'rendez_vous')::integer as rendez_vous,
        count(*) filter (where c.outcome = 'message')::integer as message,
        count(*) filter (where c.outcome = 'demarchage')::integer as demarchage,
        count(*) filter (where c.outcome = 'manque')::integer as manque,
        count(*) filter (where c.outcome = 'sans_suite')::integer as sans_suite
      from public.secretary_calls c
      where c.channel = 'telephone' and c.started_at >= v_recent
        and c.artisan_id in (select p.artisan_id from pilots p)
      group by c.artisan_id
    ),
    transfers as (
      select t.artisan_id,
        count(*) filter (where t.status = 'abouti')::integer as aboutis,
        count(*) filter (where t.status = 'echec')::integer as echecs
      from public.secretary_transfers t
      where t.created_at >= v_recent and t.artisan_id in (select p.artisan_id from pilots p)
      group by t.artisan_id
    ),
    sms as (
      select m.artisan_id,
        count(*) filter (where m.status = 'envoye')::integer as envoyes,
        count(*) filter (where m.status = 'echec')::integer as echecs
      from public.secretary_sms m
      where m.created_at >= v_month_start and m.artisan_id in (select p.artisan_id from pilots p)
      group by m.artisan_id
    ),
    voice as (
      select u.artisan_id, coalesce(sum(u.seconds), 0)::integer as secondes
      from public.voice_usage u
      where u.agent = 'secretaire' and u.month = v_month
        and u.artisan_id in (select p.artisan_id from pilots p)
      group by u.artisan_id
    )
    select jsonb_agg(jsonb_build_object(
        'artisan_id', p.artisan_id,
        'entreprise', p.entreprise,
        'ligne_branchee', p.ligne_branchee,
        'mode_renvoi', p.mode_renvoi,
        'verifiee_le', p.verifiee_le,
        'en_pause', p.en_pause,
        'appels_7j', coalesce(c.appels_7j, 0),
        'appels_30j', coalesce(c.appels_30j, 0),
        'issues', jsonb_build_object(
          'urgent', coalesce(c.urgent, 0),
          'rendez_vous', coalesce(c.rendez_vous, 0),
          'message', coalesce(c.message, 0),
          'demarchage', coalesce(c.demarchage, 0),
          'manque', coalesce(c.manque, 0),
          'sans_suite', coalesce(c.sans_suite, 0)),
        'transferts_aboutis', coalesce(t.aboutis, 0),
        'transferts_echec', coalesce(t.echecs, 0),
        'sms_envoyes_mois', coalesce(m.envoyes, 0),
        'sms_echec_mois', coalesce(m.echecs, 0),
        'demarchages_30j', coalesce(c.demarchage, 0),
        'secondes_mois', coalesce(u.secondes, 0))
      order by coalesce(c.appels_30j, 0) desc, p.entreprise, p.artisan_id)
    from pilots p
    left join calls c on c.artisan_id = p.artisan_id
    left join transfers t on t.artisan_id = p.artisan_id
    left join sms m on m.artisan_id = p.artisan_id
    left join voice u on u.artisan_id = p.artisan_id
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- La nuit : prévenir sans faire sonner
-- ---------------------------------------------------------------------------
alter table public.secretary_settings add column transfer_night boolean not null default false;

-- De 22 h à 7 h, heure de Paris (même règle que `secretaryNight` du cœur).
create function app.secretary_night(p_at timestamptz)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select extract(hour from p_at at time zone 'Europe/Paris') not between 7 and 21
$$;
revoke execute on function app.secretary_night(timestamptz) from public, anon, authenticated;

create or replace function public.voice_secretary_transfer_prepare(
  p_artisan_id uuid,
  p_call_id text,
  p_caller text,
  p_brief text,
  p_sms_text text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.secretary_settings;
  v_caller text := case when btrim(coalesce(p_caller, '')) ~ '^\+[1-9][0-9]{7,14}$' then btrim(p_caller) end;
  v_destination text;
  v_existing public.secretary_transfers;
begin
  if coalesce(p_call_id, '') = '' or coalesce(btrim(p_brief), '') = '' or coalesce(btrim(p_sms_text), '') = '' then
    raise exception 'Appel, phrase ou SMS manquant.' using errcode = '22023';
  end if;
  if not app.secretary_line_included(p_artisan_id) then
    return jsonb_build_object('transfert', null, 'sms', null);
  end if;
  select * into v_settings from public.secretary_settings where artisan_id = p_artisan_id;
  if coalesce(v_settings.transfer_urgent, true)
     and (coalesce(v_settings.transfer_night, false) or not app.secretary_night(now())) then
    v_destination := coalesce(v_settings.urgent_phone, v_settings.forward_line);
  end if;
  if v_destination = v_caller
     or (v_destination = v_settings.forward_line and v_settings.forward_mode = 'toujours')
     or exists (select 1 from public.secretary_numbers n where n.e164 = v_destination) then
    v_destination := null;
  end if;
  if v_destination is not null then
    insert into public.secretary_transfers (artisan_id, call_id, caller_phone, destination, brief, sms_text)
    values (p_artisan_id, left(p_call_id, 100), v_caller, v_destination, left(btrim(p_brief), 400),
      left(btrim(p_sms_text), 160))
    on conflict (call_id) do nothing;
    select * into v_existing from public.secretary_transfers where call_id = left(p_call_id, 100);
    if v_existing.artisan_id <> p_artisan_id or v_existing.status <> 'prevu' then
      v_destination := null;
    end if;
  end if;
  return jsonb_build_object('transfert', v_destination, 'sms', app.secretary_urgent_sms_phone(p_artisan_id));
end;
$$;

create or replace function public.voice_secretary_context(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'artisan_id', a.id,
    'entreprise', coalesce(s.display_name, a.nom_commercial, a.raison_sociale),
    'metiers', coalesce((
      select string_agg(t.label, ', ' order by t.sort_order)
      from public.artisan_trades at join public.trades t on t.code = at.trade_code
      where at.artisan_id = a.id
    ), ''),
    'zone', case
      when a.zone_mode = 'rayon' then concat(
        'dans un rayon de ', a.radius_km, ' kilomètres autour de ',
        coalesce(substring(a.base_label from '[0-9]{5}\s+(.+)$'), 'son adresse'))
      when a.zone_mode = 'france' then 'dans toute la France'
      when a.zone_mode = 'departements' then coalesce('dans les départements suivants : ' || (
        select string_agg(d.nom, ', ' order by d.nom)
        from public.artisan_territories t join public.departements d on d.code = t.departement_code
        where t.artisan_id = a.id
      ), '')
      when a.zone_mode = 'regions' then coalesce('dans les régions suivantes : ' || (
        select string_agg(r.nom, ', ' order by r.nom)
        from public.artisan_territories t join public.regions r on r.code = t.region_code
        where t.artisan_id = a.id
      ), '')
      else coalesce((
        select string_agg(z.nom, ', ' order by z.nom) from public.artisan_zones z where z.artisan_id = a.id
      ), '')
    end,
    'horaires', coalesce((
      select jsonb_agg(jsonb_build_object('jour', h.weekday, 'debut', to_char(h.start_time, 'HH24:MI'),
        'fin', to_char(h.end_time, 'HH24:MI')) order by h.weekday, h.start_time)
      from public.artisan_hours h where h.artisan_id = a.id
    ), '[]'::jsonb),
    'absences', coalesce((
      select jsonb_agg(jsonb_build_object('debut', x.starts_on, 'fin', x.ends_on) order by x.starts_on)
      from public.artisan_absences x
      where x.artisan_id = a.id and x.ends_on >= (now() at time zone 'Europe/Paris')::date
    ), '[]'::jsonb),
    'consignes', s.instructions,
    'rendez_vous', coalesce(s.can_book, true),
    'duree_visite', coalesce(s.visit_minutes, 60),
    'voix', coalesce(s.voice, 'claire'),
    'accueil', s.greeting,
    'urgences', coalesce(s.transfer_urgent, true),
    'urgences_nuit', coalesce(s.transfer_night, false),
    'numero_urgence', s.urgent_phone,
    'ligne', s.forward_line,
    'mode_renvoi', s.forward_mode,
    'sms', coalesce(s.sms_caller, true),
    'filtre', coalesce(s.screen_spam, true),
    'annonce_ferme', coalesce(s.announce_closed, true),
    'nom_prononce', s.spoken_name,
    'droits', app.artisan_agents(a.id)
  )
  from public.artisans a
  left join public.secretary_settings s on s.artisan_id = a.id
  where a.id = p_artisan_id and a.status = 'valide'
$$;

drop function public.save_secretary_settings(text, boolean, int, text, text, text, boolean, text, boolean, boolean, boolean, text);
create function public.save_secretary_settings(
  p_display_name text,
  p_can_book boolean,
  p_visit_minutes integer,
  p_instructions text,
  p_voice text default null,
  p_greeting text default null,
  p_transfer_urgent boolean default null,
  p_urgent_phone text default null,
  p_sms_caller boolean default null,
  p_screen_spam boolean default null,
  p_announce_closed boolean default null,
  p_spoken_name text default null,
  p_transfer_night boolean default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
  v_greeting text := nullif(btrim(regexp_replace(coalesce(p_greeting, ''), '\s+', ' ', 'g')), '');
  v_phone text := nullif(btrim(coalesce(p_urgent_phone, '')), '');
  v_spoken text := nullif(btrim(regexp_replace(coalesce(p_spoken_name, ''), '\s+', ' ', 'g')), '');
begin
  if v_artisan is null then
    raise exception 'Réservé aux artisans' using errcode = '42501';
  end if;
  if p_visit_minutes not in (30, 60, 90, 120) then
    raise exception 'Durée de rendez-vous invalide.' using errcode = '22023';
  end if;
  if p_voice is not null and p_voice not in ('claire', 'lucie', 'marcel', 'alexandre') then
    raise exception 'Voix inconnue.' using errcode = '22023';
  end if;
  if char_length(v_greeting) > 200 then
    raise exception 'La première phrase est trop longue (200 caractères au plus).' using errcode = '22023';
  end if;
  if char_length(v_spoken) > 80 then
    raise exception 'Le nom prononcé est trop long (80 caractères au plus).' using errcode = '22023';
  end if;
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Le numéro pour les urgences n''est pas valide.' using errcode = '22023';
  end if;
  if exists (select 1 from public.secretary_numbers n where n.e164 = v_phone) then
    raise exception 'Indiquez votre propre portable, pas un numéro de la secrétaire.' using errcode = '22023';
  end if;
  insert into public.secretary_settings (artisan_id, display_name, can_book, visit_minutes, instructions, voice,
    greeting, transfer_urgent, urgent_phone, sms_caller, screen_spam, announce_closed, spoken_name,
    transfer_night)
  values (
    v_artisan, nullif(btrim(left(coalesce(p_display_name, ''), 80)), ''), coalesce(p_can_book, true),
    p_visit_minutes, nullif(btrim(left(coalesce(p_instructions, ''), 600)), ''), coalesce(p_voice, 'claire'),
    v_greeting, coalesce(p_transfer_urgent, true), v_phone, coalesce(p_sms_caller, true),
    coalesce(p_screen_spam, true), coalesce(p_announce_closed, true), v_spoken,
    coalesce(p_transfer_night, false)
  )
  on conflict (artisan_id) do update set
    display_name = excluded.display_name,
    can_book = excluded.can_book,
    visit_minutes = excluded.visit_minutes,
    instructions = excluded.instructions,
    voice = coalesce(p_voice, public.secretary_settings.voice),
    greeting = case when p_greeting is null then public.secretary_settings.greeting else v_greeting end,
    transfer_urgent = coalesce(p_transfer_urgent, public.secretary_settings.transfer_urgent),
    urgent_phone = case when p_urgent_phone is null then public.secretary_settings.urgent_phone else v_phone end,
    sms_caller = coalesce(p_sms_caller, public.secretary_settings.sms_caller),
    screen_spam = coalesce(p_screen_spam, public.secretary_settings.screen_spam),
    announce_closed = coalesce(p_announce_closed, public.secretary_settings.announce_closed),
    spoken_name = case when p_spoken_name is null then public.secretary_settings.spoken_name else v_spoken end,
    transfer_night = coalesce(p_transfer_night, public.secretary_settings.transfer_night),
    updated_at = now();
end;
$$;
revoke execute on function public.save_secretary_settings(text, boolean, int, text, text, text, boolean, text, boolean, boolean, boolean, text,
  boolean) from public, anon;
grant execute on function public.save_secretary_settings(text, boolean, int, text, text, text, boolean, text, boolean, boolean, boolean, text,
  boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Essais : le rendez-vous posé pour voir s'efface le lendemain
-- ---------------------------------------------------------------------------
create function app.purge_secretary_trials()
returns integer
language sql
security definer
set search_path = ''
as $$
  with d as (
    delete from public.artisan_blocked_slots b using public.secretary_messages m
    where m.blocked_slot_id = b.id and m.channel = 'essai' and m.created_at < now() - interval '1 day'
      -- Renommé par l'artisan : il le garde.
      and b.label like 'Essai de votre secrétaire%'
    returning 1
  )
  select count(*)::int from d
$$;
revoke execute on function app.purge_secretary_trials() from public, anon, authenticated;
select cron.schedule('menao-purge-essais-secretaire', '25 * * * *', 'select app.purge_secretary_trials()');
