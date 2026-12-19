-- Lot 4 de la refonte de l'espace artisan (F-331) : messagerie riche (maquette validée le
-- 19/12/2026). ADR 0514.
--
-- 1. Messages vocaux : 2 minutes au plus, déposés par process-upload dans le bucket privé des
--    pièces jointes (URL signées), lus par les deux parties. Pas de texte écrit pour l'instant
--    (décision du 19/12 : le vocal simple d'abord, la transcription plus tard).
-- 2. Notes internes : rangées dans `chantier_notes`, jamais dans `messages`. Le particulier n'y a
--    aucun accès (RLS) et aucune fonction existante de la messagerie (non lus, notifications,
--    réactivité de la charte, export des données) ne les voit.
-- 3. Actions dans le fil : proposer 1 à 3 créneaux (le particulier en choisit un, la visite entre
--    dans l'agenda) et demander des photos.
-- 4. Réponses toutes faites : communes à l'entreprise, gérées par le patron. Sans liste
--    enregistrée, les 6 réponses de départ (packages/core) servent.
-- 5. Recherche dans les messages et les notes.

-- ---------- 1. Colonnes et contraintes ----------
alter table public.messages
  add column duration_seconds smallint check (duration_seconds between 1 and 120),
  add column slots timestamptz[],
  add column chosen_slot timestamptz;

alter table public.messages drop constraint messages_check;
alter table public.messages add constraint messages_check check (
  (kind = 'texte' and body is not null and storage_path is null and slots is null
    and duration_seconds is null)
  or (kind in ('photo', 'fichier') and body is null and storage_path is not null
    and starts_with(storage_path, chantier_id::text || '/') and slots is null
    and duration_seconds is null)
  or (kind = 'vocal' and body is null and storage_path is not null
    and starts_with(storage_path, chantier_id::text || '/') and duration_seconds is not null
    and slots is null)
  or (kind = 'creneaux' and storage_path is null and duration_seconds is null
    and cardinality(slots) between 1 and 3
    and (chosen_slot is null or chosen_slot = any (slots)))
  or (kind = 'demande_photos' and body is not null and storage_path is null and slots is null
    and duration_seconds is null)
);
alter table public.messages add constraint messages_chosen_slot_check
  check (chosen_slot is null or kind = 'creneaux');

-- Vocaux : AAC (iPhone, Android, Safari, Chrome) ou WebM (Firefox).
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'application/pdf', 'audio/mp4',
  'audio/webm']
where id = 'message-attachments';
-- Dépôt brut avant contrôle par process-upload : les vocaux y passent aussi.
update storage.buckets
set allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'audio/mp4',
  'audio/webm']
where id = 'uploads';

