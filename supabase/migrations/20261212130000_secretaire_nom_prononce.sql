-- Nom prononcé de l'entreprise pour la secrétaire (F-279, ADR 0475).
--
-- Vrais appels du 12/12/2026 : « Marchetti Plâtrerie & Clim » était lu « Marché type loterie en
-- clim ». Le serveur remplace déjà « & » et les signes lus de travers (`spokenCompanyName` de
-- @menao/core) ; ce réglage facultatif permet en plus d'écrire le nom comme il se prononce
-- (« Marketti Plâtrerie et Clim »). Il ne sert qu'à la voix (variable `{{entreprise}}` et phrase
-- d'accueil par défaut) : les SMS, la fiche et les pages gardent le nom affiché.
--
-- La table `secretary_settings` garde sa RLS (lecture par l'artisan, écriture par
-- `save_secretary_settings` seulement) : la colonne en hérite.

alter table public.secretary_settings
  add column spoken_name text check (char_length(spoken_name) between 1 and 80);

-- ---------------------------------------------------------------------------
-- Réglages (patron ou chef d'équipe) : le nom prononcé en plus, facultatif
-- ---------------------------------------------------------------------------
-- Argument absent (null) : le nom prononcé est gardé ; vide : retiré (le nom affiché est lu).
drop function public.save_secretary_settings(text, boolean, int, text, text, text, boolean, text, boolean, boolean, boolean);
create function public.save_secretary_settings(
  p_display_name text,
  p_can_book boolean,
  p_visit_minutes int,
  p_instructions text,
  p_voice text default null,
  p_greeting text default null,
  p_transfer_urgent boolean default null,
  p_urgent_phone text default null,
  p_sms_caller boolean default null,
  p_screen_spam boolean default null,
  p_announce_closed boolean default null,
  p_spoken_name text default null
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
    greeting, transfer_urgent, urgent_phone, sms_caller, screen_spam, announce_closed, spoken_name)
  values (
    v_artisan, nullif(btrim(left(coalesce(p_display_name, ''), 80)), ''), coalesce(p_can_book, true),
    p_visit_minutes, nullif(btrim(left(coalesce(p_instructions, ''), 600)), ''), coalesce(p_voice, 'claire'),
    v_greeting, coalesce(p_transfer_urgent, true), v_phone, coalesce(p_sms_caller, true),
    coalesce(p_screen_spam, true), coalesce(p_announce_closed, true), v_spoken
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
    updated_at = now();
end;
$$;
revoke execute on function public.save_secretary_settings(text, boolean, int, text, text, text, boolean, text, boolean, boolean, boolean, text)
  from public, anon;
grant execute on function public.save_secretary_settings(text, boolean, int, text, text, text, boolean, text, boolean, boolean, boolean, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Contexte de l'appel : le nom prononcé en plus (`nom_prononce`)
-- ---------------------------------------------------------------------------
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
