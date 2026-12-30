-- Manon de l'équipe et la météo des chantiers (F-487, ADR 0648).
-- - Météo : prévisions ouvertes du service météo allemand (DWD MOSMIX, CC BY 4.0), qui couvrent la
--   France, sans compte ni clé. Seul un numéro de station est demandé, jamais une adresse.
-- - Chantier dehors et pluie, vent ou gel annoncés : elle propose de décaler, l'artisan décide.
-- - Équipe : des consignes d'une personne à une autre, et la journée de chacun.

-- ---------------------------------------------------------------------------
-- 1. La météo
-- ---------------------------------------------------------------------------
create table public.weather_stations (
  id text primary key check (id ~ '^[0-9A-Z]{5}$'),
  nom text not null,
  location extensions.geography(point, 4326) not null
);
-- Heures de chantier (7 h à 18 h) : ce qui tombe, ce qui souffle, ce qui gèle.
create table public.weather_days (
  station text not null references public.weather_stations (id) on delete cascade,
  jour date not null,
  pluie_mm numeric(5, 1) not null check (pluie_mm >= 0),
  pluie_pct smallint not null check (pluie_pct between 0 and 100),
  pluie_de smallint check (pluie_de between 0 and 24),
  pluie_a smallint check (pluie_a between 0 and 24),
  rafales smallint not null check (rafales >= 0),
  t_min smallint not null,
  t_max smallint not null,
  risques text[] not null default '{}' check (risques <@ array['pluie', 'vent', 'gel']),
  updated_at timestamptz not null default now(),
  primary key (station, jour)
);
alter table public.weather_stations enable row level security;
alter table public.weather_days enable row level security;
-- Lues par les fonctions ci-dessous seulement.
revoke all on public.weather_stations, public.weather_days from anon, authenticated;

-- Ni les caps ni les îles : le vent y est bien plus fort qu'en ville.
insert into public.weather_stations (id, nom, location)
select s.id, s.nom, extensions.st_setsrid(extensions.st_makepoint(s.lon, s.lat), 4326)::extensions.geography
from (values
  ('07002', 'Boulogne', 50.733, 1.600),
  ('07005', 'Abbeville', 50.133, 1.833),
  ('07015', 'Lille', 50.567, 3.100),
  ('07017', 'Cambrai', 50.217, 3.150),
  ('07024', 'Cherbourg', 49.650, -1.467),
  ('07027', 'Caen', 49.183, -0.450),
  ('07037', 'Rouen', 49.383, 1.183),
  ('07038', 'Evreux', 49.017, 1.217),
  ('07040', 'Dieppe', 49.933, 1.100),
  ('07055', 'Beauvais', 49.467, 2.117),
  ('07061', 'Saint-Quentin', 49.817, 3.200),
  ('07070', 'Reims', 49.300, 4.033),
  ('07075', 'Charleville', 49.783, 4.633),
  ('07090', 'Metz', 49.083, 6.133),
  ('07093', 'Metz-Nancy-Lorraine', 48.983, 6.250),
  ('07110', 'Brest', 48.450, -4.417),
  ('07120', 'St.Brieuc', 48.533, -2.850),
  ('07125', 'Dinard Apt', 48.583, -2.067),
  ('07130', 'Rennes', 48.067, -1.733),
  ('07139', 'Alencon', 48.433, 0.100),
  ('07143', 'Chartres', 48.467, 1.517),
  ('07149', 'Paris', 48.733, 2.400),
  ('07150', 'Paris-Le Bourget', 48.967, 2.433),
  ('07157', 'Paris Ch.D.Gaulle', 49.017, 2.533),
  ('07166', 'Vatry-Aero', 48.783, 4.167),
  ('07168', 'Troyes', 48.333, 4.017),
  ('07169', 'St. Dizier', 48.633, 4.900),
  ('07173', 'Epinal', 48.200, 6.433),
  ('07180', 'Nancy', 48.683, 6.217),
  ('07181', 'Nancy-Ochey', 48.583, 5.967),
  ('07190', 'Strasbourg', 48.550, 7.633),
  ('07197', 'Colmar', 47.917, 7.400),
  ('07201', 'Quimper', 47.967, -4.167),
  ('07205', 'Lann Bihoue', 47.767, -3.450),
  ('07222', 'Nantes', 47.167, -1.600),
  ('07235', 'Le Mans', 47.950, 0.200),
  ('07240', 'Tours', 47.450, 0.717),
  ('07249', 'Orleans', 47.983, 1.783),
  ('07255', 'Bourges', 47.067, 2.367),
  ('07260', 'Nevers', 47.000, 3.100),
  ('07265', 'Auxerre', 47.800, 3.550),
  ('07280', 'Dijon', 47.267, 5.083),
  ('07288', 'Besancon', 47.250, 5.983),
  ('07299', 'Bâle-Mulhouse', 47.600, 7.517),
  ('07306', 'La Roche-Sur-Yon', 46.700, -1.383),
  ('07315', 'La Rochelle', 46.150, -1.150),
  ('07335', 'Poitiers', 46.583, 0.300),
  ('07354', 'Chateauroux', 46.867, 1.717),
  ('07379', 'Saint-Yan.', 46.417, 4.017),
  ('07385', 'Macon', 46.300, 4.800),
  ('07434', 'Limoges', 45.867, 1.183),
  ('07460', 'Clermont', 45.783, 3.167),
  ('07475', 'St. Etienne', 45.533, 4.300),
  ('07480', 'Lyon/Bron', 45.717, 4.950),
  ('07481', 'Lyon/Satolas', 45.733, 5.083),
  ('07486', 'Grenoble', 45.367, 5.333),
  ('07491', 'Chambery - Aix', 45.650, 5.883),
  ('07497', 'Bourg-St-M', 45.617, 6.767),
  ('07510', 'Bordeaux', 44.833, -0.700),
  ('07558', 'Millau', 44.117, 3.017),
  ('07577', 'Montelimar', 44.583, 4.733),
  ('07579', 'Orange', 44.133, 4.833),
  ('07588', 'St.Auban', 44.067, 6.000),
  ('07593', 'Briancon', 44.917, 6.650),
  ('07600', 'Socoa', 43.400, -1.683),
  ('07602', 'Biarritz', 43.467, -1.533),
  ('07610', 'Pau', 43.383, -0.417),
  ('07621', 'Tarbes/Ossun', 43.183, 0.000),
  ('07622', 'Auch', 43.683, 0.600),
  ('07630', 'Toulouse', 43.633, 1.367),
  ('07635', 'Carcassonne', 43.217, 2.317),
  ('07638', 'Bezier-Vias', 43.300, 3.400),
  ('07643', 'Montpellier', 43.583, 3.967),
  ('07645', 'Nimes/Courbessac', 43.867, 4.400),
  ('07648', 'Salon', 43.600, 5.100),
  ('07650', 'Marseille', 43.450, 5.217),
  ('07667', 'Hyeres/Almanarre', 43.100, 6.150),
  ('07675', 'Le Luc', 43.383, 6.383),
  ('07680', 'St.Raphael', 43.417, 6.750),
  ('07684', 'Cannes', 43.550, 6.950),
  ('07690', 'Nice', 43.650, 7.200),
  ('07747', 'Perpignan', 42.733, 2.867),
  ('07754', 'Calvi', 42.533, 8.800),
  ('07761', 'Ajaccio', 41.917, 8.800),
  ('07780', 'Figari', 41.500, 9.100),
  ('07790', 'Bastia', 42.550, 9.483)
) as s (id, nom, lat, lon);

