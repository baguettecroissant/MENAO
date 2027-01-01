-- De l'appel au carnet, tout seul (F-509, ADR 0668). À la fin d'un vrai appel, le client dont la
-- secrétaire a noté le nom et le numéro entre au carnet de l'artisan, et l'appel lui est rattaché.
--
-- Jamais pour un appel d'essai, un démarchage, un fournisseur ou un confrère (l'analyse de l'appel dit
-- si c'est un client), ni pour l'artisan, son équipe ou un numéro MENAO. Jamais de doublon : un numéro
-- ou un nom déjà au carnet, un client rangé, ou un client MENAO ne donne pas de nouvelle fiche. Une
-- fiche existante n'est jamais modifiée. Une société (syndic, agence) ne s'enregistre pas sans son
-- SIREN : l'artisan la crée depuis l'appel, fiche déjà remplie. L'artisan la retire d'un geste (rangée, pas effacée).
-- TODO(legal) : durée de conservation d'un contact né d'un appel et jamais devenu client.

alter table public.secretary_calls
  add column created_client_id uuid references public.clients (id) on delete set null;
comment on column public.secretary_calls.created_client_id is
  'Fiche du carnet créée d''office à la fin de cet appel (F-509).';
create index secretary_calls_created_client_idx on public.secretary_calls (created_client_id)
  where created_client_id is not null;

-- ---------------------------------------------------------------------------
-- Le nom dit au téléphone
-- ---------------------------------------------------------------------------
-- « Léa Martin » → Léa, Martin ; « madame Martin » → Mme Martin (nom) ; « monsieur Paul Le Goff » →
-- Paul, Le Goff ; « Léa » → Léa (prénom) ; « M. et Mme Durand » reste entier. Aucune ligne si ce n'est
-- pas un nom (« Client », « non communiqué », « Madame »…).
create function app.caller_identity(p_name text)
returns table (first_name text, last_name text)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'), ' .,;:-');
  v_title text;
  v_rest text;
begin
  if v_name !~ '[[:alpha:]]{2}'
     or lower(v_name) ~ '^(l[ea] )?(client|cliente|appelant|appelante|correspondant|correspondante|personne|particulier|prospect)( .*)?$'
     or lower(v_name) ~ '^(inconnue?|anonyme|aucun|null|sans nom|pas de nom|non (communiqu|pr[ée]cis|donn|renseign|fourni|indiqu).*)$' then
    return;
  end if;
  v_title := case
    when v_name ~* '^(monsieur|mr|m)(\.|\s|$)' then 'M.'
    when v_name ~* '^(madame|mme)(\.|\s|$)' then 'Mme'
    when v_name ~* '^(mademoiselle|mlle)(\.|\s|$)' then 'Mlle'
  end;
  v_rest := case when v_title is null then v_name
    else btrim(regexp_replace(v_name, '^(monsieur|mr|m|madame|mme|mademoiselle|mlle)(\.|\s|$)\s*', '', 'i')) end;
  if v_rest !~ '[[:alpha:]]{2}' then
    return;
  end if;
  if v_name ~* '\s(et|&)\s' then
    last_name := left(v_name, 80);
  elsif position(' ' in v_rest) > 0 then
    first_name := left(split_part(v_rest, ' ', 1), 80);
    last_name := left(substr(v_rest, position(' ' in v_rest) + 1), 80);
  elsif v_title is not null then
    last_name := left(v_title || ' ' || v_rest, 80);
  else
    first_name := left(v_rest, 80);
  end if;
  return next;
