-- Lot 126, « Besoin d'aide ? » (F-338, ADR 0521). L'artisan s'inscrit seul ; s'il bloque, il demande
-- un appel ou une visio depuis n'importe quelle étape, et une personne de l'équipe fait l'étape avec
-- lui. La page « À appeler » du back-office réunit ces demandes, celles des pages Pro (tickets
-- « rappel_pro ») et les inscriptions bloquées sans demande.
--
-- Les horaires sont ceux de l'accueil (reception_settings, ADR 0230) : on n'annonce jamais un délai
-- hors des heures d'ouverture. Une demande est faite « dès que possible » (wished_at null) ou pour
-- une heure précise.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.help_requests (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  -- « artisan » : demandée avec le bouton ; « equipe » : prise dans les inscriptions bloquées.
  origin text not null default 'artisan' check (origin in ('artisan', 'equipe')),
  channel text not null check (channel in ('telephone', 'visio')),
  -- Étape du parcours guidé où il en est (GUIDE_ORDER, @menao/core) ; null : « Mon inscription ».
  step text check (step in ('entreprise', 'metiers', 'zone', 'charte', 'kbis', 'identite', 'profil',
    'formule', 'attestations', 'paiements')),
  phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  -- Heure convenue ; null : dès que possible.
  wished_at timestamptz,
  -- Quand la ligne doit être traitée (ordre de la liste).
  due_at timestamptz not null default now(),
  -- Pas de réponse : la ligne revient à l'ouverture suivante.
  hidden_until timestamptz,
  -- La ligne s'efface toute seule quand l'étape est passée (sauf une étape déjà faite à la demande).
  auto_close boolean not null default true,
  status text not null default 'ouverte' check (status in ('ouverte', 'reglee', 'annulee')),
  closed_reason text check (closed_reason in ('regle', 'etape_passee', 'annulee')),
  closed_at timestamptz,
  handled_by uuid references auth.users (id) on delete set null,
  attempts integer not null default 0 check (attempts >= 0),
  last_attempt_at timestamptz,
  created_at timestamptz not null default now(),
  constraint help_requests_visio_heure check (channel <> 'visio' or wished_at is not null),
  constraint help_requests_fermeture
    check ((status = 'ouverte') = (closed_at is null) and (closed_at is null) = (closed_reason is null))
);
-- Une seule demande ouverte par artisan : personne n'appelle deux fois.
create unique index help_requests_ouverte_idx
  on public.help_requests (artisan_id) where status = 'ouverte';
create index help_requests_heure_idx
  on public.help_requests (wished_at) where status = 'ouverte' and wished_at is not null;
create index help_requests_fermee_idx on public.help_requests (closed_at desc) where status <> 'ouverte';

alter table public.help_requests enable row level security;
revoke all on public.help_requests from anon, authenticated;
grant select on public.help_requests to authenticated;
create policy "help_requests : lecture par l'équipe" on public.help_requests
  for select to authenticated using ((select app.is_staff()));