create function app.weather_station(p_point extensions.geography) returns text
language sql stable security definer set search_path = '' as $$
  select s.id from public.weather_stations s
  where p_point is not null and extensions.st_dwithin(s.location, p_point, 80000)
  order by extensions.st_distance(s.location, p_point) limit 1
$$;

-- Le lieu du chantier ; à défaut sa commune, à défaut l'adresse de l'artisan.
create function app.chantier_station(p_chantier uuid) returns text
language sql stable security definer set search_path = '' as $$
  select app.weather_station(coalesce(
    (select coalesce(pr.location, pr.ville_location) from public.projects pr where pr.id = c.project_id),
    (select k.location from public.communes k where lower(k.nom) = lower(btrim(c.ville_nom))
      and (c.code_postal is null or k.departement = left(c.code_postal, 2) or left(c.code_postal, 2) in ('20', '97', '98')) limit 1),
    a.base_location))
  from public.chantiers c join public.artisans a on a.id = c.artisan_id where c.id = p_chantier
$$;

-- Ce qui se fait dehors, et ce qui l'empêche. `null` : à l'intérieur, ou on ne sait pas.
create function app.outdoor_risks(p_title text, p_trade text) returns text[]
language sql immutable set search_path = '' as $$
  select case
    when p_title ~* 'fa[çc]ades? (de |des |du )?(la )?(cuisine|placard|meuble|tiroir)|b[ée]ton cir[ée]' and p_title !~* '(ext[ée]rieur|terrasse|piscine)' then null
    when p_title ~* '(int[ée]rieur|salle|\mbains?\M|\msdb\M|\mwc\M|toilettes|douche|baignoire|cuisine|chambre|salon|s[ée]jour|couloir|escalier|combles|cloison|placo|plafond|parquet|lissage|papier peint|chauffe.eau|radiateur)'
      and p_title !~* '(ext[ée]rieur|terrasse|fa[çc]ade|toit|jardin|piscine|portail|cl[ôo]ture|solaire|photovolta)' then null
    when p_title ~* '(toit|couverture|tuile|goutti[èe]re|zingu|charpente|chemin[ée]e ext|panneaux? solaire|photovolta)'
      or p_trade in ('couvreur', 'charpentier', 'etancheur') then array['pluie', 'vent']
    when p_title ~* '(fa[çc]ade|ravalement|enduit (de |[àa] la )?(chaux|monocouche|gratt|taloch|ext)|cr[ée]pi|isolation (thermique )?(par l.)?ext)' or p_trade = 'facadier'
      then array['pluie', 'vent', 'gel']
    when p_title ~* '(terrasse|\mdalle|b[ée]ton|muret|cl[ôo]ture|\mall[ée]e|piscine|terrassement|tranch[ée]e|fondation|ext[ée]rieur)' or p_trade = 'terrassier'
      then array['pluie', 'gel']
    when p_title ~* '\m(jardin|haie|[ée]lagage|arbre|pelouse|gazon|portail|pergola|store|abri|volet)' or p_trade = 'paysagiste'
      then array['pluie', 'vent']
  end
$$;

create function app.weather_row(p_station text, p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('jour', w.jour, 'pluie_mm', w.pluie_mm, 'pluie_pct', w.pluie_pct, 'pluie_de', w.pluie_de,
    'pluie_a', w.pluie_a, 'rafales', w.rafales, 't_min', w.t_min, 't_max', w.t_max, 'risques', to_jsonb(w.risques))
  from public.weather_days w where w.station = p_station and w.jour = p_day
    and w.updated_at > now() - interval '36 hours'
$$;

-- Appelées par la fonction serveur : les stations utiles, puis leurs prévisions.
create function public.weather_wanted() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(distinct x.station), '[]'::jsonb) from (
    select app.weather_station(a.base_location) as station from public.artisans a
    where a.status = 'valide' and app.artisan_subscription_active(a.id)
    union
    select app.chantier_station(w.chantier_id) from (select distinct s.chantier_id from public.chantier_work_slots s
      where s.starts_at between now() and now() + interval '9 days') w
  ) x where x.station is not null
$$;

