-- Secrétaire sur la ligne de l'artisan, lot 1 (F-274, ADR 0470).
--
-- L'artisan renvoie sa ligne vers un numéro MENAO quand il ne répond pas (renvoi conditionnel
-- « **004*numéro** »). Ces numéros sont achetés chez Twilio et importés dans Vapi ; à chaque appel,
-- Vapi demande à l'Edge Function voice-assistant quelle assistante répond (« assistant-request »).
-- L'artisan est retrouvé par la ligne d'origine du renvoi (`secretary_settings.forward_line`) :
-- un numéro « partagé » sert ainsi à tous les artisans. Un numéro « dédié » à un artisan sert de
-- secours quand l'origine n'arrive pas. Secrétaire en pause : l'appel n'est pas pris (phrase
-- courte puis raccroché, ADR 0470). L'interface des réglages viendra au lot 2.

-- ---------------------------------------------------------------------------
-- Numéros de la secrétaire
-- ---------------------------------------------------------------------------
create table public.secretary_numbers (
  id uuid primary key default gen_random_uuid(),
  e164 text not null unique check (e164 ~ '^\+[1-9][0-9]{7,14}$'),
  provider text not null default 'twilio' check (provider in ('twilio')),
  kind text not null check (kind in ('partage', 'dedie')),
  -- Artisan d'un numéro dédié (vide tant qu'il n'est pas attribué) ; jamais sur un numéro partagé.
  artisan_id uuid references public.artisans (id) on delete set null,
  vapi_phone_number_id text check (char_length(vapi_phone_number_id) between 1 and 100),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind = 'dedie' or artisan_id is null)
);
create index secretary_numbers_artisan_idx on public.secretary_numbers (artisan_id) where artisan_id is not null;
alter table public.secretary_numbers enable row level security;
revoke all on public.secretary_numbers from anon;
create policy "secretary_numbers : gestion par l'équipe MENAO"
  on public.secretary_numbers for all to authenticated
  using ((select app.is_staff()))
  with check ((select app.is_staff()));
create policy "secretary_numbers : lecture du numéro dédié par l'artisan"
  on public.secretary_numbers for select to authenticated
  using (kind = 'dedie' and artisan_id = (select app.my_manager_artisan_id()));

-- ---------------------------------------------------------------------------
-- Ligne renvoyée et pause
-- ---------------------------------------------------------------------------
alter table public.secretary_settings
  add column forward_line text unique check (forward_line ~ '^\+[1-9][0-9]{7,14}$'),
  add column paused boolean not null default false;

-- ---------------------------------------------------------------------------
-- Canal des messages et numéro capté
-- ---------------------------------------------------------------------------
alter table public.secretary_messages
  add column channel text not null default 'essai' check (channel in ('essai', 'telephone')),
  -- Vrai quand le numéro est celui de l'appel (présenté par l'opérateur), confirmé par l'appelant.
  add column caller_phone_captured boolean not null default false;

-- ---------------------------------------------------------------------------
-- Artisan d'un appel (Edge Function voice-assistant, rôle service)
-- ---------------------------------------------------------------------------
-- Une seule requête par appel (Vapi attend la réponse 7,5 s au plus) : le statut, et pour un appel
-- pris, l'artisan et le contexte de l'appel (celui de voice_secretary_context). Même règle que
-- `resolveSecretaryLine` de @menao/core. Aucune information sur l'artisan quand l'appel n'est pas
-- pris.
create function public.voice_secretary_resolve(p_called text, p_forwarded text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_number public.secretary_numbers;
  v_artisan uuid;
  v_via text;
  v_settings public.secretary_settings;
  v_agents jsonb;
begin
  select * into v_number from public.secretary_numbers
  where e164 = btrim(coalesce(p_called, '')) and active;
  if not found then
    return jsonb_build_object('statut', 'numero_inconnu');
  end if;

  if coalesce(p_forwarded, '') ~ '^\+[1-9][0-9]{7,14}$' then
    select s.artisan_id into v_artisan from public.secretary_settings s where s.forward_line = p_forwarded;
    if v_artisan is not null then
      v_via := 'renvoi';
    end if;
  end if;
  if v_artisan is null and v_number.kind = 'dedie' and v_number.artisan_id is not null then
    v_artisan := v_number.artisan_id;
    v_via := 'dedie';
  end if;
  if v_artisan is null then
    return jsonb_build_object('statut', 'non_attribue');
  end if;

  if not exists (select 1 from public.artisans a where a.id = v_artisan and a.status = 'valide') then
    return jsonb_build_object('statut', 'non_inclus');
  end if;
  v_agents := app.artisan_agents(v_artisan) -> 'agents';
  if not coalesce((v_agents ->> 'secretaire')::boolean, false)
     or coalesce((v_agents ->> 'lignes')::int, 0) < 1 then
    return jsonb_build_object('statut', 'non_inclus');
  end if;
  select * into v_settings from public.secretary_settings where artisan_id = v_artisan;
  if found and v_settings.paused then
    return jsonb_build_object('statut', 'pause');
  end if;

  return jsonb_build_object(
    'statut', 'ok',
    'artisan_id', v_artisan,
    'via', v_via,
    'contexte', public.voice_secretary_context(v_artisan)
  );
end;
$$;
revoke execute on function public.voice_secretary_resolve(text, text) from public, anon, authenticated;
grant execute on function public.voice_secretary_resolve(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Message ou rendez-vous : canal de l'appel et numéro capté en plus
-- ---------------------------------------------------------------------------
drop function public.voice_secretary_record(uuid, text, text, text, text, text, text, boolean, timestamptz);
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
revoke execute on function public.voice_secretary_record(uuid, text, text, text, text, text, text, boolean, timestamptz, text, boolean)
  from public, anon, authenticated;
grant execute on function public.voice_secretary_record(uuid, text, text, text, text, text, text, boolean, timestamptz, text, boolean)
  to service_role;
