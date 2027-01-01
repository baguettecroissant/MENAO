-- Le point à voix haute et les habitudes de Manon (F-510, ADR 0669).
-- Le soir ou le matin, si l'artisan l'a choisi, elle l'appelle dans MENAO au lieu de lui écrire : il
-- raconte, elle range et prépare, puis il valide ce qui est prêt. Une seule sonnerie ; sans réponse,
-- elle écrit le point comme avant. Les habitudes sont des consignes qui reviennent (« chaque vendredi,
-- dis-moi qui me doit de l'argent ») : elle les fait à l'heure dite, et rien ne part sans un accord.
-- Rappel : rejouer `artisan-agent`, `artisan-prepare` et `notify` après cette migration.

-- ---------------------------------------------------------------------------
-- 1. Réglages des deux points
-- ---------------------------------------------------------------------------
alter table public.assistant_settings
  add column matin_appel boolean not null default false,
  add column soir_appel boolean not null default false,
  -- Heure du point du soir, en minutes depuis minuit : 17 h, 17 h 30, 18 h, 18 h 30 ou 19 h.
  add column soir_a smallint not null default 1110 check (soir_a in (1020, 1050, 1080, 1110, 1140));
comment on column public.assistant_settings.soir_appel is
  'Elle appelle dans MENAO au lieu d''écrire ; éteint tant que l''artisan ne l''a pas choisi (F-510).';

-- L'entreprise où travaille cette personne.
create function app.assistant_company_of(p_user uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select a.id from public.artisans a where a.user_id = p_user),
    (select m.artisan_id from public.artisan_members m where m.user_id = p_user and m.suspended_at is null
     order by m.created_at limit 1))
$$;

-- Elle appelle le patron et les chefs d'équipe, quand la formule comprend la voix.
create function app.assistant_can_call(p_user uuid, p_artisan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (app.assistant_voice(p_artisan) ->> 'incluses')::int > 0
    and (exists (select 1 from public.artisans a where a.id = p_artisan and a.user_id = p_user)
      or exists (select 1 from public.artisan_members m where m.artisan_id = p_artisan and m.user_id = p_user
        and m.role = 'chef' and m.suspended_at is null))
$$;

create or replace function app.assistant_settings_of(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
      'apprendre', coalesce(s.apprendre, true), 'matin', coalesce(s.matin, true),
      'soir', coalesce(s.soir, true), 'heure', coalesce(s.heure, 7),
      'points', jsonb_build_object(
        'matin_appel', coalesce(s.matin_appel, false) and p.appels, 'soir_appel', coalesce(s.soir_appel, false) and p.appels,
        'soir_a', coalesce(s.soir_a, 1110), 'appels', p.appels))
    || case when exists (select 1 from public.artisans a where a.user_id = p_user) then
      jsonb_build_object('delai', coalesce(s.delai, 10), 'seule_ouverte', app.setting_enabled('manon_fait_seule'),
        'clients', coalesce(s.clients, false), 'confiance', (
        select jsonb_object_agg(g, app.assistant_trusts(p_user, g)) from unnest(app.assistant_gestures()) g))
      else '{}'::jsonb end
  from (select coalesce(app.assistant_can_call(p_user, app.assistant_company_of(p_user)), false) as appels) p
  left join public.assistant_settings s on s.user_id = p_user
$$;

create function public.set_assistant_points(p_matin boolean, p_matin_appel boolean, p_heure integer,
  p_soir boolean, p_soir_appel boolean, p_soir_a integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_artisan();
  v_user uuid := (select auth.uid());
begin
  if p_matin is null or p_soir is null or p_matin_appel is null or p_soir_appel is null
    or coalesce(p_heure, 0) not between 6 and 10 or coalesce(p_soir_a, 0) not in (1020, 1050, 1080, 1110, 1140) then
    raise exception 'Réglages incomplets' using errcode = '22023';
  end if;
  if (p_matin_appel or p_soir_appel) and not app.assistant_can_call(v_user, v_artisan) then
    raise exception 'Votre formule ne comprend pas la voix' using errcode = '22023';
  end if;
  insert into public.assistant_settings (user_id, artisan_id, matin, matin_appel, heure, soir, soir_appel, soir_a)
  values (v_user, v_artisan, p_matin, p_matin_appel, p_heure, p_soir, p_soir_appel, p_soir_a)
  on conflict (user_id) do update set artisan_id = v_artisan, matin = p_matin, matin_appel = p_matin_appel,
    heure = p_heure, soir = p_soir, soir_appel = p_soir_appel, soir_a = p_soir_a, updated_at = now();
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Appels et habitudes
-- ---------------------------------------------------------------------------
create table public.assistant_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  moment text not null check (moment in ('matin', 'soir')),
  jour date not null,
  statut text not null default 'sonne' check (statut in ('sonne', 'repondu', 'termine', 'refuse', 'manque')),
  -- Ce dont elle doit parler : lu en base au moment de sonner, jamais par l'écran.
  faits jsonb not null default '[]'::jsonb check (jsonb_typeof(faits) = 'array'),
  -- Sa première phrase.
  ouverture text not null check (char_length(ouverture) between 1 and 1200),
  sonne_le timestamptz not null default now(),
  repondu_le timestamptz,
  fini_le timestamptz,
  -- « 3 choses sont prêtes » : dit une fois, s'il en reste.
  rappele_le timestamptz,
  -- Une seule sonnerie par moment.
  unique (user_id, moment, jour)
);
comment on table public.assistant_calls is
  'Points du matin et du soir à voix haute (F-510) : l''appel se fait dans MENAO, jamais par le réseau téléphonique.';
create index assistant_calls_artisan_idx on public.assistant_calls (artisan_id);
create index assistant_calls_open_idx on public.assistant_calls (sonne_le)
  where statut in ('sonne', 'repondu') or (statut = 'termine' and rappele_le is null);

alter table public.assistant_calls enable row level security;
create policy assistant_calls_select on public.assistant_calls for select to authenticated
  using (user_id = (select auth.uid()) and artisan_id = (select app.my_artisan_id()));
revoke all on public.assistant_calls from anon, authenticated;
grant select on public.assistant_calls to authenticated;
alter publication supabase_realtime add table public.assistant_calls;

-- Un rythme : « semaine » et ses jours (1 lundi… 7 dimanche), « mois » et son jour (31 : le dernier),
-- « chantier » (chaque jour travaillé sur un chantier), « apres » (tant de mois après un chantier fini
-- dont le titre contient ce mot ; sans mot : tous).
create function app.habit_rhythm_ok(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(case p ->> 'genre'
    when 'semaine' then jsonb_typeof(p -> 'jours') = 'array' and jsonb_array_length(p -> 'jours') between 1 and 7
      and not exists (select 1 from jsonb_array_elements(p -> 'jours') j where jsonb_typeof(j) <> 'number' or j::text !~ '^[1-7]$')
    when 'mois' then (p ->> 'jour') ~ '^([1-9]|[12][0-9]|3[01])$'
    when 'chantier' then true
    when 'apres' then (p ->> 'mois') ~ '^([1-9]|[1-5][0-9]|60)$' and char_length(coalesce(p ->> 'mot', '')) <= 40
  end, false)
$$;

create table public.assistant_habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  -- Habitude proposée par MENAO ; null : dite par l'artisan.
  modele text check (modele ~ '^[a-z]{3,20}$'),
  titre text not null check (char_length(btrim(titre)) between 3 and 60),
  consigne text not null check (char_length(btrim(consigne)) between 5 and 600),
  rythme jsonb not null check (app.habit_rhythm_ok(rythme)),
  -- Minutes depuis minuit, heure de Paris, par demi-heure, de 6 h à 20 h.
  heure smallint not null check (heure between 360 and 1200 and heure % 30 = 0),
  actif boolean not null default true,
  prochaine timestamptz,
  dernier text check (char_length(dernier) <= 160),
  dernier_le timestamptz,
  etat text not null default 'attente' check (etat in ('attente', 'a_faire', 'en_cours')),
  en_cours_le timestamptz,
  essais smallint not null default 0,
  -- Session ouverte le temps de la faire, refermée aussitôt (ADR 0669).
  session_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not actif or prochaine is not null)
);
comment on table public.assistant_habits is
  'Habitudes confiées à l''assistante (F-510) : elle les fait à l''heure dite et montre ; rien ne part sans accord.';
create unique index assistant_habits_modele_idx on public.assistant_habits (user_id, modele) where modele is not null;
create index assistant_habits_user_idx on public.assistant_habits (user_id, created_at);
create index assistant_habits_artisan_idx on public.assistant_habits (artisan_id);
create index assistant_habits_due_idx on public.assistant_habits (prochaine) where actif and etat = 'attente';
create index assistant_habits_running_idx on public.assistant_habits (en_cours_le) where etat <> 'attente';

