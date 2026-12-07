-- F-244 (lot 100) — « Être prévenu à l'ouverture » : avant l'ouverture des demandes de devis
-- (ADR 0387), un visiteur de l'application laisse une notification sur son téléphone et/ou son
-- adresse e-mail. Rien d'autre n'est gardé : son projet reste sur le téléphone. ADR 0442.
--
-- TODO(legal) : base légale et durée de conservation des adresses (consentement recueilli par la
-- case « J'accepte de recevoir un e-mail de MENAO à l'ouverture, puis plus rien »). Les lignes
-- sont prévues pour être supprimées une fois l'alerte envoyée.

create table public.launch_alerts (
  id uuid primary key default gen_random_uuid(),
  email extensions.citext unique
    check (email is null or (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  -- Moment où le visiteur a coché la case d'accord (obligatoire avec une adresse).
  email_consent_at timestamptz,
  push_token text unique
    check (push_token is null or push_token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]$'),
  platform public.push_platform,
  -- Alerte envoyée (le jour de l'ouverture), une seule fois.
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint launch_alerts_un_canal check (email is not null or push_token is not null),
  constraint launch_alerts_accord check (email is null or email_consent_at is not null),
  constraint launch_alerts_plateforme check (push_token is null or platform is not null)
);
alter table public.launch_alerts enable row level security;
-- Écriture par `subscribe_launch_alert` seulement (security definer) ; lecture par les admins.
revoke all on public.launch_alerts from anon, authenticated;
grant select on public.launch_alerts to authenticated;
create policy "launch_alerts : lecture par les administrateurs"
  on public.launch_alerts for select to authenticated
  using ((select app.is_admin()));

-- Inscription à l'alerte, ouverte aux visiteurs (sans compte ou en session anonyme). Une adresse
-- ou un jeton déjà inscrits ne créent pas de doublon. Ne renvoie rien : on ne dit jamais si une
-- adresse était déjà connue.
create function public.subscribe_launch_alert(
  p_email text default null,
  p_email_consent boolean default false,
  p_push_token text default null,
  p_platform public.push_platform default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_token text := nullif(trim(coalesce(p_push_token, '')), '');
begin
  if v_email is null and v_token is null then
    raise exception 'Une adresse e-mail ou une notification est nécessaire' using errcode = '22023';
  end if;
  if v_email is not null and not coalesce(p_email_consent, false) then
    raise exception 'Accord requis pour l''e-mail d''ouverture' using errcode = '22023';
  end if;
  if v_token is not null and p_platform is null then
    raise exception 'Plateforme requise avec une notification' using errcode = '22023';
  end if;
  if v_email is not null then
    insert into public.launch_alerts (email, email_consent_at)
    values (v_email, now())
    on conflict (email) do nothing;
  end if;
  if v_token is not null then
    insert into public.launch_alerts (push_token, platform)
    values (v_token, p_platform)
    on conflict (push_token) do update set platform = excluded.platform;
  end if;
end;
$$;
revoke execute on function public.subscribe_launch_alert(text, boolean, text, public.push_platform)
  from public;
grant execute on function public.subscribe_launch_alert(text, boolean, text, public.push_platform)
  to anon, authenticated;
