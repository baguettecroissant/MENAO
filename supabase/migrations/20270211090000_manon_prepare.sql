-- Manon prépare et, si l'artisan le décide, s'en occupe seule (F-483, ADR 0644).
-- Elle prépare l'avis sur une demande et ses créneaux, la réponse à un client, la relance d'un devis,
-- sa relecture. L'artisan accorde, corrige ou remet à demain ; tout départ attend le temps d'annuler,
-- jamais entre 19 h et 8 h ni le dimanche. Un geste ne part sans accord que si l'artisan a mis ce
-- geste sur « Faire seule », jamais pour un client sans compte MENAO, jamais pour un devis.
-- Rappel : rejouer `artisan-prepare` et `notify` après cette migration.

-- ---------------------------------------------------------------------------
-- 1. Réglages de confiance
-- ---------------------------------------------------------------------------
alter table public.assistant_settings
  add column confiance jsonb not null default '{}'::jsonb check (jsonb_typeof(confiance) = 'object'),
  add column delai smallint not null default 10 check (delai in (2, 10, 30)),
  add column refus jsonb not null default '{}'::jsonb check (jsonb_typeof(refus) = 'object');
comment on column public.assistant_settings.confiance is
  'Gestes qu''elle fait seule ; absent : elle demande, sauf le rappel de la veille que MENAO envoie déjà.';
comment on column public.assistant_settings.refus is
  'Date du dernier « Non merci » par geste : la proposition ne revient qu''après dix nouveaux accords.';

create function app.assistant_gestures() returns text[]
language sql immutable set search_path = '' as $$
  select array['rappel', 'retard', 'reponse', 'nouvelles', 'relance', 'creneaux']
$$;

-- « Faire seule » reste fermé à tous tant que l'équipe ne l'ouvre pas : il faut d'abord savoir comment
-- le client est prévenu (TODO legal, ADR 0644). Le rappel de la veille, déjà automatique, continue.
insert into public.platform_settings (key, value) values ('manon_fait_seule', 'false') on conflict (key) do nothing;

create function app.assistant_trusts(p_user uuid, p_geste text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (p_geste = 'rappel' or app.setting_enabled('manon_fait_seule')) and coalesce((select (s.confiance ->> p_geste)::boolean from public.assistant_settings s
    where s.user_id = p_user), p_geste = 'rappel')
$$;

-- Le patron voit ses réglages de confiance ; l'équipe, non.
create or replace function app.assistant_settings_of(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
      'apprendre', coalesce(s.apprendre, true), 'matin', coalesce(s.matin, true),
      'soir', coalesce(s.soir, true), 'heure', coalesce(s.heure, 7))
    || case when exists (select 1 from public.artisans a where a.user_id = p_user) then
      jsonb_build_object('delai', coalesce(s.delai, 10), 'seule_ouverte', app.setting_enabled('manon_fait_seule'), 'confiance', (
        select jsonb_object_agg(g, app.assistant_trusts(p_user, g)) from unnest(app.assistant_gestures()) g))
      else '{}'::jsonb end
  from (select 1) x left join public.assistant_settings s on s.user_id = p_user
$$;

-- ---------------------------------------------------------------------------
-- 2. Ce qu'elle prépare
-- ---------------------------------------------------------------------------
create table public.assistant_preparations (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  geste text not null check (geste in ('creneaux', 'reponse', 'relance', 'rappel', 'nouvelles', 'devis')),
  -- Ce dont il s'agit : une seule préparation vivante par source.
  source text not null check (char_length(source) between 1 and 80),
  statut text not null default 'a_preparer' check (statut in (
    'a_preparer', 'en_cours', 'prete', 'programmee', 'partie', 'annulee', 'ecartee', 'perimee', 'echec')),
  request_id uuid references public.requests (id) on delete cascade,
  chantier_id uuid references public.chantiers (id) on delete cascade,
  quote_id uuid references public.quotes (id) on delete cascade,
  appointment_id uuid references public.appointments (id) on delete cascade,
  -- Créneaux proposés, jours de travaux décalés.
  args jsonb not null default '{}'::jsonb check (jsonb_typeof(args) = 'object'),
  view jsonb not null default '{}'::jsonb check (jsonb_typeof(view) = 'object'),
  texte text check (char_length(texte) <= 2000),
  -- Elle pourrait le faire seule : calculé par le serveur, jamais par l'écran.
  autonome boolean not null default false,
  seule boolean not null default false,
  modifiee boolean not null default false,
  preparer_a timestamptz not null default now(),
  revoir_le timestamptz,
  part_le timestamptz,
  -- Fin de la demande avant d'être prolongée jusqu'au départ.
  expirait_le timestamptz,
  attempts smallint not null default 0,
  locked_at timestamptz,
  failure text check (char_length(failure) <= 200),
  created_at timestamptz not null default now(),
  prete_le timestamptz,
  decidee_le timestamptz,
  partie_le timestamptz,
  check (statut <> 'programmee' or part_le is not null),
  check (geste <> 'devis' or (statut not in ('programmee', 'partie') and not autonome)),
  check (not seule or autonome)
);
comment on table public.assistant_preparations is
  'Ce que l''assistante a préparé pour le patron (F-483) : à accorder, programmé, parti. Lecture seule pour lui.';
create unique index assistant_preparations_alive_idx on public.assistant_preparations (artisan_id, source)
  where statut in ('a_preparer', 'en_cours', 'prete', 'programmee');
create index assistant_preparations_user_idx on public.assistant_preparations (user_id, statut, created_at desc);
create index assistant_preparations_waiting_idx on public.assistant_preparations (preparer_a) where statut = 'a_preparer';
create index assistant_preparations_leaving_idx on public.assistant_preparations (part_le) where statut = 'programmee';
create index assistant_preparations_request_idx on public.assistant_preparations (request_id) where request_id is not null;
create index assistant_preparations_chantier_idx on public.assistant_preparations (chantier_id) where chantier_id is not null;
create index assistant_preparations_quote_idx on public.assistant_preparations (quote_id) where quote_id is not null;
create index assistant_preparations_appointment_idx on public.assistant_preparations (appointment_id) where appointment_id is not null;

alter table public.assistant_preparations enable row level security;
create policy assistant_preparations_select on public.assistant_preparations for select to authenticated
  using (user_id = (select auth.uid()) and artisan_id = (select app.my_owned_artisan_id()));
revoke all on public.assistant_preparations from anon, authenticated;
grant select on public.assistant_preparations to authenticated;

-- Relecture d'un devis : les points du modèle, valables tant que les lignes n'ont pas changé.
create table public.quote_reviews (
  quote_id uuid primary key references public.quotes (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  empreinte text not null check (char_length(empreinte) between 1 and 40),
  points jsonb not null default '[]'::jsonb check (jsonb_typeof(points) = 'array'),
  -- « Laisser » : ces points ne reviennent pas.
  laisses text[] not null default '{}' check (cardinality(laisses) <= 60),
  relu_le timestamptz not null default now()
);
create index quote_reviews_artisan_idx on public.quote_reviews (artisan_id);
alter table public.quote_reviews enable row level security;
create policy quote_reviews_select on public.quote_reviews for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()));
revoke all on public.quote_reviews from anon, authenticated;
grant select on public.quote_reviews to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Créneaux et relance avec un message
-- ---------------------------------------------------------------------------
alter table public.appointment_proposals add column message text check (char_length(message) <= 1000);
do $do$
declare
  v_name text;
begin
  select c.conname into v_name from pg_catalog.pg_constraint c
  where c.conrelid = 'public.appointment_proposals'::regclass and c.contype = 'c'
    and pg_catalog.pg_get_constraintdef(c.oid) like '%cardinality(slots)%';
  if v_name is null then
    raise exception 'appointment_proposals : contrainte des créneaux introuvable';
  end if;
  execute pg_catalog.format('alter table public.appointment_proposals drop constraint %I', v_name);
end;
$do$;
alter table public.appointment_proposals add constraint appointment_proposals_slots_check
  check (cardinality(slots) between 1 and 3);