end;
$$;
revoke execute on function app.caller_identity(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- La fiche du client
-- ---------------------------------------------------------------------------
create function app.secretary_add_client(p_call_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.secretary_calls;
  v_key text;
  v_first text;
  v_last text;
  v_address text;
  v_postcode text;
  v_city text;
  v_notes text;
  v_known uuid;
  v_id uuid;
begin
  select * into c from public.secretary_calls where id = p_call_id;
  v_key := app.phone_key(c.caller_phone);
  if c.id is null or c.channel <> 'telephone' or c.client_id is not null or c.chantier_id is not null
     or c.created_client_id is not null or v_key is null
     or c.outcome not in ('urgent', 'rendez_vous', 'message') then
    return null;
  end if;

  -- Deux appels qui finissent ensemble : une fiche à la fois par artisan.
  perform pg_advisory_xact_lock(hashtextextended('carnet:' || c.artisan_id::text, 0));

  -- Déjà au carnet : l'appel lui est rattaché, sa fiche ne change pas.
  select cl.id into v_known from public.clients cl
  where cl.artisan_id = c.artisan_id and cl.archived_at is null and app.phone_key(cl.phone) = v_key
  order by cl.created_at desc limit 1;
  if v_known is not null then
    update public.secretary_calls set client_id = v_known where id = c.id;
    return null;
  end if;

  -- Un client, pas un fournisseur ni un confrère. Sans analyse : seulement s'il a pris rendez-vous.
  if not coalesce((c.details -> 'client') = 'true'::jsonb,
    exists (select 1 from public.secretary_messages m where m.call_id = c.call_id and m.kind = 'rendez_vous')) then
    return null;
  end if;

  -- Syndic, agence, entreprise : il manque le SIREN, l'artisan complète la fiche depuis l'appel.
  if nullif(btrim(c.details ->> 'societe'), '') is not null then
    return null;
  end if;

  -- Client rangé par l'artisan, ou client MENAO (même si sa demande n'est pas encore acceptée).
  if exists (
    select 1 from public.clients cl where cl.artisan_id = c.artisan_id and app.phone_key(cl.phone) = v_key
  ) or exists (
    select 1 from public.chantiers h
    join public.requests r on r.id = h.request_id
    left join public.profiles p on p.user_id = h.particulier_id
    where h.artisan_id = c.artisan_id and h.origin = 'menao' and h.status <> 'annule'
      and v_key in (app.phone_key(r.contact_phone), app.phone_key(p.phone))
  ) then
    return null;
  end if;

  -- L'artisan ou son équipe qui essaie la ligne, et les numéros MENAO.
  if exists (
    select 1 from public.profiles p
    where app.phone_key(p.phone) = v_key and p.user_id in (
      select a.user_id from public.artisans a where a.id = c.artisan_id
      union all select m.user_id from public.artisan_members m where m.artisan_id = c.artisan_id)
  ) or exists (
    select 1 from public.secretary_settings s
    where s.artisan_id = c.artisan_id and v_key in (app.phone_key(s.forward_line), app.phone_key(s.urgent_phone))
  ) or exists (select 1 from public.secretary_numbers n where app.phone_key(n.e164) = v_key) then
    return null;
  end if;

  select i.first_name, i.last_name into v_first, v_last from app.caller_identity(c.caller_name) i;
  if v_first is null and v_last is null then
    return null;
  end if;
  -- Même nom au carnet, autre numéro ou sans numéro : peut-être la même personne, l'artisan choisit.
  if exists (
    select 1 from public.clients cl
    where cl.artisan_id = c.artisan_id and v_last is not null
      and app.fold_text(regexp_replace(concat_ws(' ', cl.first_name, cl.last_name), '^(m\.?|mr|mme|mlle|monsieur|madame)\s+', '', 'i'))
        = app.fold_text(regexp_replace(concat_ws(' ', v_first, v_last), '^(m\.?|mme|mlle)\s+', '', 'i'))
  ) then
    return null;
  end if;

  v_address := btrim(regexp_replace(coalesce(c.details ->> 'adresse', ''), '\s+', ' ', 'g'));
  v_city := nullif(btrim(coalesce(c.city, '')), '');
  v_postcode := substring(v_address from '(?:^|[^0-9])([0-9]{5})(?:[^0-9]|$)');
  if v_postcode is not null then
    v_city := coalesce(v_city, nullif(btrim(split_part(v_address, v_postcode, 2), ' ,.-'), ''));
    v_address := split_part(v_address, v_postcode, 1);
  elsif v_city is not null and right(lower(v_address), char_length(v_city)) = lower(v_city) then
    v_address := left(v_address, char_length(v_address) - char_length(v_city));
  end if;
  v_address := nullif(btrim(v_address, ' ,.-'), '');

  v_notes := 'Premier appel le ' || to_char(c.started_at at time zone 'Europe/Paris', 'DD/MM/YYYY')
    || coalesce(' : ' || nullif(btrim(c.details ->> 'metier', ' .'), ''), '') || '.';

  insert into public.clients (artisan_id, kind, first_name, last_name, phone, adresse, code_postal,
    ville_nom, notes)
  values (c.artisan_id, 'particulier', v_first, v_last,
    case when c.caller_phone ~ '^\+33[1-9][0-9]{8}$'
      then btrim(regexp_replace('0' || substr(c.caller_phone, 4), '([0-9]{2})', '\1 ', 'g')) else c.caller_phone end,
    left(v_address, 300), v_postcode, left(v_city, 100), left(v_notes, 1000))
  returning id into v_id;
  update public.secretary_calls set client_id = v_id, created_client_id = v_id where id = c.id;
  return v_id;
end;
$$;
revoke execute on function app.secretary_add_client(uuid) from public, anon, authenticated;

-- « Retirer du carnet » : ce n'était pas un client. La fiche est rangée, et ce numéro n'y revient pas
-- tout seul. Impossible une fois un chantier ouvert pour lui.
create function public.secretary_remove_client(p_call_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_client uuid;
begin
  if v_artisan is null then
    raise exception 'Réservé au patron de l''entreprise' using errcode = '42501';
  end if;
  select c.created_client_id into v_client from public.secretary_calls c
  where c.id = p_call_id and c.artisan_id = v_artisan;
  if v_client is null then
    raise exception 'Fiche introuvable' using errcode = '42501';
  end if;
  if exists (select 1 from public.chantiers h where h.client_id = v_client) then
    raise exception 'Un chantier est ouvert pour ce client : rangez-le depuis votre carnet.' using errcode = '22023';
  end if;
  update public.clients set archived_at = coalesce(archived_at, now()) where id = v_client and artisan_id = v_artisan;
  update public.secretary_calls set client_id = null where client_id = v_client and artisan_id = v_artisan;
  update public.secretary_calls set created_client_id = null
  where created_client_id = v_client and artisan_id = v_artisan;
end;
$$;
revoke execute on function public.secretary_remove_client(uuid) from public, anon;
grant execute on function public.secretary_remove_client(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Rapport de fin d'appel : la même fonction (F-423), puis la fiche du client
-- ---------------------------------------------------------------------------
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

  -- Le client entre au carnet (F-509) ; un échec ici ne perd jamais la fiche de l'appel.
  begin
    perform app.secretary_add_client(v_id);
  exception when others then
    raise warning 'Fiche client non créée (%)', sqlstate;
  end;
  return v_id;
end;
$$;