-- Notes de l'équipe après un appel : ni modifiées ni supprimées, invisibles de l'artisan.
create table public.help_notes (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  author_id uuid default auth.uid() references auth.users (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index help_notes_artisan_idx on public.help_notes (artisan_id, created_at desc);
alter table public.help_notes enable row level security;
revoke all on public.help_notes from anon, authenticated;
grant select, insert on public.help_notes to authenticated;
create policy "help_notes : lecture par l'équipe" on public.help_notes
  for select to authenticated using ((select app.is_staff()));
create policy "help_notes : ajout par l'équipe, en son nom" on public.help_notes
  for insert to authenticated
  with check ((select app.is_staff()) and author_id = (select auth.uid()));

-- Réglage unique : salle de visio de l'équipe (Google Meet) et délai avant « bloqué ». Sans lien,
-- la visio n'est pas proposée.
create table public.help_settings (
  id boolean primary key default true check (id),
  meet_url text check (meet_url ~ '^https://meet\.google\.com/[a-z0-9-]{3,40}$'),
  stalled_days integer not null default 2 check (stalled_days between 1 and 30),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
insert into public.help_settings (id) values (true);
alter table public.help_settings enable row level security;
revoke all on public.help_settings from anon, authenticated;
grant select on public.help_settings to authenticated;
create policy "help_settings : lecture par l'équipe" on public.help_settings
  for select to authenticated using ((select app.is_staff()));

create function public.admin_save_help_settings(p_meet_url text, p_stalled_days integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(btrim(coalesce(p_meet_url, '')), '');
begin
  perform app.require_admin();
  if v_url is not null and v_url !~ '^https://meet\.google\.com/[a-z0-9-]{3,40}$' then
    raise exception 'Collez un lien Google Meet, par exemple https://meet.google.com/abc-defg-hij'
      using errcode = '22023';
  end if;
  if p_stalled_days is null or p_stalled_days not between 1 and 30 then
    raise exception 'Choisissez entre 1 et 30 jours.' using errcode = '22023';
  end if;
  update public.help_settings
  set meet_url = v_url, stalled_days = p_stalled_days, updated_at = now(),
    updated_by = (select auth.uid())
  where id;
end;
$$;
revoke execute on function public.admin_save_help_settings(text, integer) from public, anon;
grant execute on function public.admin_save_help_settings(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Quand l'équipe peut appeler
-- ---------------------------------------------------------------------------
/**
 * D'après les horaires d'accueil (heure de Paris) :
 * - aujourdhui_jusqua : fermeture du jour, si l'on peut encore appeler aujourd'hui (30 minutes au
 *   moins avant la fermeture) ; sinon null ;
 * - prochaine_ouverture : ouverture du prochain jour d'accueil ;
 * - creneaux et creneaux_visio : une heure sur l'autre depuis chaque ouverture, dans les trois
 *   prochains jours d'accueil, 30 minutes d'avance au moins. Une seule visio à la fois (une salle),
 *   trois appels au plus à la même heure.
 * p_skip : demande de l'artisan lui-même, qui ne bloque pas son propre créneau.
 */
create function app.help_calendar(p_now timestamptz, p_skip uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.reception_settings;
  v_local timestamp := p_now at time zone 'Europe/Paris';
  v_day date;
  v_last time;
  v_until timestamptz;
  v_next timestamptz;
  v_calls timestamptz[] := '{}';
  v_visios timestamptz[] := '{}';
  v_days int := 0;
  v_found boolean;
  v_at timestamptz;
  r record;
begin
  select * into s from public.reception_settings where id;
  if found then
    for i in 0..21 loop
      v_day := v_local::date + i;
      continue when v_day = any (s.closed_dates)
        or (s.holidays_closed and app.is_french_public_holiday(v_day));
      v_last := null;
      v_found := false;
      for r in
        select (h ->> 'debut')::time as debut, (h ->> 'fin')::time as fin
        from jsonb_array_elements(s.hours) h
        where (h ->> 'jour')::int = extract(isodow from v_day)::int
        order by 1
      loop
        v_last := greatest(v_last, r.fin);
        if i > 0 and v_next is null then
          v_next := (v_day + r.debut) at time zone 'Europe/Paris';
        end if;
        for v_at in
          select g at time zone 'Europe/Paris'
          from generate_series(v_day + r.debut, v_day + r.fin - interval '30 minutes', interval '1 hour') g
        loop
          continue when v_at < p_now + interval '30 minutes';
          if (select count(*) from public.help_requests q
              where q.status = 'ouverte' and q.channel = 'telephone' and q.wished_at = v_at
                and q.id is distinct from p_skip) < 3 then
            v_calls := v_calls || v_at;
            v_found := true;
          end if;
          if not exists (select 1 from public.help_requests q
              where q.status = 'ouverte' and q.channel = 'visio' and q.wished_at = v_at
                and q.id is distinct from p_skip) then
            v_visios := v_visios || v_at;
            v_found := true;
          end if;
        end loop;
      end loop;
      if i = 0 and v_last is not null and v_local::time < v_last - interval '30 minutes' then
        v_until := (v_day + v_last) at time zone 'Europe/Paris';
      end if;
      if v_found then
        v_days := v_days + 1;
      end if;
      exit when v_days >= 3 and v_next is not null;
    end loop;
  end if;
  return jsonb_build_object(
    'aujourdhui_jusqua', v_until,
    'prochaine_ouverture', v_next,
    'creneaux', to_jsonb(v_calls),
    'creneaux_visio', to_jsonb(v_visios)
  );
end;
$$;
revoke execute on function app.help_calendar(timestamptz, uuid) from public, anon, authenticated;

-- Quand traiter une demande « dès que possible » : maintenant, ou à la prochaine ouverture.
create function app.help_due_at(p_now timestamptz)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case when c ->> 'aujourdhui_jusqua' is not null then p_now
    else coalesce((c ->> 'prochaine_ouverture')::timestamptz, p_now) end
  from app.help_calendar(p_now) c
$$;
revoke execute on function app.help_due_at(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Où en est l'artisan
-- ---------------------------------------------------------------------------
/** Étapes de son parcours guidé, faites ou non : miroir de guideSteps (@menao/core). */
create function app.signup_guide(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with a as (
    select x.id, x.connect_charges_enabled, x.stripe_account_id, x.connect_details_submitted,
      x.connect_requirements_due, x.connect_requirements_pending, x.connect_disabled_reason,
      coalesce(app.onboarding_missing_steps(x.id), '{}') as missing
    from public.artisans x where x.id = p_artisan_id
  ),
  steps (key, rang, shown, done) as (
    select k.key, k.rang, k.key = any (a.missing), false
    from a cross join (values ('entreprise', 1), ('metiers', 2), ('zone', 3)) as k (key, rang)
    union all
    select 'charte', 4, true, not ('charte' = any (a.missing)) from a
    union all
    select 'kbis', 5,
      not exists (select 1 from public.artisan_documents d
        where d.artisan_id = a.id and d.type = 'kbis' and d.source = 'registre' and d.status = 'valide'),
      exists (select 1 from public.artisan_documents d
        where d.artisan_id = a.id and d.type = 'kbis' and d.status in ('en_attente', 'valide')
          and d.date_emission >= (current_date - interval '3 months')::date)
    from a
    union all
    select 'identite', 6, true,
      exists (select 1 from public.artisan_documents d
        where d.artisan_id = a.id and d.type = 'identite' and d.status in ('en_attente', 'valide')
          and (d.date_fin is null or d.date_fin >= current_date))
    from a
    union all
    select 'profil', 7, true, not ('profil' = any (a.missing)) from a
    union all
    select 'formule', 8, true, app.artisan_subscription_active(a.id) from a
    union all
    select 'attestations', 9, true, cardinality(app.attestations_missing(a.id)) = 0 from a
    union all
    -- Compte transmis à Stripe, qui le vérifie : l'étape est faite côté artisan.
    select 'paiements', 10, true,
      a.connect_charges_enabled
      or (a.stripe_account_id is not null
        and coalesce(a.connect_disabled_reason, '') not like 'rejected%'
        and cardinality(a.connect_requirements_due) = 0
        and (cardinality(a.connect_requirements_pending) > 0 or a.connect_details_submitted
          or a.connect_disabled_reason = 'under_review'))
    from a
  )
  select coalesce(jsonb_agg(jsonb_build_object('key', key, 'done', coalesce(done, false)) order by rang), '[]'::jsonb)
  from steps where shown
$$;
revoke execute on function app.signup_guide(uuid) from public, anon, authenticated;

/** L'étape est passée (ou, sans étape, tout le parcours est fait). */
create function app.signup_step_passed(p_artisan_id uuid, p_step text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from jsonb_array_elements(app.signup_guide(p_artisan_id)) s
    where not (s ->> 'done')::boolean and (p_step is null or s ->> 'key' = p_step)
  )
$$;
revoke execute on function app.signup_step_passed(uuid, text) from public, anon, authenticated;

/** Dernier mouvement de son inscription : dépôt, signature, contrat, ou dernier appel de l'équipe. */
create function app.signup_last_move(p_artisan_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    a.created_at, a.updated_at, a.submitted_at,
    (select max(d.created_at) from public.artisan_documents d where d.artisan_id = a.id),
    (select max(c.accepted_at) from public.artisan_charter_acceptances c where c.artisan_id = a.id),
    (select max(c.updated_at) from public.subscription_contracts c where c.artisan_id = a.id),
    (select max(s.created_at) from public.subscriptions s where s.artisan_id = a.id),
    (select max(r.created_at) from public.artisan_reviews r where r.artisan_id = a.id),
    (select max(q.closed_at) from public.help_requests q where q.artisan_id = a.id)
  )
  from public.artisans a where a.id = p_artisan_id
$$;
revoke execute on function app.signup_last_move(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Côté artisan
-- ---------------------------------------------------------------------------
create function app.help_state(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select app.help_calendar(now(), q.id) || jsonb_build_object(
    'visio', s.meet_url is not null,
    'telephone', pr.phone,
    'demande', case when q.id is null then null else jsonb_build_object(
      'moyen', q.channel,
      'etape', q.step,
      'telephone', q.phone,
      'heure', q.wished_at,
      'attendue', q.due_at,
      'sans_reponse', q.hidden_until is not null,
      'lien', case when q.channel = 'visio' then s.meet_url end
    ) end
  )
  from public.artisans a
  cross join public.help_settings s
  left join public.profiles pr on pr.user_id = a.user_id
  -- Prise par l'équipe dans les inscriptions bloquées : l'artisan n'a rien demandé, il ne la voit
  -- que si une heure a été convenue avec lui.
  left join public.help_requests q on q.artisan_id = a.id and q.status = 'ouverte'
    and (q.origin = 'artisan' or q.wished_at is not null)
  where a.id = p_artisan_id
$$;
revoke execute on function app.help_state(uuid) from public, anon, authenticated;

/** Ce que montre la fenêtre « Besoin d'aide ? » : créneaux, visio proposée, demande en cours. */
create function public.my_help()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select app.help_state(app.my_owned_artisan_id())
$$;
revoke execute on function public.my_help() from public, anon;
grant execute on function public.my_help() to authenticated;

/** Demander de l'aide, ou changer sa demande en cours. */
create function public.request_help(
  p_channel text,
  p_step text default null,
  p_phone text default null,
  p_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_name text;
  v_user uuid;
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_open public.help_requests;
  v_calendar jsonb;
  v_meet text;
  v_auto boolean;
  v_alert boolean;
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select coalesce(a.nom_commercial, a.raison_sociale), a.user_id into v_name, v_user
  from public.artisans a
  where a.id = v_artisan and a.status in ('brouillon', 'refuse', 'en_verification', 'valide');
  if not found then
    raise exception 'Écrivez-nous depuis la page Contact.' using errcode = '22023';
  end if;
  if p_channel is null or p_channel not in ('telephone', 'visio') then
    raise exception 'Choisissez le téléphone ou la visio.' using errcode = '22023';
  end if;
  if p_step is not null and p_step not in ('entreprise', 'metiers', 'zone', 'charte', 'kbis',
    'identite', 'profil', 'formule', 'attestations', 'paiements') then
    raise exception 'Étape inconnue.' using errcode = '22023';
  end if;
  if (v_phone is null and p_channel = 'telephone')
    or (v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$') then
    raise exception 'Numéro de téléphone invalide' using errcode = '22023';
  end if;
  -- Deux artisans ne prennent pas la même visio au même instant.
  perform pg_advisory_xact_lock(hashtext('help_calendar'));
  select * into v_open from public.help_requests
  where artisan_id = v_artisan and status = 'ouverte' for update;
  if p_channel = 'visio' then
    select meet_url into v_meet from public.help_settings where id;
    if v_meet is null then
      raise exception 'La visio n''est pas disponible pour le moment. Choisissez le téléphone.'
        using errcode = '22023';
    end if;
    if p_at is null then
      raise exception 'Choisissez une heure.' using errcode = '22023';
    end if;
  end if;
  if p_at is not null then
    v_calendar := app.help_calendar(now(), v_open.id);
    if not exists (
      select 1 from jsonb_array_elements_text(
        v_calendar -> case when p_channel = 'visio' then 'creneaux_visio' else 'creneaux' end) c
      where c::timestamptz = p_at
    ) then
      raise exception 'Cette heure vient d''être prise. Choisissez-en une autre.' using errcode = '22023';
    end if;
  end if;
  v_auto := not app.signup_step_passed(v_artisan, p_step);

  if v_open.id is null then
    if (select count(*) from public.help_requests
        where artisan_id = v_artisan and origin = 'artisan'
          and created_at > now() - interval '24 hours') >= 5 then
      raise exception 'Vous avez déjà fait plusieurs demandes aujourd''hui. Écrivez-nous depuis la page Contact.'
        using errcode = '22023';
    end if;
    insert into public.help_requests (artisan_id, channel, step, phone, wished_at, due_at, auto_close)
    values (v_artisan, p_channel, p_step, v_phone, p_at, coalesce(p_at, app.help_due_at(now())), v_auto);
    v_alert := true;
  else
    -- Prévenir l'équipe une nouvelle fois seulement si la ligne n'était pas déjà sous ses yeux.
    v_alert := v_open.hidden_until is not null or v_open.origin = 'equipe';
    update public.help_requests set
      origin = 'artisan',
      channel = p_channel,
      step = p_step,
      phone = v_phone,
      wished_at = p_at,
      due_at = coalesce(p_at, app.help_due_at(now())),
      hidden_until = null,
      auto_close = v_auto
    where id = v_open.id;
  end if;

  if v_alert then
    perform app.notify(p.user_id, 'equipe_aide_demandee', jsonb_build_object(
      'artisan_id', v_artisan, 'entreprise', v_name, 'etape', p_step, 'moyen', p_channel, 'heure', p_at
    ))
    from public.profiles p where p.role in ('admin', 'support');
    -- Le commercial qui l'a inscrit est prévenu aussi ; le bureau rappelle par défaut.
    perform app.notify(c.user_id, 'conseiller_aide', jsonb_build_object(
      'artisan_id', v_artisan, 'entreprise', v_name, 'etape', p_step, 'moyen', p_channel, 'heure', p_at
    ))
    from public.commercial_attributions ca
    join public.commercials c on c.id = ca.commercial_id
    where ca.artisan_id = v_artisan and c.status = 'actif' and c.user_id is not null;
  elsif v_open.handled_by is not null and v_open.wished_at is distinct from p_at then
    -- Heure changée : la personne qui s'en occupe le sait.
    perform app.notify(v_open.handled_by, 'equipe_aide_demandee', jsonb_build_object(
      'artisan_id', v_artisan, 'entreprise', v_name, 'etape', p_step, 'moyen', p_channel, 'heure', p_at,
      'changee', true
    ));
  end if;
  if p_channel = 'visio'
    and (v_open.id is null or v_open.channel <> 'visio' or v_open.wished_at is distinct from p_at) then
    perform app.notify(v_user, 'aide_visio', jsonb_build_object('heure', p_at, 'lien', v_meet));
  end if;
  return app.help_state(v_artisan);
end;
$$;
revoke execute on function public.request_help(text, text, text, timestamptz) from public, anon;
grant execute on function public.request_help(text, text, text, timestamptz) to authenticated;

/** « Annuler » : l'artisan a trouvé seul. */
create function public.cancel_help()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  update public.help_requests
  set status = 'annulee', closed_reason = 'annulee', closed_at = now(), hidden_until = null
  where artisan_id = v_artisan and status = 'ouverte';
  return app.help_state(v_artisan);
end;
$$;
revoke execute on function public.cancel_help() from public, anon;
grant execute on function public.cancel_help() to authenticated;

-- ---------------------------------------------------------------------------
-- Côté équipe : « À appeler »
-- ---------------------------------------------------------------------------
/** Tout ce que la personne au bureau a sous les yeux pour cet artisan. */
create function app.help_card(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'artisan_id', a.id,
    'nom', coalesce(a.nom_commercial, a.raison_sociale, a.siret),
    'personne', nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
    'metier', (select t.label from public.artisan_trades at join public.trades t on t.code = at.trade_code
               where at.artisan_id = a.id order by t.label limit 1),
    'commune', a.adresse_commune,
    'telephone', pr.phone,
    'etapes', app.signup_guide(a.id),
    'contrat', (select c.status from public.subscription_contracts c
                where c.artisan_id = a.id and c.status <> 'remplace'
                order by c.created_at desc limit 1),
    'attestations', to_jsonb(app.attestations_missing(a.id)),
    'stripe', a.stripe_account_id is not null,
    'refuses', (select coalesce(jsonb_agg(distinct d.type), '[]'::jsonb) from public.artisan_documents d
                where d.artisan_id = a.id and d.status = 'refuse'
                  and not exists (select 1 from public.artisan_documents x
                    where x.artisan_id = a.id and x.type = d.type and x.status in ('en_attente', 'valide'))),
    'commercial', (select c.nom from public.commercial_attributions ca
                   join public.commercials c on c.id = ca.commercial_id where ca.artisan_id = a.id),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object(
                'le', n.created_at, 'texte', n.body,
                'auteur', nullif(btrim(concat_ws(' ', np.first_name, np.last_name)), '')
              ) order by n.created_at desc), '[]'::jsonb)
              from (select * from public.help_notes h where h.artisan_id = a.id
                    order by h.created_at desc limit 10) n
              left join public.profiles np on np.user_id = n.author_id)
  )
  from public.artisans a
  left join public.profiles pr on pr.user_id = a.user_id
  where a.id = p_artisan_id
$$;
revoke execute on function app.help_card(uuid) from public, anon, authenticated;

create function app.team_member_name(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select nullif(btrim(concat_ws(' ', p.first_name,
    case when coalesce(p.last_name, '') <> '' then left(p.last_name, 1) || '.' end)), '')
  from public.profiles p where p.user_id = p_user_id
$$;
revoke execute on function app.team_member_name(uuid) from public, anon, authenticated;

/** « À appeler » : demandes d'aide, rappels des pages Pro, inscriptions bloquées, réglés du jour. */
create function public.team_call_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_today timestamptz := date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
  v_settings public.help_settings;
begin
  perform app.require_staff();
  select * into v_settings from public.help_settings where id;
  return jsonb_build_object(
    'visio', v_settings.meet_url,
    'calendrier', app.help_calendar(now()),
    'demandes', (
      select coalesce(jsonb_agg(hc.card || jsonb_build_object(
        'id', q.id, 'moyen', q.channel, 'etape', q.step, 'heure', q.wished_at, 'attendue', q.due_at,
        'demande_le', q.created_at, 'origine', q.origin, 'essais', q.attempts,
        'dernier_essai', q.last_attempt_at, 'telephone', coalesce(q.phone, hc.card ->> 'telephone'),
        'responsable', q.handled_by, 'responsable_nom', app.team_member_name(q.handled_by),
        'a_moi', q.handled_by = v_me
      ) order by q.due_at, q.created_at), '[]'::jsonb)
      from (
        select * from public.help_requests h
        where h.status = 'ouverte' and (h.hidden_until is null or h.hidden_until <= now())
          and not (h.auto_close and h.wished_at is null and app.signup_step_passed(h.artisan_id, h.step))
        order by h.due_at limit 200
      ) q
      cross join lateral (select app.help_card(q.artisan_id) as card) hc
    ),
    -- Demandes sans compte : « Être rappelé » des pages Pro et messages pris par la secrétaire.
    'rappels', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'ticket_id', t.id,
        'nom', coalesce(substring(t.message from 'Prénom : ([^\n]+)'), t.contact_email),
        'metier', substring(t.message from 'Métier : ([^\n]+)'),
        'commune', substring(t.message from 'Commune : ([^\n]+)'),
        'motif', substring(t.message from 'Motif : ([^\n]+)'),
        'par_telephone', coalesce(t.subject, '') like '%secrétaire vocale%',
        'telephone', t.contact_phone, 'email', t.contact_email,
        'demande_le', t.created_at, 'attendue', t.due_at,
        'responsable', t.handled_by, 'responsable_nom', app.team_member_name(t.handled_by),
        'a_moi', t.handled_by = v_me,
        'notes', (select coalesce(jsonb_agg(jsonb_build_object('le', n.created_at, 'texte', n.body,
                    'auteur', app.team_member_name(n.author_id)) order by n.created_at desc), '[]'::jsonb)
                  from public.ticket_notes n where n.ticket_id = t.id)
      ) order by t.created_at), '[]'::jsonb)
      from (
        select * from public.tickets x
        where x.type = 'rappel_pro' and x.status <> 'resolu'
        order by x.created_at limit 200
      ) t
    ),
    -- Il reste une étape à faire et plus rien ne bouge : les plus récents d'abord, encore chauds.
    'bloques', (
      select coalesce(jsonb_agg(app.help_card(b.id) || jsonb_build_object(
        'depuis', b.depuis,
        'relances', (select count(*) from public.notifications n
                     where n.user_id = b.user_id and n.created_at >= b.depuis
                       and n.type in ('inscription_relance', 'activation_relance'))
      ) order by b.depuis desc), '[]'::jsonb)
      from (
        select a.id, a.user_id, m.depuis
        from public.artisans a
        cross join lateral (select app.signup_last_move(a.id) as depuis) m
        where not a.masque_public
          and (a.status in ('brouillon', 'en_verification')
            or (a.status = 'valide' and not app.artisan_is_visible(a.id)))
          and m.depuis < now() - make_interval(days => v_settings.stalled_days)
          and not exists (select 1 from public.help_requests q
                          where q.artisan_id = a.id and q.status = 'ouverte')
          and (a.status = 'brouillon' or not app.signup_step_passed(a.id, null))
        order by m.depuis desc limit 100
      ) b
    ),
    'regles', (
      (select count(*) from public.help_requests q
       where q.closed_at >= v_today and q.closed_reason in ('regle', 'etape_passee'))
      + (select count(*) from public.tickets t
         where t.type = 'rappel_pro' and t.status = 'resolu' and t.resolved_at >= v_today)
    )
  );
end;
$$;
revoke execute on function public.team_call_list() from public, anon;
grant execute on function public.team_call_list() to authenticated;

/**
 * Un geste de la personne au bureau, sur une demande (p_request), une inscription bloquée
 * (p_artisan, la demande est alors créée au nom de l'équipe) ou un rappel des pages Pro (p_ticket) :
 * - prendre : « Je m'en occupe », refusé si quelqu'un s'en occupe déjà ; reprendre : à sa place ;
 *   rendre : la ligne redevient libre ;
 * - visio : la visio commence maintenant, le lien part à l'artisan ;
 * - lien, video : envoyés à l'artisan pendant l'appel ;
 * - regle, pas_de_reponse (message à l'artisan, retour à l'ouverture suivante), plus_tard (p_at).
 */
create function public.team_help_action(
  p_action text,
  p_request uuid default null,
  p_artisan uuid default null,
  p_ticket uuid default null,
  p_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_next timestamptz := (app.help_calendar(now()) ->> 'prochaine_ouverture')::timestamptz;
  q public.help_requests;
  t public.tickets;
  v_user uuid;
  v_meet text;
begin
  perform app.require_staff();
  if p_action is null or p_action not in ('prendre', 'reprendre', 'rendre', 'visio', 'lien', 'video',
    'regle', 'pas_de_reponse', 'plus_tard') then
    raise exception 'Action inconnue.' using errcode = '22023';
  end if;
  if p_action = 'plus_tard' and (p_at is null or p_at < now() - interval '1 minute'
    or p_at > now() + interval '60 days') then
    raise exception 'Choisissez une heure à venir.' using errcode = '22023';
  end if;

  if p_ticket is not null then
    select * into t from public.tickets
    where id = p_ticket and type = 'rappel_pro' and status <> 'resolu' for update;
    if not found then
      raise exception 'Cette demande est déjà réglée.' using errcode = '22023';
    end if;
    if p_action in ('visio', 'lien', 'video') then
      raise exception 'Cette personne n''a pas encore de compte.' using errcode = '22023';
    end if;
    if p_action = 'prendre' and t.handled_by is not null and t.handled_by <> v_me then
      raise exception '% s''en occupe déjà.', coalesce(app.team_member_name(t.handled_by), 'Quelqu''un')
        using errcode = '22023';
    end if;
    update public.tickets set
      handled_by = case when p_action in ('rendre', 'pas_de_reponse') then null else v_me end,
      status = (case when p_action = 'regle' then 'resolu'
        when p_action in ('rendre', 'pas_de_reponse') then 'ouvert' else 'en_cours' end)::public.ticket_status,
      resolved_at = case when p_action = 'regle' then now() end,
      due_at = case p_action when 'plus_tard' then p_at
        when 'pas_de_reponse' then coalesce(v_next, now() + interval '1 day') else due_at end
    where id = t.id;
    if p_action = 'pas_de_reponse' then
      insert into public.ticket_notes (ticket_id, author_id, body) values (t.id, v_me, 'Appelé, pas de réponse.');
    end if;
    return;
  end if;

  if p_request is not null then
    select * into q from public.help_requests where id = p_request and status = 'ouverte' for update;
    if not found then
      raise exception 'Cette demande est déjà réglée.' using errcode = '22023';
    end if;
  else
    -- Inscription bloquée : une seule demande ouverte par artisan, même si deux personnes cliquent.
    perform 1 from public.artisans where id = p_artisan for update;
    if not found then
      raise exception 'Artisan introuvable.' using errcode = '22023';
    end if;
    select * into q from public.help_requests where artisan_id = p_artisan and status = 'ouverte' for update;
    if not found then
      insert into public.help_requests (artisan_id, origin, channel, step, phone, auto_close)
      select a.id, 'equipe', 'telephone',
        (select s ->> 'key' from jsonb_array_elements(app.signup_guide(a.id)) with ordinality as x (s, n)
         where not (s ->> 'done')::boolean order by n limit 1),
        case when pr.phone ~ '^\+[1-9][0-9]{7,14}$' then pr.phone end, true
      from public.artisans a left join public.profiles pr on pr.user_id = a.user_id
      where a.id = p_artisan
      returning * into q;
    end if;
  end if;
  select a.user_id into v_user from public.artisans a where a.id = q.artisan_id;

  if p_action = 'prendre' and q.handled_by is not null and q.handled_by <> v_me then
    raise exception '% s''en occupe déjà.', coalesce(app.team_member_name(q.handled_by), 'Quelqu''un')
      using errcode = '22023';
  end if;

  if p_action in ('prendre', 'reprendre') then
    update public.help_requests set handled_by = v_me where id = q.id;
  elsif p_action = 'rendre' then
    if q.origin = 'equipe' and q.wished_at is null and q.attempts = 0 then
      -- L'artisan n'avait rien demandé : la ligne retourne dans les inscriptions bloquées.
      delete from public.help_requests where id = q.id;
    else
      update public.help_requests set handled_by = null where id = q.id;
    end if;
  elsif p_action = 'visio' then
    select meet_url into v_meet from public.help_settings where id;
    if v_meet is null then
      raise exception 'Ajoutez le lien de visio dans Réglages.' using errcode = '22023';
    end if;
    update public.help_requests
    set channel = 'visio', wished_at = now(), due_at = now(), hidden_until = null, handled_by = v_me
    where id = q.id;
    perform app.notify(v_user, 'aide_visio', jsonb_build_object('lien', v_meet, 'maintenant', true));
  elsif p_action in ('lien', 'video') then
    update public.help_requests set handled_by = coalesce(handled_by, v_me) where id = q.id;
    -- Demande faite hors d'une étape : le lien mène à la première qui reste.
    perform app.notify(v_user, 'aide_lien', jsonb_build_object('quoi', p_action, 'etape', coalesce(q.step,
      (select s ->> 'key' from jsonb_array_elements(app.signup_guide(q.artisan_id)) with ordinality as x (s, n)
       where not (s ->> 'done')::boolean order by n limit 1))));
  elsif p_action = 'regle' then
    update public.help_requests
    set status = 'reglee', closed_reason = 'regle', closed_at = now(), handled_by = v_me, hidden_until = null
    where id = q.id;
  elsif p_action = 'pas_de_reponse' then
    update public.help_requests set
      attempts = attempts + 1, last_attempt_at = now(), handled_by = null,
      channel = 'telephone', wished_at = null,
      hidden_until = coalesce(v_next, now() + interval '1 day'),
      due_at = coalesce(v_next, now() + interval '1 day')
    where id = q.id;
    perform app.notify(v_user, 'aide_injoignable', jsonb_build_object('etape', q.step));
  else
    update public.help_requests
    set channel = 'telephone', wished_at = p_at, due_at = p_at, hidden_until = null, handled_by = v_me
    where id = q.id;
  end if;
end;
$$;
revoke execute on function public.team_help_action(text, uuid, uuid, uuid, timestamptz) from public, anon;
grant execute on function public.team_help_action(text, uuid, uuid, uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- La ligne s'efface toute seule
-- ---------------------------------------------------------------------------
/**
 * Demandes « dès que possible » dont l'étape est passée : réglées, même si l'artisan a trouvé sans
 * nous. Une heure convenue reste tenue. Le numéro est effacé 90 jours après.
 */
create function app.close_passed_help(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_closed integer;
begin
  update public.help_requests q
  set status = 'reglee', closed_reason = 'etape_passee', closed_at = p_now, hidden_until = null
  where q.status = 'ouverte' and q.auto_close and q.wished_at is null
    and app.signup_step_passed(q.artisan_id, q.step);
  get diagnostics v_closed = row_count;
  update public.help_requests set phone = null
  where phone is not null and closed_at < p_now - interval '90 days';
  return v_closed;
end;
$$;
revoke execute on function app.close_passed_help(timestamptz) from public, anon, authenticated;
select cron.schedule('menao-aide-etapes-passees', '*/5 * * * *', 'select app.close_passed_help()');

-- ---------------------------------------------------------------------------
-- Les demandes de rappel des pages Pro quittent la boîte de réception
-- ---------------------------------------------------------------------------
create or replace function app.staff_ticket_matches(p_filter text, p_type text, p_status text, p_due timestamptz, p_handled_by uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case coalesce(p_filter, 'a_traiter')
    -- « rappel_pro » : dans « À appeler » (F-338), jusqu'à ce que la demande soit réglée.
    when 'a_traiter' then p_status <> 'resolu' and p_type <> 'rappel_pro'
    when 'en_retard' then p_status <> 'resolu' and p_due < now() and p_type <> 'rappel_pro'
    when 'mes_tickets' then p_status <> 'resolu' and p_handled_by = auth.uid() and p_type <> 'rappel_pro'
    when 'litiges' then p_status <> 'resolu' and p_type = 'litige'
    when 'signalements' then p_status <> 'resolu' and p_type in ('avis', 'message', 'expertise', 'reserves')
    when 'messages' then p_status <> 'resolu' and p_type in ('contact', 'dossier_recherche')
    when 'suppressions' then p_status <> 'resolu' and p_type = 'suppression_compte'
    when 'clos' then p_status = 'resolu'
    else true
  end
$$;

create or replace function app.tickets_notify_team()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.type = 'rappel_pro' then
    perform app.notify(p.user_id, 'equipe_aide_demandee', jsonb_build_object(
      'ticket_id', new.id, 'nom', substring(new.message from 'Prénom : ([^\n]+)')
    ))
    from public.profiles p
    where p.role in ('admin', 'support');
    return null;
  end if;
  perform app.notify(p.user_id, 'equipe_nouveau_ticket', jsonb_build_object(
    'ticket_id', new.id, 'type', new.type, 'objet', new.subject
  ))
  from public.profiles p
  where p.role in ('admin', 'support');
  return null;
end;
$$;

-- Leur échéance suit les horaires d'accueil, comme une demande d'aide : maintenant, ou à la
-- prochaine ouverture.
create function app.tickets_callback_due()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.due_at := app.help_due_at(now());
  return new;
end;
$$;
revoke execute on function app.tickets_callback_due() from public, anon, authenticated;
create trigger tickets_callback_due before insert on public.tickets
  for each row when (new.type = 'rappel_pro') execute function app.tickets_callback_due();