-- Un créneau suffit, et un message peut accompagner la proposition.
drop function public.artisan_propose_slots(uuid, timestamptz[]);
create function public.artisan_propose_slots(p_request_id uuid, p_slots timestamptz[], p_message text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.requests;
  v_slots timestamptz[];
  v_message text := nullif(btrim(p_message), '');
  v_id uuid;
begin
  select * into v from public.requests
  where id = p_request_id and artisan_id = app.my_manager_artisan_id()
  for update;
  if not found then
    raise exception 'Demande introuvable' using errcode = '42501';
  end if;
  if v.status <> 'envoyee' or v.expires_at <= now()
     or exists (select 1 from public.chantiers where request_id = p_request_id) then
    raise exception 'Cette demande n''attend plus de réponse' using errcode = '22023';
  end if;
  select array_agg(distinct s order by s) into v_slots from unnest(p_slots) s;
  if coalesce(cardinality(v_slots), 0) not between 1 and 3 then
    raise exception 'Proposez 1 à 3 créneaux différents' using errcode = '22023';
  end if;
  if v_slots[1] <= now() + interval '1 hour' then
    raise exception 'Proposez des créneaux à venir' using errcode = '22023';
  end if;
  if v_slots[cardinality(v_slots)] > now() + interval '180 days' then
    raise exception 'Les créneaux doivent être dans les 6 prochains mois' using errcode = '22023';
  end if;
  if char_length(v_message) > 1000 then
    raise exception 'Votre message dépasse 1 000 caractères' using errcode = '22023';
  end if;

  update public.appointment_proposals set status = 'remplacee'
  where request_id = p_request_id and status = 'proposee';
  -- Avant l'accord du client, les coordonnées restent masquées, comme dans la demande.
  insert into public.appointment_proposals (request_id, artisan_id, particulier_id, slots, message)
  values (v.id, v.artisan_id, v.particulier_id, v_slots, app.scrub_contacts(v_message))
  returning id into v_id;
  -- La proposition vaut réponse ; la demande attend le choix jusqu'au dernier créneau.
  update public.requests
  set responded_at = coalesce(responded_at, now()),
      expires_at = greatest(expires_at, v_slots[cardinality(v_slots)])
  where id = p_request_id;
  return v_id;
end;
$$;
revoke execute on function public.artisan_propose_slots(uuid, timestamptz[], text) from public, anon;
grant execute on function public.artisan_propose_slots(uuid, timestamptz[], text) to authenticated;

create or replace function app.appointment_proposals_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform app.notify(new.particulier_id, 'creneaux_proposes', jsonb_strip_nulls(jsonb_build_object(
    'request_id', new.request_id,
    'artisan', app.artisan_display_name(new.artisan_id),
    'creneaux', to_jsonb(new.slots),
    'message', new.message
  )));
  return null;
end;
$$;

drop function public.particulier_slot_proposals();
create function public.particulier_slot_proposals()
returns table (proposal_id uuid, request_id uuid, project_id uuid, artisan_name text, slots timestamptz[], message text)
language sql stable security definer set search_path = '' as $$
  select ap.id, ap.request_id, r.project_id, coalesce(a.nom_commercial, a.raison_sociale),
    array(select s from unnest(ap.slots) s where s > now() order by s), ap.message
  from public.appointment_proposals ap
  join public.requests r on r.id = ap.request_id
  join public.artisans a on a.id = ap.artisan_id
  where ap.particulier_id = auth.uid() and ap.status = 'proposee'
    and r.status = 'envoyee' and r.expires_at > now()
    and exists (select 1 from unnest(ap.slots) s where s > now())
  order by ap.created_at desc
$$;
revoke execute on function public.particulier_slot_proposals() from public, anon;
grant execute on function public.particulier_slot_proposals() to authenticated;

-- Relance avec les mots du jour ; sans message, celui des réglages de devis.
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.artisan_remind_quote(uuid)'::regprocedure);
  v_new text := pg_catalog.replace(v_def, 'artisan_remind_quote(p_quote_id uuid)',
    'artisan_remind_quote(p_quote_id uuid, p_message text DEFAULT NULL::text)');
  v_line text := 'from public.artisan_pricing_settings s where s.artisan_id = q.artisan_id;';
begin
  if v_new = v_def or pg_catalog.strpos(v_new, v_line) = 0 then
    raise exception 'artisan_remind_quote : ligne de repère introuvable';
  end if;
  v_new := pg_catalog.replace(v_new, v_line, v_line || '
  if char_length(btrim(p_message)) > 1000 then
    raise exception ''Votre message dépasse 1 000 caractères'' using errcode = ''22023'';
  end if;
  v_message := coalesce(nullif(btrim(p_message), ''''), v_message);');
  drop function public.artisan_remind_quote(uuid);
  execute v_new;
end;
$do$;
revoke execute on function public.artisan_remind_quote(uuid, text) from public, anon;
grant execute on function public.artisan_remind_quote(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Rappel de la veille : seule, ou sur accord
-- ---------------------------------------------------------------------------
create function app.send_visit_reminder(p_appointment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
  r record;
begin
  select a.starts_at, c.id as chantier_id, c.title, c.particulier_id, c.artisan_id into r
  from public.appointments a join public.chantiers c on c.id = a.chantier_id where a.id = p_appointment;
  if r.particulier_id is null then
    return;
  end if;
  v_code := translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/', '-_');
  insert into public.appointment_confirmation_links (appointment_id, token_hash, expires_at)
  values (p_appointment, app.visit_confirmation_hash(v_code), r.starts_at)
  on conflict (appointment_id) do update
    set token_hash = excluded.token_hash, expires_at = excluded.expires_at, created_at = now();
  perform app.notify(r.particulier_id, 'rdv_rappel', jsonb_build_object(
    'destinataire', 'particulier', 'chantier_id', r.chantier_id, 'titre', r.title,
    'artisan', app.artisan_display_name(r.artisan_id), 'rendez_vous', r.starts_at, 'confirmation', v_code));
end;
$$;

create or replace function app.enqueue_appointment_reminders(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  v_count int := 0;
  r record;
begin
  if extract(hour from (p_now at time zone 'Europe/Paris')) < 18 then
    return 0;
  end if;
  for r in
    update public.appointments a set reminder_sent_at = p_now
    from public.chantiers c
    where c.id = a.chantier_id
      and c.status = 'rdv_planifie'
      and a.status = 'planifie'
      and a.reminder_sent_at is null
      and (a.starts_at at time zone 'Europe/Paris')::date = v_today + 1
    returning a.id as appointment_id, a.chantier_id, a.starts_at, c.title, c.particulier_id,
      c.artisan_id, c.adresse, c.ville_nom, c.code_postal
  loop
    perform app.notify(a.user_id, 'rdv_rappel', jsonb_build_object(
      'destinataire', 'artisan',
      'chantier_id', r.chantier_id,
      'titre', r.title,
      'client', nullif(concat_ws(' ', cp.first_name, cp.last_name), ''),
      'adresse', coalesce(r.adresse, nullif(concat_ws(' ', r.code_postal, r.ville_nom), '')),
      'rendez_vous', r.starts_at
    ))
    from public.artisans a
    left join public.profiles cp on cp.user_id = r.particulier_id
    where a.id = r.artisan_id;
    -- « Me demander » : le client n'est prévenu que sur l'accord de l'artisan.
    if r.particulier_id is not null and app.assistant_trusts(
      (select a.user_id from public.artisans a where a.id = r.artisan_id), 'rappel') then
      perform app.send_visit_reminder(r.appointment_id);
      insert into public.assistant_preparations (artisan_id, user_id, geste, source, statut, chantier_id,
        appointment_id, view, autonome, seule, prete_le, partie_le)
      select r.artisan_id, a.user_id, 'rappel', 'rdv:' || r.appointment_id, 'partie', r.chantier_id,
        r.appointment_id, app.visit_reminder_view(r.appointment_id), true, true, p_now, p_now
      from public.artisans a where a.id = r.artisan_id and app.assistant_prepares(a.id);
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create function app.visit_reminder_view(p_appointment uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'de', 'Rappel', 'client', app.assistant_client_name(c), 'titre', 'Visite chez ' || app.assistant_client_name(c)
      || ' ' || to_char(a.starts_at at time zone 'Europe/Paris', 'DD/MM') || ' à ' || app.assistant_clock(a.starts_at),
    'dit', 'Je lui rappelle l''heure et l''adresse, avec un bouton pour confirmer ou décaler.',
    'le', a.starts_at)
  from public.appointments a join public.chantiers c on c.id = a.chantier_id where a.id = p_appointment
$$;

-- ---------------------------------------------------------------------------
-- 5. Réveil : une demande, un message, un devis sans réponse
-- ---------------------------------------------------------------------------
-- Artisan validé, abonnement en cours.
create function app.assistant_prepares(p_artisan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.artisans a where a.id = p_artisan and a.status = 'valide')
    and app.artisan_subscription_active(p_artisan)
$$;

-- Garde-fou technique, pas un quota : une boucle ou un envoi en masse s'arrête là.
create function app.assistant_prepare(p_artisan uuid, p_geste text, p_source text, p_at timestamptz,
  p_request uuid default null, p_chantier uuid default null, p_quote uuid default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.assistant_prepares(p_artisan) or (
    select count(*) from public.assistant_preparations p
    where p.artisan_id = p_artisan and p.created_at > now() - interval '1 day') >= 300 then
    return;
  end if;
  insert into public.assistant_preparations (artisan_id, user_id, geste, source, preparer_a, request_id, chantier_id, quote_id)
  select a.id, a.user_id, p_geste, p_source, p_at, p_request, p_chantier, p_quote
  from public.artisans a where a.id = p_artisan
  on conflict (artisan_id, source) where statut in ('a_preparer', 'en_cours', 'prete', 'programmee') do nothing;
end;
$$;

-- Sur le téléphone et dans l'espace ; le journal s'ouvre au toucher.
create function app.assistant_tell(p_user uuid, p_moment text, p_text text) returns void
language sql security definer set search_path = '' as $$
  select app.assistant_notify(p_user, jsonb_build_object('moment', p_moment, 'texte', left(p_text, 180)))
$$;

-- Une demande prolongée jusqu'au départ retrouve sa date.
create function app.assistant_release_request(p public.assistant_preparations) returns void
language sql security definer set search_path = '' as $$
  update public.requests set expires_at = p.expirait_le
  where id = p.request_id and p.expirait_le is not null and status = 'envoyee'
    and not exists (select 1 from public.appointment_proposals x where x.request_id = p.request_id and x.status = 'proposee')
$$;

create function app.assistant_expire(p_chantier uuid, p_gestes text[], p_say text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  for r in
    with vieilles as (
      select x.id, x.statut from public.assistant_preparations x
      where x.chantier_id = p_chantier and x.geste = any (p_gestes)
        and x.statut in ('a_preparer', 'en_cours', 'prete', 'programmee')
      for update
    )
    update public.assistant_preparations p set statut = 'perimee', locked_at = null
    from vieilles v where v.id = p.id
    returning p.user_id, v.statut as avant
  loop
    if r.avant = 'programmee' and p_say is not null then
      perform app.assistant_tell(r.user_id, 'depart', p_say);
    end if;
  end loop;
end;
$$;

create function app.assistant_wake_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'envoyee' then
    -- Le temps que ses photos et son logement arrivent.
    perform app.assistant_prepare(new.artisan_id, 'creneaux', 'demande:' || new.id, now() + interval '20 seconds', new.id);
  end if;
  return null;
end;
$$;
create trigger requests_assistant_insert after insert on public.requests
  for each row when (new.status = 'envoyee') execute function app.assistant_wake_request();
create trigger requests_assistant_released after update of status on public.requests
  for each row when (old.status = 'a_verifier' and new.status = 'envoyee') execute function app.assistant_wake_request();

create function app.assistant_wake_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c public.chantiers;
begin
  select * into c from public.chantiers where id = new.chantier_id;
  if c.artisan_id is null then
    return null;
  end if;
  if new.author_id is not distinct from c.particulier_id and new.author_id is not null then
    perform app.assistant_expire(c.id, array['reponse', 'relance'], app.assistant_client_name(c)
      || ' vient d''écrire : mon message n''est pas parti, je le reprends.');
    if new.kind = 'texte' and not app.conversation_closed(c.status) then
      -- Le temps que le client finisse d'écrire.
      perform app.assistant_prepare(c.artisan_id, 'reponse', 'message:' || c.id, now() + interval '45 seconds', null, c.id);
    end if;
  elsif coalesce(current_setting('menao.assistant_depart', true), '') <> 'on' then
    -- L'artisan ou son équipe a répondu : rien à préparer.
    perform app.assistant_expire(c.id, array['reponse', 'relance'], null);
  end if;
  return null;
end;
$$;
create trigger messages_assistant after insert on public.messages
  for each row execute function app.assistant_wake_message();

-- Toutes les heures : relances, relectures, rappels à accorder, et ce qui n'a plus lieu d'être.
create function app.assistant_sweep(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_local timestamp := p_now at time zone 'Europe/Paris';
  v_today date := v_local::date;
  v_count integer := 0;
  r record;
begin
  for r in
    update public.assistant_preparations p set statut = 'perimee', locked_at = null
    where p.statut in ('a_preparer', 'prete') and not app.assistant_still_good(p, p_now)
    returning p.artisan_id, p.geste, p.source, p.request_id
  loop
    -- Demande toujours là, créneaux dépassés : elle en cherche d'autres.
    if r.geste = 'creneaux' and exists (select 1 from public.requests q
      where q.id = r.request_id and q.status = 'envoyee' and q.expires_at > p_now + interval '1 hour')
      and not exists (select 1 from public.chantiers c where c.request_id = r.request_id)
      and not exists (select 1 from public.appointment_proposals x where x.request_id = r.request_id and x.status = 'proposee') then
      perform app.assistant_prepare(r.artisan_id, 'creneaux', r.source, p_now, r.request_id);
    end if;
  end loop;
  if extract(isodow from v_local) = 7 or v_local::time not between time '08:00' and time '18:30' then
    return 0;
  end if;

  -- Devis sans réponse : une fois par semaine au plus, trois relances en tout, jamais à côté de la
  -- relance que MENAO envoie déjà trois jours avant la fin du devis.
  for r in
    select x.quote_id, x.chantier_id, x.artisan_id from (
      select q.id as quote_id, c.id as chantier_id, q.artisan_id,
        row_number() over (partition by q.artisan_id order by q.total_ttc_cents desc) as rang
      from public.quotes q
      join public.chantiers c on c.id = q.chantier_id
      left join public.clients k on k.id = c.client_id
      left join public.artisan_pricing_settings s on s.artisan_id = q.artisan_id
      where q.status = 'envoye' and c.status = 'devis_envoye'
        and q.sent_at < p_now - interval '7 days'
        and q.valid_until > v_today + case when coalesce(s.quote_reminder_before_end, true) then 5 else 0 end
        and p_now - interval '7 days' > coalesce(app.quote_last_reminder(q.id), '-infinity')
        -- La relance réglée par l'artisan passe d'abord.
        and (coalesce(s.quote_reminder_days, 3) = 0 or app.quote_last_reminder(q.id) is not null)
        and (c.client_id is null or nullif(k.phone, '') is not null or nullif(k.email, '') is not null)
        and not exists (select 1 from public.messages m
          where m.chantier_id = c.id and m.created_at > p_now - interval '5 days')
        and not exists (select 1 from public.assistant_preparations p
          where p.quote_id = q.id and p.geste = 'relance' and p.created_at > p_now - interval '7 days')
        and (select count(*) from public.assistant_preparations p
          where p.quote_id = q.id and p.geste = 'relance' and p.statut = 'partie') < 3
    ) x where x.rang <= 3
  loop
    perform app.assistant_prepare(r.artisan_id, 'relance', 'devis:' || r.quote_id, p_now, null, r.chantier_id, r.quote_id);
    v_count := v_count + 1;
  end loop;

  -- Brouillon laissé de côté après la visite : elle le relit.
  for r in
    select q.id as quote_id, c.id as chantier_id, q.artisan_id
    from public.quotes q join public.chantiers c on c.id = q.chantier_id
    where q.status = 'brouillon' and c.status in ('rdv_planifie', 'devis_en_revision')
      and q.updated_at between p_now - interval '14 days' and p_now - interval '2 hours'
      and (select count(*) from public.quote_lines l where l.quote_id = q.id) >= 2
      and not exists (select 1 from public.appointments a
        where a.chantier_id = c.id and a.status = 'planifie' and a.starts_at > p_now)
      and not exists (select 1 from public.assistant_preparations p
        where p.quote_id = q.id and p.geste = 'devis' and p.created_at > q.updated_at)
  loop
    perform app.assistant_prepare(r.artisan_id, 'devis', 'relecture:' || r.quote_id, p_now, null, r.chantier_id, r.quote_id);
    v_count := v_count + 1;
  end loop;

  -- Rappel de visite sur « Me demander » : proposé la veille au matin, le samedi pour le lundi.
  insert into public.assistant_preparations (artisan_id, user_id, geste, source, statut, chantier_id,
    appointment_id, view, autonome, prete_le)
  select c.artisan_id, a.user_id, 'rappel', 'rdv:' || r2.id, 'prete', c.id, r2.id,
    app.visit_reminder_view(r2.id), true, p_now
  from public.appointments r2
  join public.chantiers c on c.id = r2.chantier_id
  join public.artisans a on a.id = c.artisan_id
  where r2.status = 'planifie' and c.status = 'rdv_planifie' and c.particulier_id is not null
    and (r2.starts_at at time zone 'Europe/Paris')::date between v_today + 1
      and v_today + case when extract(isodow from v_today) = 6 then 2 else 1 end
    and not app.assistant_trusts(a.user_id, 'rappel') and app.assistant_prepares(a.id)
    and not exists (select 1 from public.assistant_preparations p where p.appointment_id = r2.id and p.geste = 'rappel'
      and p.created_at > p_now - interval '3 days')
  on conflict do nothing;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Encore d'actualité ?
-- ---------------------------------------------------------------------------
-- Créneaux toujours à venir et toujours libres.
create function app.assistant_free_slots(p_artisan uuid, p_slots jsonb, p_now timestamptz) returns timestamptz[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(s.at order by s.at), '{}')
  from (select x::timestamptz as at from jsonb_array_elements_text(coalesce(p_slots, '[]'::jsonb)) x) s
  where s.at > p_now + interval '70 minutes'
    and not exists (select 1 from public.artisan_absences b where b.artisan_id = p_artisan
      and (s.at at time zone 'Europe/Paris')::date between b.starts_on and b.ends_on)
    and not exists (select 1 from app.artisan_busy(p_artisan, s.at, s.at + interval '1 hour') o
      where o.debut < s.at + interval '1 hour' and o.fin > s.at)
$$;

create function app.assistant_still_good(p public.assistant_preparations, p_now timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p.geste
    when 'creneaux' then exists (select 1 from public.requests r where r.id = p.request_id
        and r.artisan_id = p.artisan_id and r.status = 'envoyee' and r.expires_at > p_now)
      and not exists (select 1 from public.chantiers c where c.request_id = p.request_id)
      and not exists (select 1 from public.appointment_proposals x where x.request_id = p.request_id and x.status = 'proposee')
      and (p.statut in ('a_preparer', 'en_cours')
        or cardinality(app.assistant_free_slots(p.artisan_id, p.args -> 'creneaux', p_now)) > 0
        or jsonb_array_length(coalesce(p.args -> 'creneaux', '[]'::jsonb)) = 0)
    when 'relance' then exists (select 1 from public.quotes q join public.chantiers c on c.id = q.chantier_id
      where q.id = p.quote_id and q.artisan_id = p.artisan_id and q.status = 'envoye' and c.status = 'devis_envoye'
        and q.valid_until >= (p_now at time zone 'Europe/Paris')::date
        and coalesce(app.quote_last_reminder(q.id), '-infinity') < p_now - interval '3 days')
    when 'devis' then exists (select 1 from public.quotes q
      where q.id = p.quote_id and q.artisan_id = p.artisan_id and q.status = 'brouillon')
    when 'rappel' then exists (select 1 from public.appointments a join public.chantiers c on c.id = a.chantier_id
      where a.id = p.appointment_id and c.artisan_id = p.artisan_id and a.status = 'planifie' and a.starts_at > p_now)
    when 'nouvelles' then exists (select 1 from public.chantiers c
      where c.id = p.chantier_id and c.artisan_id = p.artisan_id and app.chantier_journal_open(c.status))
    else exists (select 1 from public.chantiers c
      where c.id = p.chantier_id and c.artisan_id = p.artisan_id and not app.conversation_closed(c.status))
  end
$$;

-- ---------------------------------------------------------------------------
-- 7. L'heure du départ
-- ---------------------------------------------------------------------------
-- Le temps d'annuler, puis jamais entre 19 h et 8 h ni le dimanche (Europe/Paris).
create function app.assistant_departure(p_now timestamptz, p_minutes integer) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
  v timestamp := (p_now + make_interval(mins => p_minutes)) at time zone 'Europe/Paris';
begin
  if v::time >= time '19:00' then
    v := v::date + 1 + time '08:00';
  elsif v::time < time '08:00' then
    v := v::date + time '08:00';
  end if;
  if extract(isodow from v) = 7 then
    v := v::date + 1 + time '08:00';
  end if;
  return v at time zone 'Europe/Paris';
end;
$$;

create function app.assistant_schedule(p_id uuid, p_seule boolean) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  p public.assistant_preparations;
  v_at timestamptz;
begin
  update public.assistant_preparations x
  set statut = 'programmee', seule = p_seule, decidee_le = now(), revoir_le = null,
    part_le = app.assistant_departure(now(), coalesce(
      (select s.delai from public.assistant_settings s where s.user_id = x.user_id), 10))
  where x.id = p_id
  returning * into p;
  v_at := p.part_le;
  -- La demande attend le départ, le temps de choisir reste entier.
  if p.geste = 'creneaux' then
    update public.assistant_preparations x set expirait_le = r.expires_at
    from public.requests r where x.id = p_id and r.id = p.request_id and r.expires_at < v_at + interval '1 hour';
    update public.requests set expires_at = v_at + interval '1 hour'
    where id = p.request_id and expires_at < v_at + interval '1 hour';
  end if;
  return v_at;
end;
$$;

-- Fait partir une préparation, à la place de la personne : chaque règle de la base s'applique.
create function app.assistant_depart(p public.assistant_preparations) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_slots timestamptz[];
begin
  if p.geste = 'creneaux' then
    v_slots := app.assistant_free_slots(p.artisan_id, p.args -> 'creneaux', now());
    if cardinality(v_slots) = 0 then
      raise exception 'Ces créneaux ne sont plus libres' using errcode = '22023';
    end if;
    perform public.artisan_propose_slots(p.request_id, v_slots, p.texte);
  elsif p.geste = 'reponse' then
    if jsonb_array_length(coalesce(p.args -> 'jours', '[]'::jsonb)) > 0 then
      perform app.assistant_move_slots(p.chantier_id, p.args -> 'jours');
    end if;
    perform public.send_message(p.chantier_id, p.texte);
  elsif p.geste = 'relance' then
    perform public.artisan_remind_quote(p.quote_id, p.texte);
  elsif p.geste = 'nouvelles' then
    perform public.artisan_add_chantier_message(p.chantier_id, p.texte);
  elsif p.geste = 'rappel' then
    perform app.send_visit_reminder(p.appointment_id);
  else
    raise exception 'Ce geste ne part jamais d''ici' using errcode = '22023';
  end if;
end;
$$;

create function app.send_assistant_preparations(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  p public.assistant_preparations;
  v_claims text := current_setting('request.jwt.claims', true);
  v_count integer := 0;
begin
  for p in
    select * from public.assistant_preparations x
    where x.statut = 'programmee' and x.part_le <= p_now
    order by x.part_le limit 50
    for update skip locked
  loop
    begin
      if not app.assistant_prepares(p.artisan_id) or not app.assistant_still_good(p, p_now) then
        raise exception 'Ce n''est plus d''actualité' using errcode = '22023';
      end if;
      perform set_config('request.jwt.claims', jsonb_build_object('sub', p.user_id, 'role', 'authenticated',
        'app_metadata', jsonb_build_object('role', 'artisan'))::text, true);
      perform set_config('menao.assistant_depart', 'on', true);
      perform app.assistant_depart(p);
      update public.assistant_preparations set statut = 'partie', partie_le = p_now where id = p.id;
      v_count := v_count + 1;
    exception when others then
      -- Rien n'est parti : la personne le sait, avec la raison quand elle est dite pour elle.
      update public.assistant_preparations set statut = 'perimee',
        failure = left(case when sqlstate in ('22023', '42501') then sqlerrm else 'Erreur ' || sqlstate end, 200)
      where id = p.id;
      perform app.assistant_release_request(p);
      perform app.assistant_tell(p.user_id, 'depart', 'Mon message à ' || coalesce(p.view ->> 'client', 'votre client')
        || ' n''est pas parti. ' || case when sqlstate = '22023' then sqlerrm else 'Écrivez-lui depuis la conversation' end);
    end;
    perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
    perform set_config('menao.assistant_depart', '', true);
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. La file, vue de la fonction serveur
-- ---------------------------------------------------------------------------
create function app.kick_assistant_prepare() returns void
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
    url := regexp_replace(v_url, '/notify/?$', '/artisan-prepare'),
    body := jsonb_build_object('action', 'run'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-menao-secret', v_secret),
    timeout_milliseconds := 150000
  );
end;
$$;

-- Chaque minute : ce qui doit partir, puis ce qui attend d'être préparé.
create function app.assistant_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.send_assistant_preparations(now());
  update public.assistant_preparations
  set statut = case when attempts >= 3 then 'echec' else 'a_preparer' end, locked_at = null,
    failure = case when attempts >= 3 then 'indisponible' else failure end
  where statut = 'en_cours' and locked_at < now() - interval '4 minutes';
  if exists (select 1 from public.assistant_preparations where statut = 'a_preparer' and preparer_a <= now()) then
    perform app.kick_assistant_prepare();
  end if;
end;
$$;

create function public.assistant_prepare_claim(p_limit integer) returns table (id uuid, geste text)
language sql security definer set search_path = '' as $$
  update public.assistant_preparations p
  set statut = 'en_cours', locked_at = now(), attempts = p.attempts + 1
  where p.id in (
    select q.id from public.assistant_preparations q
    where q.statut = 'a_preparer' and q.preparer_a <= now()
      -- Une demande à la fois par artisan : la suivante voit les créneaux déjà réservés à la première.
      and (q.geste <> 'creneaux' or not exists (select 1 from public.assistant_preparations o
        where o.artisan_id = q.artisan_id and o.geste = 'creneaux' and o.id <> q.id
          and (o.statut = 'en_cours' or (o.statut = 'a_preparer' and (o.preparer_a, o.id) < (q.preparer_a, q.id)))))
    order by q.preparer_a, q.id
    limit least(greatest(coalesce(p_limit, 1), 1), 10)
    for update skip locked
  )
  returning p.id, p.geste
$$;

create function app.assistant_agenda_rows(p_artisan uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'chantiers', coalesce((select jsonb_agg(jsonb_build_object('chantier_id', c.id, 'status', c.status, 'title', c.title,
        'code_postal', c.code_postal, 'ville_nom', c.ville_nom, 'start_at', c.start_at,
        'visite', (select a.starts_at from public.appointments a where a.chantier_id = c.id and a.status = 'planifie'
          order by a.starts_at desc limit 1),
        'visite_min', (select a.duration_minutes from public.appointments a where a.chantier_id = c.id and a.status = 'planifie'
          order by a.starts_at desc limit 1),
        'equipe', (select coalesce(jsonb_agg(t.user_id), '[]'::jsonb) from public.chantier_assignments t where t.chantier_id = c.id)))
      from public.chantiers c where c.artisan_id = p_artisan
        and c.status not in ('annule', 'devis_refuse', 'cloture')), '[]'::jsonb),
    'travaux', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'chantier_id', w.chantier_id,
        'starts_at', w.starts_at, 'ends_at', w.ends_at))
      from public.chantier_work_slots w join public.chantiers c on c.id = w.chantier_id
      where w.artisan_id = p_artisan and c.status <> 'annule' and w.ends_at > now() - interval '1 day'), '[]'::jsonb),
    'bloques', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'starts_at', b.starts_at, 'ends_at', b.ends_at,
        'label', b.label, 'place', b.place, 'repeat_until', b.repeat_until, 'skipped_dates', b.skipped_dates))
      from public.artisan_blocked_slots b where b.artisan_id = p_artisan
        and (b.ends_at > now() or b.repeat_until >= current_date)), '[]'::jsonb),
    'telephone', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'starts_at', e.starts_at, 'ends_at', e.ends_at))
      from public.artisan_external_busy e where e.artisan_id = p_artisan and e.ends_at > now()), '[]'::jsonb),
    -- Proposés aux clients, ou réservés par ce qui est prêt ou va partir.
    'proposes', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'request_id', x.request_id, 'slots', x.slots))
      from (
        select ap.id, ap.request_id, to_jsonb(ap.slots) as slots from public.appointment_proposals ap
        where ap.artisan_id = p_artisan and ap.status = 'proposee' and ap.created_at > now() - interval '14 days'
        union all
        select o.id, o.request_id, o.args -> 'creneaux' from public.assistant_preparations o
        where o.artisan_id = p_artisan and o.geste = 'creneaux' and o.statut in ('prete', 'programmee')
          and jsonb_typeof(o.args -> 'creneaux') = 'array') x), '[]'::jsonb),
    'horaires', coalesce((select jsonb_agg(jsonb_build_object('weekday', h.weekday,
        'start', to_char(h.start_time, 'HH24:MI'), 'end', to_char(h.end_time, 'HH24:MI')))
      from public.artisan_hours h where h.artisan_id = p_artisan), '[]'::jsonb),
    'absences', coalesce((select jsonb_agg(jsonb_build_object('starts_on', b.starts_on, 'ends_on', b.ends_on))
      from public.artisan_absences b where b.artisan_id = p_artisan and b.ends_on >= current_date), '[]'::jsonb))
$$;

create function app.assistant_quote_lines(p_quote uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('type', l.type, 'designation', l.designation, 'description', l.description,
    'quantityMilli', l.quantity_milli, 'unit', l.unit, 'unitPriceHtCents', l.unit_price_ht_cents,
    'vatRateBp', l.vat_rate_bp, 'isOption', l.is_option) order by l.position), '[]'::jsonb)
  from public.quote_lines l where l.quote_id = p_quote
$$;

-- Tout ce qu'il faut pour préparer ce geste, et rien d'autre. Coordonnées masquées.
create function app.assistant_context(p public.assistant_preparations) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.chantiers;
  v jsonb;
begin
  v := jsonb_build_object(
    'geste', p.geste, 'chantier_id', p.chantier_id, 'quote_id', p.quote_id,
    'bonne', app.assistant_still_good(p, now()),
    'prenom', (select x.first_name from public.profiles x where x.user_id = p.user_id),
    'entreprise', (select concat_ws(', ', app.artisan_display_name(a.id), nullif(btrim(a.raison_sociale), app.artisan_display_name(a.id)))
      from public.artisans a where a.id = p.artisan_id),
    'memoire', coalesce((select jsonb_agg(m.body) from (
      select n.body from public.assistant_notes n
      where n.user_id = p.user_id and n.artisan_id = p.artisan_id
        and (n.chantier_id = p.chantier_id
          or n.client_id = (select k.client_id from public.chantiers k where k.id = p.chantier_id)
          or (n.chantier_id is null and n.client_id is null))
      order by n.updated_at desc limit 40) m), '[]'::jsonb));

  if p.geste = 'creneaux' then
    return v || (
      select jsonb_build_object(
        'client', cp.first_name, 'metier', t.label,
        'description', app.scrub_contacts(coalesce(pr.artisan_brief, pr.summary, pr.description)),
        'message', app.scrub_contacts(r.message),
        'ville', pr.ville_nom, 'urgence', pr.urgence, 'budget', pr.budget, 'hors_zone', r.hors_zone,
        'date_mode', pr.date_mode, 'date_souhaitee', pr.date_souhaitee,
        'size_min_cents', pr.size_min_cents, 'size_max_cents', pr.size_max_cents,
        'annee', pr.logement ->> 'annee_construction',
        'km', round(extensions.st_distance(a.base_location, coalesce(pr.ville_location, pr.location)) / 1000)::int,
        'job_min_cents', a.job_min_cents, 'job_max_cents', a.job_max_cents,
        'signes', coalesce((select jsonb_agg(s.total_ttc_cents) from (
          select q.total_ttc_cents from public.quotes q
          join public.chantiers sc on sc.id = q.chantier_id
          join public.requests sr on sr.id = sc.request_id
          join public.projects sp on sp.id = sr.project_id
          where q.artisan_id = a.id and q.status = 'signe' and sp.trade_code = pr.trade_code
          order by q.signed_at desc nulls last limit 5) s), '[]'::jsonb),
        'agenda', app.assistant_agenda_rows(a.id))
      from public.requests r
      join public.projects pr on pr.id = r.project_id
      join public.artisans a on a.id = r.artisan_id
      left join public.trades t on t.code = pr.trade_code
      left join public.profiles cp on cp.user_id = r.particulier_id
      where r.id = p.request_id);
  end if;

  select * into c from public.chantiers where id = p.chantier_id;
  v := v || jsonb_build_object(
    'client', app.assistant_client_name(c), 'titre', c.title, 'statut', c.status,
    'compte', c.particulier_id is not null,
    'telephone', (select k.phone from public.clients k where k.id = c.client_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('client', m.author_id = c.particulier_id, 'genre', m.kind,
        'texte', app.scrub_contacts(m.body), 'le', m.created_at) order by m.created_at)
      from (select * from public.messages x where x.chantier_id = c.id and x.hidden_at is null
        order by x.created_at desc limit 20) m), '[]'::jsonb));
  if p.geste = 'reponse' then
    return v || jsonb_build_object(
      'agenda', app.assistant_agenda_rows(p.artisan_id),
      'devis', (select jsonb_build_object('statut', q.status, 'total_ttc_cents', q.total_ttc_cents, 'envoye_le', q.sent_at,
          'valable', q.valid_until, 'duree', q.duration_days, 'debut', q.start_date, 'lignes', app.assistant_quote_lines(q.id))
        from public.quotes q where q.chantier_id = c.id and q.status in ('envoye', 'signe')
        order by q.version desc limit 1));
  end if;
  return v || (
    select jsonb_build_object(
      'total_ttc_cents', q.total_ttc_cents, 'envoye_le', q.sent_at, 'valable', q.valid_until,
      'lignes', app.assistant_quote_lines(q.id),
      'relances', (select count(*) from public.notifications n where n.type in ('devis_relance', 'devis_client')
        and n.data ->> 'quote_id' = q.id::text and n.data ->> 'moment' = 'sans_reponse'),
      'description', app.scrub_contacts((select coalesce(pr.artisan_brief, pr.summary) from public.requests r
        join public.projects pr on pr.id = r.project_id where r.id = c.request_id)),
      'annee', (select pr.logement ->> 'annee_construction' from public.requests r
        join public.projects pr on pr.id = r.project_id where r.id = c.request_id),
      'note', q.note,
      'anciens', case when p.geste = 'devis' then coalesce((select jsonb_agg(jsonb_build_object(
          'sentOn', (o.sent_at at time zone 'Europe/Paris')::date, 'lines', app.assistant_quote_lines(o.id)))
        from (select * from public.quotes x where x.artisan_id = p.artisan_id and x.sent_at is not null
          and x.chantier_id <> c.id order by x.sent_at desc limit 30) o), '[]'::jsonb) end)
    from public.quotes q where q.id = p.quote_id);
end;
$$;

create function public.assistant_prepare_context(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.assistant_context(p) from public.assistant_preparations p where p.id = p_id
$$;

-- « Relire » depuis le devis : le même contexte, sans préparation.
create function public.quote_review_context(p_quote_id uuid, p_artisan_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.assistant_preparations;
begin
  select q.artisan_id, a.user_id, q.id, q.chantier_id, 'devis', 'en_cours'
  into p.artisan_id, p.user_id, p.quote_id, p.chantier_id, p.geste, p.statut
  from public.quotes q join public.artisans a on a.id = q.artisan_id
  where q.id = p_quote_id and q.artisan_id = p_artisan_id and q.status = 'brouillon';
  if not found or not app.assistant_prepares(p_artisan_id) then
    return null;
  end if;
  return app.assistant_context(p);
end;
$$;

-- Ce que la fonction serveur a préparé. `p_result` : vue, texte, args, autonome ; null : rien à dire.
create function public.assistant_prepare_finish(p_id uuid, p_result jsonb, p_failure text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.assistant_preparations;
  v_at timestamptz;
begin
  select * into p from public.assistant_preparations where id = p_id for update;
  -- Entre-temps, le client a réécrit ou l'artisan a répondu.
  if not found or p.statut <> 'en_cours' then
    return;
  end if;
  if p_failure is not null then
    update public.assistant_preparations set locked_at = null, failure = left(p_failure, 200),
      statut = case when p.attempts < 3 then 'a_preparer' else 'echec' end, preparer_a = now() + interval '2 minutes'
    where id = p_id;
    return;
  end if;
  if p_result is null then
    update public.assistant_preparations set statut = 'perimee', locked_at = null, failure = 'rien' where id = p_id;
    return;
  end if;
  update public.assistant_preparations set statut = 'prete', locked_at = null, failure = null, prete_le = now(),
    view = p_result -> 'view', texte = nullif(btrim(p_result ->> 'texte'), ''), args = coalesce(p_result -> 'args', '{}'::jsonb),
    -- Jamais seule vers un client sans compte MENAO, ni pour un devis, ni quand des travaux bougent.
    autonome = coalesce((p_result ->> 'autonome')::boolean, false) and p.geste <> 'devis'
      and not coalesce(p_result -> 'args', '{}'::jsonb) ? 'jours'
      and (p.chantier_id is null or exists (select 1 from public.chantiers c
        where c.id = p.chantier_id and c.particulier_id is not null))
  where id = p_id returning * into p;
  if p.autonome and app.assistant_trusts(p.user_id, p.geste) then
    v_at := app.assistant_schedule(p_id, true);
    perform app.assistant_tell(p.user_id, 'seule', case p.geste
        when 'creneaux' then 'Je propose des créneaux à ' when 'relance' then 'Je relance ' else 'Je réponds à ' end
      || coalesce(p.view ->> 'client', 'votre client') || ', départ '
      || case when v_at < now() + interval '1 hour' then 'dans ' || ceil(extract(epoch from v_at - now()) / 60)::int || ' min'
         else 'à ' || app.assistant_clock(v_at) end || '. Touchez pour voir ou arrêter.');
  end if;
end;
$$;

-- Points d'une relecture ; « Laisser » reste tant que le point est le même.
create function public.save_quote_review(p_quote uuid, p_empreinte text, p_points jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.quote_reviews (quote_id, artisan_id, empreinte, points)
  select q.id, q.artisan_id, p_empreinte, p_points from public.quotes q where q.id = p_quote
  on conflict (quote_id) do update set empreinte = excluded.empreinte, points = excluded.points, relu_le = now()
$$;

-- ---------------------------------------------------------------------------
-- 9. Ce que fait l'artisan
-- ---------------------------------------------------------------------------
create function app.assistant_owner() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
begin
  if v_artisan is null then
    raise exception 'Réservé au patron de l''entreprise' using errcode = '42501';
  end if;
  return v_artisan;
end;
$$;

create function app.my_preparation(p_id uuid) returns public.assistant_preparations
language plpgsql security definer set search_path = '' as $$
declare
  p public.assistant_preparations;
  v_artisan uuid := app.assistant_owner();
begin
  select * into p from public.assistant_preparations x
  where x.id = p_id and x.user_id = (select auth.uid()) and x.artisan_id = v_artisan
  for update;
  if not found then
    raise exception 'Préparation introuvable' using errcode = '42501';
  end if;
  return p;
end;
$$;

-- « Je m'en occupe ? » : dix accords de suite, sans une retouche, depuis le dernier « Non merci ».
create function app.assistant_offer(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with reglage as (select s.refus from public.assistant_settings s where s.user_id = p_user),
  choix as (
    select p.geste, p.decidee_le, p.statut in ('programmee', 'partie') and not p.modifiee as bon
    from public.assistant_preparations p
    where p.user_id = p_user and p.decidee_le is not null and not p.seule and (p.autonome or p.statut = 'ecartee')
      and p.decidee_le > coalesce(((select refus from reglage) ->> p.geste)::timestamptz, '-infinity')
  ),
  suite as (
    select c.geste, count(*) as nombre, max(c.decidee_le) as dernier from choix c
    where c.bon and c.decidee_le > coalesce((select max(x.decidee_le) from choix x where x.geste = c.geste and not x.bon), '-infinity')
    group by c.geste
  )
  select jsonb_build_object('geste', s.geste, 'nombre', s.nombre) from suite s
  where s.nombre >= 10 and app.setting_enabled('manon_fait_seule') and not app.assistant_trusts(p_user, s.geste)
  order by s.dernier desc limit 1
$$;

create function public.my_assistant_board() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.my_owned_artisan_id();
  v_day timestamptz := ((now() at time zone 'Europe/Paris')::date)::timestamp at time zone 'Europe/Paris';
begin
  -- L'équipe garde la discussion ; ce qui part au nom de l'entreprise reste au patron.
  if v_artisan is null then
    return null;
  end if;
  return jsonb_build_object(
    'pretes', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'geste', p.geste, 'statut', p.statut,
        'view', case when p.geste = 'creneaux' and p.view ? 'creneaux' then p.view || jsonb_build_object('creneaux', (
            select coalesce(jsonb_agg(s order by s ->> 'debut'), '[]'::jsonb) from jsonb_array_elements(p.view -> 'creneaux') s
            where (s ->> 'debut')::timestamptz = any (app.assistant_free_slots(p.artisan_id, p.args -> 'creneaux', now()))))
          else p.view end,
        'texte', p.texte, 'seule', false, 'demande', p.request_id, 'chantier', p.chantier_id)
      order by array_position(array['reponse', 'creneaux', 'rappel', 'nouvelles', 'relance', 'devis'], p.geste), p.prete_le)
      from public.assistant_preparations p
      where p.user_id = v_user and p.artisan_id = v_artisan and p.statut = 'prete'
        and coalesce(p.revoir_le, '-infinity') <= now() and app.assistant_still_good(p, now())), '[]'::jsonb),
    'partent', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'geste', p.geste, 'statut', p.statut, 'view', p.view,
        'texte', p.texte, 'seule', p.seule, 'le', p.part_le, 'depuis', p.decidee_le, 'demande', p.request_id, 'chantier', p.chantier_id)
      order by p.part_le)
      from public.assistant_preparations p
      where p.user_id = v_user and p.artisan_id = v_artisan and p.statut = 'programmee'), '[]'::jsonb),
    'faites', coalesce((select jsonb_agg(x.j order by x.le desc) from (
      select p.partie_le as le, jsonb_build_object('id', p.id, 'geste', p.geste, 'statut', 'partie', 'view', p.view - 'raisons',
        'texte', p.texte, 'seule', p.seule, 'le', p.partie_le, 'demande', p.request_id, 'chantier', p.chantier_id) as j
      from public.assistant_preparations p
      where p.user_id = v_user and p.artisan_id = v_artisan and p.statut = 'partie' and p.partie_le >= v_day
      union all
      select p.prete_le, jsonb_build_object('id', p.id, 'geste', 'devis', 'statut', 'partie', 'view', p.view, 'seule', false,
        'le', p.prete_le, 'chantier', p.chantier_id)
      from public.assistant_preparations p
      where p.user_id = v_user and p.artisan_id = v_artisan and p.geste = 'devis' and p.prete_le >= v_day
      union all
      select a.done_at, jsonb_build_object('id', a.id, 'geste', 'retard', 'statut', 'partie',
        'view', jsonb_build_object('de', '', 'dit', '', 'titre', coalesce(a.view ->> 'fait', a.view ->> 'titre')),
        'seule', a.seule, 'le', a.done_at, 'chantier', a.args ->> 'chantier_id')
      from public.assistant_actions a
      where a.user_id = v_user and a.artisan_id = v_artisan and a.kind = 'en_route' and a.status = 'faite' and a.done_at >= v_day
      order by 1 desc limit 40) x), '[]'::jsonb),
    'matin', (select min(m.created_at) from public.assistant_messages m
      where m.user_id = v_user and m.artisan_id = v_artisan and m.moment = 'matin' and m.created_at >= v_day),
    'proposition', app.assistant_offer(v_user));
end;
$$;

-- Accord : part après le temps d'annuler. Texte corrigé ou créneau retiré : c'est retenu.
create function public.assistant_preparation_go(p_id uuid, p_text text default null, p_slots timestamptz[] default null)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  p public.assistant_preparations := app.my_preparation(p_id);
  v_text text := nullif(btrim(p_text), '');
  v_slots jsonb;
begin
  if p.statut = 'programmee' then
    return p.part_le;
  end if;
  if p.statut <> 'prete' or not app.assistant_still_good(p, now()) then
    raise exception 'Ce n''est plus d''actualité' using errcode = '22023';
  end if;
  if p.geste = 'devis' then
    raise exception 'Vérifiez ce devis, puis envoyez-le depuis sa page' using errcode = '22023';
  end if;
  if p.view ? 'sms' then
    raise exception 'Ce message part de votre téléphone' using errcode = '22023';
  end if;
  if p.geste = 'creneaux' then
    -- Seulement parmi ceux qu'elle a vérifiés.
    select coalesce(jsonb_agg(x order by x::timestamptz), '[]'::jsonb) into v_slots
    from jsonb_array_elements_text(p.args -> 'creneaux') x
    where x::timestamptz = any (app.assistant_free_slots(p.artisan_id, p.args -> 'creneaux', now()))
      -- Déjà promis à un autre client dans un envoi qui attend son heure.
      and not exists (select 1 from public.assistant_preparations o where o.artisan_id = p.artisan_id and o.id <> p.id
        and o.geste = 'creneaux' and o.statut = 'programmee' and o.args -> 'creneaux' @> to_jsonb(x))
      and (p_slots is null or x::timestamptz = any (p_slots));
    if jsonb_array_length(v_slots) = 0 then
      raise exception 'Choisissez au moins un créneau libre' using errcode = '22023';
    end if;
  end if;
  if coalesce(char_length(v_text), 0) > (case when p.geste in ('creneaux', 'relance') then 1000 else 2000 end) then
    raise exception 'Ce message est trop long' using errcode = '22023';
  end if;
  update public.assistant_preparations set
    modifiee = coalesce(v_text <> p.texte, false)
      or coalesce(cardinality(p_slots) < jsonb_array_length(p.args -> 'creneaux'), false),
    texte = coalesce(v_text, p.texte),
    args = case when v_slots is null then p.args else p.args || jsonb_build_object('creneaux', v_slots) end
  where id = p_id;
  return app.assistant_schedule(p_id, false);
end;
$$;

-- Arrêté avant le départ. Accordé par l'artisan : il le retrouve dans la pile. Fait seule : écarté.
create function public.assistant_preparation_cancel(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.assistant_preparations := app.my_preparation(p_id);
begin
  if p.statut in ('annulee', 'prete') then
    return;
  end if;
  if p.statut <> 'programmee' then
    raise exception 'Trop tard : c''est déjà parti' using errcode = '22023';
  end if;
  perform app.assistant_release_request(p);
  update public.assistant_preparations set part_le = null, expirait_le = null,
    statut = case when p.seule or p.view = '{}'::jsonb or p.args ? 'ecrit' then 'annulee' else 'prete' end,
    decidee_le = case when p.seule then p.decidee_le end
  where id = p_id;
end;
$$;

-- « Plus tard » : représenté demain matin.
create function public.assistant_preparation_later(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.assistant_preparations := app.my_preparation(p_id);
begin
  update public.assistant_preparations
  set revoir_le = ((now() at time zone 'Europe/Paris')::date + 1 + time '06:00') at time zone 'Europe/Paris'
  where id = p.id and statut = 'prete';
end;
$$;

create function public.assistant_preparation_drop(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.assistant_preparations := app.my_preparation(p_id);
begin
  update public.assistant_preparations set statut = 'ecartee', decidee_le = now() where id = p.id and statut = 'prete';
end;
$$;

-- Client sans compte : le SMS est parti du téléphone de l'artisan.
create function public.assistant_preparation_sent(p_id uuid, p_text text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.assistant_preparations := app.my_preparation(p_id);
begin
  if not p.view ? 'sms' then
    raise exception 'Ce message part de MENAO' using errcode = '22023';
  end if;
  update public.assistant_preparations set statut = 'partie', partie_le = now(), decidee_le = now(),
    texte = coalesce(nullif(left(btrim(p_text), 2000), ''), p.texte)
  where id = p.id and statut = 'prete';
end;
$$;

-- Question tirée de la relecture d'un devis : même chemin, même temps pour annuler.
create function public.assistant_write_client(p_chantier_id uuid, p_text text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_owner();
  v_text text := nullif(btrim(p_text), '');
  c public.chantiers;
  v_id uuid;
begin
  select * into c from public.chantiers where id = p_chantier_id and artisan_id = v_artisan;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if c.particulier_id is null or app.conversation_closed(c.status) then
    raise exception 'Pas de conversation MENAO avec ce client' using errcode = '22023';
  end if;
  if v_text is null or char_length(v_text) > 2000 then
    raise exception 'Votre message doit compter entre 1 et 2 000 caractères' using errcode = '22023';
  end if;
  insert into public.assistant_preparations (artisan_id, user_id, geste, source, statut, chantier_id, texte, args, view, prete_le)
  values (v_artisan, (select auth.uid()), 'reponse', 'question:' || c.id, 'prete', c.id, v_text, '{"ecrit": true}'::jsonb,
    jsonb_build_object('de', 'Question', 'titre', c.title, 'dit', '', 'client', app.assistant_client_name(c)), now())
  on conflict (artisan_id, source) where statut in ('a_preparer', 'en_cours', 'prete', 'programmee') do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'Une question est déjà prête à partir' using errcode = '22023';
  end if;
  return jsonb_build_object('id', v_id, 'le', app.assistant_schedule(v_id, false));
end;
$$;

create function public.set_assistant_trust(p_geste text, p_seule boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_owner();
  r public.assistant_preparations;
begin
  if p_seule is null or not coalesce(p_geste = any (app.assistant_gestures()), false) then
    raise exception 'Réglage inconnu' using errcode = '22023';
  end if;
  if p_seule and p_geste <> 'rappel' and not app.setting_enabled('manon_fait_seule') then
    raise exception 'Ce réglage arrive bientôt' using errcode = '22023';
  end if;
  insert into public.assistant_settings (user_id, artisan_id, confiance)
  values ((select auth.uid()), v_artisan, jsonb_build_object(p_geste, p_seule))
  on conflict (user_id) do update set confiance = assistant_settings.confiance || excluded.confiance, updated_at = now();
  -- Main reprise : ce qu'elle allait envoyer seule attend de nouveau un accord.
  if not p_seule then
    for r in select * from public.assistant_preparations x
      where x.user_id = (select auth.uid()) and x.geste = p_geste and x.seule and x.statut = 'programmee' for update
    loop
      perform app.assistant_release_request(r);
      update public.assistant_preparations set statut = 'prete', seule = false, part_le = null, decidee_le = null,
        expirait_le = null where id = r.id;
    end loop;
  end if;
end;
$$;

create function public.set_assistant_delay(p_minutes integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_owner();
begin
  if p_minutes is null or p_minutes not in (2, 10, 30) then
    raise exception 'Choisissez 2, 10 ou 30 minutes' using errcode = '22023';
  end if;
  insert into public.assistant_settings (user_id, artisan_id, delai) values ((select auth.uid()), v_artisan, p_minutes)
  on conflict (user_id) do update set delai = excluded.delai, updated_at = now();
end;
$$;

create function public.assistant_trust_later(p_geste text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_owner();
begin
  if not coalesce(p_geste = any (app.assistant_gestures()), false) then
    raise exception 'Réglage inconnu' using errcode = '22023';
  end if;
  insert into public.assistant_settings (user_id, artisan_id, refus)
  values ((select auth.uid()), v_artisan, jsonb_build_object(p_geste, now()))
  on conflict (user_id) do update set refus = assistant_settings.refus || excluded.refus, updated_at = now();
end;
$$;

create function public.leave_quote_point(p_quote_id uuid, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_owner();
begin
  if coalesce(char_length(p_key) not between 1 and 200, true)
    or not exists (select 1 from public.quotes q where q.id = p_quote_id and q.artisan_id = v_artisan) then
    raise exception 'Devis introuvable' using errcode = '42501';
  end if;
  insert into public.quote_reviews (quote_id, artisan_id, empreinte, laisses) values (p_quote_id, v_artisan, '-', array[p_key])
  on conflict (quote_id) do update set laisses = (
    select array_agg(k) from (select distinct k from unnest(quote_reviews.laisses || p_key) k limit 60) x);
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Dans la discussion : retard et nouvelles du chantier
-- ---------------------------------------------------------------------------
alter table public.assistant_actions add column seule boolean not null default false;

-- Geste de la discussion que l'artisan lui a confié : le retard part aussitôt (chaque minute compte),
-- les nouvelles attendent le temps d'annuler. `null` : elle demande, comme avant.
create function public.assistant_trust_action(p_action_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a public.assistant_actions;
  c public.chantiers;
  v_artisan uuid := app.my_owned_artisan_id();
  v_done jsonb;
  v_id uuid;
  v_at timestamptz;
begin
  select * into a from public.assistant_actions
  where id = p_action_id and user_id = (select auth.uid()) and artisan_id = v_artisan for update;
  if not found or a.status <> 'a_confirmer'
    or not app.assistant_trusts(a.user_id, case a.kind when 'en_route' then 'retard' when 'journal_client' then 'nouvelles' else '-' end) then
    return null;
  end if;
  select * into c from public.chantiers where id = (a.args ->> 'chantier_id')::uuid and artisan_id = v_artisan;
  if c.particulier_id is null then
    return null;
  end if;
  if a.kind = 'en_route' then
    v_done := public.assistant_run_action(a.id);
    update public.assistant_actions set seule = true where id = a.id;
    return v_done;
  end if;
  if not app.chantier_journal_open(c.status) then
    return null;
  end if;
  insert into public.assistant_preparations (artisan_id, user_id, geste, source, statut, chantier_id, texte, view, autonome, prete_le)
  values (v_artisan, a.user_id, 'nouvelles', 'nouvelles:' || a.id, 'prete', c.id, a.args ->> 'texte',
    jsonb_build_object('de', 'Nouvelles', 'titre', c.title, 'dit', '', 'client', app.assistant_client_name(c)), true, now())
  returning id into v_id;
  v_at := app.assistant_schedule(v_id, true);
  update public.assistant_actions set status = 'faite', seule = true, done_at = now(),
    undo = jsonb_build_object('preparation', v_id),
    view = view || jsonb_build_object('fait', 'Nouvelles du chantier pour ' || app.assistant_client_name(c) || ', départ '
      || case when v_at < now() + interval '1 hour' then 'dans ' || ceil(extract(epoch from v_at - now()) / 60)::int || ' min'
         else 'à ' || app.assistant_clock(v_at) end)
  where id = a.id returning * into a;
  return jsonb_build_object('status', 'faite', 'reversible', true, 'fait', a.view -> 'fait');
end;
$$;

do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('app.assistant_undo(text, jsonb)'::regprocedure);
  v_new text := pg_catalog.replace(v_def, 'if p_kind = ''note_carnet'' then', 'if p_undo ? ''preparation'' then
    perform public.assistant_preparation_cancel((p_undo ->> ''preparation'')::uuid);
  elsif p_kind = ''note_carnet'' then');
begin
  if v_new = v_def then
    raise exception 'assistant_undo : ligne de repère introuvable';
  end if;
  execute v_new;
end;
$do$;

-- Point du matin : ce qui attend déjà dans la pile n'y revient pas.
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('app.assistant_due_reminders(uuid, timestamptz)'::regprocedure);
  v_line text := 'and (c.client_id is null or k.email is not null)';
begin
  if pg_catalog.strpos(v_def, v_line) = 0 then
    raise exception 'assistant_due_reminders : ligne de repère introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_line, v_line || '
      and not exists (select 1 from public.assistant_preparations y
        where y.quote_id = q.id and y.geste = ''relance'' and y.created_at > p_now - interval ''7 days'')');
end;
$do$;

-- ---------------------------------------------------------------------------
-- 11. Ménage, tâches et droits
-- ---------------------------------------------------------------------------
create or replace function app.purge_assistant() returns void
language sql security definer set search_path = '' as $$
  delete from public.assistant_messages where created_at < now() - interval '90 days';
  delete from public.assistant_reminders where sent_at < now() - interval '90 days';
  delete from public.assistant_usage where month < app.paris_month(now() - interval '90 days');
  delete from public.assistant_preparations where created_at < now() - interval '90 days' and statut <> 'programmee';
$$;

alter table public.ai_runs drop constraint ai_runs_function_name_check;
alter table public.ai_runs add constraint ai_runs_function_name_check
  check (function_name in (
    'analyze-need', 'transcribe', 'quote-from-voice', 'read-document', 'suggest-need',
    'describe-photo', 'read-expense', 'pro-assistant', 'client-assistant', 'commercial-copilot',
    'voice-assistant', 'artisan-assistant', 'read-dpgf', 'read-plan', 'read-catalog', 'plan-chat',
    'quote-draft', 'artisan-agent', 'quote-note', 'agent-memory', 'artisan-prepare'
  ));

select cron.schedule('menao-manon-prepare', '* * * * *', 'select app.assistant_tick()');
select cron.schedule('menao-manon-balayage', '7 * * * *', 'select app.assistant_sweep()');

revoke all on function app.assistant_gestures(), app.assistant_trusts(uuid, text), app.assistant_settings_of(uuid),
  app.send_visit_reminder(uuid), app.visit_reminder_view(uuid), app.assistant_prepares(uuid),
  app.assistant_prepare(uuid, text, text, timestamptz, uuid, uuid, uuid), app.assistant_tell(uuid, text, text),
  app.assistant_release_request(public.assistant_preparations), app.assistant_expire(uuid, text[], text),
  app.assistant_wake_request(), app.assistant_wake_message(), app.assistant_sweep(timestamptz),
  app.assistant_free_slots(uuid, jsonb, timestamptz), app.assistant_still_good(public.assistant_preparations, timestamptz),
  app.assistant_departure(timestamptz, integer), app.assistant_schedule(uuid, boolean),
  app.assistant_depart(public.assistant_preparations), app.send_assistant_preparations(timestamptz),
  app.kick_assistant_prepare(), app.assistant_tick(), app.assistant_agenda_rows(uuid), app.assistant_quote_lines(uuid),
  app.assistant_context(public.assistant_preparations), app.assistant_owner(), app.my_preparation(uuid), app.assistant_offer(uuid) from public, anon, authenticated;
revoke all on function public.assistant_prepare_claim(integer), public.assistant_prepare_context(uuid),
  public.assistant_prepare_finish(uuid, jsonb, text), public.save_quote_review(uuid, text, jsonb), public.quote_review_context(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.assistant_prepare_claim(integer), public.assistant_prepare_context(uuid),
  public.assistant_prepare_finish(uuid, jsonb, text), public.save_quote_review(uuid, text, jsonb), public.quote_review_context(uuid, uuid) to service_role;
revoke all on function public.my_assistant_board(), public.assistant_preparation_go(uuid, text, timestamptz[]),
  public.assistant_preparation_cancel(uuid), public.assistant_preparation_later(uuid),
  public.assistant_preparation_drop(uuid), public.assistant_preparation_sent(uuid, text),
  public.assistant_write_client(uuid, text), public.set_assistant_trust(text, boolean),
  public.set_assistant_delay(integer), public.assistant_trust_later(text), public.leave_quote_point(uuid, text),
  public.assistant_trust_action(uuid) from public, anon;
grant execute on function public.my_assistant_board(), public.assistant_preparation_go(uuid, text, timestamptz[]),
  public.assistant_preparation_cancel(uuid), public.assistant_preparation_later(uuid),
  public.assistant_preparation_drop(uuid), public.assistant_preparation_sent(uuid, text),
  public.assistant_write_client(uuid, text), public.set_assistant_trust(text, boolean),
  public.set_assistant_delay(integer), public.assistant_trust_later(text), public.leave_quote_point(uuid, text),
  public.assistant_trust_action(uuid) to authenticated;
