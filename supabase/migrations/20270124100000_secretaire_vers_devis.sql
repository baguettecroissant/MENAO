-- De l'appel au client, au devis et au rendez-vous (F-424, ADR 0592) : le numéro qui appelle est
-- rapproché du carnet et des chantiers, un appel devient un client et un chantier, un rendez-vous se
-- pose depuis sa fiche. « En ce moment » : une consigne qui s'arrête à sa date. Numéro dédié : la
-- vérification du branchement aboutit aussi quand l'opérateur ne transmet pas la ligne d'origine.

-- ---------------------------------------------------------------------------
-- Numéros comparables, écrits de toutes les façons (« 06 12… », « +33 6 12… », « 0033 (0)6 12… »)
-- ---------------------------------------------------------------------------
create function app.phone_key(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when d ~ '^0[1-9][0-9]{8}$' then substr(d, 2)
    when d ~ '^33[1-9][0-9]{8}$' then substr(d, 3)
    when d ~ '^330[1-9][0-9]{8}$' then substr(d, 4)
    when d ~ '^0033[1-9][0-9]{8}$' then substr(d, 5)
    when d ~ '^00330[1-9][0-9]{8}$' then substr(d, 6)
    when char_length(d) >= 8 then d
  end
  from (select regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') as d) x
$$;
revoke execute on function app.phone_key(text) from public, anon, authenticated;

-- Clients de l'artisan derrière des numéros : son carnet, puis ses clients MENAO une fois la demande
-- acceptée (avant, leur identité n'est pas montrée). Un seul client et un seul chantier par numéro,
-- le chantier le plus récent d'abord.
create function app.known_callers(p_artisan_id uuid, p_keys text[])
returns table (key text, client_id uuid, first_name text, last_name text, company_name text,
  chantier_id uuid, title text, status public.chantier_status)
language sql
stable
security definer
set search_path = ''
as $$
  with people as (
    select app.phone_key(c.phone) as key, c.id as client_id, c.first_name, c.last_name, c.company_name,
      h.id as chantier_id, h.title, h.status, 1 as rank, coalesce(h.created_at, c.created_at) as at
    from public.clients c
    left join public.chantiers h on h.client_id = c.id and h.artisan_id = p_artisan_id and h.status <> 'annule'
    where c.artisan_id = p_artisan_id and c.archived_at is null and app.phone_key(c.phone) = any (p_keys)
    union all
    select app.phone_key(x.phone), null, p.first_name, p.last_name, null, h.id, h.title, h.status, 2, h.created_at
    from public.chantiers h
    join public.requests r on r.id = h.request_id
    left join public.profiles p on p.user_id = h.particulier_id
    cross join lateral (values (r.contact_phone), (p.phone)) as x (phone)
    where h.artisan_id = p_artisan_id and h.origin = 'menao' and h.status not in ('demande_envoyee', 'annule')
      and app.phone_key(x.phone) = any (p_keys)
  )
  select distinct on (key) key, client_id, first_name, last_name, company_name, chantier_id, title, status
  from people
  order by key, rank, at desc
$$;
revoke execute on function app.known_callers(uuid, text[]) from public, anon, authenticated;

-- Pour la page Secrétaire : qui se cache derrière les numéros des appels affichés. La fiche du
-- carnet est réservée au patron ; un chef voit le nom et le chantier s'il y a accès.
create function public.my_secretary_callers(p_phones text[])
returns table (phone text, client_id uuid, name text, chantier_id uuid, title text, status public.chantier_status)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select app.my_manager_artisan_id() as artisan_id, app.my_owned_artisan_id() is not null as patron
  ), asked as (
    select distinct p.phone, app.phone_key(p.phone) as key from unnest(p_phones[1:300]) as p (phone)
  )
  select a.phone,
    case when me.patron then k.client_id end,
    coalesce(k.company_name, nullif(btrim(concat_ws(' ', k.first_name, k.last_name)), '')),
    k.chantier_id, k.title, k.status
  from me
  cross join lateral app.known_callers(me.artisan_id, (select array_agg(x.key) from asked x where x.key is not null)) k
  join asked a on a.key = k.key
  where (me.patron or (k.chantier_id is not null and app.can_see_chantier(k.chantier_id, me.artisan_id)))
$$;
revoke execute on function public.my_secretary_callers(text[]) from public, anon;
grant execute on function public.my_secretary_callers(text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Un appel, son client et son chantier
-- ---------------------------------------------------------------------------
alter table public.secretary_calls
  add column client_id uuid references public.clients (id) on delete set null,
  add column chantier_id uuid references public.chantiers (id) on delete set null;
create index secretary_calls_client_idx on public.secretary_calls (client_id) where client_id is not null;
create index secretary_calls_chantier_idx on public.secretary_calls (chantier_id) where chantier_id is not null;

-- Le patron a créé (ou reconnu) le client, puis peut-être son chantier, depuis l'appel. Un chantier
-- créé : l'appel est traité.
create function public.secretary_attach_call(p_call_id uuid, p_client_id uuid, p_chantier_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
begin
  if v_artisan is null then
    raise exception 'Réservé au patron de l''entreprise' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clients c where c.id = p_client_id and c.artisan_id = v_artisan) then
    raise exception 'Client introuvable' using errcode = '42501';
  end if;
  if p_chantier_id is not null and not exists (
    select 1 from public.chantiers h
    where h.id = p_chantier_id and h.artisan_id = v_artisan and h.client_id = p_client_id
  ) then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  update public.secretary_calls set
    client_id = p_client_id,
    chantier_id = coalesce(p_chantier_id, chantier_id),
    done_at = case when p_chantier_id is not null then coalesce(done_at, now()) else done_at end
  where id = p_call_id and artisan_id = v_artisan;
  if not found then
    raise exception 'Appel introuvable' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.secretary_attach_call(uuid, uuid, uuid) from public, anon;
grant execute on function public.secretary_attach_call(uuid, uuid, uuid) to authenticated;

-- Rendez-vous posé par l'artisan depuis la fiche d'un appel, après avoir rappelé : le même créneau
-- d'agenda que ceux de la secrétaire (nom, téléphone, lieu et motif), et l'appel est traité.
create function public.secretary_book_call(
  p_call_id uuid,
  p_date date,
  p_time time,
  p_minutes integer,
  p_place text default null
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.secretary_calls;
  v_start timestamptz;
  v_slot uuid;
  v_name text;
begin
  select * into c from public.secretary_calls
  where id = p_call_id and artisan_id = app.my_manager_artisan_id()
  for update;
  if not found then
    raise exception 'Appel introuvable' using errcode = '42501';
  end if;
  if c.caller_phone is null then
    raise exception 'Numéro masqué : posez ce rendez-vous depuis l''agenda.' using errcode = '22023';
  end if;
  if coalesce(p_minutes, 0) not between 15 and 480 then
    raise exception 'Durée invalide.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.secretary_messages m
    where m.call_id = c.call_id and m.kind = 'rendez_vous' and m.blocked_slot_id is not null
  ) then
    raise exception 'Un rendez-vous est déjà posé pour cet appel.' using errcode = '22023';
  end if;
  v_start := app.appointment_start(p_date, p_time);
  v_name := coalesce(c.caller_name, 'Client');
  insert into public.artisan_blocked_slots (artisan_id, starts_at, ends_at, label, place)
  values (c.artisan_id, v_start, v_start + make_interval(mins => p_minutes), left('RDV : ' || v_name, 80),
    nullif(left(btrim(regexp_replace(coalesce(p_place, ''), '\s+', ' ', 'g')), 120), ''))
  returning id into v_slot;
  insert into public.secretary_messages (artisan_id, call_id, kind, caller_name, caller_phone, city, reason,
    urgent, appointment_at, blocked_slot_id, channel, caller_phone_captured)
  values (c.artisan_id, c.call_id, 'rendez_vous', v_name, c.caller_phone, c.city,
    left(coalesce((select m.reason from public.secretary_messages m where m.call_id = c.call_id order by m.created_at limit 1),
      c.summary, 'Rendez-vous posé après l''appel'), 500),
    false, v_start, v_slot, c.channel, c.caller_phone_captured);
  update public.secretary_calls set done_at = coalesce(done_at, now()),
    outcome = case when outcome = 'urgent' then outcome else 'rendez_vous' end
  where id = c.id;
  return v_start;
end;
$$;
revoke execute on function public.secretary_book_call(uuid, date, time, integer, text) from public, anon;
grant execute on function public.secretary_book_call(uuid, date, time, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- « En ce moment » : une consigne qui s'arrête à sa date
-- ---------------------------------------------------------------------------
alter table public.secretary_settings
  add column notice text check (char_length(notice) between 1 and 300),
  add column notice_until date,
  add constraint secretary_settings_notice_until check (notice_until is null or notice is not null);

create function public.secretary_set_notice(p_notice text, p_until date default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
  v_notice text := nullif(btrim(regexp_replace(coalesce(p_notice, ''), '\s+', ' ', 'g')), '');
begin
  if v_artisan is null then
    raise exception 'Réservé au patron ou au chef d''équipe' using errcode = '42501';
  end if;
  if char_length(v_notice) > 300 then
    raise exception '300 caractères au plus.' using errcode = '22023';
  end if;
  if v_notice is not null and p_until < (now() at time zone 'Europe/Paris')::date then
    raise exception 'Choisissez une date à venir.' using errcode = '22023';
  end if;
  insert into public.secretary_settings (artisan_id, notice, notice_until)
  values (v_artisan, v_notice, case when v_notice is not null then p_until end)
  on conflict (artisan_id) do update set
    notice = excluded.notice, notice_until = excluded.notice_until, updated_at = now();
end;
$$;
revoke execute on function public.secretary_set_notice(text, date) from public, anon;
grant execute on function public.secretary_set_notice(text, date) to authenticated;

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
    -- « En ce moment » (F-424), jusqu'à sa date.
    'en_ce_moment', case when s.notice_until is null or s.notice_until >= (now() at time zone 'Europe/Paris')::date
      then s.notice end,
    'en_ce_moment_jusqu_au', s.notice_until,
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

-- ---------------------------------------------------------------------------
-- Numéro dédié : branchement vérifié
-- ---------------------------------------------------------------------------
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
  -- Numéro dédié : l'opérateur ne transmet pas toujours la ligne d'origine. L'appel de vérification,
  -- parti il y a moins de cinq minutes et revenu d'un numéro MENAO, prouve le renvoi (F-424).
  if v_via = 'dedie' and v_caller_menao and exists (
    select 1 from public.secretary_line_checks l
    where l.artisan_id = v_artisan and l.created_at > now() - interval '5 minutes'
  ) then
    update public.secretary_settings set line_verified_at = now()
    where artisan_id = v_artisan and forward_line is not null;
    return jsonb_build_object('statut', 'verification');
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