create function public.weather_store(p_station text, p_days jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.weather_days as w (station, jour, pluie_mm, pluie_pct, pluie_de, pluie_a, rafales, t_min, t_max, risques)
  select p_station, (d ->> 'jour')::date, (d ->> 'pluie_mm')::numeric, (d ->> 'pluie_pct')::smallint, (d ->> 'pluie_de')::smallint,
    (d ->> 'pluie_a')::smallint, (d ->> 'rafales')::smallint, (d ->> 't_min')::smallint, (d ->> 't_max')::smallint,
    array(select jsonb_array_elements_text(d -> 'risques'))
  from jsonb_array_elements(p_days) d
  on conflict (station, jour) do update set pluie_mm = excluded.pluie_mm, pluie_pct = excluded.pluie_pct,
    pluie_de = excluded.pluie_de, pluie_a = excluded.pluie_a, rafales = excluded.rafales, t_min = excluded.t_min,
    t_max = excluded.t_max, risques = excluded.risques, updated_at = now();
  delete from public.weather_days w where w.jour < current_date - 2;
end;
$$;

-- Les jours qui viennent autour de l'artisan, pour l'agenda ; ou sur un de ses chantiers.
create function public.my_weather(p_chantier_id uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app.weather_row(x.station, d::date) order by d) filter (where app.weather_row(x.station, d::date) is not null), '[]'::jsonb)
  from (select case when p_chantier_id is null
      then (select app.weather_station(a.base_location) from public.artisans a where a.id = app.my_artisan_id())
      else (select app.chantier_station(c.id) from public.chantiers c where c.id = p_chantier_id and app.can_see_chantier(c.id, c.artisan_id)) end as station) x,
    generate_series((now() at time zone 'Europe/Paris')::date, (now() at time zone 'Europe/Paris')::date + 8, interval '1 day') d
$$;

-- Jours de travaux dehors que le temps menace.
create function app.weather_threats(p_artisan uuid, p_from date, p_to date, p_chantier uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.jour, x.titre), '[]'::jsonb) from (
    select j.jour, c.title as titre, jsonb_build_object('chantier_id', c.id, 'titre', c.title, 'client', app.assistant_client_name(c),
      'ville', c.ville_nom, 'gene', to_jsonb(array(select unnest(w.risques) intersect select unnest(o.risks) order by 1)),
      'meteo', app.weather_row(w.station, j.jour)) as j
    from public.chantiers c
    cross join lateral (select app.outdoor_risks(c.title, (select pr.trade_code from public.projects pr where pr.id = c.project_id)) as risks) o
    cross join lateral (select distinct (s.starts_at at time zone 'Europe/Paris')::date as jour from public.chantier_work_slots s
      where s.chantier_id = c.id and s.starts_at >= (p_from::timestamp at time zone 'Europe/Paris')
        and s.starts_at < ((p_to + 1)::timestamp at time zone 'Europe/Paris')) j
    join public.weather_days w on w.station = app.chantier_station(c.id) and w.jour = j.jour
      and w.updated_at > now() - interval '36 hours' and w.risques && o.risks
    where c.artisan_id = p_artisan and c.status in ('acompte_paye', 'devis_signe', 'planifie', 'en_cours')
      and o.risks is not null and (p_chantier is null or c.id = p_chantier)) x
$$;

-- L'encadrement les voit tous ; un ouvrier, ceux de ses chantiers.
create function public.my_weather_threats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(t), '[]'::jsonb)
  from jsonb_array_elements(app.weather_threats(app.my_artisan_id(), (now() at time zone 'Europe/Paris')::date,
    (now() at time zone 'Europe/Paris')::date + 8)) t
  where app.can_see_chantier((t ->> 'chantier_id')::uuid, app.my_artisan_id())
$$;

-- ---------------------------------------------------------------------------
-- 2. Les consignes de l'équipe
-- ---------------------------------------------------------------------------
create table public.team_instructions (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  chantier_id uuid references public.chantiers (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 600),
  due_on date not null,
  -- Quand la personne est prévenue ; passé, elle ne l'est plus deux fois.
  notify_at timestamptz,
  done_at timestamptz,
  done_note text check (char_length(btrim(done_note)) between 1 and 300),
  created_at timestamptz not null default now(),
  check (done_note is null or done_at is not null)
);
create index team_instructions_user_idx on public.team_instructions (user_id, due_on);
create index team_instructions_artisan_idx on public.team_instructions (artisan_id, due_on);
create index team_instructions_chantier_idx on public.team_instructions (chantier_id);
create index team_instructions_notify_idx on public.team_instructions (notify_at) where notify_at is not null;

alter table public.team_instructions enable row level security;
revoke all on public.team_instructions from anon, authenticated;
grant select on public.team_instructions to authenticated;
create policy "team_instructions : lecture par l'intéressé ou l'encadrement" on public.team_instructions
  for select to authenticated using (
    (user_id = (select auth.uid()) and artisan_id = (select app.my_artisan_id()))
    or artisan_id = (select app.my_manager_artisan_id())
  );

-- Le temps de se reprendre (deux minutes), et jamais entre 19 h et 7 h ni le dimanche.
create function app.team_notify_at(p_now timestamptz) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
  v_at timestamp := (p_now + interval '2 minutes') at time zone 'Europe/Paris';
begin
  if v_at::time >= time '19:00' then
    v_at := v_at::date + 1 + time '07:45';
  elsif v_at::time < time '07:00' then
    v_at := v_at::date + time '07:45';
  end if;
  if extract(isodow from v_at) = 7 then
    v_at := v_at::date + 1 + time '07:45';
  end if;
  return v_at at time zone 'Europe/Paris';
end;
$$;