-- ---------- 2. Notes internes ----------
create table public.chantier_notes (
  id uuid primary key default gen_random_uuid(),
  chantier_id uuid not null references public.chantiers (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp()
);
create index chantier_notes_chantier_idx on public.chantier_notes (chantier_id, created_at);
create index chantier_notes_author_idx on public.chantier_notes (author_id);
alter table public.chantier_notes enable row level security;
revoke all on public.chantier_notes from anon, authenticated;
grant select on public.chantier_notes to authenticated;

-- L'entreprise du chantier (membres qui voient ce chantier) et l'équipe MENAO. Jamais le
-- particulier. Écriture par send_internal_note seulement.
create policy "chantier_notes : lecture par l'entreprise du chantier ou l'équipe"
  on public.chantier_notes for select to authenticated
  using (
    (select app.is_staff())
    or exists (
      select 1 from public.chantiers c
      where c.id = chantier_id
        and c.artisan_id = (select app.my_artisan_id())
        and app.can_see_chantier(c.id, c.artisan_id)
    )
  );
alter publication supabase_realtime add table public.chantier_notes;

create function public.send_internal_note(p_chantier_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
  v_body text := btrim(p_body);
  v_id uuid;
begin
  select * into c from public.chantiers
  where id = p_chantier_id
    and artisan_id = app.my_artisan_id() and app.can_see_chantier(id, artisan_id);
  if not found then
    raise exception 'Conversation introuvable' using errcode = '42501';
  end if;
  if coalesce(char_length(v_body) not between 1 and 2000, true) then
    raise exception 'Votre note doit compter entre 1 et 2 000 caractères' using errcode = '22023';
  end if;
  if not public.consume_rate_limit('message:' || auth.uid()::text, 30, 60) then
    raise exception 'Trop de messages envoyés : patientez une minute' using errcode = '22023';
  end if;
  insert into public.chantier_notes (chantier_id, author_id, body)
  values (c.id, auth.uid(), v_body)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.send_internal_note(uuid, text) from public, anon;
grant execute on function public.send_internal_note(uuid, text) to authenticated;

-- ---------- 3. Vocal (process-upload, service_role) ----------
create function public.record_message_voice(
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
  if app.conversation_closed(c.status) then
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
revoke execute on function public.record_message_voice(uuid, uuid, text, integer)
  from public, anon, authenticated;
grant execute on function public.record_message_voice(uuid, uuid, text, integer) to service_role;

-- ---------- 4. Actions dans le fil ----------
-- Demande de photos : un membre de l'entreprise qui voit le chantier.
create function public.request_photos_in_conversation(p_chantier_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
  v_body text := btrim(p_body);
  v_id uuid;
begin
  select * into c from public.chantiers
  where id = p_chantier_id
    and artisan_id = app.my_artisan_id() and app.can_see_chantier(id, artisan_id);
  if not found then
    raise exception 'Conversation introuvable' using errcode = '42501';
  end if;
  if app.conversation_closed(c.status) then
    raise exception 'Cette conversation est fermée' using errcode = '22023';
  end if;
  if coalesce(char_length(v_body) not between 1 and 500, true) then
    raise exception 'Votre demande doit compter entre 1 et 500 caractères' using errcode = '22023';
  end if;
  if not public.consume_rate_limit('message:' || auth.uid()::text, 30, 60) then
    raise exception 'Trop de messages envoyés : patientez une minute' using errcode = '22023';
  end if;
  insert into public.messages (chantier_id, author_id, kind, body)
  values (c.id, auth.uid(), 'demande_photos', v_body)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.request_photos_in_conversation(uuid, text) from public, anon;
grant execute on function public.request_photos_in_conversation(uuid, text) to authenticated;

-- Créneaux proposés : le patron ou un chef, comme les autres réglages de rendez-vous.
create function public.propose_conversation_slots(
  p_chantier_id uuid, p_slots timestamptz[], p_body text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
  v_slots timestamptz[];
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_id uuid;
begin
  select * into c from public.chantiers
  where id = p_chantier_id
    and artisan_id = app.my_manager_artisan_id() and app.can_see_chantier(id, artisan_id);
  if not found then
    raise exception 'Conversation introuvable' using errcode = '42501';
  end if;
  if app.conversation_closed(c.status) or c.status in ('cloture', 'receptionne') then
    raise exception 'Cette conversation ne permet plus de proposer une visite'
      using errcode = '22023';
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
  if v_body is not null and char_length(v_body) > 500 then
    raise exception 'Votre message doit compter 500 caractères au plus' using errcode = '22023';
  end if;
  if not public.consume_rate_limit('message:' || auth.uid()::text, 30, 60) then
    raise exception 'Trop de messages envoyés : patientez une minute' using errcode = '22023';
  end if;
  insert into public.messages (chantier_id, author_id, kind, body, slots)
  values (c.id, auth.uid(), 'creneaux', v_body, v_slots)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.propose_conversation_slots(uuid, timestamptz[], text)
  from public, anon;
grant execute on function public.propose_conversation_slots(uuid, timestamptz[], text)
  to authenticated;

/** Proposition dépassée : une proposition plus récente existe dans la même conversation. */
create function app.slot_proposal_state(
  p_chantier_id uuid, p_message_id uuid, p_created_at timestamptz, p_slots timestamptz[],
  p_chosen timestamptz
)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_chosen is not null then 'choisi'
    when exists (
      select 1 from public.messages m
      where m.chantier_id = p_chantier_id and m.kind = 'creneaux' and m.hidden_at is null
        and m.id <> p_message_id and m.created_at > p_created_at
    ) then 'remplace'
    when not exists (select 1 from unnest(p_slots) s where s > now()) then 'expire'
    else 'ouvert'
  end
$$;
revoke execute on function app.slot_proposal_state(uuid, uuid, timestamptz, timestamptz[], timestamptz)
  from public, anon, authenticated;

-- Le particulier choisit : la visite à venir est déplacée, ou une visite est inscrite.
create function public.choose_conversation_slot(p_message_id uuid, p_slot timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.messages;
  c public.chantiers;
begin
  select * into m from public.messages
  where id = p_message_id and kind = 'creneaux' and hidden_at is null
  for update;
  select * into c from public.chantiers
  where id = m.chantier_id and particulier_id = auth.uid()
  for update;
  if m.id is null or c.id is null then
    raise exception 'Proposition introuvable' using errcode = '42501';
  end if;
  if app.conversation_closed(c.status)
     or app.slot_proposal_state(m.chantier_id, m.id, m.created_at, m.slots, m.chosen_slot)
        <> 'ouvert' then
    raise exception 'Ces créneaux ne sont plus proposés' using errcode = '22023';
  end if;
  if not (p_slot = any (m.slots)) or p_slot <= now() then
    raise exception 'Choisissez l''un des créneaux proposés' using errcode = '22023';
  end if;
  update public.appointments set starts_at = p_slot, reminder_sent_at = null
  where chantier_id = c.id and status = 'planifie';
  if not found then
    insert into public.appointments (chantier_id, starts_at) values (c.id, p_slot);
  end if;
  update public.messages set chosen_slot = p_slot where id = m.id;
  perform app.notify(
    (select a.user_id from public.artisans a where a.id = c.artisan_id),
    'creneau_choisi',
    jsonb_build_object('chantier_id', c.id, 'rendez_vous', p_slot)
  );
end;
$$;
revoke execute on function public.choose_conversation_slot(uuid, timestamptz) from public, anon;
grant execute on function public.choose_conversation_slot(uuid, timestamptz) to authenticated;

-- ---------- 5. Le fil : messages, vocaux, actions et notes internes ----------
drop function public.chantier_messages(uuid, timestamptz, integer);
/**
 * Messages d'une conversation, du plus ancien au plus récent (pages : F-330). Les notes internes
 * s'y ajoutent pour l'entreprise seulement (kind « note »).
 */
create function public.chantier_messages(
  p_chantier_id uuid, p_before timestamptz default null, p_limit integer default null
)
returns table (message_id uuid, mine boolean, kind public.message_kind, body text,
  storage_path text, created_at timestamptz, read_at timestamptz, hidden boolean, author_name text,
  duration_seconds integer, slots timestamptz[], chosen_slot timestamptz, slot_state text)
language sql
stable
security definer
set search_path = ''
as $$
  with c as (
    select ch.*, ch.particulier_id = (select auth.uid()) as for_client
    from public.chantiers ch
    where ch.id = p_chantier_id
      and (ch.particulier_id = (select auth.uid())
           or (ch.artisan_id = app.my_artisan_id() and app.can_see_chantier(ch.id, ch.artisan_id)))
  )
  select * from (
    select m.id as message_id,
      case when c.for_client then m.author_id = (select auth.uid())
        else m.author_id is not null and m.author_id <> c.particulier_id end as mine,
      m.kind,
      case when m.hidden_at is null then m.body end as body,
      case when m.hidden_at is null then m.storage_path end as storage_path,
      m.created_at, m.read_at, m.hidden_at is not null as hidden,
      case when m.author_id is distinct from (select auth.uid()) then
        app.message_author_label(m.author_id, c.artisan_id, c.particulier_id, c.for_client)
      end as author_name,
      m.duration_seconds::integer,
      case when m.hidden_at is null then m.slots end as slots,
      m.chosen_slot,
      case when m.kind = 'creneaux' then
        app.slot_proposal_state(m.chantier_id, m.id, m.created_at, m.slots, m.chosen_slot)
      end as slot_state
    from public.messages m
    join c on c.id = m.chantier_id
    where p_before is null or m.created_at < p_before
    union all
    select n.id, n.author_id = (select auth.uid()), 'note'::public.message_kind, n.body, null,
      n.created_at, null, false,
      case when n.author_id is distinct from (select auth.uid()) then
        app.message_author_label(n.author_id, c.artisan_id, c.particulier_id, false)
      end,
      null, null, null, null
    from public.chantier_notes n
    join c on c.id = n.chantier_id and not c.for_client
    where p_before is null or n.created_at < p_before
    order by 6 desc, 1 desc
    limit least(greatest(coalesce(p_limit, 100000), 1), 100000)
  ) page
  order by page.created_at, page.message_id
$$;
revoke all on function public.chantier_messages(uuid, timestamptz, integer) from public, anon;
grant execute on function public.chantier_messages(uuid, timestamptz, integer) to authenticated;

-- ---------- 6. Réponses toutes faites ----------
create table public.message_templates (
  artisan_id uuid primary key references public.artisans (id) on delete cascade,
  -- [{ "title": "…", "body": "…" }], 20 au plus (vérifié par save_message_templates).
  templates jsonb not null default '[]'::jsonb check (jsonb_typeof(templates) = 'array'),
  updated_at timestamptz not null default now()
);
alter table public.message_templates enable row level security;
revoke all on public.message_templates from anon, authenticated;
grant select on public.message_templates to authenticated;

create policy "message_templates : lecture par l'entreprise"
  on public.message_templates for select to authenticated
  using (artisan_id = (select app.my_artisan_id()));

/** Réponses de l'entreprise ; null tant que le patron n'a rien enregistré (réponses de départ). */
create function public.my_message_templates()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select t.templates from public.message_templates t where t.artisan_id = app.my_artisan_id()
$$;
revoke execute on function public.my_message_templates() from public, anon;
grant execute on function public.my_message_templates() to authenticated;

create function public.save_message_templates(p_templates jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.artisan_id_of((select auth.uid()));
  v_item jsonb;
  v_clean jsonb := '[]'::jsonb;
  v_title text;
  v_body text;
begin
  if v_artisan is null or app.team_role_of((select auth.uid())) <> 'patron' then
    raise exception 'Seul le patron gère les réponses toutes faites' using errcode = '42501';
  end if;
  if jsonb_typeof(p_templates) <> 'array' or jsonb_array_length(p_templates) > 20 then
    raise exception 'Enregistrez 20 réponses au plus' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_templates)
  loop
    v_title := btrim(coalesce(v_item ->> 'title', ''));
    v_body := btrim(coalesce(v_item ->> 'body', ''));
    if char_length(v_title) not between 1 and 60 or char_length(v_body) not between 1 and 1000 then
      raise exception 'Chaque réponse a un titre (60 caractères au plus) et un texte (1 000 au plus)'
        using errcode = '22023';
    end if;
    v_clean := v_clean || jsonb_build_array(jsonb_build_object('title', v_title, 'body', v_body));
  end loop;
  insert into public.message_templates (artisan_id, templates) values (v_artisan, v_clean)
  on conflict (artisan_id) do update set templates = excluded.templates, updated_at = now();
end;
$$;
revoke execute on function public.save_message_templates(jsonb) from public, anon;
grant execute on function public.save_message_templates(jsonb) to authenticated;

-- ---------- 7. Recherche ----------
/** Minuscules sans accents, pour chercher « café » avec « cafe ». */
create function app.fold_text(p text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select translate(lower(p), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæ', 'aaaaaaceeeeiiiinooooouuuuyyoa')
$$;
revoke execute on function app.fold_text(text) from public, anon, authenticated;

/**
 * Recherche dans les conversations du compte : textes, demandes de photos, propositions de
 * créneaux et, pour l'entreprise, notes internes. 2 caractères au moins ; messages masqués exclus.
 */
create function public.search_my_messages(p_query text, p_limit integer default 30)
returns table (message_id uuid, chantier_id uuid, title text, other_name text,
  kind public.message_kind, body text, mine boolean, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select '%' || replace(replace(replace(app.fold_text(btrim(p_query)), '\', '\\'), '%', '\%'),
      '_', '\_') || '%' as pattern
    where char_length(btrim(coalesce(p_query, ''))) between 2 and 100
  ),
  c as (
    select ch.id, ch.title, ch.particulier_id, ch.artisan_id,
      ch.particulier_id = (select auth.uid()) as for_client,
      case when ch.particulier_id = (select auth.uid())
        then app.artisan_display_name(ch.artisan_id)
        else coalesce(nullif(btrim(concat_ws(' ', cp.first_name, cp.last_name)), ''), 'Votre client')
      end as other_name
    from public.chantiers ch
    left join public.profiles cp on cp.user_id = ch.particulier_id
    where ch.particulier_id = (select auth.uid())
      or (ch.artisan_id = app.my_artisan_id() and app.can_see_chantier(ch.id, ch.artisan_id))
  )
  select * from (
    select m.id, c.id, c.title, c.other_name, m.kind, m.body,
      case when c.for_client then m.author_id = (select auth.uid())
        else m.author_id is not null and m.author_id <> c.particulier_id end,
      m.created_at
    from public.messages m
    join c on c.id = m.chantier_id
    cross join q
    where m.hidden_at is null and m.body is not null
      and app.fold_text(m.body) like q.pattern
    union all
    select n.id, c.id, c.title, c.other_name, 'note'::public.message_kind, n.body,
      n.author_id = (select auth.uid()), n.created_at
    from public.chantier_notes n
    join c on c.id = n.chantier_id and not c.for_client
    cross join q
    where app.fold_text(n.body) like q.pattern
  ) r
  order by 8 desc, 1 desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50)
$$;
revoke execute on function public.search_my_messages(text, integer) from public, anon;
grant execute on function public.search_my_messages(text, integer) to authenticated;
