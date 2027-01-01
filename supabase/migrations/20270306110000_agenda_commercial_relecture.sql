-- Espace des conseillers V3 (F-514, ADR 0673), après relecture : un rendez-vous à venir ne se perd
-- plus, « Annuler » rend l'état d'avant, le responsable ne lit ni tâche personnelle ni rendez-vous
-- d'un indépendant.

-- Ce que le rendez-vous a remplacé, pour « Annuler ».
alter table public.commercial_events
  add column replaced_id uuid references public.commercial_events (id) on delete set null,
  add column previous_status public.prospect_status,
  add column previous_at timestamptz;
create index commercial_events_replaced_idx on public.commercial_events (replaced_id) where replaced_id is not null;

-- Un prospect suivi par un compte d'essai reste libre pour un vrai conseiller (20270201140000).
create or replace function app.make_commercial_tour(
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
    perform app.release_trial_follow(v_pid, p_commercial);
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

create or replace function app.apply_visit_outcome(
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
declare
  v_meeting timestamptz;
begin
  perform app.release_trial_follow(p_prospect, p_commercial);
  insert into public.prospect_follows (prospect_id, commercial_id) values (p_prospect, p_commercial)
  on conflict (prospect_id) do nothing;
  -- Un rendez-vous à venir reste : « pas de réponse » en appelant pour le confirmer ne l'annule pas.
  if p_outcome::text not in ('pas_interesse', 'inscrit') then
    select e.starts_at into v_meeting from public.commercial_events e
    where e.prospect_id = p_prospect and e.commercial_id = p_commercial
      and e.kind = 'rdv' and e.status = 'prevu' and e.starts_at > now()
    order by e.starts_at limit 1;
    if v_meeting is not null then
      -- Le rappel prévu avant ce rendez-vous devient une tâche.
      if p_outcome::text in ('a_rappeler', 'absent') and p_next_action_at < v_meeting then
        insert into public.commercial_tasks (commercial_id, title, due_on, action, prospect_id, source)
        select p_commercial, left('Rappeler ' || coalesce(p.enseigne, p.denomination), 140),
          (p_next_action_at at time zone 'Europe/Paris')::date, 'appeler', p.id, 'visite'
        from public.prospects p where p.id = p_prospect;
      end if;
      return;
    end if;
  end if;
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

create or replace function public.commercial_launch_tour(p_tour uuid)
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
  -- Le bilan compte les inscriptions depuis le départ, pas depuis la préparation.
  update public.commercial_tours set status = 'en_cours', created_at = now() where id = p_tour;
end;
$$;

create or replace function app.sync_prospect_event()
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
  if tg_op = 'UPDATE' and new.commercial_id <> old.commercial_id then
    -- Prospects transférés : les rendez-vous à venir suivent.
    update public.commercial_events e set commercial_id = new.commercial_id
    where e.prospect_id = new.prospect_id and e.commercial_id = old.commercial_id
      and e.status = 'prevu' and e.starts_at > now();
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
    where e.prospect_id = new.prospect_id and e.commercial_id = new.commercial_id
      and e.kind = 'rdv' and e.status = 'prevu' and e.starts_at > now();
  end if;
  return null;
end;
$$;

drop trigger prospect_follows_agenda on public.prospect_follows;
create trigger prospect_follows_agenda
  after insert or update of status, next_action_at, commercial_id or delete on public.prospect_follows
  for each row execute function app.sync_prospect_event();

create or replace function public.commercial_save_event(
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
  v_before public.prospect_follows;
  v_replaced uuid;
begin
  perform app.check_event_time(p_starts_at);
  if p_artisan is not null and not exists (
    select 1 from public.commercial_attributions ca where ca.artisan_id = p_artisan and ca.commercial_id = v_me
  ) then
    raise exception 'Cet artisan n''est pas rattaché à vous.' using errcode = '42501';
  end if;
  if p_prospect is not null then
    select * into v_before from public.prospect_follows f
    where f.prospect_id = p_prospect and f.commercial_id = v_me;
    perform public.commercial_follow_prospect(p_prospect);
    -- Un seul rendez-vous à venir par prospect : le nouveau remplace l'ancien.
    if p_kind = 'rdv' then
      select e.id into v_replaced from public.commercial_events e
      where e.prospect_id = p_prospect and e.commercial_id = v_me and e.kind = 'rdv' and e.status = 'prevu'
      order by e.starts_at desc limit 1;
      update public.commercial_events e set status = 'annule'
      where e.prospect_id = p_prospect and e.commercial_id = v_me and e.kind = 'rdv' and e.status = 'prevu';
    end if;
  end if;
  insert into public.commercial_events (commercial_id, kind, starts_at, minutes, prospect_id, artisan_id, title, place, note,
    replaced_id, previous_status, previous_at)
  values (v_me, p_kind, p_starts_at, p_minutes, p_prospect, p_artisan,
    nullif(btrim(left(coalesce(p_title, ''), 120)), ''), nullif(btrim(left(coalesce(p_place, ''), 200)), ''),
    nullif(btrim(left(coalesce(p_note, ''), 1000)), ''),
    v_replaced, v_before.status, v_before.next_action_at)
  returning id into v_id;
  if p_prospect is not null and p_kind = 'rdv' then
    update public.prospect_follows f set status = 'rdv_pris', next_action_at = p_starts_at
    where f.prospect_id = p_prospect and f.commercial_id = v_me;
  end if;
  return v_id;
end;
$$;

create or replace function public.commercial_cancel_entry(p_source text, p_id uuid, p_cancel boolean default true)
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
    if p_cancel and v_event.previous_status is not null and v_event.created_at > now() - interval '10 minutes' then
      -- « Annuler » juste après l'avoir posé : tout redevient comme avant.
      update public.commercial_events e set status = 'prevu'
      where e.id = v_event.replaced_id and e.commercial_id = v_me and e.status = 'annule';
      update public.prospect_follows f set
        status = v_event.previous_status, next_action_at = v_event.previous_at
      where f.prospect_id = v_event.prospect_id and f.commercial_id = v_me;
    else
      if not p_cancel then
        update public.commercial_events e set status = 'annule'
        where e.prospect_id = v_event.prospect_id and e.commercial_id = v_me and e.kind = 'rdv'
          and e.status = 'prevu' and e.id <> v_event.id;
      end if;
      update public.prospect_follows f set
        status = case when p_cancel then 'a_contacter'::public.prospect_status else 'rdv_pris'::public.prospect_status end,
        next_action_at = case when p_cancel then null else v_event.starts_at end
      where f.prospect_id = v_event.prospect_id and f.commercial_id = v_me;
    end if;
  end if;
end;
$$;

-- Ce que le responsable voit d'« À faire » : jamais une tâche que la personne a écrite pour elle ;
-- pour un indépendant, jamais un rendez-vous passé ni une tâche, seulement les artisans à suivre.
create function app.lead_reads_todo(p_emploi text, p_kind text, p_source text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_emploi = 'salarie' then p_kind <> 'tache' or p_source is distinct from 'perso'
    else p_kind in ('relance', 'fin_essai', 'bloque', 'lien')
  end
$$;
revoke execute on function app.lead_reads_todo(text, text, text) from public, anon, authenticated;

create or replace function public.lead_team()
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
            and app.lead_reads_todo(c.emploi, r.kind, r.source)
        ), '[]'::jsonb),
        'today', coalesce((
          select jsonb_agg(jsonb_build_object('kind', r.kind, 'name', r.name, 'title', r.title, 'detail', r.detail,
            'due_on', r.due_on) order by r.subject)
          from app.commercial_todo_rows(c.id) r where r.due_on = v_today
            and app.lead_reads_todo(c.emploi, r.kind, r.source)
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