create function app.member_first_name(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select nullif(btrim(p.first_name), '') from public.profiles p where p.user_id = p_user
$$;

create function public.save_team_instruction(
  p_user_id uuid, p_body text, p_due_on date, p_chantier_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_name text;
  v_id uuid;
begin
  if v_artisan is null then
    raise exception 'Réservé au patron et aux chefs d''équipe' using errcode = '42501';
  end if;
  if coalesce(char_length(btrim(p_body)), 0) not between 1 and 600 then
    raise exception 'Écrivez la consigne, en 600 caractères au plus' using errcode = '22023';
  end if;
  if not exists (select 1 from public.artisan_members m
    where m.artisan_id = v_artisan and m.user_id = p_user_id and m.suspended_at is null) then
    raise exception 'Cette personne n''est pas dans votre équipe' using errcode = '22023';
  end if;
  if p_due_on is null or p_due_on not between v_today and v_today + 90 then
    raise exception 'Choisissez un jour dans les trois mois qui viennent' using errcode = '22023';
  end if;
  v_name := coalesce(app.member_first_name(p_user_id), 'Cette personne');
  if p_chantier_id is not null then
    if not exists (select 1 from public.chantiers c where c.id = p_chantier_id and c.artisan_id = v_artisan) then
      raise exception 'Chantier introuvable' using errcode = '42501';
    end if;
    if not app.user_can_see_chantier(p_user_id, p_chantier_id, v_artisan) then
      raise exception '% n''est pas sur ce chantier : ajoutez-le d''abord à son équipe', v_name using errcode = '22023';
    end if;
  end if;
  if (select count(*) from public.team_instructions i where i.user_id = p_user_id and i.due_on = p_due_on
    and i.done_at is null) >= 20 then
    raise exception '% a déjà vingt consignes ce jour-là', v_name using errcode = '22023';
  end if;
  insert into public.team_instructions (artisan_id, user_id, author_id, chantier_id, body, due_on, notify_at)
  values (v_artisan, p_user_id, (select auth.uid()), p_chantier_id, btrim(p_body), p_due_on, app.team_notify_at(now()))
  returning id into v_id;
  return v_id;
end;
$$;

-- Cochée par l'intéressé ou l'encadrement ; un mot laissé prévient celui qui l'a donnée.
create function public.set_instruction_done(p_id uuid, p_done boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_note text := nullif(btrim(p_note), '');
  v public.team_instructions;
begin
  select * into v from public.team_instructions i
  where i.id = p_id and ((i.user_id = v_user and i.artisan_id = app.my_artisan_id())
    or i.artisan_id = app.my_manager_artisan_id())
  for update;
  if not found then
    raise exception 'Consigne introuvable' using errcode = '42501';
  end if;
  if char_length(v_note) > 300 then
    raise exception 'Votre mot est trop long : 300 caractères au plus' using errcode = '22023';
  end if;
  update public.team_instructions set
    done_at = case when p_done then coalesce(v.done_at, now()) end,
    done_note = case when p_done then coalesce(v_note, v.done_note) end,
    notify_at = case when p_done then null else v.notify_at end
  where id = p_id;
  if p_done and v_note is not null and v_note is distinct from v.done_note
    and v.author_id is not null and v.author_id <> v_user
    and app.artisan_id_of(v.author_id) = v.artisan_id then
    perform app.assistant_notify(v.author_id, jsonb_build_object('moment', 'equipe', 'chantier_id', v.chantier_id,
      'texte', left(coalesce(app.member_first_name(v_user), 'Votre équipe') || ' : « ' || v_note || ' » ('
        || left(v.body, 80) || ')', 180)));
  end if;
end;
$$;

create function public.delete_team_instruction(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.team_instructions i where i.id = p_id and i.artisan_id = app.my_manager_artisan_id();
  if not found then
    raise exception 'Consigne introuvable' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. La journée de chacun
-- ---------------------------------------------------------------------------
-- Ce qu'une personne fait ce jour-là : jours de travaux, démarrages et visites de ses chantiers.
create function app.member_day(p_artisan uuid, p_user uuid, p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with bornes as (
    select p_day::timestamp at time zone 'Europe/Paris' as debut, (p_day + 1)::timestamp at time zone 'Europe/Paris' as fin
  ), ses as (
    select c.* from public.chantiers c
    where c.artisan_id = p_artisan and c.status <> 'annule' and exists (select 1 from public.chantier_assignments x
      where x.chantier_id = c.id and x.user_id = p_user)
  ), ev as (
    select c.id, 'travaux'::text as genre, w.starts_at as debut, w.ends_at as fin
    from ses c join public.chantier_work_slots w on w.chantier_id = c.id, bornes b
    where w.starts_at >= b.debut and w.starts_at < b.fin
    union all
    select c.id, 'demarrage', c.start_at, null from ses c, bornes b
    where c.status = 'planifie' and c.start_at >= b.debut and c.start_at < b.fin
      and not exists (select 1 from public.chantier_work_slots w where w.chantier_id = c.id
        and w.starts_at >= b.debut and w.starts_at < b.fin)
    union all
    select c.id, 'rdv', a.starts_at, null from ses c join public.appointments a on a.chantier_id = c.id, bornes b
    where a.status = 'planifie' and a.starts_at >= b.debut and a.starts_at < b.fin
  )
  select coalesce(jsonb_agg(jsonb_build_object('chantier_id', c.id, 'genre', ev.genre, 'debut', ev.debut, 'fin', ev.fin,
    'titre', c.title, 'adresse', c.adresse, 'code_postal', c.code_postal, 'ville', c.ville_nom) order by ev.debut), '[]'::jsonb)
  from ev join ses c on c.id = ev.id
$$;

-- Ses consignes : celles du jour, celles d'avant restées à faire, et celles cochées ce jour-là.
create function app.member_instructions(p_artisan uuid, p_user uuid, p_day date, p_late boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'texte', i.body, 'pour_le', i.due_on, 'fait_le', i.done_at,
    'mot', i.done_note, 'chantier_id', i.chantier_id, 'chantier', c.title, 'de', app.member_first_name(i.author_id))
    order by i.done_at is not null, i.due_on, i.created_at), '[]'::jsonb)
  from public.team_instructions i left join public.chantiers c on c.id = i.chantier_id
  where i.artisan_id = p_artisan and i.user_id = p_user
    and (i.due_on = p_day or (p_late and i.due_on < p_day
      and (i.done_at is null or (i.done_at at time zone 'Europe/Paris')::date = p_day)))
$$;

-- L'encadrement voit tout le monde ; un ouvrier, lui-même. Sept jours au plus.
create function public.my_team_days(p_from date default null, p_days integer default 1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.my_artisan_id();
  v_manager boolean := app.my_manager_artisan_id() is not null;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_from date := coalesce(p_from, v_today);
begin
  if v_artisan is null then
    raise exception 'Réservé aux artisans' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('jour', d::date, 'personnes', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'prenom', p.first_name, 'nom', p.last_name,
        'role', m.role, 'moi', m.user_id = v_user, 'travaux', app.member_day(v_artisan, m.user_id, d::date),
        'consignes', app.member_instructions(v_artisan, m.user_id, d::date, d::date = v_today)) order by m.created_at, m.id)
      from public.artisan_members m left join public.profiles p on p.user_id = m.user_id
      where m.artisan_id = v_artisan and m.suspended_at is null and (v_manager or m.user_id = v_user)), '[]'::jsonb))
      order by d)
    from generate_series(v_from, v_from + least(greatest(coalesce(p_days, 1), 1), 7) - 1, interval '1 day') d), '[]'::jsonb);
