-- « Brancher ma ligne », lot 2 de la secrétaire sur la ligne de l'artisan (F-275, ADR 0471).
--
-- L'artisan choisit quand sa secrétaire décroche (« sans_reponse » : renvoi sur non-réponse,
-- occupation et injoignabilité ; « toujours » : renvoi inconditionnel), saisit sa ligne et compose
-- le code de renvoi vers le numéro MENAO (son numéro dédié, sinon le premier numéro partagé).
-- La ligne est marquée vérifiée par le serveur dès qu'un vrai appel arrive par le renvoi depuis
-- cette ligne (`voice_secretary_resolve`), notamment l'appel de vérification lancé depuis
-- l'écran (Edge Function secretary-line-check, 3 par heure). Pause réglable par l'artisan.

-- ---------------------------------------------------------------------------
-- Mode du renvoi et vérification
-- ---------------------------------------------------------------------------
alter table public.secretary_settings
  -- Null tant que la ligne n'est pas branchée.
  add column forward_mode text check (forward_mode in ('sans_reponse', 'toujours')),
  -- Dernier appel arrivé par le renvoi depuis `forward_line` ; remis à vide à chaque branchement.
  add column line_verified_at timestamptz;

-- ---------------------------------------------------------------------------
-- Vérifications lancées (limite de 3 par heure et par artisan)
-- ---------------------------------------------------------------------------
create table public.secretary_line_checks (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index secretary_line_checks_artisan_idx on public.secretary_line_checks (artisan_id, created_at desc);
alter table public.secretary_line_checks enable row level security;
revoke all on public.secretary_line_checks from anon;
-- Écriture par le serveur seulement (voice_secretary_line_check) ; lecture par l'équipe MENAO.
create policy "secretary_line_checks : lecture par l'équipe MENAO"
  on public.secretary_line_checks for select to authenticated
  using ((select app.is_staff()));

-- ---------------------------------------------------------------------------
-- Numéro MENAO à composer (même règle que `pickSecretaryTarget` de @menao/core)
-- ---------------------------------------------------------------------------
create function app.secretary_target_number(p_artisan_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select n.e164 from public.secretary_numbers n
  where n.active and (
    (n.kind = 'dedie' and n.artisan_id = p_artisan_id) or n.kind = 'partage'
  )
  order by (n.kind = 'dedie') desc, n.created_at, n.e164
  limit 1
$$;
revoke execute on function app.secretary_target_number(uuid) from public, anon, authenticated;

-- Artisan validé dont la formule comprend la secrétaire et au moins une ligne (ADR 0470).
create function app.secretary_line_included(p_artisan_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_agents jsonb;
begin
  if not exists (select 1 from public.artisans a where a.id = p_artisan_id and a.status = 'valide') then
    return false;
  end if;
  v_agents := app.artisan_agents(p_artisan_id) -> 'agents';
  return coalesce((v_agents ->> 'secretaire')::boolean, false)
    and coalesce((v_agents ->> 'lignes')::int, 0) >= 1;
end;
$$;
revoke execute on function app.secretary_line_included(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Ligne de la secrétaire (patron ou chef d'équipe)
-- ---------------------------------------------------------------------------
create function public.my_secretary_line()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
  v_settings public.secretary_settings;
begin
  if v_artisan is null then
    raise exception 'Réservé au patron ou au chef d''équipe' using errcode = '42501';
  end if;
  select * into v_settings from public.secretary_settings where artisan_id = v_artisan;
  return jsonb_build_object(
    'ligne', v_settings.forward_line,
    'mode', v_settings.forward_mode,
    'numero', app.secretary_target_number(v_artisan),
    'verifiee_le', v_settings.line_verified_at,
    'en_pause', coalesce(v_settings.paused, false)
  );
end;
$$;
revoke execute on function public.my_secretary_line() from public, anon;
grant execute on function public.my_secretary_line() to authenticated;

-- Branchement : ligne (E.164, unique entre artisans) et mode ; vérification remise à vide.
-- Renvoie le numéro MENAO à composer dans le code de renvoi.
create function public.secretary_line_setup(p_line text, p_mode text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
  v_line text := btrim(coalesce(p_line, ''));
  v_target text;
begin
  if v_artisan is null then
    raise exception 'Réservé au patron ou au chef d''équipe' using errcode = '42501';
  end if;
  if not app.secretary_line_included(v_artisan) then
    raise exception 'La secrétaire n''est pas comprise dans votre formule.' using errcode = '22023';
  end if;
  if coalesce(p_mode, '') not in ('sans_reponse', 'toujours') then
    raise exception 'Choisissez quand la secrétaire décroche.' using errcode = '22023';
  end if;
  if v_line !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Ce numéro de téléphone n''est pas valide.' using errcode = '22023';
  end if;
  if exists (select 1 from public.secretary_numbers n where n.e164 = v_line) then
    raise exception 'Indiquez votre propre ligne, pas un numéro de la secrétaire.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.secretary_settings s where s.forward_line = v_line and s.artisan_id <> v_artisan
  ) then
    raise exception 'Cette ligne est déjà branchée sur un autre compte MENAO. Contactez un conseiller si c''est bien la vôtre.'
      using errcode = '22023';
  end if;
  v_target := app.secretary_target_number(v_artisan);
  if v_target is null then
    raise exception 'Le branchement n''est pas encore disponible. Réessayez plus tard ou faites-vous aider par un conseiller.'
      using errcode = '22023';
  end if;
  insert into public.secretary_settings (artisan_id, forward_line, forward_mode, line_verified_at)
  values (v_artisan, v_line, p_mode, null)
  on conflict (artisan_id) do update set
    forward_line = excluded.forward_line,
    forward_mode = excluded.forward_mode,
    line_verified_at = null,
    updated_at = now();
  return v_target;
end;
$$;
revoke execute on function public.secretary_line_setup(text, text) from public, anon;
grant execute on function public.secretary_line_setup(text, text) to authenticated;

-- Débranchement (après avoir composé le code d'annulation) : la ligne n'est plus reconnue.
create function public.secretary_line_disconnect()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
begin
  if v_artisan is null then
    raise exception 'Réservé au patron ou au chef d''équipe' using errcode = '42501';
  end if;
  update public.secretary_settings
  set forward_line = null, forward_mode = null, line_verified_at = null, updated_at = now()
  where artisan_id = v_artisan;
end;
$$;
revoke execute on function public.secretary_line_disconnect() from public, anon;
grant execute on function public.secretary_line_disconnect() to authenticated;

-- Pause : l'appel renvoyé n'est pas pris (phrase courte puis raccroché, ADR 0470).
create function public.secretary_set_paused(p_paused boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
begin
  if v_artisan is null then
    raise exception 'Réservé au patron ou au chef d''équipe' using errcode = '42501';
  end if;
  if p_paused is null then
    raise exception 'Valeur manquante.' using errcode = '22023';
  end if;
  insert into public.secretary_settings (artisan_id, paused)
  values (v_artisan, p_paused)
  on conflict (artisan_id) do update set paused = excluded.paused, updated_at = now();
end;
$$;
revoke execute on function public.secretary_set_paused(boolean) from public, anon;
grant execute on function public.secretary_set_paused(boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Vérification (Edge Function secretary-line-check, rôle service)
-- ---------------------------------------------------------------------------
-- Ligne branchée, formule, numéro MENAO et limite de 3 vérifications par heure ; la vérification
-- est comptée seulement quand elle peut partir.
create function public.voice_secretary_line_check(p_artisan_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.secretary_settings;
  v_number public.secretary_numbers;
begin
  if not app.secretary_line_included(p_artisan_id) then
    return jsonb_build_object('statut', 'non_inclus');
  end if;
  select * into v_settings from public.secretary_settings where artisan_id = p_artisan_id;
  if not found or v_settings.forward_line is null then
    return jsonb_build_object('statut', 'non_branchee');
  end if;
  select * into v_number from public.secretary_numbers
  where e164 = app.secretary_target_number(p_artisan_id);
  if not found or v_number.vapi_phone_number_id is null then
    return jsonb_build_object('statut', 'indisponible');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('verification-ligne:' || p_artisan_id::text, 0));
  if (
    select count(*) from public.secretary_line_checks c
    where c.artisan_id = p_artisan_id and c.created_at > now() - interval '1 hour'
  ) >= 3 then
    return jsonb_build_object('statut', 'trop');
  end if;
  insert into public.secretary_line_checks (artisan_id) values (p_artisan_id);
  return jsonb_build_object(
    'statut', 'ok',
    'ligne', v_settings.forward_line,
    'vapi_phone_number_id', v_number.vapi_phone_number_id
  );
end;
$$;
revoke execute on function public.voice_secretary_line_check(uuid) from public, anon, authenticated;
grant execute on function public.voice_secretary_line_check(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Artisan d'un appel : ligne vérifiée au passage, appel de vérification reconnu
-- ---------------------------------------------------------------------------
-- Comme au lot 1 (ADR 0470), plus : un appel arrivé par le renvoi depuis la ligne d'un artisan
-- marque cette ligne vérifiée (même en pause ou hors formule : le renvoi marche) ; un appel dont
-- l'appelant est lui-même un numéro MENAO est l'appel de vérification revenu par le renvoi : il
-- n'est pas pris (`verification`).
drop function public.voice_secretary_resolve(text, text);
create function public.voice_secretary_resolve(p_called text, p_forwarded text, p_caller text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_number public.secretary_numbers;
  v_artisan uuid;
  v_via text;
  v_settings public.secretary_settings;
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
      update public.secretary_settings set line_verified_at = now() where artisan_id = v_artisan;
      if exists (
        select 1 from public.secretary_numbers n where n.e164 = btrim(coalesce(p_caller, '')) and n.active
      ) then
        return jsonb_build_object('statut', 'verification');
      end if;
    end if;
  end if;
  if v_artisan is null and v_number.kind = 'dedie' and v_number.artisan_id is not null then
    v_artisan := v_number.artisan_id;
    v_via := 'dedie';
  end if;
  if v_artisan is null then
    return jsonb_build_object('statut', 'non_attribue');
  end if;

  if not app.secretary_line_included(v_artisan) then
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
revoke execute on function public.voice_secretary_resolve(text, text, text) from public, anon, authenticated;
grant execute on function public.voice_secretary_resolve(text, text, text) to service_role;
