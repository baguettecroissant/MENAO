-- Voix de la secrétaire (F-273, ADR 0469) : l'artisan choisit la voix de sa secrétaire parmi
-- quatre (Claire, Lucie, Marcel, Alexandre ; catalogue `SECRETARY_VOICES` de @menao/core). Claire
-- par défaut. La voix passe en surcharge de l'appel Vapi, et les mots qui s'accordent à son genre
-- par les variables de l'appel (voice-session).

alter table public.secretary_settings
  add column voice text not null default 'claire'
    check (voice in ('claire', 'lucie', 'marcel', 'alexandre'));

-- Réglages : la voix en plus, facultative (les appels à quatre arguments gardent la voix choisie).
drop function public.save_secretary_settings(text, boolean, int, text);
create function public.save_secretary_settings(
  p_display_name text,
  p_can_book boolean,
  p_visit_minutes int,
  p_instructions text,
  p_voice text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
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
  insert into public.secretary_settings (artisan_id, display_name, can_book, visit_minutes, instructions, voice)
  values (
    v_artisan, nullif(btrim(left(coalesce(p_display_name, ''), 80)), ''), coalesce(p_can_book, true),
    p_visit_minutes, nullif(btrim(left(coalesce(p_instructions, ''), 600)), ''), coalesce(p_voice, 'claire')
  )
  on conflict (artisan_id) do update set
    display_name = excluded.display_name,
    can_book = excluded.can_book,
    visit_minutes = excluded.visit_minutes,
    instructions = excluded.instructions,
    voice = coalesce(p_voice, public.secretary_settings.voice),
    updated_at = now();
end;
$$;
revoke execute on function public.save_secretary_settings(text, boolean, int, text, text) from public, anon;
grant execute on function public.save_secretary_settings(text, boolean, int, text, text) to authenticated;

-- Contexte de l'appel : la voix choisie en plus.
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
    'consignes', s.instructions,
    'rendez_vous', coalesce(s.can_book, true),
    'duree_visite', coalesce(s.visit_minutes, 60),
    'voix', coalesce(s.voice, 'claire'),
    'droits', app.artisan_agents(a.id)
  )
  from public.artisans a
  left join public.secretary_settings s on s.artisan_id = a.id
  where a.id = p_artisan_id and a.status = 'valide'
$$;