end;
$$;

-- Les consignes d'un chantier, pour qui le voit : l'encadrement toutes, un ouvrier les siennes.
create function public.chantier_instructions(p_chantier_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'user_id', i.user_id, 'prenom', app.member_first_name(i.user_id),
    'texte', i.body, 'pour_le', i.due_on, 'fait_le', i.done_at, 'mot', i.done_note, 'moi', i.user_id = (select auth.uid()))
    order by i.done_at is not null, i.due_on, i.created_at), '[]'::jsonb)
  from public.team_instructions i
  where i.chantier_id = p_chantier_id
    and ((i.user_id = (select auth.uid()) and i.artisan_id = app.my_artisan_id()) or i.artisan_id = app.my_manager_artisan_id())
    and (i.done_at is null or i.done_at > now() - interval '30 days')
$$;

-- ---------------------------------------------------------------------------
-- 4. Prévenir : la consigne, la journée du matin, le point du soir
-- ---------------------------------------------------------------------------
create function app.team_day_said(p_day date, p_today date) returns text
language sql immutable set search_path = '' as $$
  select case p_day - p_today when 0 then 'Aujourd''hui' when 1 then 'Demain' else
    initcap((array['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'])[extract(isodow from p_day)::int])
      || ' ' || to_char(p_day, 'FMDD') || ' ' || (array['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet',
        'août', 'septembre', 'octobre', 'novembre', 'décembre'])[extract(month from p_day)::int] end
$$;

