-- Récapitulatifs de l'artisan (F-234, ADR 0432), décision de l'utilisateur du 04/12/2026 :
-- - chaque soir, le lendemain : rendez-vous, travaux, démarrages (rien si la journée est vide) ;
-- - le dimanche, la semaine qui arrive, jour par jour, avec ce qui attend (demandes, devis,
--   paiements) ; il remplace le récapitulatif du soir ce jour-là ;
-- - pour le patron et les chefs d'équipe, chacun avec ses réglages (activé par défaut, heure
--   d'envoi de 17 h à 21 h, 18 h par défaut) ; toutes les formules ; avec Manon (Premium,
--   Ultimate), le nombre d'appels qu'elle a pris ;
-- - contenu calculé en base, sans IA ; notification dans l'application et e-mail, jamais de SMS.
-- Données transmises : titre du chantier, ville, prénom du client. Ni adresse, ni téléphone.

-- ---------------------------------------------------------------------------
-- 1. Catégorie : des rappels (e-mail désactivable, la notification reste dans l'espace)
-- ---------------------------------------------------------------------------
do $do$
declare
  v_def text;
  v_line text := 'when ''conseiller_lien'' then ''rappels''';
begin
  v_def := pg_catalog.pg_get_functiondef('app.notification_category(public.notification_type)'::regprocedure);
  if pg_catalog.strpos(v_def, v_line) = 0 then
    raise exception 'notification_category : ligne de repère introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_line, v_line || '
    when ''recap_demain'' then ''rappels''
    when ''recap_semaine'' then ''rappels''');
end;
$do$;

-- ---------------------------------------------------------------------------
-- 2. Réglages par personne : profiles.notification_preferences.recap
-- ---------------------------------------------------------------------------
create function app.recap_preferences(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'soir', case when jsonb_typeof(x.recap -> 'soir') = 'boolean' then (x.recap ->> 'soir')::boolean else true end,
    'semaine', case when jsonb_typeof(x.recap -> 'semaine') = 'boolean' then (x.recap ->> 'semaine')::boolean else true end,
    'heure', case when jsonb_typeof(x.recap -> 'heure') = 'number' and (x.recap ->> 'heure') ~ '^(17|18|19|20|21)$'
      then (x.recap ->> 'heure')::int else 18 end
  )
  from (
    select (select p.notification_preferences -> 'recap' from public.profiles p where p.user_id = p_user_id) as recap
  ) x
$$;
revoke execute on function app.recap_preferences(uuid) from public, anon, authenticated;

-- Réglages du patron ou du chef d'équipe connecté ; vide pour les autres comptes.
create function public.my_recap_preferences()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when app.my_team_role() in ('patron', 'chef')
    then app.recap_preferences((select auth.uid())) end
$$;
revoke execute on function public.my_recap_preferences() from public, anon;
grant execute on function public.my_recap_preferences() to authenticated;

create function public.set_recap_preferences(p_soir boolean, p_semaine boolean, p_heure integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if app.my_team_role() is null or app.my_team_role() not in ('patron', 'chef') then
    raise exception 'Réservé au patron et aux chefs d''équipe' using errcode = '42501';
  end if;
  if p_soir is null or p_semaine is null or p_heure is null or p_heure not between 17 and 21 then
    raise exception 'Réglages incomplets' using errcode = '22023';
  end if;
  update public.profiles
  set notification_preferences = coalesce(notification_preferences, '{}'::jsonb)
    || jsonb_build_object('recap', jsonb_build_object('soir', p_soir, 'semaine', p_semaine, 'heure', p_heure))
  where user_id = auth.uid();
  if not found then
    raise exception 'Profil introuvable' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.set_recap_preferences(boolean, boolean, integer) from public, anon;
grant execute on function public.set_recap_preferences(boolean, boolean, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Contenu : ce qui est prévu, ce qui attend
-- ---------------------------------------------------------------------------
-- Rendez-vous, jours de travaux et démarrages de l'entreprise entre deux jours (heure de Paris),
-- dans l'ordre. Un démarrage déjà couvert par un jour de travaux n'est pas répété.
create function app.recap_events(p_artisan_id uuid, p_from date, p_to date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with bornes as (
    select (p_from::timestamp at time zone 'Europe/Paris') as debut,
           ((p_to + 1)::timestamp at time zone 'Europe/Paris') as fin
  ), ev as (
    select ap.starts_at as debut, 'rdv'::text as genre, c.title, c.ville_nom, c.particulier_id
    from public.appointments ap
    join public.chantiers c on c.id = ap.chantier_id
    cross join bornes b
    where c.artisan_id = p_artisan_id and c.status <> 'annule' and ap.status = 'planifie'
      and ap.starts_at >= b.debut and ap.starts_at < b.fin
    union all
    select ws.starts_at, 'travaux', c.title, c.ville_nom, c.particulier_id
    from public.chantier_work_slots ws
    join public.chantiers c on c.id = ws.chantier_id
    cross join bornes b
    where ws.artisan_id = p_artisan_id and c.status <> 'annule'
      and ws.starts_at >= b.debut and ws.starts_at < b.fin
    union all
    select c.start_at, 'demarrage', c.title, c.ville_nom, c.particulier_id
    from public.chantiers c
    cross join bornes b
    where c.artisan_id = p_artisan_id and c.status = 'planifie'
      and c.start_at >= b.debut and c.start_at < b.fin
      and not exists (
        select 1 from public.chantier_work_slots ws
        where ws.chantier_id = c.id
          and (ws.starts_at at time zone 'Europe/Paris')::date = (c.start_at at time zone 'Europe/Paris')::date
      )
  ), tri as (
    select ev.* from ev order by ev.debut limit 60
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'jour', to_char(t.debut at time zone 'Europe/Paris', 'YYYY-MM-DD'),
    'debut', t.debut,
    'genre', t.genre,
    'titre', t.title,
    'ville', t.ville_nom,
    'client', p.first_name
  )) order by t.debut), '[]'::jsonb)
  from tri t
  left join public.profiles p on p.user_id = t.particulier_id
$$;
revoke execute on function app.recap_events(uuid, date, date) from public, anon, authenticated;

-- Ce qui attend l'entreprise : demandes sans réponse, devis envoyés sans réponse, paiements dus.
create function app.recap_pending(p_artisan_id uuid, p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'demandes', (
      select count(*)::int from public.requests r
      where r.artisan_id = p_artisan_id and r.status = 'envoyee' and r.expires_at > p_now
    ),
    'devis', (
      select count(*)::int from public.quotes q
      join public.chantiers c on c.id = q.chantier_id
      where c.artisan_id = p_artisan_id and c.status <> 'annule' and q.status = 'envoye'
    ),
    'a_encaisser', jsonb_array_length(o.items),
    'a_encaisser_cents', (
      select coalesce(sum((x ->> 'montant_cents')::bigint), 0) from jsonb_array_elements(o.items) x
    )
  )
  from (select app.money_open_items(p_artisan_id) as items) o
$$;
revoke execute on function app.recap_pending(uuid, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Envoi : chaque heure, pour ceux dont c'est l'heure (heure de Paris)
-- ---------------------------------------------------------------------------
create function app.enqueue_recaps(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_local timestamp := p_now at time zone 'Europe/Paris';
  v_hour integer := extract(hour from v_local)::int;
  v_today date := v_local::date;
  v_sunday boolean := extract(isodow from v_local) = 7;
  r record;
  v_prefs jsonb;
  v_type public.notification_type;
  v_to date;
  v_since date;
  v_key text := to_char(v_today + 1, 'YYYY-MM-DD');
  v_events jsonb;
  v_pending jsonb;
  v_calls integer;
  v_count integer := 0;
begin
  if v_hour not between 17 and 21 then
    return 0;
  end if;
  for r in
    select a.id as artisan_id, u.user_id
    from public.artisans a
    cross join lateral (
      select a.user_id
      union
      select m.user_id from public.artisan_members m
      where m.artisan_id = a.id and m.role = 'chef' and m.suspended_at is null
    ) u
    where a.status = 'valide'
  loop
    v_prefs := app.recap_preferences(r.user_id);
    if (v_prefs ->> 'heure')::int <> v_hour then
      continue;
    end if;
    if v_sunday and (v_prefs ->> 'semaine')::boolean then
      v_type := 'recap_semaine';
      v_to := v_today + 7;
      v_since := v_today - 6;
    elsif (v_prefs ->> 'soir')::boolean then
      v_type := 'recap_demain';
      v_to := v_today + 1;
      v_since := v_today;
    else
      continue;
    end if;
    if exists (
      select 1 from public.notifications n
      where n.user_id = r.user_id and n.type = v_type and n.data ->> 'jour' = v_key
    ) then
      continue;
    end if;
    v_events := app.recap_events(r.artisan_id, v_today + 1, v_to);
    v_pending := app.recap_pending(r.artisan_id, p_now);
    -- Le soir : rien si le lendemain est vide. Le dimanche : rien si rien n'est prévu ni n'attend.
    if jsonb_array_length(v_events) = 0 and (
      v_type = 'recap_demain'
      or ((v_pending ->> 'demandes')::int = 0 and (v_pending ->> 'devis')::int = 0
          and (v_pending ->> 'a_encaisser')::int = 0)
    ) then
      continue;
    end if;
    v_calls := null;
    if coalesce((app.artisan_agents(r.artisan_id, p_now) -> 'agents' ->> 'secretaire')::boolean, false) then
      select count(*)::int into v_calls from public.voice_usage u
      where u.artisan_id = r.artisan_id and u.agent = 'secretaire'
        and u.created_at >= (v_since::timestamp at time zone 'Europe/Paris') and u.created_at <= p_now;
    end if;
    perform app.notify(r.user_id, v_type, v_pending || jsonb_build_object(
      'jour', v_key,
      'evenements', v_events,
      'appels', nullif(v_calls, 0)
    ));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke execute on function app.enqueue_recaps(timestamptz) from public, anon, authenticated;

select cron.schedule('menao-recapitulatifs', '0 * * * *', 'select app.enqueue_recaps()');

-- ---------------------------------------------------------------------------
-- 5. Comparatif des formules : compris partout
-- ---------------------------------------------------------------------------
insert into public.plan_features (categorie, libelle, detail, valeurs, ordre) values
  ('Chantiers, équipe et visibilité', 'Récapitulatif du soir et de la semaine',
   'Votre lendemain chaque soir, votre semaine le dimanche.',
   '{"base": true, "premium": true, "entreprise": true}', 335)
on conflict (categorie, libelle) do nothing;
