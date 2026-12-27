-- La secrétaire reconnaît le client qui appelle (F-425, ADR 0593).
--
-- 1. Un numéro connu de l'artisan : prénom, chantier en cours, prochain passage, rendez-vous déjà pris
--    au téléphone et message resté sans réponse. Jamais de montant, d'adresse ni de nom de famille.
-- 2. Le client déplace ou annule lui-même le rendez-vous pris au téléphone, depuis le même numéro :
--    l'agenda suit, l'artisan est prévenu et garde une trace sur la fiche de l'appel.
-- 3. La veille, le client reçoit un rappel par SMS de ce rendez-vous (réglage « Rappels à vos
--    clients », formules qui comprennent les rappels, SMS du mois). Jusqu'ici seuls les rendez-vous
--    pris sur MENAO en avaient un.
-- TODO(legal) : SMS de service à un particulier au nom de l'artisan (même question qu'à l'ADR 0239).

-- ---------------------------------------------------------------------------
-- Un rendez-vous déplacé ou annulé garde sa trace
-- ---------------------------------------------------------------------------
alter table public.secretary_messages
  add column moved_from timestamptz,
  add column cancelled_at timestamptz;

-- Rendez-vous à venir pris au téléphone avec ce numéro : l'heure de l'agenda fait foi (l'artisan a pu
-- déplacer le créneau lui-même).
create function app.secretary_visit(p_artisan_id uuid, p_caller text)
returns table (message_id uuid, slot_id uuid, starts_at timestamptz, ends_at timestamptz, place text,
  caller_name text, city text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, b.id, b.starts_at, b.ends_at, b.place, m.caller_name, m.city
  from public.secretary_messages m
  join public.artisan_blocked_slots b on b.id = m.blocked_slot_id
  where m.artisan_id = p_artisan_id and m.caller_phone = p_caller and m.kind = 'rendez_vous'
    and m.cancelled_at is null and b.starts_at > now()
  order by b.starts_at
  limit 1
$$;
revoke execute on function app.secretary_visit(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Qui appelle ? (Edge Function voice-assistant, rôle service, numéro authentifié par Vapi)
-- ---------------------------------------------------------------------------
create function public.voice_secretary_caller(p_artisan_id uuid, p_caller text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client record;
  v_visit record;
  v_last record;
  v_message record;
  v_next timestamptz;
begin
  if coalesce(p_caller, '') !~ '^\+[1-9][0-9]{7,14}$' then
    return null;
  end if;
  select * into v_client from app.known_callers(p_artisan_id, array[app.phone_key(p_caller)]) limit 1;
  select * into v_visit from app.secretary_visit(p_artisan_id, p_caller);
  -- Prénom donné à un appel précédent, quand la personne n'est pas encore dans le carnet.
  select case when lower(split_part(m.caller_name, ' ', 1)) not in ('madame', 'monsieur', 'mme', 'm', 'm.', 'mlle')
    then split_part(m.caller_name, ' ', 1) end as prenom into v_last
  from public.secretary_messages m
  where m.artisan_id = p_artisan_id and m.caller_phone = p_caller and m.channel = 'telephone'
    and m.created_at > now() - interval '60 days'
  order by m.created_at desc
  limit 1;
  select m.reason, m.created_at into v_message
  from public.secretary_messages m
  left join public.secretary_calls c on c.call_id = m.call_id and c.artisan_id = m.artisan_id
  where m.artisan_id = p_artisan_id and m.caller_phone = p_caller and m.kind = 'message'
    and m.channel = 'telephone' and m.created_at > now() - interval '14 days'
    and m.done_at is null and c.done_at is null
  order by m.created_at desc
  limit 1;
  if v_client.key is null and v_visit.message_id is null and v_last.prenom is null and v_message.reason is null then
    return null;
  end if;
  if v_client.chantier_id is not null then
    select min(x.at) into v_next
    from (
      select a.starts_at as at from public.appointments a
      where a.chantier_id = v_client.chantier_id and a.status = 'planifie' and a.starts_at > now()
      union all
      select w.starts_at from public.chantier_work_slots w
      where w.chantier_id = v_client.chantier_id and w.starts_at > now()
    ) x;
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'prenom', coalesce(nullif(btrim(v_client.first_name), ''), nullif(v_last.prenom, '')),
    'chantier', case when v_client.chantier_id is not null then jsonb_build_object(
      'titre', left(v_client.title, 120), 'statut', v_client.status, 'passage', v_next) end,
    'rendez_vous', v_visit.starts_at,
    'message', case when v_message.reason is not null then jsonb_build_object(
      'motif', left(v_message.reason, 160), 'date', v_message.created_at) end
  ));
end;
$$;
revoke execute on function public.voice_secretary_caller(uuid, text) from public, anon, authenticated;
grant execute on function public.voice_secretary_caller(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Déplacer ou annuler
-- ---------------------------------------------------------------------------
-- « mardi 5 janvier à 9 h 30 » (heure de Paris), pour la trace laissée à l'artisan.
create function app.french_moment(p_at timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select concat(
    (array['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'])[extract(isodow from v.at)::int], ' ',
    case when extract(day from v.at) = 1 then '1er' else extract(day from v.at)::int::text end, ' ',
    (array['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre',
      'décembre'])[extract(month from v.at)::int],
    ' à ', extract(hour from v.at)::int, ' h',
    case when extract(minute from v.at) > 0 then ' ' || to_char(v.at, 'MI') end)
  from (select p_at at time zone 'Europe/Paris' as at) v
$$;
revoke execute on function app.french_moment(timestamptz) from public, anon, authenticated;

-- Trace du changement : un message sur la fiche de cet appel, et une notification.
create function app.secretary_note_change(
  p_artisan_id uuid,
  p_call_id text,
  p_caller text,
  p_name text,
  p_city text,
  p_type text,
  p_reason text,
  p_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_call uuid;
  v_user uuid;
begin
  insert into public.secretary_calls as c (artisan_id, call_id, channel, caller_phone, caller_phone_captured,
    caller_name, city, outcome)
  values (p_artisan_id, p_call_id, 'telephone', p_caller, true, p_name, p_city, 'message')
  on conflict (call_id) do update set
    caller_name = coalesce(c.caller_name, excluded.caller_name),
    city = coalesce(c.city, excluded.city),
    outcome = case when app.secretary_outcome_rank('message') > app.secretary_outcome_rank(c.outcome)
      then 'message' else c.outcome end,
    done_at = null
  where c.artisan_id = excluded.artisan_id
  returning c.id into v_call;
  if v_call is null then
    raise exception 'Appel inconnu' using errcode = '22023';
  end if;
  insert into public.secretary_messages (artisan_id, call_id, kind, caller_name, caller_phone, city, reason,
    channel, caller_phone_captured)
  values (p_artisan_id, p_call_id, 'message', p_name, p_caller, p_city, left(p_reason, 500), 'telephone', true);
  select a.user_id into v_user from public.artisans a where a.id = p_artisan_id;
  perform app.notify(v_user, 'secretaire_message', jsonb_build_object(
    'appel_id', v_call, 'type', p_type, 'prenom', split_part(p_name, ' ', 1), 'commune', p_city,
    'motif', left(p_reason, 160), 'rendez_vous', p_at
  ));
end;
$$;
revoke execute on function app.secretary_note_change(uuid, text, text, text, text, text, text, timestamptz)
  from public, anon, authenticated;

create function public.voice_secretary_move(
  p_artisan_id uuid,
  p_call_id text,
  p_caller text,
  p_starts_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_minutes int;
  v_can_book boolean;
begin
  if coalesce(char_length(p_call_id), 0) not between 1 and 100 then
    raise exception 'Appel inconnu' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('secretaire:' || p_artisan_id::text, 0));
  select * into v from app.secretary_visit(p_artisan_id, p_caller);
  if v.message_id is null then
    return jsonb_build_object('statut', 'introuvable');
  end if;
  -- Même demande renvoyée par Vapi : rien de plus.
  if v.starts_at = p_starts_at then
    return jsonb_build_object('statut', 'ok', 'rendez_vous', v.starts_at, 'lieu', v.place);
  end if;
  select coalesce((select s.can_book from public.secretary_settings s where s.artisan_id = p_artisan_id), true)
  into v_can_book;
  if not v_can_book then
    return jsonb_build_object('statut', 'ferme');
  end if;
  if p_starts_at is null or p_starts_at < now() + interval '1 hour' or p_starts_at > now() + interval '30 days' then
    raise exception 'Créneau invalide.' using errcode = '22023';
  end if;
  v_minutes := greatest(15, extract(epoch from v.ends_at - v.starts_at)::int / 60);
  -- Son propre créneau ne compte pas : il est mis de côté le temps du contrôle.
  update public.artisan_blocked_slots set starts_at = timestamptz '2000-01-01', ends_at = timestamptz '2000-01-01 01:00'
  where id = v.slot_id;
  if not app.secretary_slot_free(p_artisan_id, p_starts_at, v_minutes) then
    raise exception 'Créneau déjà pris.' using errcode = '22023';
  end if;
  update public.artisan_blocked_slots
  set starts_at = p_starts_at, ends_at = p_starts_at + make_interval(mins => v_minutes)
  where id = v.slot_id;
  update public.secretary_messages
  set moved_from = v.starts_at, appointment_at = p_starts_at
  where id = v.message_id;
  perform app.secretary_note_change(p_artisan_id, p_call_id, p_caller, v.caller_name, v.city, 'deplace',
    'A déplacé son rendez-vous du ' || app.french_moment(v.starts_at) || ' au ' || app.french_moment(p_starts_at) || '.',
    p_starts_at);
  return jsonb_build_object('statut', 'ok', 'rendez_vous', p_starts_at, 'lieu', v.place);
end;
$$;
revoke execute on function public.voice_secretary_move(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.voice_secretary_move(uuid, text, text, timestamptz) to service_role;

create function public.voice_secretary_cancel(p_artisan_id uuid, p_call_id text, p_caller text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_done timestamptz;
begin
  if coalesce(char_length(p_call_id), 0) not between 1 and 100 then
    raise exception 'Appel inconnu' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('secretaire:' || p_artisan_id::text, 0));
  select * into v from app.secretary_visit(p_artisan_id, p_caller);
  if v.message_id is null then
    -- Même demande renvoyée : le rendez-vous vient d'être annulé pendant cet appel.
    select m.appointment_at into v_done from public.secretary_messages m
    where m.artisan_id = p_artisan_id and m.caller_phone = p_caller and m.cancelled_at > now() - interval '10 minutes'
      and exists (select 1 from public.secretary_messages x where x.call_id = p_call_id and x.artisan_id = p_artisan_id)
    order by m.cancelled_at desc
    limit 1;
    return case when v_done is null then jsonb_build_object('statut', 'introuvable')
      else jsonb_build_object('statut', 'ok', 'rendez_vous', v_done) end;
  end if;
  update public.secretary_messages set cancelled_at = now(), appointment_at = v.starts_at where id = v.message_id;
  delete from public.artisan_blocked_slots where id = v.slot_id;
  perform app.secretary_note_change(p_artisan_id, p_call_id, p_caller, v.caller_name, v.city, 'annule',
    'A annulé son rendez-vous du ' || app.french_moment(v.starts_at) || '.', v.starts_at);
  return jsonb_build_object('statut', 'ok', 'rendez_vous', v.starts_at);
end;
$$;
revoke execute on function public.voice_secretary_cancel(uuid, text, text) from public, anon, authenticated;
grant execute on function public.voice_secretary_cancel(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Rappel la veille, par SMS
-- ---------------------------------------------------------------------------
-- Même table que les autres SMS de la secrétaire (compteur du mois commun). Clé : le rendez-vous et
-- son jour, pour qu'un rendez-vous déplacé soit rappelé à sa nouvelle date.
alter table public.secretary_sms
  drop constraint secretary_sms_kind_check,
  add constraint secretary_sms_kind_check check (kind in ('message', 'rendez_vous', 'urgence', 'rappel')),
  drop constraint secretary_sms_status_check,
  add constraint secretary_sms_status_check check (status in ('a_envoyer', 'en_cours', 'envoye', 'echec')),
  add column message_id uuid references public.secretary_messages (id) on delete cascade;
create index secretary_sms_pending_idx on public.secretary_sms (created_at) where status = 'a_envoyer';

-- Chaque heure, de 18 h à 21 h (heure de Paris) : les rendez-vous de demain.
create function app.enqueue_secretary_reminders(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int := 0;
  v_agents jsonb;
  r record;
begin
  if extract(hour from (p_now at time zone 'Europe/Paris')) not between 18 and 20 then
    return 0;
  end if;
  for r in
    select m.id, m.artisan_id, 'rappel:' || m.id || ':' || to_char(b.starts_at at time zone 'Europe/Paris', 'YYYYMMDD') as key
    from public.secretary_messages m
    join public.artisan_blocked_slots b on b.id = m.blocked_slot_id
    left join public.client_reminder_settings s on s.artisan_id = m.artisan_id
    where m.kind = 'rendez_vous' and m.channel = 'telephone' and m.cancelled_at is null
      and (b.starts_at at time zone 'Europe/Paris')::date = (p_now at time zone 'Europe/Paris')::date + 1
      and m.caller_phone ~ '^\+33[67][0-9]{8}$'
      and coalesce(s.rdv, true)
    order by b.starts_at
  loop
    continue when exists (select 1 from public.secretary_sms x where x.call_id = r.key and x.recipient = 'appelant');
    v_agents := app.artisan_agents(r.artisan_id);
    continue when coalesce(v_agents -> 'agents' ->> 'rappels', 'non') = 'non'
      or app.artisan_sms_used(r.artisan_id) >= coalesce((v_agents -> 'agents' ->> 'sms_mois')::int, 0);
    insert into public.secretary_sms (artisan_id, call_id, recipient, kind, status, message_id)
    values (r.artisan_id, r.key, 'appelant', 'rappel', 'a_envoyer', r.id)
    on conflict (call_id, recipient) do nothing;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke execute on function app.enqueue_secretary_reminders(timestamptz) from public, anon, authenticated;

-- Lot à envoyer (fonction notify, rôle service). Le rendez-vous est relu au moment de l'envoi : annulé
-- ou déplacé entre-temps, ou plus de trois heures de retard, rien ne part.
create function public.claim_secretary_reminders(p_limit int default 20)
returns table (id uuid, phone text, entreprise text, rendez_vous timestamptz, lieu text, ligne text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.secretary_sms x set status = 'echec'
  where x.status = 'a_envoyer' and (
    x.created_at < now() - interval '3 hours'
    or not exists (
      select 1 from public.secretary_messages m
      join public.artisan_blocked_slots b on b.id = m.blocked_slot_id
      where m.id = x.message_id and m.cancelled_at is null and b.starts_at > now()
        and x.call_id = 'rappel:' || m.id || ':' || to_char(b.starts_at at time zone 'Europe/Paris', 'YYYYMMDD')
    ));
  return query
  with picked as (
    select x.id from public.secretary_sms x
    where x.status = 'a_envoyer'
    order by x.created_at
    limit greatest(1, least(coalesce(p_limit, 20), 100))
    for update skip locked
  ), taken as (
    update public.secretary_sms x set status = 'en_cours' from picked where x.id = picked.id
    returning x.id, x.message_id, x.artisan_id
  )
  select t.id, m.caller_phone, coalesce(s.display_name, a.nom_commercial, a.raison_sociale), b.starts_at, b.place,
    s.forward_line
  from taken t
  join public.secretary_messages m on m.id = t.message_id
  join public.artisan_blocked_slots b on b.id = m.blocked_slot_id
  join public.artisans a on a.id = t.artisan_id
  left join public.secretary_settings s on s.artisan_id = t.artisan_id;
end;
$$;
revoke execute on function public.claim_secretary_reminders(int) from public, anon, authenticated;
grant execute on function public.claim_secretary_reminders(int) to service_role;

create function public.complete_secretary_reminder(p_id uuid, p_sent boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.secretary_sms set status = case when p_sent then 'envoye' else 'echec' end
  where id = p_id and status = 'en_cours' and kind = 'rappel'
$$;
revoke execute on function public.complete_secretary_reminder(uuid, boolean) from public, anon, authenticated;
grant execute on function public.complete_secretary_reminder(uuid, boolean) to service_role;

-- Réveil de la fonction d'envoi : même fonction qu'aux lots précédents, plus les rappels en attente.
create or replace function app.dispatch_notifications()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.notifications
    where channel in ('email', 'sms')
      and attempts < 5
      and ((status = 'a_envoyer' and send_after <= now())
           or (status = 'en_cours' and locked_at < now() - interval '10 minutes'))
  ) and not exists (
    select 1 from public.notifications
    where push_attempts < 3
      and ((push_status = 'a_envoyer')
           or (push_status = 'en_cours' and push_locked_at < now() - interval '10 minutes'))
  ) and not exists (
    select 1 from public.message_pushes
    where attempts < 3
      and created_at >= now() - interval '1 hour'
      and (status = 'a_envoyer' or (status = 'en_cours' and locked_at < now() - interval '2 minutes'))
  ) and not exists (
    select 1 from public.secretary_sms where status = 'a_envoyer' and created_at > now() - interval '3 hours'
  ) and not (
    app.requests_open() and exists (
      select 1 from public.launch_alerts a
      where a.sending_at is null or a.sending_at < now() - interval '1 hour'
    )
  ) then
    return;
  end if;
  perform app.kick_notify();
end;
$$;

select cron.schedule('menao-rappels-secretaire', '10 * * * *', 'select app.enqueue_secretary_reminders()');
