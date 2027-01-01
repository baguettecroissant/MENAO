-- Espace commercial V3 (F-514, ADR 0673) : agenda du conseiller, « À faire » en une liste datée,
-- présentation envoyée par lien, livre d'or, taux de réussite et vue du responsable.
--
-- Écritures par fonctions seulement ; chaque conseiller ne lit que ses lignes. Le responsable passe
-- par des fonctions à part, qui ne donnent jamais l'agenda d'un conseiller indépendant.

-- ---------------------------------------------------------------------------------------------
-- Responsable d'équipe
-- ---------------------------------------------------------------------------------------------
alter table public.commercials add column responsable boolean not null default false;
comment on column public.commercials.responsable is
  'Responsable d''équipe (F-514) : son espace montre l''équipe, pas une tournée.';

create function app.require_commercial()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  return v_me;
end;
$$;
revoke execute on function app.require_commercial() from public, anon, authenticated;

create function app.require_lead()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
begin
  if not exists (select 1 from public.commercials c where c.id = v_me and c.responsable) then
    raise exception 'Réservé au responsable de l''équipe' using errcode = '42501';
  end if;
  return v_me;
end;
$$;
revoke execute on function app.require_lead() from public, anon, authenticated;

create function public.admin_set_commercial_lead(p_id uuid, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.require_act('commerciaux');
  update public.commercials set responsable = coalesce(p_on, false) where id = p_id;
  if not found then
    raise exception 'Commercial introuvable.' using errcode = '22023';
  end if;
  perform app.audit('commercial.responsable', 'commercial', p_id, jsonb_build_object('responsable', coalesce(p_on, false)));
end;
$$;
revoke execute on function public.admin_set_commercial_lead(uuid, boolean) from public, anon;
grant execute on function public.admin_set_commercial_lead(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Agenda : rendez-vous, appels et temps personnels du conseiller
-- ---------------------------------------------------------------------------------------------
create table public.commercial_events (
  id uuid primary key default gen_random_uuid(),
  commercial_id uuid not null references public.commercials (id) on delete cascade,
  kind text not null check (kind in ('rdv', 'appel', 'perso')),
  starts_at timestamptz not null,
  minutes int not null check (minutes between 15 and 600),
  title text check (char_length(title) between 1 and 120),
  place text check (char_length(place) between 1 and 200),
  note text check (char_length(note) between 1 and 1000),
  prospect_id uuid references public.prospects (id) on delete cascade,
  artisan_id uuid references public.artisans (id) on delete cascade,
  status text not null default 'prevu' check (status in ('prevu', 'fait', 'annule')),
  outcome public.tour_outcome,
  outcome_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (title is not null or prospect_id is not null or artisan_id is not null),
  check (prospect_id is null or artisan_id is null)
);
create index commercial_events_commercial_idx on public.commercial_events (commercial_id, starts_at);
create index commercial_events_prospect_idx on public.commercial_events (prospect_id);
create index commercial_events_artisan_idx on public.commercial_events (artisan_id);
create trigger commercial_events_updated_at before update on public.commercial_events
  for each row execute function app.set_updated_at();

alter table public.commercial_events enable row level security;
revoke all on public.commercial_events from anon, authenticated;
grant select on public.commercial_events to authenticated;
create policy "commercial_events : lecture par le conseiller"
  on public.commercial_events for select to authenticated
  using (commercial_id = (select app.my_commercial_id()));

-- Un rendez-vous noté sur la fiche d'un prospect vit dans l'agenda, et inversement.
create function app.sync_prospect_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.commercial_events e set status = 'annule'
    where e.prospect_id = old.prospect_id and e.commercial_id = old.commercial_id
      and e.kind = 'rdv' and e.status = 'prevu' and e.starts_at > now();
    return null;
  end if;
  if new.status = 'rdv_pris' and new.next_action_at is not null then
    update public.commercial_events e set starts_at = new.next_action_at
    where e.id = (
      select x.id from public.commercial_events x
      where x.prospect_id = new.prospect_id and x.commercial_id = new.commercial_id
        and x.kind = 'rdv' and x.status = 'prevu'
      order by x.starts_at desc limit 1
    );
    if not found then
      insert into public.commercial_events (commercial_id, kind, starts_at, minutes, prospect_id)
      values (new.commercial_id, 'rdv', new.next_action_at, 45, new.prospect_id);
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'rdv_pris' then
    update public.commercial_events e set status = 'annule'
    where e.prospect_id = new.prospect_id and e.commercial_id = old.commercial_id
      and e.kind = 'rdv' and e.status = 'prevu' and e.starts_at > now();
  end if;
  return null;
end;
$$;
revoke execute on function app.sync_prospect_event() from public, anon, authenticated;
create trigger prospect_follows_agenda
  after insert or update of status, next_action_at or delete on public.prospect_follows
  for each row execute function app.sync_prospect_event();

-- Rendez-vous déjà pris.
insert into public.commercial_events (commercial_id, kind, starts_at, minutes, prospect_id)
select f.commercial_id, 'rdv', f.next_action_at, 45, f.prospect_id
from public.prospect_follows f
where f.status = 'rdv_pris' and f.next_action_at is not null;

-- ---------------------------------------------------------------------------------------------
-- Tournée préparée pour un autre jour
-- ---------------------------------------------------------------------------------------------
alter table public.commercial_tours
  drop constraint commercial_tours_status_check,
  add constraint commercial_tours_status_check
    check (status in ('prevue', 'en_cours', 'terminee', 'annulee')),
  add column planned_at timestamptz,
  add constraint commercial_tours_planned_check check (status <> 'prevue' or planned_at is not null);

create function app.make_commercial_tour(
  p_commercial uuid,
  p_prospects uuid[],
  p_metiers text[],
  p_duree text,
  p_distance_m int,
  p_planned_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tour uuid;
  v_pos int := 0;
  v_pid uuid;
  v_siren text;
  v_owner uuid;
begin
  if coalesce(cardinality(p_prospects), 0) = 0 or cardinality(p_prospects) > 30 then
    raise exception 'Une tournée compte de 1 à 30 arrêts.' using errcode = '22023';
  end if;
  if p_duree is null or p_duree not in ('court', 'matinee', 'journee') then
    raise exception 'Durée inconnue.' using errcode = '22023';
  end if;
  if cardinality(coalesce(p_metiers, '{}')) > 12 then
    raise exception 'Trop de métiers.' using errcode = '22023';
  end if;
  insert into public.commercial_tours (commercial_id, metiers, duree, distance_m, status, planned_at)
  values (p_commercial, (coalesce(p_metiers, '{}'))[1:11], p_duree,
    greatest(0, least(coalesce(p_distance_m, 0), 200000)),
    case when p_planned_at is null then 'en_cours' else 'prevue' end, p_planned_at)
  returning id into v_tour;
  foreach v_pid in array p_prospects loop
    continue when v_pid is null
      or exists (select 1 from public.commercial_tour_stops s where s.tour_id = v_tour and s.prospect_id = v_pid);
    select p.siren into v_siren from public.prospects p where p.id = v_pid for key share;
    continue when v_siren is null;
    select f.commercial_id into v_owner from public.prospect_follows f where f.prospect_id = v_pid;
    if v_owner is null then
      continue when app.prospect_stage(v_siren) is not null;
      insert into public.prospect_follows (prospect_id, commercial_id) values (v_pid, p_commercial)
      on conflict (prospect_id) do nothing;
      continue when not found;
      v_pos := v_pos + 1;
      insert into public.commercial_tour_stops (tour_id, position, prospect_id, suivi_cree)
      values (v_tour, v_pos, v_pid, true);
    elsif v_owner = p_commercial then
      v_pos := v_pos + 1;
      insert into public.commercial_tour_stops (tour_id, position, prospect_id)
      values (v_tour, v_pos, v_pid);
    end if;
  end loop;
  if v_pos = 0 then
    raise exception 'Ces prospects ne sont plus libres.' using errcode = '22023';
  end if;
  return v_tour;
end;
$$;
revoke execute on function app.make_commercial_tour(uuid, uuid[], text[], text, int, timestamptz) from public, anon, authenticated;

create or replace function public.commercial_start_tour(
  p_prospects uuid[],
  p_metiers text[],
  p_duree text,
  p_distance_m int
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
  v_previous uuid;
begin
  select t.id into v_previous from public.commercial_tours t
  where t.commercial_id = v_me and t.status = 'en_cours' for update;
  if v_previous is not null then
    perform app.end_commercial_tour(v_previous);
  end if;
  return app.make_commercial_tour(v_me, p_prospects, p_metiers, p_duree, p_distance_m, null);
end;
$$;

-- « Mettre dans ma semaine » : la même tournée, à une date à venir.
create function public.commercial_plan_tour(
  p_prospects uuid[],
  p_metiers text[],
  p_duree text,
  p_distance_m int,
  p_planned_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
begin
  if p_planned_at is null or p_planned_at < now() - interval '1 hour' or p_planned_at > now() + interval '90 days' then
    raise exception 'Date de la tournée invalide.' using errcode = '22023';
  end if;
  return app.make_commercial_tour(v_me, p_prospects, p_metiers, p_duree, p_distance_m, p_planned_at);
end;
$$;
revoke execute on function public.commercial_plan_tour(uuid[], text[], text, int, timestamptz) from public, anon;
grant execute on function public.commercial_plan_tour(uuid[], text[], text, int, timestamptz) to authenticated;

create function public.commercial_launch_tour(p_tour uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
  v_previous uuid;
begin
  perform 1 from public.commercial_tours t
  where t.id = p_tour and t.commercial_id = v_me and t.status = 'prevue' for update;
  if not found then
    raise exception 'Tournée introuvable.' using errcode = 'P0002';
  end if;
  select t.id into v_previous from public.commercial_tours t
  where t.commercial_id = v_me and t.status = 'en_cours' for update;
  if v_previous is not null then
    perform app.end_commercial_tour(v_previous);
  end if;
  update public.commercial_tours set status = 'en_cours' where id = p_tour;
end;
$$;
revoke execute on function public.commercial_launch_tour(uuid) from public, anon;
grant execute on function public.commercial_launch_tour(uuid) to authenticated;

-- Étape du prospect après une visite, commune à la tournée et à l'agenda.
create function app.prospect_status_after(p_outcome public.tour_outcome)
returns public.prospect_status
language sql
immutable
set search_path = ''
as $$
  select case p_outcome::text
    when 'interesse' then 'demo_faite'::public.prospect_status
    when 'inscrit' then 'demo_faite'::public.prospect_status
    when 'pas_interesse' then 'pas_interesse'::public.prospect_status
    else 'a_contacter'::public.prospect_status
  end
$$;
revoke execute on function app.prospect_status_after(public.tour_outcome) from public, anon, authenticated;

create function app.apply_visit_outcome(
  p_commercial uuid,
  p_prospect uuid,
  p_outcome public.tour_outcome,
  p_next_action_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.prospect_follows (prospect_id, commercial_id) values (p_prospect, p_commercial)
  on conflict (prospect_id) do nothing;
  update public.prospect_follows f set
    status = app.prospect_status_after(p_outcome),
    next_action_at = case p_outcome::text
      when 'pas_interesse' then null
      when 'inscrit' then null
      when 'interesse' then coalesce(p_next_action_at, case when f.status <> 'rdv_pris' then f.next_action_at end)
      else p_next_action_at
    end
  where f.prospect_id = p_prospect and f.commercial_id = p_commercial;
  if not found then
    raise exception 'Déjà suivi par un collègue.' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function app.apply_visit_outcome(uuid, uuid, public.tour_outcome, timestamptz) from public, anon, authenticated;

create function app.check_visit_outcome(p_outcome public.tour_outcome, p_next_action_at timestamptz)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_outcome is null then
    raise exception 'Suite de la visite manquante.' using errcode = '22023';
  end if;
  if (p_outcome::text in ('a_rappeler', 'absent') and p_next_action_at is null)
     or p_next_action_at < now() - interval '1 hour' or p_next_action_at > now() + interval '90 days' then
    raise exception 'Date de relance invalide.' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function app.check_visit_outcome(public.tour_outcome, timestamptz) from public, anon, authenticated;

create or replace function public.commercial_tour_outcome(
  p_tour uuid,
  p_prospect uuid,
  p_outcome public.tour_outcome,
  p_next_action_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
begin
  perform app.check_visit_outcome(p_outcome, p_next_action_at);
  update public.commercial_tour_stops s set outcome = p_outcome, visited_at = now()
  from public.commercial_tours t
  where s.tour_id = p_tour and s.prospect_id = p_prospect
    and t.id = s.tour_id and t.commercial_id = v_me and t.status = 'en_cours';
  if not found then
    raise exception 'Arrêt introuvable dans une tournée en cours.' using errcode = 'P0002';
  end if;
  perform app.apply_visit_outcome(v_me, p_prospect, p_outcome, p_next_action_at);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Lire et modifier l'agenda. Trois sources : « agenda » (saisi ici), « manon » (rendez-vous pris au
-- téléphone), « tournee » (tournée préparée).
-- ---------------------------------------------------------------------------------------------
create function app.commercial_agenda_rows(p_commercial uuid, p_from timestamptz, p_to timestamptz)
returns table (
  source text,
  id uuid,
  kind text,
  starts_at timestamptz,
  minutes int,
  name text,
  contact text,
  trade text,
  ape_code text,
  city text,
  address text,
  phone text,
  email text,
  note text,
  lat double precision,
  lng double precision,
  status text,
  outcome text,
  prospect_id uuid,
  artisan_id uuid,
  stops int
)
language sql
stable
security definer
set search_path = ''
as $$
  select 'agenda', e.id, e.kind, e.starts_at, e.minutes,
    coalesce(p.enseigne, p.denomination, a.nom_commercial, a.raison_sociale, e.title),
    pr.first_name, tr.label, p.ape_code, coalesce(p.commune, a.adresse_commune),
    coalesce(e.place, p.adresse), coalesce(f.phone, pr.phone), null::text, coalesce(e.note, f.notes),
    extensions.st_y(p.location::extensions.geometry), extensions.st_x(p.location::extensions.geometry),
    e.status, e.outcome::text, e.prospect_id, e.artisan_id, null::int
  from public.commercial_events e
  left join public.prospects p on p.id = e.prospect_id
  left join public.prospect_follows f on f.prospect_id = e.prospect_id and f.commercial_id = e.commercial_id
  -- Un artisan rattaché à un collègue ne montre plus ses coordonnées.
  left join public.commercial_attributions ca on ca.artisan_id = e.artisan_id and ca.commercial_id = e.commercial_id
  left join public.artisans a on a.id = ca.artisan_id
  left join public.profiles pr on pr.user_id = a.user_id
  left join lateral (
    select t.label from public.artisan_trades atr join public.trades t on t.code = atr.trade_code
    where atr.artisan_id = a.id order by atr.created_at limit 1
  ) tr on true
  where e.commercial_id = p_commercial and e.status <> 'annule' and e.starts_at >= p_from and e.starts_at < p_to
  union all
  select 'manon', m.id, case m.kind when 'appel' then 'appel' else 'rdv' end, m.starts_at, 45,
    m.first_name, m.first_name, m.trade, null, m.city, m.address, m.phone, m.email, m.reason, null, null,
    m.status, null, null, null, null
  from public.commercial_appointments m
  where m.commercial_id = p_commercial and m.status <> 'annule' and m.starts_at >= p_from and m.starts_at < p_to
  union all
  select 'tournee', t.id, 'tournee', coalesce(t.planned_at, t.created_at),
    case t.duree when 'court' then 120 when 'matinee' then 180 else 420 end,
    (select p.commune from public.commercial_tour_stops s join public.prospects p on p.id = s.prospect_id
     where s.tour_id = t.id and p.commune is not null
     group by p.commune order by count(*) desc, p.commune limit 1),
    null, null, null, null, null, null, null, null, null, null,
    case t.status when 'terminee' then 'fait' when 'en_cours' then 'en_cours' else 'prevu' end,
    null, null, null, (select count(*)::int from public.commercial_tour_stops s where s.tour_id = t.id)
  from public.commercial_tours t
  where t.commercial_id = p_commercial and t.status <> 'annulee'
    and coalesce(t.planned_at, t.created_at) >= p_from and coalesce(t.planned_at, t.created_at) < p_to
$$;
revoke execute on function app.commercial_agenda_rows(uuid, timestamptz, timestamptz) from public, anon, authenticated;

create function public.commercial_agenda(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
begin
  if p_from is null or p_to is null or p_to < p_from or p_to > p_from + 62 then
    raise exception 'Période invalide.' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(r) order by r.starts_at, r.id)
    from app.commercial_agenda_rows(v_me, p_from::timestamp at time zone 'Europe/Paris',
      (p_to + 1)::timestamp at time zone 'Europe/Paris') r
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.commercial_agenda(date, date) from public, anon;
grant execute on function public.commercial_agenda(date, date) to authenticated;

-- Rendez-vous pris par Manon : sa suite se note aussi.
alter table public.commercial_appointments
  drop constraint commercial_appointments_status_check,
  add constraint commercial_appointments_status_check check (status in ('prevu', 'fait', 'annule'));

create function app.check_event_time(p_at timestamptz)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_at is null or p_at < now() - interval '1 day' or p_at > now() + interval '370 days' then
    raise exception 'Date du rendez-vous invalide.' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function app.check_event_time(timestamptz) from public, anon, authenticated;

create function public.commercial_save_event(
  p_kind text,
  p_starts_at timestamptz,
  p_minutes int,
  p_prospect uuid default null,
  p_artisan uuid default null,
  p_title text default null,
  p_place text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
  v_id uuid;
begin
  perform app.check_event_time(p_starts_at);
  if p_artisan is not null and not exists (
    select 1 from public.commercial_attributions ca where ca.artisan_id = p_artisan and ca.commercial_id = v_me
  ) then
    raise exception 'Cet artisan n''est pas rattaché à vous.' using errcode = '42501';
  end if;
  if p_prospect is not null then
    perform public.commercial_follow_prospect(p_prospect);
    -- Un seul rendez-vous à venir par prospect : le nouveau remplace l'ancien.
    if p_kind = 'rdv' then
      update public.commercial_events e set status = 'annule'
      where e.prospect_id = p_prospect and e.commercial_id = v_me and e.kind = 'rdv' and e.status = 'prevu';
    end if;
  end if;
  insert into public.commercial_events (commercial_id, kind, starts_at, minutes, prospect_id, artisan_id, title, place, note)
  values (v_me, p_kind, p_starts_at, p_minutes, p_prospect, p_artisan,
    nullif(btrim(left(coalesce(p_title, ''), 120)), ''), nullif(btrim(left(coalesce(p_place, ''), 200)), ''),
    nullif(btrim(left(coalesce(p_note, ''), 1000)), ''))
  returning id into v_id;
  if p_prospect is not null and p_kind = 'rdv' then
    update public.prospect_follows f set status = 'rdv_pris', next_action_at = p_starts_at
    where f.prospect_id = p_prospect and f.commercial_id = v_me;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.commercial_save_event(text, timestamptz, int, uuid, uuid, text, text, text) from public, anon;
grant execute on function public.commercial_save_event(text, timestamptz, int, uuid, uuid, text, text, text) to authenticated;

create function public.commercial_move_entry(p_source text, p_id uuid, p_starts_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
  v_prospect uuid;
  v_kind text;
begin
  perform app.check_event_time(p_starts_at);
  if p_source = 'agenda' then
    update public.commercial_events e set starts_at = p_starts_at
    where e.id = p_id and e.commercial_id = v_me and e.status = 'prevu'
    returning e.prospect_id, e.kind into v_prospect, v_kind;
  elsif p_source = 'manon' then
    update public.commercial_appointments m set starts_at = p_starts_at
    where m.id = p_id and m.commercial_id = v_me and m.status = 'prevu';
  elsif p_source = 'tournee' then
    update public.commercial_tours t set planned_at = p_starts_at
    where t.id = p_id and t.commercial_id = v_me and t.status = 'prevue';
  else
    raise exception 'Rendez-vous introuvable.' using errcode = '22023';
  end if;
  if not found then
    raise exception 'Rendez-vous introuvable.' using errcode = '22023';
  end if;
  if v_prospect is not null and v_kind = 'rdv' then
    update public.prospect_follows f set status = 'rdv_pris', next_action_at = p_starts_at
    where f.prospect_id = v_prospect and f.commercial_id = v_me;
  end if;
end;
$$;
revoke execute on function public.commercial_move_entry(text, uuid, timestamptz) from public, anon;
grant execute on function public.commercial_move_entry(text, uuid, timestamptz) to authenticated;

-- Annuler, ou remettre (« Annuler » juste après).
create function public.commercial_cancel_entry(p_source text, p_id uuid, p_cancel boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
  v_event public.commercial_events;
begin
  if p_source = 'agenda' then
    update public.commercial_events e set status = case when p_cancel then 'annule' else 'prevu' end
    where e.id = p_id and e.commercial_id = v_me and e.status = case when p_cancel then 'prevu' else 'annule' end
    returning * into v_event;
  elsif p_source = 'manon' then
    update public.commercial_appointments m set status = case when p_cancel then 'annule' else 'prevu' end
    where m.id = p_id and m.commercial_id = v_me and m.status = case when p_cancel then 'prevu' else 'annule' end;
  elsif p_source = 'tournee' then
    update public.commercial_tours t set status = case when p_cancel then 'annulee' else 'prevue' end
    where t.id = p_id and t.commercial_id = v_me and t.planned_at is not null
      and t.status = case when p_cancel then 'prevue' else 'annulee' end;
  else
    raise exception 'Rendez-vous introuvable.' using errcode = '22023';
  end if;
  if not found then
    raise exception 'Rendez-vous introuvable.' using errcode = '22023';
  end if;
  if p_source = 'tournee' then
    if p_cancel then
      -- Les suivis ouverts pour rien sont rendus aux collègues.
      perform app.end_commercial_tour(p_id);
    else
      insert into public.prospect_follows (prospect_id, commercial_id)
      select s.prospect_id, v_me from public.commercial_tour_stops s where s.tour_id = p_id and s.suivi_cree
      on conflict (prospect_id) do nothing;
    end if;
  elsif v_event.prospect_id is not null and v_event.kind = 'rdv' then
    update public.prospect_follows f set
      status = case when p_cancel then 'a_contacter'::public.prospect_status else 'rdv_pris'::public.prospect_status end,
      next_action_at = case when p_cancel then null else v_event.starts_at end
    where f.prospect_id = v_event.prospect_id and f.commercial_id = v_me;
  end if;
end;
$$;
revoke execute on function public.commercial_cancel_entry(text, uuid, boolean) from public, anon;
grant execute on function public.commercial_cancel_entry(text, uuid, boolean) to authenticated;

-- « Comment ça s'est passé ? »
create function public.commercial_entry_outcome(
  p_source text,
  p_id uuid,
  p_outcome public.tour_outcome,
  p_next_action_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
  v_prospect uuid;
begin
  perform app.check_visit_outcome(p_outcome, p_next_action_at);
  if p_source = 'agenda' then
    update public.commercial_events e set status = 'fait', outcome = p_outcome, outcome_at = now()
    where e.id = p_id and e.commercial_id = v_me and e.status <> 'annule'
    returning e.prospect_id into v_prospect;
  elsif p_source = 'manon' then
    update public.commercial_appointments m set status = 'fait'
    where m.id = p_id and m.commercial_id = v_me and m.status <> 'annule';
  else
    raise exception 'Rendez-vous introuvable.' using errcode = '22023';
  end if;
  if not found then
    raise exception 'Rendez-vous introuvable.' using errcode = '22023';
  end if;
  if v_prospect is not null then
    perform app.apply_visit_outcome(v_me, v_prospect, p_outcome, p_next_action_at);
  end if;
end;
$$;
revoke execute on function public.commercial_entry_outcome(text, uuid, public.tour_outcome, timestamptz) from public, anon;
grant execute on function public.commercial_entry_outcome(text, uuid, public.tour_outcome, timestamptz) to authenticated;

-- Manon ne propose plus un créneau déjà pris dans l'agenda. Elle garde une heure autour de chaque
-- repère : un seul suffit jusqu'à une heure, puis un toutes les 30 minutes.
create or replace function public.voice_commercial_busy(p_commercial_id uuid, p_from timestamptz, p_to timestamptz)
returns timestamptz[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct t.at order by t.at), '{}')
  from (
    select g.at
    from app.commercial_agenda_rows(p_commercial_id, p_from - interval '12 hours', p_to) r
    cross join lateral generate_series(r.starts_at, r.starts_at + make_interval(mins => greatest(r.minutes - 60, 0)),
      interval '30 minutes') as g (at)
    where r.status in ('prevu', 'en_cours')
    union all
    select f.next_action_at from public.prospect_follows f
    where f.commercial_id = p_commercial_id and f.status = 'rdv_pris'
  ) t
  where t.at between p_from and p_to
$$;
revoke execute on function public.voice_commercial_busy(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.voice_commercial_busy(uuid, timestamptz, timestamptz) to service_role;

-- ---------------------------------------------------------------------------------------------
-- « À faire » : tâches notées, relances, artisans à suivre, avec une date
-- ---------------------------------------------------------------------------------------------
create table public.commercial_tasks (
  id uuid primary key default gen_random_uuid(),
  commercial_id uuid not null references public.commercials (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 140),
  detail text check (char_length(detail) between 1 and 240),
  due_on date not null,
  action text check (action in ('appeler', 'fiche', 'presentation', 'tournee', 'rdv')),
  prospect_id uuid references public.prospects (id) on delete cascade,
  artisan_id uuid references public.artisans (id) on delete cascade,
  source text not null default 'perso' check (source in ('perso', 'visite', 'presentation', 'responsable')),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index commercial_tasks_commercial_idx on public.commercial_tasks (commercial_id, due_on) where done_at is null;
create index commercial_tasks_prospect_idx on public.commercial_tasks (prospect_id);
create index commercial_tasks_artisan_idx on public.commercial_tasks (artisan_id);

-- Relance cochée : sa date d'avant, pour « Annuler ».
create table public.commercial_todo_marks (
  commercial_id uuid not null references public.commercials (id) on delete cascade,
  prospect_id uuid not null references public.prospects (id) on delete cascade,
  previous_at timestamptz not null,
  previous_status public.prospect_status not null,
  done_at timestamptz not null default now(),
  primary key (commercial_id, prospect_id)
);
create index commercial_todo_marks_prospect_idx on public.commercial_todo_marks (prospect_id);

alter table public.commercial_tasks enable row level security;
alter table public.commercial_todo_marks enable row level security;
revoke all on public.commercial_tasks, public.commercial_todo_marks from anon, authenticated;
grant select on public.commercial_tasks, public.commercial_todo_marks to authenticated;
create policy "commercial_tasks : lecture par le conseiller"
  on public.commercial_tasks for select to authenticated
  using (commercial_id = (select app.my_commercial_id()));
create policy "commercial_todo_marks : lecture par le conseiller"
  on public.commercial_todo_marks for select to authenticated
  using (commercial_id = (select app.my_commercial_id()));

-- Une ligne par chose à faire, avec sa date (jour de Paris). Ce qui est avant aujourd'hui est en
-- retard ; une fin d'essai n'est jamais en retard, elle devient « aujourd'hui » trois jours avant.
create function app.commercial_todo_rows(p_commercial uuid, p_now timestamptz default now())
returns table (
  subject text,
  kind text,
  due_on date,
  at timestamptz,
  name text,
  contact text,
  phone text,
  title text,
  detail text,
  action text,
  steps text[],
  prospect_id uuid,
  artisan_id uuid,
  source text
)
language sql
stable
security definer
set search_path = ''
as $$
  with s as (
    select coalesce(x.bloque_jours, 3) as bloque, coalesce(x.lien_jours, 2) as lien,
      (p_now at time zone 'Europe/Paris')::date as today
    from (select 1) one left join public.commercial_alert_settings x on true
  )
  select 'tache:' || t.id::text, 'tache', t.due_on, null::timestamptz,
    coalesce(p.enseigne, p.denomination, a.nom_commercial, a.raison_sociale), pr.first_name,
    coalesce(f.phone, pr.phone), t.title, t.detail, t.action, '{}'::text[], t.prospect_id, ca.artisan_id, t.source
  from public.commercial_tasks t
  cross join s
  left join public.prospects p on p.id = t.prospect_id
  left join public.prospect_follows f on f.prospect_id = t.prospect_id and f.commercial_id = t.commercial_id
  left join public.commercial_attributions ca on ca.artisan_id = t.artisan_id and ca.commercial_id = t.commercial_id
  left join public.artisans a on a.id = ca.artisan_id
  left join public.profiles pr on pr.user_id = a.user_id
  where t.commercial_id = p_commercial and t.done_at is null and t.due_on <= s.today + 30
  union all
  -- Relance d'un prospect ; « suite » : un rendez-vous passé dont la suite n'est pas notée.
  select case when f.status = 'rdv_pris' then 'suite:' else 'relance:' end || f.prospect_id::text,
    case when f.status = 'rdv_pris' then 'suite' else 'relance' end,
    (f.next_action_at at time zone 'Europe/Paris')::date, f.next_action_at,
    coalesce(p.enseigne, p.denomination), null, f.phone, null,
    (select r.next_action_label from public.prospect_reports r
     where r.prospect_id = f.prospect_id and r.commercial_id = p_commercial
     order by r.created_at desc limit 1),
    null, '{}'::text[], f.prospect_id, null, null
  from public.prospect_follows f
  join public.prospects p on p.id = f.prospect_id
  cross join s
  where f.commercial_id = p_commercial and f.status <> 'pas_interesse' and f.next_action_at is not null
    and (f.next_action_at at time zone 'Europe/Paris')::date
      <= case when f.status = 'rdv_pris' then s.today - 1 else s.today + 30 end
  union all
  select al.subject, al.kind,
    case al.kind
      when 'fin_essai' then greatest(s.today, ((al.at - interval '3 days') at time zone 'Europe/Paris')::date)
      when 'bloque' then ((al.at + make_interval(days => s.bloque)) at time zone 'Europe/Paris')::date
      else ((al.at + make_interval(days => s.lien)) at time zone 'Europe/Paris')::date
    end,
    al.at, al.entreprise, al.first_name, al.phone, null, null, null, al.steps, null, al.artisan_id, null
  from app.commercial_alerts_for(p_commercial, p_now) al
  cross join s
$$;
revoke execute on function app.commercial_todo_rows(uuid, timestamptz) from public, anon, authenticated;

create function public.commercial_todo()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
begin
  return coalesce((
    select jsonb_agg(to_jsonb(r) order by r.due_on, r.subject) from app.commercial_todo_rows(v_me) r
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.commercial_todo() from public, anon;
grant execute on function public.commercial_todo() to authenticated;

create function public.commercial_add_task(
  p_title text,
  p_due_on date,
  p_action text default null,
  p_detail text default null,
  p_prospect uuid default null,
  p_artisan uuid default null,
  p_source text default 'perso'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
  v_id uuid;
begin
  if p_due_on is null or p_due_on < (now() at time zone 'Europe/Paris')::date or p_due_on > current_date + 365 then
    raise exception 'Date invalide.' using errcode = '22023';
  end if;
  if p_source is null or p_source not in ('perso', 'visite', 'presentation') then
    raise exception 'Tâche invalide.' using errcode = '22023';
  end if;
  if p_prospect is not null then
    perform app.require_my_prospect(p_prospect);
  end if;
  if p_artisan is not null and not exists (
    select 1 from public.commercial_attributions ca where ca.artisan_id = p_artisan and ca.commercial_id = v_me
  ) then
    raise exception 'Cet artisan n''est pas rattaché à vous.' using errcode = '42501';
  end if;
  insert into public.commercial_tasks (commercial_id, title, detail, due_on, action, prospect_id, artisan_id, source)
  values (v_me, btrim(coalesce(p_title, '')), nullif(btrim(coalesce(p_detail, '')), ''), p_due_on, p_action,
    p_prospect, p_artisan, p_source)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.commercial_add_task(text, date, text, text, uuid, uuid, text) from public, anon;
grant execute on function public.commercial_add_task(text, date, text, text, uuid, uuid, text) to authenticated;

-- Cocher, ou décocher (« Annuler »).
create function public.commercial_todo_done(p_subject text, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
  v_kind text := split_part(coalesce(p_subject, ''), ':', 1);
  v_id uuid;
  v_follow public.prospect_follows;
  v_mark public.commercial_todo_marks;
begin
  if p_subject is null or p_subject !~ '^(tache|relance|suite|fin_essai|bloque|lien):[0-9a-f-]{36}$' or p_done is null then
    raise exception 'Tâche inconnue.' using errcode = '22023';
  end if;
  v_id := split_part(p_subject, ':', 2)::uuid;
  if v_kind = 'tache' then
    update public.commercial_tasks t set done_at = case when p_done then now() end
    where t.id = v_id and t.commercial_id = v_me;
    if not found then
      raise exception 'Tâche inconnue.' using errcode = '22023';
    end if;
  elsif v_kind in ('relance', 'suite') then
    select * into v_follow from public.prospect_follows f
    where f.prospect_id = v_id and f.commercial_id = v_me for update;
    if v_follow.prospect_id is null then
      raise exception 'Tâche inconnue.' using errcode = '22023';
    end if;
    if p_done then
      if v_follow.next_action_at is null then
        return;
      end if;
      insert into public.commercial_todo_marks (commercial_id, prospect_id, previous_at, previous_status)
      values (v_me, v_id, v_follow.next_action_at, v_follow.status)
      on conflict (commercial_id, prospect_id) do update set previous_at = excluded.previous_at,
        previous_status = excluded.previous_status, done_at = now();
      update public.prospect_follows f set next_action_at = null,
        status = case when f.status = 'rdv_pris' then 'demo_faite'::public.prospect_status else f.status end
      where f.prospect_id = v_id;
    else
      delete from public.commercial_todo_marks m where m.commercial_id = v_me and m.prospect_id = v_id
      returning * into v_mark;
      if v_mark.prospect_id is not null and v_follow.next_action_at is null then
        update public.prospect_follows f set next_action_at = v_mark.previous_at, status = v_mark.previous_status
        where f.prospect_id = v_id;
      end if;
    end if;
  elsif p_done then
    insert into public.commercial_alert_snoozes (commercial_id, subject, until)
    values (v_me, p_subject, now() + interval '3 days')
    on conflict (commercial_id, subject) do update set until = excluded.until;
  else
    delete from public.commercial_alert_snoozes z where z.commercial_id = v_me and z.subject = p_subject;
  end if;
end;
$$;
revoke execute on function public.commercial_todo_done(text, boolean) from public, anon;
grant execute on function public.commercial_todo_done(text, boolean) to authenticated;

-- Numéros connus : mes prospects d'une page de la liste, et mes artisans.
create function public.commercial_phones(p_prospects uuid[] default '{}')
returns table (id uuid, phone text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_me uuid := app.require_commercial();
begin
  return query
  select f.prospect_id, f.phone from public.prospect_follows f
  where f.commercial_id = v_me and f.phone is not null and f.prospect_id = any (coalesce(p_prospects, '{}'))
  union all
  select ca.artisan_id, pr.phone from public.commercial_attributions ca
  join public.artisans a on a.id = ca.artisan_id
  join public.profiles pr on pr.user_id = a.user_id
  where ca.commercial_id = v_me and pr.phone is not null;
end;
$$;
revoke execute on function public.commercial_phones(uuid[]) from public, anon;
grant execute on function public.commercial_phones(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- La présentation envoyée par lien
-- ---------------------------------------------------------------------------------------------
create table public.commercial_booklets (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default encode(extensions.gen_random_bytes(12), 'hex') check (token ~ '^[a-f0-9]{24}$'),
  commercial_id uuid not null references public.commercials (id) on delete cascade,
  prospect_id uuid references public.prospects (id) on delete cascade,
  artisan_id uuid references public.artisans (id) on delete cascade,
  company text not null check (char_length(company) between 1 and 120),
  contact text check (char_length(contact) between 1 and 60),
  trade text check (trade ~ '^[a-z_-]{2,40}$'),
  channel text not null check (channel in ('sms', 'whatsapp', 'email', 'lien')),
  opens int not null default 0,
  first_opened_at timestamptz,
  last_opened_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '120 days'
);
create index commercial_booklets_commercial_idx on public.commercial_booklets (commercial_id, created_at desc);
create index commercial_booklets_prospect_idx on public.commercial_booklets (prospect_id);
create index commercial_booklets_artisan_idx on public.commercial_booklets (artisan_id);
alter table public.commercial_booklets enable row level security;
revoke all on public.commercial_booklets from anon, authenticated;
grant select on public.commercial_booklets to authenticated;
create policy "commercial_booklets : lecture par le conseiller"
  on public.commercial_booklets for select to authenticated
  using (commercial_id = (select app.my_commercial_id()));

-- Crée le lien et la relance, deux jours plus tard.
create function public.commercial_send_booklet(
  p_company text,
  p_channel text,
  p_contact text default null,
  p_trade text default null,
  p_prospect uuid default null,
  p_artisan uuid default null,
  p_remind_on date default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
  v_token text;
  v_company text := btrim(left(coalesce(p_company, ''), 120));
  v_contact text := nullif(btrim(left(coalesce(p_contact, ''), 60)), '');
begin
  if v_company = '' then
    raise exception 'Nom de l''artisan manquant.' using errcode = '22023';
  end if;
  if (select count(*) from public.commercial_booklets b
      where b.commercial_id = v_me and b.created_at > now() - interval '1 day') >= 100 then
    raise exception 'Trop d''envois aujourd''hui.' using errcode = '22023';
  end if;
  if p_prospect is not null then
    perform public.commercial_follow_prospect(p_prospect);
  end if;
  if p_artisan is not null and not exists (
    select 1 from public.commercial_attributions ca where ca.artisan_id = p_artisan and ca.commercial_id = v_me
  ) then
    raise exception 'Cet artisan n''est pas rattaché à vous.' using errcode = '42501';
  end if;
  insert into public.commercial_booklets (commercial_id, prospect_id, artisan_id, company, contact, trade, channel)
  values (v_me, p_prospect, p_artisan, v_company, v_contact, p_trade, p_channel)
  returning token into v_token;
  -- Une tâche « envoyer la présentation » pour cet artisan est faite.
  update public.commercial_tasks t set done_at = now()
  where t.commercial_id = v_me and t.done_at is null and t.action = 'presentation'
    and (t.prospect_id = p_prospect or t.artisan_id = p_artisan);
  if p_remind_on is not null then
    perform public.commercial_add_task(
      left('Demander à ' || coalesce(v_contact, v_company) || ' un avis sur la présentation', 140), p_remind_on, 'appeler',
      'Présentation envoyée le ' || to_char(now() at time zone 'Europe/Paris', 'DD/MM'), p_prospect, p_artisan, 'presentation');
  end if;
  return v_token;
end;
$$;
revoke execute on function public.commercial_send_booklet(text, text, text, text, uuid, uuid, date) from public, anon;
grant execute on function public.commercial_send_booklet(text, text, text, text, uuid, uuid, date) to authenticated;

-- Page publique : ce que le conseiller a préparé, ses coordonnées professionnelles et son code.
create function public.commercial_booklet(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'company', b.company, 'contact', b.contact, 'trade', b.trade,
    'advisor', c.nom, 'phone', pr.phone, 'code', c.code)
  from public.commercial_booklets b
  join public.commercials c on c.id = b.commercial_id and c.status = 'actif'
  left join public.profiles pr on pr.user_id = c.user_id
  where b.token = p_token and b.expires_at > now()
$$;
revoke execute on function public.commercial_booklet(text) from public;
grant execute on function public.commercial_booklet(text) to anon, authenticated;

-- Appelée par la page une fois affichée : l'aperçu d'une messagerie ne compte pas. Le conseiller qui
-- relit son propre lien non plus.
create function public.commercial_booklet_opened(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.commercial_booklets;
  v_user uuid;
begin
  select b.* into v from public.commercial_booklets b
  where b.token = p_token and b.expires_at > now() for update;
  if v.id is null or v.commercial_id = app.my_commercial_id() or v.opens >= 1000 then
    return;
  end if;
  update public.commercial_booklets b set opens = b.opens + 1,
    first_opened_at = coalesce(b.first_opened_at, now()), last_opened_at = now()
  where b.id = v.id;
  if v.first_opened_at is null then
    select c.user_id into v_user from public.commercials c where c.id = v.commercial_id and c.status = 'actif';
    perform app.notify(v_user, 'conseiller_livret',
      jsonb_build_object('entreprise', v.company, 'prospect_id', v.prospect_id, 'artisan_id', v.artisan_id));
  end if;
end;
$$;
revoke execute on function public.commercial_booklet_opened(text) from public;
grant execute on function public.commercial_booklet_opened(text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Livre d'or
-- ---------------------------------------------------------------------------------------------
create table public.commercial_words (
  id uuid primary key default gen_random_uuid(),
  commercial_id uuid not null references public.commercials (id) on delete cascade,
  kind text not null check (kind in ('mot', 'bravo')),
  artisan_id uuid references public.artisans (id) on delete set null,
  author text not null check (char_length(author) between 1 and 120),
  company text check (char_length(company) between 1 and 120),
  -- Lien envoyé à l'artisan ; rien ne s'affiche avant sa réponse.
  token text unique check (token ~ '^[a-f0-9]{24}$'),
  body text check (char_length(body) between 2 and 400),
  consent_at timestamptz,
  seen_at timestamptz,
  hidden_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind = 'mot' or body is not null),
  check (kind = 'bravo' or (body is null) = (consent_at is null))
);
create index commercial_words_commercial_idx on public.commercial_words (commercial_id, created_at desc);
create index commercial_words_artisan_idx on public.commercial_words (artisan_id);
create index commercial_words_created_by_idx on public.commercial_words (created_by);
alter table public.commercial_words enable row level security;
revoke all on public.commercial_words from anon, authenticated;
grant select on public.commercial_words to authenticated;
create policy "commercial_words : lecture par le conseiller"
  on public.commercial_words for select to authenticated
  using (commercial_id = (select app.my_commercial_id()));

create function public.commercial_ask_word(p_artisan uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
  v_token text;
  v_author text;
  v_company text;
begin
  select coalesce(pr.first_name, a.nom_commercial, a.raison_sociale), coalesce(a.nom_commercial, a.raison_sociale)
  into v_author, v_company
  from public.commercial_attributions ca
  join public.artisans a on a.id = ca.artisan_id
  left join public.profiles pr on pr.user_id = a.user_id
  where ca.artisan_id = p_artisan and ca.commercial_id = v_me;
  if v_author is null then
    raise exception 'Cet artisan n''est pas rattaché à vous.' using errcode = '42501';
  end if;
  -- Même lien tant qu'il n'a pas répondu.
  select w.token into v_token from public.commercial_words w
  where w.commercial_id = v_me and w.artisan_id = p_artisan and w.kind = 'mot' and w.body is null limit 1;
  if v_token is null then
    insert into public.commercial_words (commercial_id, kind, artisan_id, author, company, token, created_by)
    values (v_me, 'mot', p_artisan, left(v_author, 120), left(v_company, 120),
      encode(extensions.gen_random_bytes(12), 'hex'), (select auth.uid()))
    returning token into v_token;
  end if;
  return v_token;
end;
$$;
revoke execute on function public.commercial_ask_word(uuid) from public, anon;
grant execute on function public.commercial_ask_word(uuid) to authenticated;

create function public.commercial_word_request(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('author', w.author, 'company', w.company,
    'advisor', split_part(c.nom, ' ', 1), 'answered', w.body is not null)
  from public.commercial_words w
  join public.commercials c on c.id = w.commercial_id and c.status = 'actif'
  where w.token = p_token and w.kind = 'mot' and w.created_at > now() - interval '60 days'
$$;
revoke execute on function public.commercial_word_request(text) from public;
grant execute on function public.commercial_word_request(text) to anon, authenticated;

create function public.commercial_write_word(p_token text, p_body text, p_consent boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_body text := nullif(btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g')), '');
  v public.commercial_words;
  v_user uuid;
begin
  if p_consent is not true then
    raise exception 'Votre accord est nécessaire.' using errcode = '22023';
  end if;
  if v_body is null or char_length(v_body) not between 2 and 400 then
    raise exception 'Votre mot : de 2 à 400 caractères.' using errcode = '22023';
  end if;
  update public.commercial_words w set body = v_body, consent_at = now()
  where w.token = p_token and w.kind = 'mot' and w.body is null and w.created_at > now() - interval '60 days'
  returning * into v;
  if v.id is null then
    raise exception 'Ce lien n''est plus valable.' using errcode = 'P0002';
  end if;
  select c.user_id into v_user from public.commercials c where c.id = v.commercial_id and c.status = 'actif';
  perform app.notify(v_user, 'conseiller_mot', jsonb_build_object('auteur', v.author, 'entreprise', v.company));
end;
$$;
revoke execute on function public.commercial_write_word(text, text, boolean) from public;
grant execute on function public.commercial_write_word(text, text, boolean) to anon, authenticated;

create function public.commercial_guestbook()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
  v_lead boolean := (select c.responsable from public.commercials c where c.id = v_me);
begin
  return jsonb_build_object(
    'words', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id, 'kind', w.kind, 'body', w.body, 'author', w.author, 'company', w.company,
        'for', case when v_lead then c.nom end, 'new', w.seen_at is null and not v_lead,
        'mine', w.commercial_id = v_me, 'at', coalesce(w.consent_at, w.created_at)
      ) order by coalesce(w.consent_at, w.created_at) desc)
      from public.commercial_words w
      join public.commercials c on c.id = w.commercial_id
      where w.body is not null and w.hidden_at is null
        and (w.commercial_id = v_me or (v_lead and c.status = 'actif' and not c.compte_essai))
    ), '[]'::jsonb),
    'waiting', (select count(*) from public.commercial_words w
      where w.commercial_id = v_me and w.kind = 'mot' and w.body is null and w.created_at > now() - interval '60 days')
  );
end;
$$;
revoke execute on function public.commercial_guestbook() from public, anon;
grant execute on function public.commercial_guestbook() to authenticated;

create function public.commercial_guestbook_seen()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
begin
  update public.commercial_words w set seen_at = now()
  where w.commercial_id = v_me and w.body is not null and w.seen_at is null;
end;
$$;
revoke execute on function public.commercial_guestbook_seen() from public, anon;
grant execute on function public.commercial_guestbook_seen() to authenticated;

create function public.commercial_hide_word(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
begin
  update public.commercial_words w set hidden_at = now() where w.id = p_id and w.commercial_id = v_me;
  if not found then
    raise exception 'Mot introuvable.' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function public.commercial_hide_word(uuid) from public, anon;
grant execute on function public.commercial_hide_word(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Taux de réussite : rencontrés, inscrits, validés, abonnés, à une date donnée
-- ---------------------------------------------------------------------------------------------
create function app.commercial_funnel_at(p_commercial uuid, p_until timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select coalesce(a.siren, a.id::text) as siren, ca.created_at,
      (select min(r.created_at) from public.artisan_reviews r where r.artisan_id = a.id and r.decision = 'valide') as valid_at,
      s.first_paid_at, s.trial_end
    from public.commercial_attributions ca
    join public.artisans a on a.id = ca.artisan_id
    left join lateral (
      select x.first_paid_at, x.trial_end from public.subscriptions x
      where x.artisan_id = a.id order by x.created_at desc limit 1
    ) s on true
    where ca.commercial_id = p_commercial and ca.created_at <= p_until
  ),
  met as (
    select p.siren from public.commercial_tour_stops st
    join public.commercial_tours t on t.id = st.tour_id and t.commercial_id = p_commercial
    join public.prospects p on p.id = st.prospect_id
    where st.visited_at <= p_until and st.outcome::text <> 'absent'
    union
    select p.siren from public.commercial_events e join public.prospects p on p.id = e.prospect_id
    where e.commercial_id = p_commercial and e.kind = 'rdv' and e.outcome_at <= p_until and e.outcome::text <> 'absent'
    union
    select p.siren from public.prospect_reports r join public.prospects p on p.id = r.prospect_id
    where r.commercial_id = p_commercial and r.created_at <= p_until
    union
    select m.siren from mine m
  )
  select jsonb_build_object(
    'met', (select count(*) from met),
    'signups', (select count(*) from mine),
    'validated', (select count(*) from mine m where m.valid_at <= p_until),
    'subscribed', (select count(*) from mine m where m.first_paid_at <= p_until),
    'trials_done', (select count(*) from mine m where m.first_paid_at <= p_until or m.trial_end <= p_until))
$$;
revoke execute on function app.commercial_funnel_at(uuid, timestamptz) from public, anon, authenticated;

create function public.commercial_scorecard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
  v_month timestamptz := date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
begin
  return jsonb_build_object(
    'now', app.commercial_funnel_at(v_me, now()),
    'before', app.commercial_funnel_at(v_me, v_month),
    'since', (select app.commercial_start(c.created_at) from public.commercials c where c.id = v_me)
  );
end;
$$;
revoke execute on function public.commercial_scorecard() from public, anon;
grant execute on function public.commercial_scorecard() to authenticated;

-- Artisans visibles par métier et code postal : des nombres, aucun nom.
create function public.commercial_coverage()
returns table (trade text, postal_code text, artisans int)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform app.require_commercial();
  return query
  select t.trade_code, a.adresse_code_postal, count(*)::int
  from public.artisans a
  join public.artisan_trades t on t.artisan_id = a.id
  where a.status = 'valide' and not a.compte_essai and a.adresse_code_postal is not null
    and app.artisan_is_visible(a.id)
  group by 1, 2;
end;
$$;
revoke execute on function public.commercial_coverage() from public, anon;
grant execute on function public.commercial_coverage() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Vue du responsable
-- ---------------------------------------------------------------------------------------------
create function app.lead_team_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.commercials c
  where c.status = 'actif' and not c.responsable and not c.compte_essai
$$;
revoke execute on function app.lead_team_ids() from public, anon, authenticated;

create function public.lead_team()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_week date := date_trunc('week', v_today)::date;
begin
  perform app.require_lead();
  return jsonb_build_object(
    'today', v_today,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'nom', c.nom, 'emploi', c.emploi, 'zone', to_jsonb(c.zone_codes_postaux), 'phone', pr.phone,
        'weeks', app.pace_weeks(c.id, v_week),
        'funnel', app.commercial_funnel_at(c.id, now()),
        'late', coalesce((
          select jsonb_agg(jsonb_build_object('kind', r.kind, 'name', r.name, 'title', r.title, 'detail', r.detail,
            'due_on', r.due_on) order by r.due_on, r.subject)
          from app.commercial_todo_rows(c.id) r where r.due_on < v_today
        ), '[]'::jsonb),
        'today', coalesce((
          select jsonb_agg(jsonb_build_object('kind', r.kind, 'name', r.name, 'title', r.title, 'detail', r.detail,
            'due_on', r.due_on) order by r.subject)
          from app.commercial_todo_rows(c.id) r where r.due_on = v_today
        ), '[]'::jsonb),
        -- Semaine : pour un salarié seulement, en nombre par jour. Un indépendant organise son
        -- temps : son agenda n'est jamais lu ici.
        'agenda', case when c.emploi = 'salarie' then coalesce((
          select jsonb_agg(jsonb_build_object('day', d.day, 'kind', d.kind, 'count', d.n) order by d.day, d.kind)
          from (
            select (r.starts_at at time zone 'Europe/Paris')::date as day, r.kind, count(*)::int as n
            from app.commercial_agenda_rows(c.id, v_week::timestamp at time zone 'Europe/Paris',
              (v_week + 7)::timestamp at time zone 'Europe/Paris') r
            where r.kind <> 'perso'
            group by 1, 2
          ) d
        ), '[]'::jsonb) end
      ) order by c.nom)
      from public.commercials c
      left join public.profiles pr on pr.user_id = c.user_id
      where c.id in (select app.lead_team_ids())
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.lead_team() from public, anon;
grant execute on function public.lead_team() to authenticated;

-- Une proposition arrive dans « À faire » du conseiller, qui en fait ce qu'il veut.
create function public.lead_propose(p_commercial uuid, p_title text, p_detail text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_lead();
  v_id uuid;
begin
  if p_commercial is null or p_commercial not in (select app.lead_team_ids()) then
    raise exception 'Conseiller introuvable.' using errcode = '22023';
  end if;
  insert into public.commercial_tasks (commercial_id, title, detail, due_on, source)
  values (p_commercial, btrim(coalesce(p_title, '')),
    left('Proposé par ' || split_part((select c.nom from public.commercials c where c.id = v_me), ' ', 1)
      || coalesce('. ' || nullif(btrim(p_detail), ''), ''), 240),
    (now() at time zone 'Europe/Paris')::date + 7, 'responsable')
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.lead_propose(uuid, text, text) from public, anon;
grant execute on function public.lead_propose(uuid, text, text) to authenticated;

create function public.lead_bravo(p_commercial uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_lead();
  v_id uuid;
  v_name text := (select c.nom from public.commercials c where c.id = v_me);
begin
  if p_commercial is null or p_commercial not in (select app.lead_team_ids()) then
    raise exception 'Conseiller introuvable.' using errcode = '22023';
  end if;
  insert into public.commercial_words (commercial_id, kind, author, body, created_by)
  values (p_commercial, 'bravo', v_name, btrim(coalesce(p_body, '')), (select auth.uid()))
  returning id into v_id;
  perform app.notify((select c.user_id from public.commercials c where c.id = p_commercial), 'conseiller_mot',
    jsonb_build_object('auteur', v_name, 'bravo', true));
  return v_id;
end;
$$;
revoke execute on function public.lead_bravo(uuid, text) from public, anon;
grant execute on function public.lead_bravo(uuid, text) to authenticated;

create function public.lead_announce(p_title text, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_lead();
  v_id uuid;
begin
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 120
     or char_length(btrim(coalesce(p_body, ''))) not between 3 and 1500 then
    raise exception 'Titre (3 à 120 caractères) et texte (3 à 1 500) obligatoires.' using errcode = '22023';
  end if;
  insert into public.commercial_announcements (title, body, author_name, created_by)
  values (btrim(p_title), btrim(p_body),
    left(split_part((select c.nom from public.commercials c where c.id = v_me), ' ', 1), 80), (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.lead_announce(text, text) from public, anon;
grant execute on function public.lead_announce(text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Livret ouvert et mot reçu : notifications d'activité, facultatives par e-mail
-- ---------------------------------------------------------------------------------------------
create or replace function app.notification_category(p_type public.notification_type)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_type
    when 'chantier_nouveautes' then 'activite'
    when 'nouveaux_messages' then 'activite'
    when 'recommandation_partenaire' then 'activite'
    when 'avis_reponse' then 'activite'
    when 'filleul_valide' then 'activite'
    when 'synthese_mois' then 'activite'
    when 'conseiller_prime' then 'activite'
    when 'conseiller_contact' then 'activite'
    when 'conseiller_annonce' then 'activite'
    when 'conseiller_livret' then 'activite'
    when 'conseiller_mot' then 'activite'
    when 'rdv_rappel' then 'rappels'
    when 'avis_relance' then 'rappels'
    when 'levee_relance' then 'rappels'
    when 'acompte_relance' then 'rappels'
    when 'planning_relance' then 'rappels'
    when 'inscription_relance' then 'rappels'
    when 'parrainage_suggestion' then 'rappels'
    when 'devis_relance' then 'rappels'
    when 'demarrage_rappel' then 'rappels'
    when 'activation_relance' then 'rappels'
    when 'finalisation_relance' then 'rappels'
    when 'conseiller_semaine' then 'rappels'
    when 'conseiller_relance' then 'rappels'
    when 'conseiller_fin_essai' then 'rappels'
    when 'conseiller_lien' then 'rappels'
    when 'recap_demain' then 'rappels'
    when 'assistante_message' then 'rappels'
    when 'recap_semaine' then 'rappels'
    else 'transactionnel'
  end
$$;
