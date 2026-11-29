-- F-198 (lot 87, ADR 0398) : le coach de poche des conseillers.
--
-- Réponse express à une objection, numéro trouvé sur le site de l'entreprise, entraînement à voix
-- haute et conseils du lundi tirés des comptes rendus. Les appels payants passent par
-- `coach_reserve` (plafonds par jour et par mois, coût estimé journalisé sans aucun texte). La
-- prochaine meilleure action, elle, est calculée par des règles (@menao/core), sans base ni IA.

-- ---------------------------------------------------------------------------------------------
-- Réglages et journal des coûts
-- ---------------------------------------------------------------------------------------------
create table public.commercial_coach_settings (
  id boolean primary key default true check (id),
  voice_minutes_day int not null default 10 check (voice_minutes_day between 0 and 120),
  phone_searches_day int not null default 10 check (phone_searches_day between 0 and 100),
  monthly_budget_cents int not null default 15000 check (monthly_budget_cents between 0 and 1000000),
  -- Dernière semaine (lundi) dont les conseils ont été demandés.
  tips_requested_week date,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index commercial_coach_settings_updated_by_idx on public.commercial_coach_settings (updated_by);
create trigger commercial_coach_settings_set_updated_at before update on public.commercial_coach_settings
  for each row execute function app.set_updated_at();
insert into public.commercial_coach_settings default values;
alter table public.commercial_coach_settings enable row level security;
revoke all on public.commercial_coach_settings from anon, authenticated;
grant select on public.commercial_coach_settings to authenticated;
create policy "commercial_coach_settings : lecture par les admins"
  on public.commercial_coach_settings for select to authenticated
  using ((select app.is_admin()));

-- Une ligne par appel payant : outil, unités (réponses, recherches, minutes) et coût estimé en
-- millièmes de centime. Aucun texte, aucune donnée personnelle.
create table public.commercial_coach_usage (
  id uuid primary key default gen_random_uuid(),
  commercial_id uuid not null references public.commercials (id) on delete cascade,
  tool text not null check (tool in ('objection', 'bilan', 'numero', 'voix')),
  units numeric(6, 2) not null check (units >= 0),
  cost_millicents int not null check (cost_millicents >= 0),
  created_at timestamptz not null default now()
);
create index commercial_coach_usage_commercial_idx on public.commercial_coach_usage (commercial_id, created_at desc);
create index commercial_coach_usage_created_idx on public.commercial_coach_usage (created_at);
alter table public.commercial_coach_usage enable row level security;
revoke all on public.commercial_coach_usage from anon, authenticated;
grant select on public.commercial_coach_usage to authenticated;
create policy "commercial_coach_usage : lecture par le conseiller ou un admin"
  on public.commercial_coach_usage for select to authenticated
  using (commercial_id = (select app.my_commercial_id()) or (select app.is_admin()));

-- Coût estimé d'une unité (mêmes valeurs que COACH_UNIT_COST_MILLICENTS, @menao/core).
create function app.coach_unit_cost(p_tool text)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_tool when 'objection' then 900 when 'bilan' then 1000 when 'numero' then 3000
    when 'voix' then 18000 else 0 end
$$;
revoke execute on function app.coach_unit_cost(text) from public, anon, authenticated;

-- Début du jour et du mois à Paris.
create function app.paris_day_start(p_now timestamptz default now())
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select date_trunc('day', p_now at time zone 'Europe/Paris') at time zone 'Europe/Paris'
$$;
revoke execute on function app.paris_day_start(timestamptz) from public, anon, authenticated;

/*
 * Réserve un appel payant pour un conseiller actif (appelée par la fonction commercial-copilot
 * avec la clé serveur) : plafond du jour (recherches, minutes de voix) et plafond du mois (tous
 * outils, tous conseillers). Voix : réserve au plus les minutes qui restent aujourd'hui.
 * Statuts : ok, interdit, plafond_jour, plafond_mois.
 */
create function public.coach_reserve(p_user uuid, p_tool text, p_units numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_commercial uuid;
  v_settings public.commercial_coach_settings;
  v_units numeric := greatest(coalesce(p_units, 0), 0);
  v_today numeric;
  v_month bigint;
  v_cost int;
  v_id uuid;
begin
  if p_tool is null or p_tool not in ('objection', 'bilan', 'numero', 'voix') then
    raise exception 'Outil inconnu.' using errcode = '22023';
  end if;
  select c.id into v_commercial from public.commercials c where c.user_id = p_user and c.status = 'actif';
  if v_commercial is null then
    return jsonb_build_object('status', 'interdit');
  end if;
  select * into v_settings from public.commercial_coach_settings for update;
  if p_tool in ('numero', 'voix') then
    select coalesce(sum(u.units), 0) into v_today from public.commercial_coach_usage u
    where u.commercial_id = v_commercial and u.tool = p_tool and u.created_at >= app.paris_day_start();
    if p_tool = 'numero' and v_today >= v_settings.phone_searches_day then
      return jsonb_build_object('status', 'plafond_jour');
    end if;
    if p_tool = 'voix' then
      v_units := least(v_units, v_settings.voice_minutes_day - v_today);
      if v_units <= 0 then
        return jsonb_build_object('status', 'plafond_jour');
      end if;
    end if;
  end if;
  v_cost := ceil(app.coach_unit_cost(p_tool) * v_units)::int;
  select coalesce(sum(u.cost_millicents), 0) into v_month from public.commercial_coach_usage u
  where u.created_at >= date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
  if v_month + v_cost > v_settings.monthly_budget_cents::bigint * 1000 then
    return jsonb_build_object('status', 'plafond_mois');
  end if;
  insert into public.commercial_coach_usage (commercial_id, tool, units, cost_millicents)
  values (v_commercial, p_tool, v_units, v_cost)
  returning id into v_id;
  return jsonb_build_object('status', 'ok', 'usage_id', v_id, 'units', v_units);
end;
$$;
revoke execute on function public.coach_reserve(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.coach_reserve(uuid, text, numeric) to service_role;

-- Fin d'un entraînement à voix haute : les minutes réservées sont ramenées à la durée réelle
-- (jamais augmentées).
create function public.coach_release_voice(p_user uuid, p_usage uuid, p_seconds int)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.commercial_coach_usage u
  set units = least(u.units, ceil(greatest(coalesce(p_seconds, 0), 0) / 60.0)),
    cost_millicents = least(u.cost_millicents,
      ceil(app.coach_unit_cost('voix') * ceil(greatest(coalesce(p_seconds, 0), 0) / 60.0))::int)
  where u.id = p_usage and u.tool = 'voix'
    and u.commercial_id = (select c.id from public.commercials c where c.user_id = p_user)
$$;
revoke execute on function public.coach_release_voice(uuid, uuid, int) from public, anon, authenticated;
grant execute on function public.coach_release_voice(uuid, uuid, int) to service_role;

create function public.admin_save_commercial_coach_settings(
  p_voice_minutes_day int,
  p_phone_searches_day int,
  p_monthly_budget_cents int
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.require_admin();
  if p_voice_minutes_day not between 0 and 120 or p_phone_searches_day not between 0 and 100
     or p_monthly_budget_cents not between 0 and 1000000 then
    raise exception 'Réglage hors limites.' using errcode = '22023';
  end if;
  update public.commercial_coach_settings set voice_minutes_day = p_voice_minutes_day,
    phone_searches_day = p_phone_searches_day, monthly_budget_cents = p_monthly_budget_cents,
    updated_by = (select auth.uid());
  perform app.audit('commercial.coach_reglages', 'commercial_coach_settings', null, jsonb_build_object(
    'voix', p_voice_minutes_day, 'numeros', p_phone_searches_day, 'plafond', p_monthly_budget_cents));
end;
$$;
revoke execute on function public.admin_save_commercial_coach_settings(int, int, int) from public, anon;
grant execute on function public.admin_save_commercial_coach_settings(int, int, int) to authenticated;

-- Back-office : coût du mois par outil, conseillers qui l'utilisent, avis sur les bilans.
create function public.admin_commercial_coach()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month timestamptz := date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
begin
  perform app.require_admin();
  return jsonb_build_object(
    'settings', (select to_jsonb(s) - 'id' - 'updated_by' - 'tips_requested_week'
      from public.commercial_coach_settings s),
    'tools', coalesce((
      select jsonb_agg(jsonb_build_object('tool', t.tool, 'units', coalesce(u.units, 0),
        'cost_millicents', coalesce(u.cost, 0)) order by t.ord)
      from (values ('objection', 1), ('bilan', 2), ('numero', 3), ('voix', 4)) t (tool, ord)
      left join (
        select tool, sum(units) units, sum(cost_millicents) cost from public.commercial_coach_usage
        where created_at >= v_month group by tool
      ) u on u.tool = t.tool
    ), '[]'::jsonb),
    'commercials', (select count(distinct commercial_id) from public.commercial_coach_usage
      where created_at >= v_month),
    'tips_total', (select count(*) from public.commercial_weekly_tips
      where created_at >= v_month and jsonb_array_length(tips) > 0),
    'tips_useful', (select count(*) from public.commercial_weekly_tips
      where created_at >= v_month and feedback = 'utile')
  );
end;
$$;

revoke execute on function public.admin_commercial_coach() from public, anon;
grant execute on function public.admin_commercial_coach() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Numéro trouvé sur le site de l'entreprise
-- ---------------------------------------------------------------------------------------------
alter table public.prospect_follows
  add column phone_source text check (phone_source ~ '^https://' and char_length(phone_source) <= 500);

-- « Garder ce numéro » : il entre dans le suivi du conseiller (le prospect est suivi si besoin),
-- avec la page où il a été trouvé.
create function public.commercial_keep_found_phone(p_prospect uuid, p_phone text, p_source text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
  v_owner uuid;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  if p_phone is null or p_phone !~ '^\+33[1-9][0-9]{8}$' then
    raise exception 'Téléphone invalide.' using errcode = '22023';
  end if;
  if p_source is null or p_source !~ '^https://' or char_length(p_source) > 500 then
    raise exception 'Source invalide.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.prospects p where p.id = p_prospect) then
    raise exception 'Prospect introuvable.' using errcode = 'P0002';
  end if;
  select f.commercial_id into v_owner from public.prospect_follows f where f.prospect_id = p_prospect;
  if v_owner is not null and v_owner <> v_me then
    raise exception 'Prospect suivi par un autre conseiller.' using errcode = '42501';
  end if;
  insert into public.prospect_follows (prospect_id, commercial_id, phone, phone_source)
  values (p_prospect, v_me, p_phone, p_source)
  on conflict (prospect_id) do update set phone = excluded.phone, phone_source = excluded.phone_source;
end;
$$;
revoke execute on function public.commercial_keep_found_phone(uuid, text, text) from public, anon;
grant execute on function public.commercial_keep_found_phone(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Conseils du lundi
-- ---------------------------------------------------------------------------------------------
create table public.commercial_weekly_tips (
  commercial_id uuid not null references public.commercials (id) on delete cascade,
  -- Lundi de la semaine où les conseils sont donnés (comptes rendus de la semaine d'avant).
  week_start date not null check (extract(isodow from week_start) = 1),
  tips jsonb not null default '[]' check (jsonb_typeof(tips) = 'array' and jsonb_array_length(tips) <= 3),
  stats jsonb not null default '{}' check (jsonb_typeof(stats) = 'object'),
  feedback text check (feedback in ('utile', 'pas_pour_moi')),
  created_at timestamptz not null default now(),
  primary key (commercial_id, week_start)
);
alter table public.commercial_weekly_tips enable row level security;
revoke all on public.commercial_weekly_tips from anon, authenticated;
grant select on public.commercial_weekly_tips to authenticated;
create policy "commercial_weekly_tips : lecture par le conseiller ou un admin"
  on public.commercial_weekly_tips for select to authenticated
  using (commercial_id = (select app.my_commercial_id()) or (select app.is_admin()));

-- Chiffres d'une semaine (lundi p_week) : visites (comptes rendus), inscrits, validés.
create function app.coach_week_stats(p_commercial uuid, p_week date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'visites', (select count(*) from public.prospect_reports r where r.commercial_id = p_commercial
      and r.created_at >= p_week::timestamp at time zone 'Europe/Paris'
      and r.created_at < (p_week + 7)::timestamp at time zone 'Europe/Paris'),
    'inscrits', (select count(*) from public.commercial_attributions a where a.commercial_id = p_commercial
      and a.created_at >= p_week::timestamp at time zone 'Europe/Paris'
      and a.created_at < (p_week + 7)::timestamp at time zone 'Europe/Paris'),
    'valides', coalesce((select v.valides from app.pace_validations() v
      where v.commercial_id = p_commercial and v.semaine = p_week), 0)
  )
$$;
revoke execute on function app.coach_week_stats(uuid, date) from public, anon, authenticated;

/*
 * Matière des conseils (fonction commercial-copilot, clé serveur) : pour chaque conseiller actif,
 * ses comptes rendus de la semaine d'avant (résumé, intérêt, objections, jour ; sans nom ni
 * coordonnées de l'artisan) et ses chiffres. Seuls ceux qui n'ont pas encore leurs conseils.
 */
create function public.coach_weekly_inputs(p_week date)
returns table (commercial_id uuid, user_id uuid, first_name text, reports jsonb, stats jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.user_id, pr.first_name,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'jour', (array['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'])[
          extract(isodow from r.created_at at time zone 'Europe/Paris')::int],
        'heure', to_char(r.created_at at time zone 'Europe/Paris', 'HH24'),
        'metier', p.ape_code,
        'commune', p.commune,
        'resume', r.summary,
        'interet', r.interest,
        'objections', to_jsonb(r.objections)
      ) order by r.created_at)
      from public.prospect_reports r join public.prospects p on p.id = r.prospect_id
      where r.commercial_id = c.id
        and r.created_at >= (p_week - 7)::timestamp at time zone 'Europe/Paris'
        and r.created_at < p_week::timestamp at time zone 'Europe/Paris'
    ), '[]'::jsonb),
    app.coach_week_stats(c.id, p_week - 7)
  from public.commercials c
  left join public.profiles pr on pr.user_id = c.user_id
  where c.status = 'actif' and c.user_id is not null
    and not exists (select 1 from public.commercial_weekly_tips w
      where w.commercial_id = c.id and w.week_start = p_week)
$$;
revoke execute on function public.coach_weekly_inputs(date) from public, anon, authenticated;
grant execute on function public.coach_weekly_inputs(date) to service_role;

create function public.coach_save_weekly_tips(p_commercial uuid, p_week date, p_tips jsonb, p_stats jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.commercial_weekly_tips (commercial_id, week_start, tips, stats)
  values (p_commercial, p_week, coalesce(p_tips, '[]'::jsonb), coalesce(p_stats, '{}'::jsonb))
  on conflict (commercial_id, week_start) do nothing
$$;
revoke execute on function public.coach_save_weekly_tips(uuid, date, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.coach_save_weekly_tips(uuid, date, jsonb, jsonb) to service_role;

-- Le bilan de la semaine en cours pour le conseiller connecté (null avant lundi 6 h ou sans
-- bilan) ; chiffres de la semaine passée même sans conseils.
create function public.commercial_week_review()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
  v_week date := date_trunc('week', now() at time zone 'Europe/Paris')::date;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object('week_start', w.week_start, 'tips', w.tips, 'stats', w.stats,
      'feedback', w.feedback)
    from public.commercial_weekly_tips w
    where w.commercial_id = v_me and w.week_start = v_week
  );
end;
$$;
revoke execute on function public.commercial_week_review() from public, anon;
grant execute on function public.commercial_week_review() to authenticated;

create function public.commercial_tips_feedback(p_useful boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  update public.commercial_weekly_tips set feedback = case when p_useful then 'utile' else 'pas_pour_moi' end
  where commercial_id = v_me and week_start = date_trunc('week', now() at time zone 'Europe/Paris')::date;
end;
$$;
revoke execute on function public.commercial_tips_feedback(boolean) from public, anon;
grant execute on function public.commercial_tips_feedback(boolean) to authenticated;

-- Le lundi à partir de 6 h (Paris), une fois par semaine : demande les conseils à la fonction
-- commercial-copilot (même adresse de base et même secret que l'envoi des notifications).
create function app.request_weekly_tips(p_now timestamptz default now())
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_local timestamp := p_now at time zone 'Europe/Paris';
  v_week date := date_trunc('week', v_local)::date;
  v_url text;
  v_secret text;
begin
  if extract(isodow from v_local) <> 1 or extract(hour from v_local) < 6 then
    return false;
  end if;
  update public.commercial_coach_settings set tips_requested_week = v_week
  where tips_requested_week is null or tips_requested_week < v_week;
  if not found then
    return false;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'menao_notify_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'menao_notify_secret';
  if v_url is null or v_secret is null then
    return false;
  end if;
  perform net.http_post(
    url := regexp_replace(v_url, '/notify/?$', '/commercial-copilot'),
    body := jsonb_build_object('action', 'weekly', 'week', v_week),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-menao-secret', v_secret),
    timeout_milliseconds := 120000
  );
  return true;
end;
$$;
revoke execute on function app.request_weekly_tips(timestamptz) from public, anon, authenticated;
select cron.schedule('menao-conseils-lundi', '10 * * * 1', 'select app.request_weekly_tips()');

-- E-mail du lundi (ADR 0381) : il reprend les conseils de la semaine, s'ils sont prêts.
create or replace function app.send_pace_weekly(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_local timestamp := p_now at time zone 'Europe/Paris';
  v_week date := date_trunc('week', v_local)::date;
  v_settings public.launch_settings;
  v_team bigint;
  v_sent integer := 0;
  v_row record;
begin
  select * into v_settings from public.launch_settings for update;
  if not v_settings.email_lundi
     or extract(isodow from v_local) <> 1 or extract(hour from v_local) < 8
     or v_settings.email_lundi_envoye >= v_week then
    return 0;
  end if;
  update public.launch_settings set email_lundi_envoye = v_week where id;
  select count(*) into v_team from app.launch_artisans() l where l.valide_le is not null;
  for v_row in
    select c.id, c.user_id, c.rythme_semaine, app.commercial_start(c.created_at) as debut
    from public.commercials c
    where c.status = 'actif' and c.user_id is not null
      and date_trunc('week', app.commercial_start(c.created_at))::date < v_week
  loop
    perform app.notify(v_row.user_id, 'conseiller_semaine', jsonb_build_object(
      'semaine', v_week - 7,
      'valides', coalesce((select v.valides from app.pace_validations() v
        where v.commercial_id = v_row.id and v.semaine = v_week - 7), 0),
      'objectif', app.pace_objective(v_row.debut, v_row.rythme_semaine, v_week - 7),
      'nouvel_objectif', app.pace_objective(v_row.debut, v_row.rythme_semaine, v_week),
      'equipe', v_team,
      'cible', v_settings.objectif_valides,
      'date_cible', v_settings.fin_recrutement,
      'conseils', coalesce((select w.tips from public.commercial_weekly_tips w
        where w.commercial_id = v_row.id and w.week_start = v_week), '[]'::jsonb)
    ));
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end;
$$;