-- Plusieurs consignes données d'un coup ne sonnent qu'une fois.
create function app.send_team_instructions(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer := 0;
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  r record;
begin
  for r in
    with prises as (
      update public.team_instructions i set notify_at = null
      where i.notify_at <= p_now and i.done_at is null
      returning i.*
    )
    select x.user_id, x.artisan_id, count(*)::int as n,
      (array_agg(x.body order by x.due_on, x.created_at))[1] as texte, min(x.due_on) as jour,
      (array_agg(x.author_id order by x.due_on, x.created_at))[1] as de
    from prises x group by x.user_id, x.artisan_id
  loop
    if exists (select 1 from public.artisan_members m where m.user_id = r.user_id and m.artisan_id = r.artisan_id
      and m.suspended_at is null) then
      perform app.assistant_notify(r.user_id, jsonb_build_object('moment', 'consigne', 'de', app.member_first_name(r.de),
        'nombre', r.n, 'texte', left(app.team_day_said(greatest(r.jour, v_today), v_today) || ' : ' || r.texte
          || case when r.n > 1 then ' (et ' || (r.n - 1) || case when r.n > 2 then ' autres' else ' autre' end || ')' else '' end, 180)));
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;
select cron.schedule('menao-consignes-equipe', '* * * * *', 'select app.send_team_instructions()');

-- La journée d'un ouvrier. `null` : rien de prévu, elle se tait.
create function app.assistant_worker_morning(p_artisan uuid, p_user uuid, p_now timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  v_work jsonb := app.member_day(p_artisan, p_user, v_today);
  v_todo jsonb := app.member_instructions(p_artisan, p_user, v_today, true);
  v_day text;
  v_list text;
begin
  select string_agg(app.assistant_clock((e ->> 'debut')::timestamptz) || case when e ->> 'genre' = 'rdv' then ', visite : ' else ' : ' end
      || (e ->> 'titre') || coalesce(E'\n  ' || nullif(concat_ws(', ', e ->> 'adresse', concat_ws(' ', e ->> 'code_postal', e ->> 'ville')), ''), ''),
      E'\n- ' order by n)
  into v_day from jsonb_array_elements(v_work) with ordinality x (e, n);
  select string_agg((e ->> 'texte') || case when (e ->> 'pour_le')::date < v_today then ' (resté à faire)' else '' end, E'\n- ' order by n)
  into v_list from jsonb_array_elements(v_todo) with ordinality x (e, n) where e ->> 'fait_le' is null;
  if v_day is null and v_list is null then
    return null;
  end if;
  return jsonb_build_object(
    'texte', concat_ws(E'\n\n', case when v_day is null then 'Rien à l''agenda aujourd''hui.' else E'Votre journée :\n- ' || v_day end,
      E'À faire :\n- ' || v_list),
    'court', concat_ws(' · ', (select string_agg(e ->> 'titre', ', ' order by n) from jsonb_array_elements(v_work) with ordinality x (e, n) where n <= 2),
      case when v_list is null then null else (length(v_list) - length(replace(v_list, E'\n- ', ' '))) + 1 || ' à faire' end),
    'cartes', '[]'::jsonb, 'suggestions', '[]'::jsonb);
end;
$$;

-- Ce que l'équipe a devant elle (matin) ou laisse derrière elle (soir), pour l'encadrement.
create function app.assistant_team_said(p_artisan uuid, p_user uuid, p_moment text, p_now timestamptz) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  v_lines text;
begin
  if p_moment = 'matin' then
    select string_agg(x.nom || ' : ' || coalesce(x.ou, 'rien de prévu')
      || case when x.n > 0 then ', ' || x.n || case when x.n > 1 then ' consignes' else ' consigne' end else '' end,
      E'\n- ' order by x.rang)
    into v_lines from (
      select coalesce(app.member_first_name(m.user_id), 'Sans nom') as nom, row_number() over (order by m.created_at, m.id) as rang,
        (select string_agg(e ->> 'titre', ', ' order by n) from jsonb_array_elements(app.member_day(p_artisan, m.user_id, v_today)) with ordinality q (e, n)) as ou,
        (select count(*) from public.team_instructions i where i.user_id = m.user_id and i.artisan_id = p_artisan and i.due_on <= v_today and i.done_at is null) as n
      from public.artisan_members m where m.artisan_id = p_artisan and m.suspended_at is null and m.user_id <> p_user
      order by m.created_at, m.id limit 12) x;
    -- Personne n'a de chantier attribué ni de consigne : l'équipe ne se sert pas de MENAO ainsi.
    if v_lines is null or not exists (select 1 from public.artisan_members m where m.artisan_id = p_artisan and m.user_id <> p_user
      and m.suspended_at is null and (jsonb_array_length(app.member_day(p_artisan, m.user_id, v_today)) > 0
        or exists (select 1 from public.team_instructions i where i.user_id = m.user_id and i.due_on <= v_today and i.done_at is null))) then
      return null;
    end if;
    return E'Votre équipe :\n- ' || v_lines;
  end if;
  select string_agg(coalesce(app.member_first_name(i.user_id), 'Sans nom') || case when i.done_at is null then ' : pas coché, « ' || left(i.body, 90) || ' »'
    else ' : « ' || i.done_note || ' » (' || left(i.body, 60) || ')' end, E'\n- ' order by i.done_at is not null, i.created_at)
  into v_lines from (select * from public.team_instructions t where t.artisan_id = p_artisan and t.user_id <> p_user
    and ((t.due_on = v_today and t.done_at is null)
      or (t.done_note is not null and (t.done_at at time zone 'Europe/Paris')::date = v_today))
    order by t.created_at limit 8) i;
  return E'Du côté de l''équipe :\n- ' || v_lines;
end;
$$;

create function app.assistant_brief_with_team(p_brief jsonb, p_team text, p_moment text) returns jsonb
language sql immutable set search_path = '' as $$
  select case when coalesce(p_team, '') = '' then p_brief
    when p_brief is null then jsonb_build_object('texte', p_team, 'court', case p_moment when 'matin' then 'Votre journée en bref' else 'Le point de la journée' end,
      'cartes', '[]'::jsonb, 'suggestions', '[]'::jsonb)
    else p_brief || jsonb_build_object('texte', left((p_brief ->> 'texte') || E'\n\n' || p_team, 6000)) end
$$;

-- Le matin, les ouvriers aussi ont le leur.
create or replace function app.send_assistant_briefs(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_local timestamp := p_now at time zone 'Europe/Paris';
  v_hour integer := extract(hour from v_local)::int;
  v_moment text;
  v_set jsonb;
  v_brief jsonb;
  v_message uuid;
  v_count integer := 0;
  r record;
begin
  if extract(isodow from v_local) = 7 then
    return 0;
  end if;
  v_moment := case when extract(minute from v_local) < 30 and v_hour between 6 and 10 then 'matin'
    when extract(minute from v_local) >= 30 and v_hour = 18 then 'soir' end;
  if v_moment is null then
    return 0;
  end if;
  for r in
    select a.id as artisan_id, u.user_id, u.user_id = a.user_id as patron, u.ouvrier
    from public.artisans a
    cross join lateral (
      select a.user_id, false as ouvrier
      union
      select m.user_id, m.role = 'ouvrier' from public.artisan_members m
      where m.artisan_id = a.id and (m.role = 'chef' or (m.role = 'ouvrier' and v_moment = 'matin')) and m.suspended_at is null
    ) u
    where a.status = 'valide' and app.artisan_subscription_active(a.id)
      and not exists (select 1 from public.artisan_absences x
        where x.artisan_id = a.id and v_local::date between x.starts_on and x.ends_on)
  loop
    begin
      v_set := app.assistant_settings_of(r.user_id);
      if not (v_set ->> v_moment)::boolean
        or (v_moment = 'matin' and (v_set ->> 'heure')::int <> v_hour)
        or exists (select 1 from public.assistant_messages m where m.user_id = r.user_id
          and (app.assistant_alive(m) or (m.moment = v_moment and m.moment_le = v_local::date))) then
        continue;
      end if;
      if r.ouvrier then
        v_brief := app.assistant_worker_morning(r.artisan_id, r.user_id, p_now);
      else
        v_brief := case v_moment when 'matin' then app.assistant_morning(r.artisan_id, r.patron, p_now)
          else app.assistant_evening(r.artisan_id, r.patron, p_now) end;
        v_brief := app.assistant_brief_with_team(v_brief, concat_ws(E'\n\n',
          app.assistant_weather_said(r.artisan_id, v_moment, p_now),
          app.assistant_team_said(r.artisan_id, r.user_id, v_moment, p_now)), v_moment);
      end if;
      if v_brief is null then
        continue;
      end if;
      insert into public.assistant_messages (user_id, artisan_id, role, content, result, moment, moment_le)
      values (r.user_id, r.artisan_id, 'assistante', left(v_brief ->> 'texte', 6000),
        jsonb_build_object('ouvrir', '[]'::jsonb, 'suggestions', v_brief -> 'suggestions'), v_moment, v_local::date)
      returning id into v_message;
      insert into public.assistant_actions (message_id, user_id, artisan_id, position, kind, args, view)
      select v_message, r.user_id, r.artisan_id, x.n, x.c ->> 'kind', x.c -> 'args', x.c -> 'view'
      from jsonb_array_elements(v_brief -> 'cartes') with ordinality x (c, n);
      perform app.assistant_notify(r.user_id, jsonb_build_object('moment', v_moment,
        'texte', left(v_brief ->> 'court', 180)));
      -- Un ouvrier les lit dans son point du matin : elles ne sonnent pas une seconde fois. Un chef,
      -- lui, a le point de l'entreprise : sa consigne sonne à part.
      if r.ouvrier and v_moment = 'matin' then
        update public.team_instructions i set notify_at = null
        where i.user_id = r.user_id and i.due_on <= v_local::date and i.notify_at is not null;
      end if;
      v_count := v_count + 1;
    exception when others then
      -- Une entreprise dont le point échoue n'empêche pas les autres.
      raise warning 'point de Manon impossible : %', sqlerrm;
    end;
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Le temps se gâte : elle prévient, et prépare le changement de jour
-- ---------------------------------------------------------------------------
create function app.weather_said(p_threat jsonb) returns text
language sql immutable set search_path = '' as $$
  select array_to_string(array_remove(array[
    case when p_threat -> 'gene' ? 'pluie' then 'pluie' || case when (p_threat #>> '{meteo,pluie_de}') is not null
      then ' de ' || (p_threat #>> '{meteo,pluie_de}') || ' h à ' || (p_threat #>> '{meteo,pluie_a}') || ' h' else '' end end,
    case when p_threat -> 'gene' ? 'vent' then 'rafales à ' || (p_threat #>> '{meteo,rafales}') || ' km/h' end,
    case when p_threat -> 'gene' ? 'gel' then 'gel le matin (' || replace(p_threat #>> '{meteo,t_min}', '-', '−') || ' °C)' end], null), ', ')
$$;

-- Le matin, les chantiers du jour ; le soir, ceux du prochain jour de travail.
create function app.assistant_weather_said(p_artisan uuid, p_moment text, p_now timestamptz) returns text
language sql stable security definer set search_path = '' as $$
  with jour as (select case when p_moment = 'matin' then x.d when extract(isodow from x.d) = 6 then x.d + 2 else x.d + 1 end as d,
    x.d as auj from (select (p_now at time zone 'Europe/Paris')::date as d) x)
  select 'Météo, ' || lower(app.team_day_said(min(jour.d), min(jour.auj))) || ' :' || string_agg(E'\n- ' || (t ->> 'titre') || ' : ' || app.weather_said(t), '' order by n)
  from jour, jsonb_array_elements(app.weather_threats(p_artisan, jour.d, jour.d)) with ordinality q (t, n)
$$;

alter table public.assistant_preparations drop constraint assistant_preparations_geste_check;
alter table public.assistant_preparations add constraint assistant_preparations_geste_check
  check (geste in ('creneaux', 'reponse', 'relance', 'rappel', 'nouvelles', 'devis',
    'tresorerie', 'marge', 'bilan', 'conseil', 'trous', 'meteo'));
alter table public.assistant_preparations drop constraint assistant_preparations_watch_check;
alter table public.assistant_preparations add constraint assistant_preparations_watch_check
  check (geste not in ('tresorerie', 'marge', 'bilan', 'conseil', 'trous', 'meteo')
    or (statut not in ('programmee', 'partie') and not autonome));
create or replace function app.assistant_watches(p_geste text) returns boolean
language sql immutable set search_path = '' as $$
  select p_geste in ('tresorerie', 'marge', 'bilan', 'conseil', 'trous', 'meteo')
$$;

-- Le jour menacé est dans « source » : meteo:<chantier>:<jour>.
create or replace function app.assistant_watch_good(p public.assistant_preparations, p_now timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p.geste
    when 'marge' then exists (select 1 from public.chantiers c where c.id = p.chantier_id and c.artisan_id = p.artisan_id
      and c.status in ('devis_signe', 'acompte_paye', 'planifie', 'en_cours', 'travaux_termines', 'reserves_a_lever'))
    when 'bilan' then p.created_at > p_now - interval '30 days'
    when 'conseil' then p.created_at > p_now - interval '20 days'
    when 'meteo' then split_part(p.source, ':', 3)::date > (p_now at time zone 'Europe/Paris')::date - 1
      and jsonb_array_length(app.weather_threats(p.artisan_id, split_part(p.source, ':', 3)::date,
        split_part(p.source, ':', 3)::date, p.chantier_id)) > 0
    else p.created_at > p_now - interval '6 days'
  end
$$;

create or replace function app.assistant_watch_context(p public.assistant_preparations) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('geste', p.geste, 'chantier_id', p.chantier_id, 'bonne', app.assistant_still_good(p, now()))
    || case p.geste
      when 'tresorerie' then jsonb_build_object('faits', app.cash_facts(p.artisan_id))
      when 'trous' then jsonb_build_object('faits', app.fill_facts(p.artisan_id))
      when 'conseil' then jsonb_build_object('faits', app.review_facts(p.artisan_id),
        'lignes', app.supplier_lines(p.artisan_id))
      when 'meteo' then jsonb_build_object('faits', jsonb_build_object(
        'menaces', app.weather_threats(p.artisan_id, split_part(p.source, ':', 3)::date, split_part(p.source, ':', 3)::date + 6, p.chantier_id),
        'jours', (select coalesce(jsonb_agg(app.weather_row(s.id, d::date) order by d) filter (where app.weather_row(s.id, d::date) is not null), '[]'::jsonb)
          from (select app.chantier_station(p.chantier_id) as id) s,
            generate_series(split_part(p.source, ':', 3)::date, split_part(p.source, ':', 3)::date + 7, interval '1 day') d),
        'gene', to_jsonb(app.outdoor_risks((select c.title from public.chantiers c where c.id = p.chantier_id),
          (select pr.trade_code from public.chantiers c join public.projects pr on pr.id = c.project_id where c.id = p.chantier_id))),
        'agenda', app.assistant_agenda_rows(p.artisan_id)))
      else jsonb_build_object('faits', app.review_facts(p.artisan_id, p.chantier_id))
    end
$$;

do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.my_assistant_board()'::regprocedure);
  v_new text := pg_catalog.replace(v_def, $a$'nouvelles', 'marge',$a$, $a$'nouvelles', 'meteo', 'marge',$a$);
begin
  if v_new = v_def then
    raise exception 'my_assistant_board : ligne de repère introuvable';
  end if;
  execute v_new;
end;
$do$;

-- Un avis par chantier, sur le premier jour menacé des quatre qui viennent. Après chaque relevé, l'avis
-- encore ouvert est refait avec les nouvelles prévisions ; écarté, il ne revient pas pour ce mauvais temps.
create function app.assistant_weather_sweep(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  v_count integer := 0;
  v_open uuid;
  r record;
begin
  for r in
    select a.id, (t.j ->> 'chantier_id')::uuid as chantier, min((t.j #>> '{meteo,jour}')::date) as jour
    from public.artisans a cross join lateral jsonb_array_elements(app.weather_threats(a.id, v_today + 1, v_today + 4)) as t (j)
    where a.status = 'valide' and app.assistant_prepares(a.id)
    group by a.id, (t.j ->> 'chantier_id')::uuid
  loop
    select p.id into v_open from public.assistant_preparations p where p.artisan_id = r.id and p.geste = 'meteo'
      and p.chantier_id = r.chantier and p.statut in ('a_preparer', 'en_cours', 'prete') limit 1;
    if found then
      update public.assistant_preparations p set statut = 'a_preparer', attempts = 0, preparer_a = p_now,
        source = 'meteo:' || r.chantier || ':' || r.jour
      where p.id = v_open and p.statut = 'prete';
    elsif not exists (select 1 from public.assistant_preparations p where p.artisan_id = r.id and p.geste = 'meteo'
      and p.chantier_id = r.chantier and p.statut <> 'perimee' and p.created_at > p_now - interval '4 days') then
      perform app.assistant_prepare(r.id, 'meteo', 'meteo:' || r.chantier || ':' || r.jour, p_now, null, r.chantier);
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;
create function public.weather_done() returns integer
language sql security definer set search_path = '' as $$ select app.assistant_weather_sweep(now()) $$;

create function app.kick_weather_sync() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'menao_notify_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'menao_notify_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := regexp_replace(v_url, '/notify/?$', '/weather-sync'),
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-menao-secret', v_secret),
    timeout_milliseconds := 120000
  );
end;
$$;
-- Avant le point du matin, à midi, avant le point du soir (heures UTC).
select cron.schedule('menao-meteo', '10 4,10,15 * * *', 'select app.kick_weather_sync()');

-- ---------------------------------------------------------------------------
-- 6. Les gestes de Manon
-- ---------------------------------------------------------------------------
create or replace function app.assistant_run(p_kind text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = 'note_carnet' then
    if coalesce(btrim(p_args ->> 'texte'), '') = '' then
      raise exception 'Note vide' using errcode = '22023';
    end if;
    return jsonb_build_object('id', public.save_my_note(p_args ->> 'texte', null,
      (p_args ->> 'chantier_id')::uuid, (p_args ->> 'client_id')::uuid));
  elsif p_kind = 'consigne' then
    return jsonb_build_object('id', public.save_team_instruction((p_args ->> 'user_id')::uuid, p_args ->> 'texte',
      (p_args ->> 'pour_le')::date, (p_args ->> 'chantier_id')::uuid));
  elsif p_kind = 'consigne_faite' then
    perform public.set_instruction_done((p_args ->> 'id')::uuid, true, p_args ->> 'mot');
    return jsonb_build_object('id', p_args ->> 'id');
  elsif p_kind = any (app.assistant_office_kinds()) then
    return app.assistant_run_office(p_kind, p_args);
  elsif p_kind = any (app.assistant_more_kinds()) then
    return app.assistant_run_more(p_kind, p_args);
  end if;
  return app.assistant_run_second(p_kind, p_args);
end;
$$;

create or replace function app.assistant_undo(p_kind text, p_undo jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_undo ? 'preparation' then
    -- Geste confié, encore programmé : rien ne partira (F-483).
    perform public.assistant_preparation_cancel((p_undo ->> 'preparation')::uuid);
  elsif p_kind = 'note_carnet' then
    -- Reprise depuis dans le carnet : elle reste.
    if exists (
      select 1 from public.artisan_notes n
      where n.id = (p_undo ->> 'id')::uuid and n.user_id = (select auth.uid()) and n.updated_at <> n.created_at
    ) then
      raise exception 'Cette note a changé depuis : supprimez-la dans Mes notes' using errcode = '22023';
    end if;
    perform public.delete_my_note((p_undo ->> 'id')::uuid);
  elsif p_kind = 'consigne' then
    if exists (select 1 from public.team_instructions i where i.id = (p_undo ->> 'id')::uuid and i.done_at is not null) then
      raise exception 'C''est déjà fait : la consigne reste' using errcode = '22023';
    end if;
    perform public.delete_team_instruction((p_undo ->> 'id')::uuid);
  elsif p_kind = 'consigne_faite' then
    perform public.set_instruction_done((p_undo ->> 'id')::uuid, false);
  elsif p_kind = any (app.assistant_office_kinds()) then
    perform app.assistant_undo_office(p_kind, p_undo);
  elsif p_kind = any (app.assistant_more_kinds()) then
    perform app.assistant_undo_more(p_kind, p_undo);
  else
    perform app.assistant_undo_second(p_kind, p_undo);
  end if;
end;
$$;

-- Membre retiré : ses consignes partent avec lui.
create function app.forget_member_instructions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.team_instructions i where i.user_id = old.user_id and i.artisan_id = old.artisan_id;
  return old;
end;
$$;
create trigger artisan_members_forget_instructions after delete on public.artisan_members
  for each row execute function app.forget_member_instructions();

-- Les écrans se rafraîchissent dès qu'une consigne est donnée ou cochée.
alter publication supabase_realtime add table public.team_instructions;

revoke all on function app.weather_station(extensions.geography), app.chantier_station(uuid), app.outdoor_risks(text, text),
  app.weather_row(text, date), app.weather_threats(uuid, date, date, uuid), app.weather_said(jsonb),
  app.assistant_weather_said(uuid, text, timestamptz), app.assistant_weather_sweep(timestamptz), app.kick_weather_sync(),
  public.weather_wanted(), public.weather_store(text, jsonb), public.weather_done() from public, anon, authenticated;
grant execute on function public.weather_wanted(), public.weather_store(text, jsonb), public.weather_done() to service_role;
revoke all on function public.my_weather(uuid), public.my_weather_threats() from public, anon;
grant execute on function public.my_weather(uuid), public.my_weather_threats() to authenticated;
revoke all on function app.team_notify_at(timestamptz), app.member_first_name(uuid), app.member_day(uuid, uuid, date),
  app.member_instructions(uuid, uuid, date, boolean), app.team_day_said(date, date), app.send_team_instructions(timestamptz),
  app.assistant_worker_morning(uuid, uuid, timestamptz), app.assistant_team_said(uuid, uuid, text, timestamptz),
  app.assistant_brief_with_team(jsonb, text, text), app.forget_member_instructions() from public, anon, authenticated;
revoke all on function public.save_team_instruction(uuid, text, date, uuid), public.set_instruction_done(uuid, boolean, text),
  public.delete_team_instruction(uuid), public.my_team_days(date, integer), public.chantier_instructions(uuid) from public, anon;
grant execute on function public.save_team_instruction(uuid, text, date, uuid), public.set_instruction_done(uuid, boolean, text),
  public.delete_team_instruction(uuid), public.my_team_days(date, integer), public.chantier_instructions(uuid) to authenticated;