alter table public.assistant_habits enable row level security;
create policy assistant_habits_select on public.assistant_habits for select to authenticated
  using (user_id = (select auth.uid()) and artisan_id = (select app.my_artisan_id()));
revoke all on public.assistant_habits from anon, authenticated;
grant select (id, user_id, artisan_id, modele, titre, consigne, rythme, heure, actif, prochaine, dernier, dernier_le,
  etat, created_at, updated_at) on public.assistant_habits to authenticated;

-- Le fil sait d'où vient chaque message.
alter table public.assistant_messages drop constraint assistant_messages_moment_check;
alter table public.assistant_messages
  add constraint assistant_messages_moment_check check (moment in ('matin', 'soir', 'habitude')),
  add column appel_id uuid references public.assistant_calls (id) on delete set null,
  add column habitude_id uuid references public.assistant_habits (id) on delete set null;
drop index public.assistant_messages_moment_idx;
create unique index assistant_messages_moment_idx on public.assistant_messages (user_id, moment, moment_le)
  where moment in ('matin', 'soir');
create index assistant_messages_call_idx on public.assistant_messages (appel_id) where appel_id is not null;
create index assistant_messages_habit_idx on public.assistant_messages (habitude_id) where habitude_id is not null;

-- Membre retiré : ses appels et ses habitudes partent avec ses réglages.
create or replace function app.forget_member_assistant_settings() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.assistant_settings where user_id = old.user_id and artisan_id = old.artisan_id;
  delete from public.assistant_habits where user_id = old.user_id and artisan_id = old.artisan_id;
  delete from public.assistant_calls where user_id = old.user_id and artisan_id = old.artisan_id;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Ce qui part chez un client attend le temps d'annuler
-- ---------------------------------------------------------------------------
alter table public.assistant_actions drop constraint assistant_actions_status_check;
alter table public.assistant_actions
  add constraint assistant_actions_status_check
    check (status in ('a_confirmer', 'programmee', 'faite', 'annulee', 'ecartee')),
  add column part_le timestamptz,
  add column accorde_le timestamptz,
  add constraint assistant_actions_leaving_check check (status <> 'programmee' or part_le is not null);
create index assistant_actions_leaving_idx on public.assistant_actions (part_le) where status = 'programmee';

-- Gestes dont le client est prévenu aussitôt.
create function app.assistant_reaches_client(p_kind text) returns boolean
language sql immutable set search_path = '' as $$
  select p_kind in ('message', 'creneaux', 'creneaux_demande', 'rdv_demande', 'refuser_demande', 'deplacer_rdv', 'visite',
    'annuler_visite', 'relancer_devis', 'relance_devis', 'relancer_paiement', 'demarrage', 'prevenir_jours',
    'travaux_termines', 'repondre_avis', 'decaler_travaux', 'journal_client', 'demande_photos')
$$;

