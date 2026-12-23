-- Bloquer une personne (F-344, ADR 0527).
--
-- Le blocage vaut entre un particulier et une entreprise (pas un salarié), dans toutes leurs
-- conversations. Chaque côté gère le sien : pour l'entreprise, le patron ou un chef. Tant qu'il
-- existe d'un côté ou de l'autre :
--   - aucun message ne passe, dans les deux sens (texte, photo, vocal, créneaux) ;
--   - l'artisan n'est plus proposé au particulier et ne reçoit plus ses demandes.
-- Le chantier continue : devis, paiements, documents, rendez-vous, photos du suivi, avis, litiges.

create table public.conversation_blocks (
  id uuid primary key default gen_random_uuid(),
  particulier_id uuid not null references auth.users (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  -- Côté qui a bloqué l'autre.
  blocked_by text not null check (blocked_by in ('particulier', 'artisan')),
  -- Personne qui a bloqué (patron ou chef côté entreprise).
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (particulier_id, artisan_id, blocked_by)
);
create index conversation_blocks_artisan_idx on public.conversation_blocks (artisan_id);

alter table public.conversation_blocks enable row level security;
revoke all on public.conversation_blocks from anon, authenticated;
grant select on public.conversation_blocks to authenticated;
-- Chacun ne lit que ses propres blocages : la personne bloquée ne voit pas celui de l'autre.
-- Écritures par set_conversation_block seulement.
create policy "conversation_blocks : lecture par le côté qui a bloqué ou l'équipe MENAO"
  on public.conversation_blocks for select to authenticated
  using (
    (blocked_by = 'particulier' and particulier_id = (select auth.uid()))
    or (blocked_by = 'artisan' and artisan_id = (select app.my_manager_artisan_id()))
    or (select app.is_staff())
  );

-- Blocage en cours entre ces deux parties, d'un côté ou de l'autre.
create function app.parties_blocked(p_particulier_id uuid, p_artisan_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversation_blocks b
    where b.particulier_id = p_particulier_id and b.artisan_id = p_artisan_id
  )
$$;
revoke execute on function app.parties_blocked(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Bloquer, débloquer, état d'une conversation
-- ---------------------------------------------------------------------------
create function public.set_conversation_block(p_chantier_id uuid, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
  v_side text;
begin
  select * into c from public.chantiers
  where id = p_chantier_id
    and (particulier_id = auth.uid()
         or (artisan_id = app.my_artisan_id() and app.can_see_chantier(id, artisan_id)));
  if not found then
    raise exception 'Conversation introuvable' using errcode = '42501';
  end if;
  if c.particulier_id is null then
    raise exception 'Ce client n''a pas de compte MENAO' using errcode = '22023';
  end if;
  if c.particulier_id = auth.uid() then
    v_side := 'particulier';
  elsif c.artisan_id = app.my_manager_artisan_id() then
    v_side := 'artisan';
  else
    raise exception 'Seul le responsable de l''entreprise peut bloquer ou débloquer un client'
      using errcode = '42501';
  end if;
  if coalesce(p_blocked, false) then
    insert into public.conversation_blocks (particulier_id, artisan_id, blocked_by, created_by)
    values (c.particulier_id, c.artisan_id, v_side, auth.uid())
    on conflict (particulier_id, artisan_id, blocked_by) do nothing;
  else
    delete from public.conversation_blocks
    where particulier_id = c.particulier_id and artisan_id = c.artisan_id and blocked_by = v_side;
  end if;
end;
$$;
revoke execute on function public.set_conversation_block(uuid, boolean) from public, anon;
grant execute on function public.set_conversation_block(uuid, boolean) to authenticated;

-- État vu par une partie du chantier : écriture bloquée, bloquée par son propre côté, droit de
-- bloquer. La personne bloquée sait qu'elle ne peut plus écrire, sans mention du blocage.
create function public.conversation_block_state(p_chantier_id uuid)
returns table (blocked boolean, blocked_by_me boolean, can_block boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    app.parties_blocked(c.particulier_id, c.artisan_id),
    exists (
      select 1 from public.conversation_blocks b
      where b.particulier_id = c.particulier_id and b.artisan_id = c.artisan_id
        and b.blocked_by = case when c.particulier_id = auth.uid() then 'particulier' else 'artisan' end
    ),
    c.particulier_id is not null
      and coalesce(c.particulier_id = auth.uid() or c.artisan_id = app.my_manager_artisan_id(), false)
  from public.chantiers c
  where c.id = p_chantier_id
    and (c.particulier_id = auth.uid()
         or (c.artisan_id = app.my_artisan_id() and app.can_see_chantier(c.id, c.artisan_id)))
$$;
revoke execute on function public.conversation_block_state(uuid) from public, anon;
grant execute on function public.conversation_block_state(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Verrous de la base
-- ---------------------------------------------------------------------------
-- Tous les messages passent ici, quelle que soit la fonction qui les écrit. Le choix d'un créneau
-- est une réponse dans la conversation : refusé lui aussi.
create function app.guard_blocked_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.chantiers c
    where c.id = new.chantier_id and app.parties_blocked(c.particulier_id, c.artisan_id)
  ) then
    raise exception 'Vous ne pouvez plus écrire dans cette conversation' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke execute on function app.guard_blocked_message() from public, anon, authenticated;
create trigger messages_blocked
  before insert or update of chosen_slot on public.messages
  for each row execute function app.guard_blocked_message();

-- Journal du chantier : le texte libre de l'artisan arrive chez le particulier, comme un message.
-- Refusé si le particulier a bloqué l'entreprise ; les photos du suivi restent possibles.
create function app.guard_blocked_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.chantiers c
    join public.conversation_blocks b
      on b.particulier_id = c.particulier_id and b.artisan_id = c.artisan_id
    where c.id = new.chantier_id and b.blocked_by = 'particulier'
  ) then
    raise exception 'Vous ne pouvez plus écrire à ce client' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke execute on function app.guard_blocked_update() from public, anon, authenticated;
create trigger chantier_updates_blocked
  before insert on public.chantier_updates
  for each row when (new.kind = 'message') execute function app.guard_blocked_update();

-- Nouvelle demande de travaux entre deux parties bloquées.
create function app.guard_blocked_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.conversation_blocks b
    where b.particulier_id = new.particulier_id and b.artisan_id = new.artisan_id
      and b.blocked_by = 'particulier'
  ) then
    raise exception 'Vous avez bloqué cet artisan : débloquez-le dans vos messages pour lui envoyer une demande'
      using errcode = '22023';
  end if;
  if app.parties_blocked(new.particulier_id, new.artisan_id) then
    raise exception 'Cet artisan n''est pas disponible pour votre demande' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke execute on function app.guard_blocked_request() from public, anon, authenticated;
create trigger requests_blocked
  before insert on public.requests
  for each row execute function app.guard_blocked_request();

-- ---------------------------------------------------------------------------
-- Pièces jointes et vocaux : « locked » (réponse 409 de process-upload), comme une conversation
-- fermée, sans passer par l'erreur du verrou.
-- ---------------------------------------------------------------------------
create or replace function public.record_message_attachment(
  p_chantier_id uuid,
  p_user_id uuid,
  p_kind public.message_kind,
  p_storage_path text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
begin
  if p_kind not in ('photo', 'fichier') then
    return 'invalid';
  end if;
  select ch.* into c from public.chantiers ch
  where ch.id = p_chantier_id
    and (ch.particulier_id = p_user_id
         or app.user_can_see_chantier(p_user_id, ch.id, ch.artisan_id));
  if not found then
    return 'forbidden';
  end if;
  if app.conversation_closed(c.status) or app.parties_blocked(c.particulier_id, c.artisan_id) then
    return 'locked';
  end if;
  if (select count(*) from public.messages
      where chantier_id = c.id and kind in ('photo', 'fichier')) >= 200 then
    return 'limit';
  end if;
  insert into public.messages (chantier_id, author_id, kind, storage_path)
  values (c.id, p_user_id, p_kind, p_storage_path);
  return 'ok';
end;
$$;

create or replace function public.record_message_voice(
  p_chantier_id uuid,
  p_user_id uuid,
  p_storage_path text,
  p_duration_seconds integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
begin
  if p_duration_seconds is null or p_duration_seconds not between 1 and 120 then
    return 'invalid';
  end if;
  select ch.* into c from public.chantiers ch
  where ch.id = p_chantier_id
    and (ch.particulier_id = p_user_id
         or app.user_can_see_chantier(p_user_id, ch.id, ch.artisan_id));
  if not found then
    return 'forbidden';
  end if;
  if app.conversation_closed(c.status) or app.parties_blocked(c.particulier_id, c.artisan_id) then
    return 'locked';
  end if;
  if (select count(*) from public.messages
      where chantier_id = c.id and kind = 'vocal') >= 300 then
    return 'limit';
  end if;
  insert into public.messages (chantier_id, author_id, kind, storage_path, duration_seconds)
  values (c.id, p_user_id, 'vocal', p_storage_path, p_duration_seconds);
  return 'ok';
end;
$$;

-- ---------------------------------------------------------------------------
-- Liste des conversations : « closed » tient compte du blocage ; `blocked_by_me` pour l'étiquette.
-- ---------------------------------------------------------------------------
drop function public.my_conversations();
create function public.my_conversations()
returns table (chantier_id uuid, title text, other_name text, other_avatar_path text,
  last_kind public.message_kind, last_body text, last_mine boolean, last_hidden boolean,
  last_at timestamptz, unread integer, closed boolean, blocked_by_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.title,
    case when c.particulier_id = auth.uid()
      then app.artisan_display_name(c.artisan_id)
      else coalesce(nullif(btrim(concat_ws(' ', cp.first_name, cp.last_name)), ''), 'Votre client')
    end,
    case when c.particulier_id = auth.uid() then ap.avatar_path else cp.avatar_path end,
    l.kind, case when l.hidden_at is null then l.body end,
    case when c.particulier_id = auth.uid() then l.author_id = auth.uid()
      else l.author_id is not null and l.author_id <> c.particulier_id end,
    l.hidden_at is not null, l.created_at,
    (select count(*)::int from public.messages u
     where u.chantier_id = c.id and u.hidden_at is null
       and case when c.particulier_id = auth.uid() then u.author_id is distinct from auth.uid()
         else u.author_id = c.particulier_id end
       and app.message_unread_for_me(u.created_at, u.read_at, r.read_at)),
    app.conversation_closed(c.status) or app.parties_blocked(c.particulier_id, c.artisan_id),
    exists (
      select 1 from public.conversation_blocks b
      where b.particulier_id = c.particulier_id and b.artisan_id = c.artisan_id
        and b.blocked_by = case when c.particulier_id = auth.uid() then 'particulier' else 'artisan' end
    )
  from public.chantiers c
  join public.artisans a on a.id = c.artisan_id
  left join public.profiles ap on ap.user_id = a.user_id
  left join public.profiles cp on cp.user_id = c.particulier_id
  left join public.message_reads r on r.chantier_id = c.id and r.user_id = auth.uid()
  join lateral (
    select m.kind, m.body, m.author_id, m.hidden_at, m.created_at from public.messages m
    where m.chantier_id = c.id
    order by m.created_at desc, m.id desc
    limit 1
  ) l on true
  where c.particulier_id = auth.uid()
    or (c.artisan_id = app.my_artisan_id() and app.can_see_chantier(c.id, c.artisan_id))
  order by l.created_at desc
$$;
revoke execute on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

-- ---------------------------------------------------------------------------
-- Artisans proposés : ceux qui sont bloqués, d'un côté ou de l'autre, n'y sont plus (l'envoi des
-- demandes s'appuie sur cette liste). Classement inchangé.
-- ---------------------------------------------------------------------------
create or replace function public.match_artisans(p_project_id uuid, p_limit int default 5)
returns table (
  artisan_id uuid,
  display_name text,
  avatar_path text,
  experience_years smallint,
  zone_mode public.zone_mode,
  zone_radius_km smallint,
  zone_city text,
  zone_communes text[],
  available_now boolean,
  available_from date,
  distance_km numeric,
  specialties jsonb,
  verified boolean,
  menao_score smallint,
  hors_zone boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_owner uuid;
  v_blocked uuid[];
  v_limit int := least(greatest(coalesce(p_limit, 5), 1), 20);
begin
  select p.user_id into v_owner from public.projects p
  where p.id = p_project_id and (p.user_id = auth.uid() or app.is_staff());
  if not found then
    raise exception 'Projet introuvable' using errcode = '42501';
  end if;
  select coalesce(array_agg(distinct b.artisan_id), '{}') into v_blocked
  from public.conversation_blocks b where b.particulier_id = v_owner;
  if cardinality(v_blocked) = 0 then
    return query select * from app.match_artisans_core(p_project_id, p_limit);
    return;
  end if;
  return query
  select m.artisan_id, m.display_name, m.avatar_path, m.experience_years, m.zone_mode,
    m.zone_radius_km, m.zone_city, m.zone_communes, m.available_now, m.available_from,
    m.distance_km, m.specialties, m.verified, m.menao_score, m.hors_zone
  from app.match_artisans_core(p_project_id, v_limit + cardinality(v_blocked))
    with ordinality as m (artisan_id, display_name, avatar_path, experience_years, zone_mode,
      zone_radius_km, zone_city, zone_communes, available_now, available_from, distance_km,
      specialties, verified, menao_score, hors_zone, rang)
  where m.artisan_id <> all (v_blocked)
  order by m.rang
  limit v_limit;
end;
$$;