-- Accord depuis « C'est prêt » : vers un client, il reste le temps d'annuler ; le reste se fait aussitôt.
create function public.assistant_action_go(p_action_id uuid, p_text text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a public.assistant_actions;
  v_text text := nullif(btrim(p_text), '');
begin
  select * into a from public.assistant_actions
  where id = p_action_id and user_id = (select auth.uid()) and artisan_id = app.assistant_artisan() for update;
  if not found then
    raise exception 'Geste introuvable' using errcode = '42501';
  end if;
  if a.status = 'programmee' then
    return jsonb_build_object('status', a.status, 'part_le', a.part_le, 'reversible', true);
  end if;
  if a.status <> 'a_confirmer' or not app.assistant_reaches_client(a.kind) then
    return public.assistant_run_action(p_action_id, p_text);
  end if;
  if char_length(v_text) > 2000 then
    raise exception 'Ce message est trop long' using errcode = '22023';
  end if;
  update public.assistant_actions x set
    args = case when v_text is not null and a.args ? 'texte' then a.args || jsonb_build_object('texte', v_text) else a.args end,
    view = case when v_text is not null and a.args ? 'texte' then a.view || jsonb_build_object('texte', v_text) else a.view end,
    status = 'programmee', accorde_le = now(),
    part_le = app.assistant_departure(now(), coalesce(
      (select s.delai from public.assistant_settings s where s.user_id = a.user_id), 10))
  where x.id = a.id returning x.* into a;
  return jsonb_build_object('status', a.status, 'part_le', a.part_le, 'reversible', true);
end;
$$;

-- Arrêté avant le départ : la carte attend de nouveau.
create function public.assistant_action_hold(p_action_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a public.assistant_actions;
begin
  select * into a from public.assistant_actions
  where id = p_action_id and user_id = (select auth.uid()) and artisan_id = app.assistant_artisan() for update;
  if not found then
    raise exception 'Geste introuvable' using errcode = '42501';
  end if;
  if a.status = 'faite' then
    raise exception 'Trop tard : c''est déjà parti' using errcode = '22023';
  end if;
  if a.status = 'programmee' then
    update public.assistant_actions set status = 'a_confirmer', part_le = null, accorde_le = null where id = a.id;
    return jsonb_build_object('status', 'a_confirmer', 'reversible', false);
  end if;
  return jsonb_build_object('status', a.status, 'reversible', a.undo is not null);
end;
$$;

-- Chaque minute : ce qui a été accordé part, avec les droits de la personne.
create function app.send_assistant_actions(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  a public.assistant_actions;
  v_claims text := current_setting('request.jwt.claims', true);
  v_count integer := 0;
begin
  for a in
    select * from public.assistant_actions x where x.status = 'programmee' and x.part_le <= p_now
    order by x.part_le limit 50 for update skip locked
  loop
    begin
      if not app.assistant_prepares(a.artisan_id) then
        raise exception 'Ce n''est plus possible pour le moment' using errcode = '22023';
      end if;
      update public.assistant_actions set status = 'a_confirmer', part_le = null where id = a.id;
      perform set_config('request.jwt.claims', jsonb_build_object('sub', a.user_id, 'role', 'authenticated',
        'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
      perform public.assistant_run_action(a.id);
      v_count := v_count + 1;
    exception when others then
      -- Rien n'est parti : la carte revient, et la personne le sait.
      update public.assistant_actions set status = 'a_confirmer', part_le = null, accorde_le = null where id = a.id;
      perform app.assistant_tell(a.user_id, 'depart', '« ' || left(coalesce(a.view ->> 'titre', 'Votre message'), 60)
        || ' » n''est pas parti. ' || case when sqlstate = '22023' then sqlerrm else 'Reprenez-le dans la discussion' end);
    end;
    perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. De quoi elle parle
-- ---------------------------------------------------------------------------
-- « jeudi », « aujourd'hui » : dit à voix haute.
create function app.assistant_day_spoken(p_day date, p_today date) returns text
language sql immutable set search_path = '' as $$
  select case p_day - p_today when 0 then 'aujourd''hui' when 1 then 'demain' when -1 then 'hier' else
    (array['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'])[extract(isodow from p_day)::int]
      || case when p_day - p_today between 2 and 6 then '' else ' ' || to_char(p_day, 'FMDD') end end
$$;

-- Premier jour ouvré où ce temps ne gêne plus et où l'agenda est libre.
create function app.assistant_dry_day(p_artisan uuid, p_chantier uuid, p_after date, p_risks text[]) returns date
language sql stable security definer set search_path = '' as $$
  select d::date
  from generate_series(p_after + 1, p_after + 7, interval '1 day') d
  join public.weather_days w on w.station = app.chantier_station(p_chantier) and w.jour = d::date
    and w.updated_at > now() - interval '36 hours' and not w.risques && p_risks
  where extract(isodow from d) <= 5 and not app.is_french_public_holiday(d::date)
    and not exists (select 1 from public.artisan_absences b where b.artisan_id = p_artisan and d::date between b.starts_on and b.ends_on)
    and not exists (select 1 from app.artisan_busy(p_artisan, (d::date + time '08:00') at time zone 'Europe/Paris',
        (d::date + time '17:00') at time zone 'Europe/Paris') o
      where o.debut < (d::date + time '17:00') at time zone 'Europe/Paris' and o.fin > (d::date + time '08:00') at time zone 'Europe/Paris')
  order by d limit 1
$$;

-- Le matin : ce qui demande une décision avant de partir. Rien à décider, elle ne sonne pas.
-- « dit » : ce qu'elle en dit, question comprise ; « fait » : le reste, pour elle seule.
create function app.assistant_call_decisions(p_artisan uuid, p_patron boolean, p_now timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  v_list jsonb := '[]'::jsonb;
  v_days date;
  r record;
begin
  -- Le temps empêche un chantier dehors, d'ici trois jours.
  for r in
    select distinct on (t.j ->> 'chantier_id') (t.j ->> 'chantier_id')::uuid as chantier, t.j ->> 'titre' as titre, t.j ->> 'client' as client,
      (t.j #>> '{meteo,jour}')::date as jour, t.j as menace, array(select jsonb_array_elements_text(t.j -> 'gene')) as gene
    from jsonb_array_elements(app.weather_threats(p_artisan, v_today, v_today + 3)) as t (j)
    order by t.j ->> 'chantier_id', (t.j #>> '{meteo,jour}')::date
  loop
    exit when jsonb_array_length(v_list) >= 2;
    v_days := app.assistant_dry_day(p_artisan, r.chantier, r.jour, r.gene);
    v_list := v_list || jsonb_build_object('genre', 'meteo', 'chantier_id', r.chantier,
      'dit', initcap(left(app.assistant_day_spoken(r.jour, v_today), 1)) || substr(app.assistant_day_spoken(r.jour, v_today), 2) || ', '
        || case when 'pluie' = any (r.gene) then 'il va pleuvoir' when 'gel' = any (r.gene) then 'il va geler' else 'il y aura trop de vent' end
        || ', et vous avez « ' || r.titre || ' » dehors chez ' || r.client || '. '
        || case when v_days is null then 'Je cherche un autre jour ?' else 'Je passe à ' || app.assistant_day_spoken(v_days, v_today) || ' ?' end,
      'fait', 'Chantier gêné le ' || r.jour || ' : ' || app.weather_said(r.menace)
        || coalesce('. Premier jour sec et libre : ' || v_days, '. Aucun jour sec et libre dans la semaine qui suit'));
  end loop;

  -- Une demande va expirer dans la journée.
  for r in
    select q.id, q.expires_at, coalesce(nullif(btrim(p.first_name), ''), 'un client') as nom
    from public.requests q left join public.profiles p on p.user_id = q.particulier_id
    where q.artisan_id = p_artisan and q.status = 'envoyee' and q.expires_at > p_now + interval '30 minutes'
      and q.expires_at < p_now + interval '16 hours'
      and not exists (select 1 from public.appointment_proposals x where x.request_id = q.id and x.status = 'proposee')
    order by q.expires_at limit 2
  loop
    v_list := v_list || jsonb_build_object('genre', 'demande', 'request_id', r.id,
      'dit', 'La demande de ' || r.nom || ' se ferme à ' || app.assistant_clock(r.expires_at) || '. Je lui propose une visite ?',
      'fait', 'Demande sans réponse, elle expire à ' || app.assistant_clock(r.expires_at));
  end loop;

  -- Un client rouvre son devis et ne dit rien.
  if p_patron then
    for r in
      select q.id, c.id as chantier, app.assistant_client_name(c) as nom, o.open_count, o.last_opened_at
      from public.quotes q
      join public.chantiers c on c.id = q.chantier_id
      cross join lateral app.quote_opening(q.id) o
      where q.artisan_id = p_artisan and q.status = 'envoye' and c.status = 'devis_envoye' and q.valid_until >= v_today
        and q.sent_at < p_now - interval '20 hours' and o.open_count >= 3 and o.last_opened_at > p_now - interval '36 hours'
        and coalesce(app.quote_last_reminder(q.id), '-infinity') < p_now - interval '4 days'
        and not exists (select 1 from public.messages m where m.chantier_id = c.id and m.created_at > p_now - interval '2 days')
        and not exists (select 1 from public.assistant_preparations y where y.quote_id = q.id and y.geste = 'relance'
          and y.created_at > p_now - interval '4 days')
        -- Une fois par devis et par semaine : elle n'insiste pas.
        and not exists (select 1 from public.assistant_calls k, jsonb_array_elements(k.faits) f
          where k.artisan_id = p_artisan and k.sonne_le > p_now - interval '7 days' and f ->> 'quote_id' = q.id::text)
      order by o.last_opened_at desc limit 2
    loop
      v_list := v_list || jsonb_build_object('genre', 'devis', 'quote_id', r.id, 'chantier_id', r.chantier,
        'dit', r.nom || ' a ouvert votre devis ' || r.open_count || ' fois, la dernière '
          || app.assistant_day_spoken((r.last_opened_at at time zone 'Europe/Paris')::date, v_today) || ', sans répondre. Je prépare un mot ?',
        'fait', 'Devis ouvert ' || r.open_count || ' fois, pas encore relancé');
    end loop;
  end if;
  return (select coalesce(jsonb_agg(x.j order by x.n), '[]'::jsonb) from jsonb_array_elements(v_list) with ordinality x (j, n) where x.n <= 3);
end;
$$;

-- Le soir : ce qu'elle lui dit avant de raccrocher.
create function app.assistant_call_news(p_artisan uuid, p_now timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with jour as (select ((p_now at time zone 'Europe/Paris')::date)::timestamp at time zone 'Europe/Paris' as debut),
  choses as (
    select 1 as rang, k.started_at as le, jsonb_build_object('genre', 'appel', 'appel_id', k.id,
      'dit', k.caller_name || ' a appelé à ' || app.assistant_clock(k.started_at) || coalesce('. ' || left(k.summary, 220), ''),
      'fait', case when k.outcome = 'urgent' then 'Appel urgent, à rappeler' else 'Appel du jour, à rappeler' end) as j
    from public.secretary_calls k, jour
    where k.artisan_id = p_artisan and k.started_at >= jour.debut and k.channel = 'telephone' and k.done_at is null
      and k.outcome in ('urgent', 'message') and k.caller_name is not null
    union all
    select 2, m.created_at, jsonb_build_object('genre', 'message', 'chantier_id', c.id,
      'dit', app.assistant_client_name(c) || ' vous a écrit : « ' || left(m.body, 200) || ' »', 'fait', 'Message du jour, sans réponse')
    from public.chantiers c
    join lateral (select x.* from public.messages x where x.chantier_id = c.id and x.hidden_at is null
      order by x.created_at desc limit 1) m on true, jour
    where c.artisan_id = p_artisan and m.author_id = c.particulier_id and m.kind = 'texte' and m.created_at >= jour.debut
      and not app.conversation_closed(c.status)
  )
  select coalesce(jsonb_agg(x.j order by x.rang, x.le), '[]'::jsonb)
  from (select * from choses order by rang, le limit 4) x
$$;

create function app.assistant_call_opening(p_user uuid, p_moment text, p_faits jsonb) returns text
language sql stable security definer set search_path = '' as $$
  select case p_moment when 'soir' then 'Bonsoir' else 'Bonjour' end
    || coalesce(' ' || nullif(btrim((select p.first_name from public.profiles p where p.user_id = p_user)), ''), '')
    || case when p_moment = 'soir' then '. Alors, cette journée ?'
      else '. ' || case jsonb_array_length(p_faits) when 1 then 'Une chose' when 2 then 'Deux choses' else 'Trois choses' end
        || ' à décider avant de partir. ' || (p_faits #>> '{0,dit}') end
$$;

-- ---------------------------------------------------------------------------
-- 5. Le point, écrit ou à voix haute
-- ---------------------------------------------------------------------------
-- Écrit le point dans la discussion. `p_intro` : il n'a pas répondu, ou pas voulu ; `p_push` : il
-- vient de refuser, son téléphone ne sonne pas une seconde fois.
create function app.assistant_write_brief(p_user uuid, p_artisan uuid, p_moment text, p_now timestamptz,
  p_intro text default null, p_push boolean default true, p_faits jsonb default '[]'::jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  v_patron boolean := exists (select 1 from public.artisans a where a.id = p_artisan and a.user_id = p_user);
  v_worker boolean := exists (select 1 from public.artisan_members m where m.artisan_id = p_artisan and m.user_id = p_user
    and m.role = 'ouvrier' and m.suspended_at is null);
  v_brief jsonb;
  v_message uuid;
  v_devis text;
  v_n integer;
begin
  if v_worker then
    v_brief := app.assistant_worker_morning(p_artisan, p_user, p_now);
  else
    v_brief := case p_moment when 'matin' then app.assistant_morning(p_artisan, v_patron, p_now)
      else app.assistant_evening(p_artisan, v_patron, p_now) end;
    v_brief := app.assistant_brief_with_team(v_brief, concat_ws(E'\n\n',
      app.assistant_weather_said(p_artisan, p_moment, p_now),
      app.assistant_team_said(p_artisan, p_user, p_moment, p_now)), p_moment);
  end if;
  if v_brief is null and p_intro is not null and p_moment = 'soir' then
    v_brief := jsonb_build_object('texte', 'Racontez-moi votre journée quand vous voulez : ce qui est fait, les fournitures, un devis à préparer. Je range tout.',
      'court', 'Racontez-moi votre journée quand vous voulez', 'cartes', '[]'::jsonb, 'suggestions', '[]'::jsonb);
  end if;
  -- L'appel du matin n'a pas eu lieu : le temps et les demandes sont déjà dans le point écrit, pas le
  -- devis qu'un client rouvre.
  select string_agg('- ' || (f.j ->> 'dit'), E'\n' order by f.n), count(*)::int into v_devis, v_n
  from jsonb_array_elements(p_faits) with ordinality f (j, n) where f.j ->> 'genre' = 'devis';
  if v_n > 0 then
    v_brief := coalesce(v_brief, '{"cartes": [], "suggestions": []}'::jsonb) || jsonb_build_object(
      'texte', concat_ws(E'\n\n', v_brief ->> 'texte', E'À décider :\n' || v_devis),
      'court', concat_ws(' · ', v_brief ->> 'court', v_n || ' à décider'));
  end if;
  if v_brief is null then
    return false;
  end if;
  insert into public.assistant_messages (user_id, artisan_id, role, content, result, moment, moment_le)
  values (p_user, p_artisan, 'assistante', left(concat_ws(E'\n\n', p_intro, v_brief ->> 'texte'), 6000),
    jsonb_build_object('ouvrir', '[]'::jsonb, 'suggestions', v_brief -> 'suggestions'), p_moment, v_today)
  on conflict (user_id, moment, moment_le) where moment in ('matin', 'soir') do nothing
  returning id into v_message;
  if v_message is null then
    return false;
  end if;
  insert into public.assistant_actions (message_id, user_id, artisan_id, position, kind, args, view)
  select v_message, p_user, p_artisan, x.n, x.c ->> 'kind', x.c -> 'args', x.c -> 'view'
  from jsonb_array_elements(v_brief -> 'cartes') with ordinality x (c, n);
  if p_push then
    perform app.assistant_notify(p_user, jsonb_build_object('moment', p_moment, 'texte', left(v_brief ->> 'court', 180)));
  end if;
  -- Un ouvrier les lit dans son point du matin : elles ne sonnent pas une seconde fois. Un chef, lui,
  -- a le point de l'entreprise : sa consigne sonne à part.
  if v_worker and p_moment = 'matin' then
    update public.team_instructions i set notify_at = null
    where i.user_id = p_user and i.due_on <= v_today and i.notify_at is not null;
  end if;
  return true;
end;
$$;

-- Jamais le week-end, un jour férié, pendant un rendez-vous, ni sans minutes de voix.
create function app.assistant_may_ring(p_user uuid, p_artisan uuid, p_now timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select extract(isodow from p_now at time zone 'Europe/Paris') <= 5
    and not app.is_french_public_holiday((p_now at time zone 'Europe/Paris')::date)
    and app.assistant_can_call(p_user, p_artisan)
    and (app.assistant_voice(p_artisan) ->> 'restantes')::int >= 180
    and not exists (select 1 from public.appointments a join public.chantiers c on c.id = a.chantier_id
      where c.artisan_id = p_artisan and a.status = 'planifie' and a.starts_at < p_now + interval '15 minutes'
        and a.starts_at + make_interval(mins => a.duration_minutes) > p_now)
    and not exists (select 1 from app.blocked_slot_occurrences(p_artisan, p_now - interval '1 day', p_now + interval '15 minutes') b
      where b.starts_at < p_now + interval '15 minutes' and b.ends_at > p_now)
    and not exists (select 1 from public.artisan_external_busy e where e.artisan_id = p_artisan
      and e.starts_at < p_now + interval '15 minutes' and e.ends_at > p_now)
$$;

-- Sonne, si tout s'y prête. `false` : à écrire, comme d'habitude.
create function app.assistant_ring(p_user uuid, p_artisan uuid, p_moment text, p_now timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_faits jsonb;
  v_id uuid;
begin
  if not app.assistant_may_ring(p_user, p_artisan, p_now) then
    return false;
  end if;
  v_faits := case p_moment when 'soir' then app.assistant_call_news(p_artisan, p_now)
    else app.assistant_call_decisions(p_artisan, exists (select 1 from public.artisans a where a.id = p_artisan and a.user_id = p_user), p_now) end;
  if p_moment = 'matin' and jsonb_array_length(v_faits) = 0 then
    return false;
  end if;
  insert into public.assistant_calls (user_id, artisan_id, moment, jour, faits, ouverture, sonne_le)
  values (p_user, p_artisan, p_moment, (p_now at time zone 'Europe/Paris')::date, v_faits,
    left(app.assistant_call_opening(p_user, p_moment, v_faits), 1200), p_now)
  on conflict (user_id, moment, jour) do nothing
  returning id into v_id;
  if v_id is null then
    return false;
  end if;
  perform app.assistant_notify(p_user, jsonb_build_object('moment', 'appel', 'appel', v_id, 'quand', p_moment,
    'nom', (select s.voice from public.secretary_settings s where s.artisan_id = p_artisan),
    'texte', case p_moment when 'soir' then 'Votre point du soir' else 'Votre point du matin' end));
  return true;
end;
$$;

-- Les deux points, toutes les demi-heures ; le soir est à l'heure choisie.
create or replace function app.send_assistant_briefs(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_local timestamp := p_now at time zone 'Europe/Paris';
  v_slot integer := extract(hour from v_local)::int * 60 + case when extract(minute from v_local) >= 30 then 30 else 0 end;
  v_moment text;
  v_set jsonb;
  v_count integer := 0;
  v_rang integer := 0;
  r record;
begin
  if extract(isodow from v_local) = 7 then
    return 0;
  end if;
  v_moment := case when v_slot between 360 and 600 and v_slot % 60 = 0 then 'matin'
    when v_slot between 1020 and 1140 then 'soir' end;
  if v_moment is null then
    return 0;
  end if;
  for r in
    select a.id as artisan_id, u.user_id, u.ouvrier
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
        or (v_moment = 'matin' and (v_set ->> 'heure')::int * 60 <> v_slot)
        or (v_moment = 'soir' and (v_set #>> '{points,soir_a}')::int <> v_slot)
        or exists (select 1 from public.assistant_messages m where m.user_id = r.user_id
          and ((app.assistant_alive(m) and m.moment is distinct from 'habitude') or (m.moment = v_moment and m.moment_le = v_local::date)))
        or exists (select 1 from public.assistant_calls k where k.user_id = r.user_id and k.moment = v_moment and k.jour = v_local::date) then
        continue;
      end if;
      if not r.ouvrier and (v_set -> 'points' ->> (v_moment || '_appel'))::boolean
        and app.assistant_ring(r.user_id, r.artisan_id, v_moment, p_now) then
        v_rang := v_rang + 1;
        v_count := v_count + 1;
      elsif app.assistant_write_brief(r.user_id, r.artisan_id, v_moment, p_now) then
        v_count := v_count + 1;
      end if;
    exception when others then
      -- Une entreprise dont le point échoue n'empêche pas les autres.
      raise warning 'point de Manon impossible : %', sqlerrm;
    end;
  end loop;
  -- Un appel n'attend pas le prochain envoi des notifications.
  if v_rang > 0 then
    perform app.kick_notify();
  end if;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Décrocher, refuser, raccrocher
-- ---------------------------------------------------------------------------
create function app.assistant_call_over(p_call uuid) returns void
language sql security definer set search_path = '' as $$
  -- « Manon vous appelle » n'a plus rien à dire.
  delete from public.notifications n where n.type = 'assistante_message' and n.data ->> 'moment' = 'appel'
    and n.data ->> 'appel' = p_call::text
$$;

create function app.my_call(p_id uuid) returns public.assistant_calls
language plpgsql security definer set search_path = '' as $$
declare
  c public.assistant_calls;
begin
  select * into c from public.assistant_calls x
  where x.id = p_id and x.user_id = (select auth.uid()) and x.artisan_id = app.assistant_artisan() for update;
  if not found then
    raise exception 'Appel introuvable' using errcode = '42501';
  end if;
  return c;
end;
$$;

-- Ce qui sonne maintenant, ou la conversation en cours ; null : rien.
create function public.my_assistant_call() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'moment', c.moment, 'statut', c.statut, 'sonne_le', c.sonne_le,
    'reste', greatest(0, 60 - extract(epoch from now() - c.sonne_le)::int), 'ouverture', c.ouverture)
  from public.assistant_calls c
  where c.user_id = (select auth.uid()) and c.artisan_id = (select app.my_artisan_id())
    and ((c.statut = 'sonne' and c.sonne_le > now() - interval '60 seconds')
      or (c.statut = 'repondu' and c.repondu_le > now() - interval '20 minutes'))
  order by c.sonne_le desc limit 1
$$;

create function public.assistant_call_answer(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.assistant_calls := app.my_call(p_id);
begin
  if c.statut = 'sonne' then
    update public.assistant_calls set statut = 'repondu', repondu_le = now() where id = c.id returning * into c;
    perform app.assistant_call_over(c.id);
    update public.assistant_messages set status = 'echec'
    where user_id = c.user_id and status = 'en_cours' and moment is distinct from 'habitude';
    insert into public.assistant_messages (user_id, artisan_id, role, content, result, moment, moment_le, appel_id)
    values (c.user_id, c.artisan_id, 'assistante', c.ouverture, '{"ouvrir": [], "suggestions": []}'::jsonb, c.moment, c.jour, c.id)
    on conflict (user_id, moment, moment_le) where moment in ('matin', 'soir') do nothing;
  end if;
  return jsonb_build_object('id', c.id, 'moment', c.moment, 'statut', c.statut, 'sonne_le', c.sonne_le, 'reste', 0,
    'ouverture', c.ouverture);
end;
$$;

create function public.assistant_call_decline(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.assistant_calls := app.my_call(p_id);
begin
  if c.statut <> 'sonne' then
    return;
  end if;
  update public.assistant_calls set statut = 'refuse', fini_le = now(), rappele_le = now() where id = c.id;
  perform app.assistant_call_over(c.id);
  perform app.assistant_write_brief(c.user_id, c.artisan_id, c.moment, now(), 'Pas de souci, je vous l''ai écrit.', false, c.faits);
end;
$$;

-- `p_ecrit` : il préfère écrire, ou il ne répond plus. Ce qu'elle n'a pas eu le temps de dire s'écrit.
create function public.assistant_call_end(p_id uuid, p_ecrit boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.assistant_calls := app.my_call(p_id);
  v_reste text;
begin
  if c.statut <> 'repondu' then
    return;
  end if;
  update public.assistant_calls set statut = 'termine', fini_le = now() where id = c.id;
  if not p_ecrit then
    return;
  end if;
  -- Dit : le nom du client, ou le début de la phrase, est dans ses réponses.
  select string_agg('- ' || (f.j ->> 'dit'), E'\n' order by f.n) into v_reste
  from jsonb_array_elements(c.faits) with ordinality f (j, n)
  cross join lateral (select coalesce(
    nullif(regexp_replace(btrim(substring(f.j ->> 'dit' from '^(.{2,80}?) (?:a appelé|vous a écrit|a ouvert)')), '^.*\s', ''), ''),
    left(f.j ->> 'dit', 20)) as mot) k
  where not exists (select 1 from public.assistant_messages m where m.appel_id = c.id and m.role = 'assistante'
    and strpos(lower(m.content), lower(k.mot)) > 0);
  insert into public.assistant_messages (user_id, artisan_id, role, content, result, appel_id)
  values (c.user_id, c.artisan_id, 'assistante',
    case when v_reste is null then 'On continue ici, répondez quand vous voulez.'
      else left('Je vous l''écris, répondez quand vous voulez.' || E'\n\n' || v_reste, 6000) end,
    '{"ouvrir": [], "suggestions": []}'::jsonb, c.id);
end;
$$;

-- Ce qui reste à valider après un appel, le plus court d'abord : les cartes, le ticket à photographier,
-- le devis à relire. Un devis ou un achat déjà vu (`accorde_le`) n'y revient pas.
create function app.assistant_ready_of(p_calls uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.rang, x.le, x.position), '[]'::jsonb) from (
    select case when a.status <> 'faite' then 1 when a.kind = 'devis' then 3 else 2 end as rang, m.created_at as le, a.position,
      jsonb_build_object(
        'genre', case when a.status <> 'faite' then 'geste' when a.kind = 'devis' then 'devis' else 'ticket' end,
        'id', a.id, 'kind', a.kind, 'args', a.args - '{lignes,couts,champs,horaires,pieces}'::text[], 'view', a.view, 'status', a.status,
        'reversible', a.undo is not null, 'done_at', a.done_at, 'part_le', a.part_le, 'accorde_le', a.accorde_le,
        'depense', case when a.kind = 'depense' then a.undo -> 'id' end,
        'client', (select app.assistant_client_name(c) from public.chantiers c
          where c.id = coalesce(a.args ->> 'chantier_id', a.view ->> 'chantier')::uuid and c.artisan_id = a.artisan_id)) as j
    from public.assistant_messages m join public.assistant_actions a on a.message_id = m.id
    where m.appel_id = any (p_calls) and (a.status in ('a_confirmer', 'programmee')
      or (a.status = 'faite' and a.accorde_le is null and a.kind = 'devis' and exists (select 1 from public.quotes q
        where q.id = (a.undo ->> 'id')::uuid and q.artisan_id = a.artisan_id and q.status = 'brouillon'))
      or (a.status = 'faite' and a.accorde_le is null and a.kind = 'depense' and exists (select 1 from public.expenses e
        where e.id = (a.undo ->> 'id')::uuid and e.artisan_id = a.artisan_id and e.document_path is null)))
  ) x
$$;

-- `p_call` absent : le dernier appel, avec ce qu'il a laissé « plus tard » depuis quatre jours.
create function public.my_assistant_ready(p_call uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.assistant_calls;
  v_calls uuid[];
begin
  select array_agg(x.id order by x.sonne_le desc) into v_calls from public.assistant_calls x
  where x.user_id = (select auth.uid()) and x.artisan_id = app.assistant_artisan() and x.statut in ('repondu', 'termine')
    and (x.id = p_call or (p_call is null and x.sonne_le > now() - interval '4 days'));
  if v_calls is null then
    return null;
  end if;
  select * into c from public.assistant_calls x where x.id = v_calls[1];
  return jsonb_build_object('appel', c.id, 'moment', c.moment, 'choses', app.assistant_ready_of(v_calls),
    'delai', coalesce((select s.delai from public.assistant_settings s where s.user_id = c.user_id), 10));
end;
$$;

-- Devis ouvert, ou achat sans ticket : il l'a vu, la pile ne le montre plus.
create function public.assistant_ready_seen(p_action_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.assistant_actions set accorde_le = now()
  where id = p_action_id and user_id = (select auth.uid()) and artisan_id = app.assistant_artisan()
    and status = 'faite' and kind in ('devis', 'depense');
  if not found then
    raise exception 'Geste introuvable' using errcode = '42501';
  end if;
end;
$$;

-- Chaque minute : une sonnerie sans réponse devient un point écrit ; une conversation coupée se
-- referme ; ce qui attend un accord est dit une fois, deux minutes après l'appel.
create function app.assistant_calls_tick(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  c public.assistant_calls;
  v_count integer := 0;
  v_ready integer;
begin
  for c in
    update public.assistant_calls set statut = 'manque', fini_le = p_now, rappele_le = p_now
    where statut = 'sonne' and sonne_le < p_now - interval '55 seconds' returning *
  loop
    begin
      perform app.assistant_call_over(c.id);
      perform app.assistant_write_brief(c.user_id, c.artisan_id, c.moment, p_now, p_faits => c.faits);
      v_count := v_count + 1;
    exception when others then
      raise warning 'point écrit impossible après un appel : %', sqlerrm;
    end;
  end loop;
  update public.assistant_calls k set statut = 'termine', fini_le = p_now
  where k.statut = 'repondu' and k.repondu_le < p_now - interval '5 minutes'
    and not exists (select 1 from public.assistant_messages m where m.appel_id = k.id
      and greatest(m.created_at, m.vu_at) > p_now - interval '5 minutes');
  for c in
    update public.assistant_calls set rappele_le = p_now
    where statut = 'termine' and rappele_le is null and fini_le < p_now - interval '90 seconds' returning *
  loop
    select count(*)::int into v_ready from jsonb_array_elements(app.assistant_ready_of(array[c.id])) x where x ->> 'status' <> 'programmee';
    if v_ready > 0 and c.fini_le > p_now - interval '1 hour' then
      perform app.assistant_notify(c.user_id, jsonb_build_object('moment', 'appel_fini', 'appel', c.id, 'nombre', v_ready,
        'texte', case when v_ready = 1 then 'Une chose est prête. Une minute suffit.' else v_ready || ' choses sont prêtes. Une minute suffit.' end));
    end if;
  end loop;
  return v_count;
end;
$$;

-- Ses questions et ses réponses pendant l'appel s'y rattachent. Une habitude en train de se faire ne
-- bloque pas la discussion.
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.assistant_ask(text)'::regprocedure);
  v_new text := pg_catalog.replace(v_def, 'assistant_ask(p_question text)', 'assistant_ask(p_question text, p_appel uuid DEFAULT NULL::uuid)');
  v_part text[];
begin
  foreach v_part slice 1 in array array[
    ['m.user_id = v_user and app.assistant_alive(m)', 'm.user_id = v_user and m.moment is distinct from ''habitude'' and app.assistant_alive(m)'],
    ['where user_id = v_user and status = ''en_cours'';', 'where user_id = v_user and status = ''en_cours'' and moment is distinct from ''habitude'';'],
    ['return jsonb_build_object(''question_id'', v_question,', 'update public.assistant_messages set appel_id = p_appel
  where id in (v_question, v_answer) and exists (select 1 from public.assistant_calls c
    where c.id = p_appel and c.user_id = v_user and c.statut in (''repondu'', ''termine'') and c.repondu_le > now() - interval ''30 minutes'');
  return jsonb_build_object(''question_id'', v_question,']]
  loop
    if pg_catalog.strpos(v_new, v_part[1]) = 0 then
      raise exception 'assistant_ask : ligne de repère introuvable (%)', v_part[1];
    end if;
    v_new := pg_catalog.replace(v_new, v_part[1], v_part[2]);
  end loop;
  drop function public.assistant_ask(text);
  execute v_new;
end;
$do$;
revoke all on function public.assistant_ask(text, uuid) from public, anon;
grant execute on function public.assistant_ask(text, uuid) to authenticated;

-- Le fil : d'où vient un message, quand part un geste. Une habitude s'y lit une fois finie.
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.my_assistant_thread(integer, timestamptz)'::regprocedure);
  v_part text[];
begin
  foreach v_part slice 1 in array array[
    ['''moment'', m.moment,', '''moment'', m.moment, ''appel'', m.appel_id,
        ''habitude'', (select h.titre from public.assistant_habits h where h.id = m.habitude_id),'],
    ['''reversible'', a.undo is not null, ''done_at'', a.done_at', '''reversible'', a.undo is not null, ''done_at'', a.done_at, ''part_le'', a.part_le'],
    ['and (p_before is null or x.created_at < p_before)', 'and (p_before is null or x.created_at < p_before)
          and not (x.moment is not distinct from ''habitude'' and x.status <> ''terminee'')']]
  loop
    if pg_catalog.strpos(v_def, v_part[1]) = 0 then
      raise exception 'my_assistant_thread : ligne de repère introuvable (%)', v_part[1];
    end if;
    v_def := pg_catalog.replace(v_def, v_part[1], v_part[2]);
  end loop;
  execute v_def;
end;
$do$;

-- Un appel resté en file trop longtemps ne sonne pas après coup.
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.claim_push_notifications(integer)'::regprocedure);
  v_line text := 'and (n.read_at is not null';
begin
  if pg_catalog.strpos(v_def, v_line) = 0 then
    raise exception 'claim_push_notifications : ligne de repère introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_line, v_line || '
           or (n.type = ''assistante_message'' and n.data ->> ''moment'' = ''appel'' and n.created_at < now() - interval ''50 seconds'')');
end;
$do$;

-- ---------------------------------------------------------------------------
-- 7. Habitudes : leur rythme
-- ---------------------------------------------------------------------------
-- Prochaine fois après `p_from`. « chantier » et « apres » se regardent chaque jour ouvré, puis ne
-- coûtent rien quand il n'y a rien à faire.
create function app.habit_next(p_rythme jsonb, p_heure integer, p_from timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select (d::date + make_interval(mins => p_heure)) at time zone 'Europe/Paris'
  from generate_series((p_from at time zone 'Europe/Paris')::date, (p_from at time zone 'Europe/Paris')::date + 62, interval '1 day') d
  where (d::date + make_interval(mins => p_heure)) at time zone 'Europe/Paris' > p_from
    and case p_rythme ->> 'genre'
      when 'semaine' then p_rythme -> 'jours' @> to_jsonb(extract(isodow from d)::int)
      when 'mois' then extract(day from d)::int = least((p_rythme ->> 'jour')::int,
        extract(day from date_trunc('month', d) + interval '1 month - 1 day')::int)
      else extract(isodow from d) <= 6 end
  order by d limit 1
$$;

-- Chantiers finis il y a juste le temps dit, depuis la dernière fois (sept jours au plus : une
-- absence ou un dimanche n'en perd aucun).
create function app.habit_finished(h public.assistant_habits, p_now timestamptz)
returns table (chantier_id uuid, titre text, fini_le date)
language sql stable security definer set search_path = '' as $$
  select c.id, c.title, x.jour
  from public.chantiers c
  join lateral (select (min(e.created_at) at time zone 'Europe/Paris')::date as jour from public.chantier_events e
    where e.chantier_id = c.id and e.to_status = 'receptionne') x on true
  where c.artisan_id = h.artisan_id and c.status in ('receptionne', 'cloture')
    and (x.jour + make_interval(months => (h.rythme ->> 'mois')::int))::date
      between greatest((p_now at time zone 'Europe/Paris')::date - 6,
        (coalesce(h.dernier_le, h.created_at) at time zone 'Europe/Paris')::date + case when h.dernier_le is null then 0 else 1 end)
      and (p_now at time zone 'Europe/Paris')::date
    and (coalesce(h.rythme ->> 'mot', '') = '' or strpos(lower(c.title), lower(h.rythme ->> 'mot')) > 0)
  order by x.jour limit 5
$$;

-- A-t-elle une raison de la faire aujourd'hui ?
create function app.habit_has_reason(h public.assistant_habits, p_now timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select case h.rythme ->> 'genre'
    when 'chantier' then exists (select 1 from public.chantier_work_slots w join public.chantiers c on c.id = w.chantier_id
      where c.artisan_id = h.artisan_id and c.status <> 'annule'
        and w.starts_at < (((p_now at time zone 'Europe/Paris')::date + 1)::timestamp at time zone 'Europe/Paris')
        and w.ends_at > ((p_now at time zone 'Europe/Paris')::date::timestamp at time zone 'Europe/Paris'))
    when 'apres' then exists (select 1 from app.habit_finished(h, p_now))
    else true end
$$;

create function app.habit_json(h public.assistant_habits) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', h.id, 'modele', h.modele, 'titre', h.titre, 'consigne', h.consigne, 'rythme', h.rythme,
    'heure', h.heure, 'actif', h.actif, 'prochaine', case when h.actif then h.prochaine end, 'dernier', h.dernier, 'dernier_le', h.dernier_le)
$$;

-- Ses habitudes, et de quoi choisir celles qui se proposent ; `null` : réservé au patron et aux chefs.
create function public.my_assistant_habits() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'habitudes', (select coalesce(jsonb_agg(app.habit_json(h) order by h.created_at, h.id), '[]'::jsonb) from public.assistant_habits h
      where h.user_id = (select auth.uid()) and h.artisan_id = a.id),
    'equipe', exists (select 1 from public.artisan_members m where m.artisan_id = a.id),
    'patron', a.user_id = (select auth.uid()),
    'metiers', (select coalesce(jsonb_agg(t.trade_code order by t.trade_code), '[]'::jsonb) from public.artisan_trades t where t.artisan_id = a.id))
  from public.artisans a where a.id = app.my_manager_artisan_id()
$$;

-- Écrit une habitude, ou la corrige. Vingt au plus : au-delà, plus personne ne les lit.
create function public.save_assistant_habit(p_id uuid, p_titre text, p_consigne text, p_rythme jsonb, p_heure integer,
  p_modele text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
  h public.assistant_habits;
begin
  if app.my_manager_artisan_id() is distinct from v_artisan then
    raise exception 'Réservé au patron et aux chefs d''équipe' using errcode = '42501';
  end if;
  if char_length(coalesce(btrim(p_titre), '')) not between 3 and 60 or char_length(coalesce(btrim(p_consigne), '')) not between 5 and 600 then
    raise exception 'Dites en une phrase ce qu''il faut faire' using errcode = '22023';
  end if;
  if not app.habit_rhythm_ok(p_rythme) or coalesce(p_heure, 0) not between 360 and 1200 or p_heure % 30 <> 0 then
    raise exception 'Dites quel jour et à quelle heure, entre 6 h et 20 h' using errcode = '22023';
  end if;
  if p_id is null then
    perform pg_advisory_xact_lock(hashtextextended('habitudes:' || v_user::text, 0));
    if (select count(*) from public.assistant_habits x where x.user_id = v_user) >= 20 then
      raise exception 'Vingt habitudes au plus : retirez-en une' using errcode = '22023';
    end if;
    insert into public.assistant_habits (user_id, artisan_id, modele, titre, consigne, rythme, heure, prochaine)
    values (v_user, v_artisan, p_modele, btrim(p_titre), btrim(p_consigne), p_rythme, p_heure, app.habit_next(p_rythme, p_heure, now()))
    on conflict (user_id, modele) where modele is not null do update set titre = excluded.titre, consigne = excluded.consigne,
      rythme = excluded.rythme, heure = excluded.heure, actif = true, prochaine = excluded.prochaine, updated_at = now()
    returning * into h;
  else
    update public.assistant_habits x set titre = btrim(p_titre), consigne = btrim(p_consigne), rythme = p_rythme, heure = p_heure,
      actif = true, prochaine = app.habit_next(p_rythme, p_heure, now()), updated_at = now()
    where x.id = p_id and x.user_id = v_user and x.artisan_id = v_artisan returning * into h;
    if h.id is null then
      raise exception 'Habitude introuvable' using errcode = '42501';
    end if;
  end if;
  return app.habit_json(h);
end;
$$;

create function public.set_assistant_habit(p_id uuid, p_actif boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  h public.assistant_habits;
begin
  update public.assistant_habits x set actif = coalesce(p_actif, false), updated_at = now(),
    prochaine = case when p_actif then app.habit_next(x.rythme, x.heure, now()) end
  where x.id = p_id and x.user_id = (select auth.uid()) and x.artisan_id = app.assistant_artisan() returning * into h;
  if h.id is null then
    raise exception 'Habitude introuvable' using errcode = '42501';
  end if;
  return app.habit_json(h);
end;
$$;

create function public.remove_assistant_habit(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.assistant_habits x
  where x.id = p_id and x.user_id = (select auth.uid()) and x.artisan_id = app.assistant_artisan()
$$;

-- ---------------------------------------------------------------------------
-- 8. Habitudes : à l'heure dite
-- ---------------------------------------------------------------------------
create function app.assistant_habits_tick(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  h public.assistant_habits;
  v_back date;
  v_count integer := 0;
begin
  -- Restée en route : un second essai, puis la fois suivante.
  for h in
    select * from public.assistant_habits x where x.etat <> 'attente' and x.en_cours_le < p_now - interval '7 minutes'
    for update skip locked
  loop
    perform app.habit_close_session(h.session_id);
    update public.assistant_habits set session_id = null,
      etat = case when h.essais < 2 then 'a_faire' else 'attente' end, en_cours_le = case when h.essais < 2 then p_now end,
      essais = case when h.essais < 2 then h.essais else 0 end,
      prochaine = case when h.essais < 2 or not h.actif then h.prochaine else app.habit_next(h.rythme, h.heure, p_now) end
    where id = h.id;
  end loop;
  for h in
    select * from public.assistant_habits x where x.actif and x.etat = 'attente' and x.prochaine <= p_now
    order by x.prochaine limit 50 for update skip locked
  loop
    select max(b.ends_on) + 1 into v_back from public.artisan_absences b
    where b.artisan_id = h.artisan_id and (p_now at time zone 'Europe/Paris')::date between b.starts_on and b.ends_on;
    if v_back is not null then
      -- En congé : au retour, à la même heure.
      update public.assistant_habits set prochaine = (v_back + make_interval(mins => h.heure)) at time zone 'Europe/Paris' where id = h.id;
    elsif h.prochaine < p_now - interval '4 hours' or not app.assistant_prepares(h.artisan_id) or not app.habit_has_reason(h, p_now) then
      update public.assistant_habits set prochaine = app.habit_next(h.rythme, h.heure, p_now) where id = h.id;
    elsif exists (select 1 from auth.users u where u.id = h.user_id and coalesce(u.recovery_token, '') <> ''
      and u.recovery_sent_at > p_now - interval '1 hour') then
      -- Un lien pour changer de mot de passe l'attend dans ses e-mails : il resterait sans effet.
      update public.assistant_habits set prochaine = p_now + interval '20 minutes' where id = h.id;
    else
      update public.assistant_habits set etat = 'a_faire', en_cours_le = p_now, essais = 0 where id = h.id;
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- Session ouverte pour une habitude : elle seule se referme, jamais celles de la personne.
create function app.habit_close_session(p_session uuid) returns void
language sql security definer set search_path = '' as $$
  delete from auth.sessions where id = p_session
$$;

create function public.assistant_habit_claim(p_limit integer) returns table (id uuid, user_id uuid, email text, derniere timestamptz)
language sql security definer set search_path = '' as $$
  with prises as (
    update public.assistant_habits h set etat = 'en_cours', en_cours_le = now(), essais = h.essais + 1
    where h.id in (select x.id from public.assistant_habits x where x.etat = 'a_faire'
        -- Une à la fois par personne.
        and not exists (select 1 from public.assistant_habits o where o.user_id = x.user_id and o.etat = 'en_cours')
      order by x.prochaine, x.id limit least(greatest(coalesce(p_limit, 1), 1), 5) for update skip locked)
    returning h.id, h.user_id
  )
  select p.id, p.user_id, u.email::text, u.last_sign_in_at from prises p join auth.users u on u.id = p.user_id
  where u.email is not null and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until < now())
$$;

-- La session est ouverte : on la note pour la refermer, et la dernière connexion reste celle de la
-- personne.
create function public.assistant_habit_session(p_id uuid, p_session uuid, p_derniere timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  update public.assistant_habits set session_id = p_session where id = p_id and etat = 'en_cours' returning user_id into v_user;
  if v_user is null then
    delete from auth.sessions s where s.id = p_session and exists (select 1 from public.assistant_habits h where h.id = p_id and h.user_id = s.user_id);
    return;
  end if;
  update auth.users set last_sign_in_at = p_derniere where id = v_user;
end;
$$;

-- Ce qu'il faut pour la faire ; null : elle n'est plus à faire.
create function public.assistant_habit_context(p_id uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  h public.assistant_habits;
  v_message uuid;
begin
  select * into h from public.assistant_habits where id = p_id and user_id = p_user and etat = 'en_cours' for update;
  if not found or exists (select 1 from public.assistant_messages m where m.habitude_id = h.id and m.status = 'en_cours'
    and m.created_at > now() - interval '6 minutes') then
    return null;
  end if;
  delete from public.assistant_messages m where m.habitude_id = h.id and m.status <> 'terminee';
  insert into public.assistant_messages (user_id, artisan_id, role, status, moment, moment_le, habitude_id)
  values (h.user_id, h.artisan_id, 'assistante', 'en_cours', 'habitude', (now() at time zone 'Europe/Paris')::date, h.id)
  returning id into v_message;
  return jsonb_build_object('id', h.id, 'titre', h.titre, 'consigne', h.consigne, 'rythme', h.rythme, 'heure', h.heure,
    'message_id', v_message, 'artisan_id', h.artisan_id, 'dernier_le', h.dernier_le,
    'chantiers', case when h.rythme ->> 'genre' = 'apres' then (select coalesce(jsonb_agg(jsonb_build_object('chantier_id', f.chantier_id,
      'titre', f.titre, 'fini_le', f.fini_le)), '[]'::jsonb) from app.habit_finished(h, now()) f) end);
end;
$$;

-- Finie. `p_texte` null : rien à signaler, elle se tait. `p_echec` : elle réessaiera.
create function public.assistant_habit_finish(p_id uuid, p_message uuid, p_texte text, p_bilan text, p_result jsonb default null,
  p_echec boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  h public.assistant_habits;
begin
  select * into h from public.assistant_habits where id = p_id for update;
  if not found then
    delete from public.assistant_messages where id = p_message and moment = 'habitude' and status = 'en_cours';
    return;
  end if;
  perform app.habit_close_session(h.session_id);
  if p_echec then
    delete from public.assistant_messages where id = p_message and habitude_id = h.id and status = 'en_cours';
    update public.assistant_habits set session_id = null,
      etat = case when h.essais < 2 then 'a_faire' else 'attente' end, en_cours_le = case when h.essais < 2 then now() end,
      essais = case when h.essais < 2 then h.essais else 0 end,
      prochaine = case when h.essais < 2 or not h.actif then h.prochaine else app.habit_next(h.rythme, h.heure, now()) end
    where id = h.id;
    return;
  end if;
  update public.assistant_habits set session_id = null, etat = 'attente', en_cours_le = null, essais = 0, dernier_le = now(),
    dernier = left(coalesce(nullif(btrim(p_bilan), ''), 'rien à signaler'), 160),
    prochaine = case when h.actif then app.habit_next(h.rythme, h.heure, now()) end
  where id = h.id;
  if nullif(btrim(p_texte), '') is null then
    delete from public.assistant_messages where id = p_message and habitude_id = h.id;
    return;
  end if;
  update public.assistant_messages set status = 'terminee', content = left(p_texte, 6000), created_at = now(),
    result = coalesce(p_result, '{"ouvrir": [], "suggestions": []}'::jsonb)
  where id = p_message and habitude_id = h.id;
  perform app.assistant_notify(h.user_id, jsonb_build_object('moment', 'habitude', 'titre', h.titre, 'texte', left(p_bilan, 180)));
end;
$$;

-- Créée, arrêtée ou retirée d'un mot, dans la discussion ; chaque geste se défait.
create function app.assistant_habit_kinds() returns text[]
language sql immutable set search_path = '' as $$
  select array['habitude', 'habitude_pause', 'retirer_habitude']
$$;
create function app.assistant_run_habit(p_kind text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (p_args ->> 'id')::uuid;
  h public.assistant_habits;
  v_new jsonb;
begin
  if v_id is not null then
    select * into h from public.assistant_habits x
    where x.id = v_id and x.user_id = (select auth.uid()) and x.artisan_id = app.assistant_artisan() for update;
    if not found then
      raise exception 'Habitude introuvable' using errcode = '42501';
    end if;
  end if;
  if p_kind = 'habitude' then
    v_new := public.save_assistant_habit(v_id, p_args ->> 'titre', p_args ->> 'consigne', p_args -> 'rythme', (p_args ->> 'heure')::int);
    return jsonb_build_object('id', v_new ->> 'id', 'avant', case when v_id is not null then to_jsonb(h) end);
  elsif p_kind = 'habitude_pause' then
    perform public.set_assistant_habit(v_id, (p_args ->> 'actif')::boolean);
  else
    perform public.remove_assistant_habit(v_id);
  end if;
  return jsonb_build_object('id', v_id, 'avant', to_jsonb(h));
end;
$$;
create function app.assistant_undo_habit(p_kind text, p_undo jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  b public.assistant_habits;
begin
  if p_undo -> 'avant' is null or p_undo -> 'avant' = 'null'::jsonb then
    perform public.remove_assistant_habit((p_undo ->> 'id')::uuid);
    return;
  end if;
  select * into b from jsonb_populate_record(null::public.assistant_habits, p_undo -> 'avant');
  if b.user_id is distinct from v_user then
    raise exception 'Habitude introuvable' using errcode = '42501';
  end if;
  insert into public.assistant_habits (id, user_id, artisan_id, modele, titre, consigne, rythme, heure, actif, prochaine, dernier, dernier_le, created_at)
  values (b.id, v_user, app.assistant_artisan(), b.modele, b.titre, b.consigne, b.rythme, b.heure, b.actif,
    case when b.actif then app.habit_next(b.rythme, b.heure, now()) end, b.dernier, b.dernier_le, b.created_at)
  on conflict (id) do update set titre = excluded.titre, consigne = excluded.consigne, rythme = excluded.rythme,
    heure = excluded.heure, actif = excluded.actif, prochaine = excluded.prochaine, updated_at = now();
end;
$$;

do $do$
declare
  v_def text;
  v_new text;
begin
  v_def := pg_catalog.pg_get_functiondef('app.assistant_run(text, jsonb)'::regprocedure);
  v_new := pg_catalog.replace(v_def, 'if p_kind = ''courrier'' then', 'if p_kind = any (app.assistant_habit_kinds()) then
    return app.assistant_run_habit(p_kind, p_args);
  elsif p_kind = ''courrier'' then');
  if v_new = v_def then
    raise exception 'assistant_run : ligne de repère introuvable';
  end if;
  execute v_new;
  v_def := pg_catalog.pg_get_functiondef('app.assistant_undo(text, jsonb)'::regprocedure);
  v_new := pg_catalog.replace(v_def, 'elsif p_kind = ''courrier'' then', 'elsif p_kind = any (app.assistant_habit_kinds()) then
    perform app.assistant_undo_habit(p_kind, p_undo);
  elsif p_kind = ''courrier'' then');
  if v_new = v_def then
    raise exception 'assistant_undo : ligne de repère introuvable';
  end if;
  execute v_new;
end;
$do$;

-- ---------------------------------------------------------------------------
-- 9. Chaque minute, ménage et droits
-- ---------------------------------------------------------------------------
create or replace function app.assistant_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.send_assistant_preparations(now());
  perform app.send_assistant_actions(now());
  perform app.assistant_calls_tick(now());
  perform app.assistant_habits_tick(now());
  update public.assistant_preparations
  set statut = case when attempts >= 3 then 'echec' else 'a_preparer' end, locked_at = null,
    failure = case when attempts >= 3 then 'indisponible' else failure end
  where statut = 'en_cours' and locked_at < now() - interval '4 minutes';
  if exists (select 1 from public.assistant_preparations where statut = 'a_preparer' and preparer_a <= now())
    or exists (select 1 from public.assistant_habits where etat = 'a_faire') then
    perform app.kick_assistant_prepare();
  end if;
end;
$$;

do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('app.purge_assistant()'::regprocedure);
  v_line text := 'delete from public.assistant_reminders where sent_at < now() - interval ''90 days'';';
begin
  if pg_catalog.strpos(v_def, v_line) = 0 then
    raise exception 'purge_assistant : ligne de repère introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_line, v_line || '
  delete from public.assistant_calls where sonne_le < now() - interval ''90 days'';');
end;
$do$;

revoke all on function app.assistant_company_of(uuid), app.assistant_can_call(uuid, uuid), app.habit_rhythm_ok(jsonb),
  app.assistant_reaches_client(text), app.send_assistant_actions(timestamptz), app.assistant_day_spoken(date, date),
  app.assistant_dry_day(uuid, uuid, date, text[]), app.assistant_call_decisions(uuid, boolean, timestamptz),
  app.assistant_call_news(uuid, timestamptz), app.assistant_call_opening(uuid, text, jsonb),
  app.assistant_write_brief(uuid, uuid, text, timestamptz, text, boolean, jsonb), app.assistant_may_ring(uuid, uuid, timestamptz),
  app.assistant_ring(uuid, uuid, text, timestamptz), app.assistant_call_over(uuid), app.my_call(uuid),
  app.assistant_ready_of(uuid[]), app.assistant_calls_tick(timestamptz), app.habit_next(jsonb, integer, timestamptz),
  app.habit_has_reason(public.assistant_habits, timestamptz), app.habit_finished(public.assistant_habits, timestamptz),
  app.habit_json(public.assistant_habits), app.assistant_habits_tick(timestamptz), app.habit_close_session(uuid),
  app.assistant_habit_kinds(), app.assistant_run_habit(text, jsonb), app.assistant_undo_habit(text, jsonb)
  from public, anon, authenticated;
revoke all on function public.assistant_habit_claim(integer), public.assistant_habit_session(uuid, uuid, timestamptz),
  public.assistant_habit_context(uuid, uuid), public.assistant_habit_finish(uuid, uuid, text, text, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function public.assistant_habit_claim(integer), public.assistant_habit_session(uuid, uuid, timestamptz),
  public.assistant_habit_context(uuid, uuid), public.assistant_habit_finish(uuid, uuid, text, text, jsonb, boolean)
  to service_role;
revoke all on function public.set_assistant_points(boolean, boolean, integer, boolean, boolean, integer),
  public.assistant_action_go(uuid, text), public.assistant_action_hold(uuid), public.my_assistant_call(),
  public.assistant_call_answer(uuid), public.assistant_call_decline(uuid), public.assistant_call_end(uuid, boolean),
  public.my_assistant_ready(uuid), public.assistant_ready_seen(uuid), public.my_assistant_habits(),
  public.save_assistant_habit(uuid, text, text, jsonb, integer, text), public.set_assistant_habit(uuid, boolean),
  public.remove_assistant_habit(uuid) from public, anon;
grant execute on function public.set_assistant_points(boolean, boolean, integer, boolean, boolean, integer),
  public.assistant_action_go(uuid, text), public.assistant_action_hold(uuid), public.my_assistant_call(),
  public.assistant_call_answer(uuid), public.assistant_call_decline(uuid), public.assistant_call_end(uuid, boolean),
  public.my_assistant_ready(uuid), public.assistant_ready_seen(uuid), public.my_assistant_habits(),
  public.save_assistant_habit(uuid, text, text, jsonb, integer, text), public.set_assistant_habit(uuid, boolean),
  public.remove_assistant_habit(uuid) to authenticated;
