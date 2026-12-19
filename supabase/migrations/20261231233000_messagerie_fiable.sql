-- Messagerie fiable (F-330, ADR 0513).
-- 1. « Lu » propre à chaque personne : message_reads garde, par conversation et par compte, le
--    moment de la dernière lecture. Un message lu par un salarié reste non lu pour le patron.
--    messages.read_at reste le « Lu » montré à l'autre partie (lu par quelqu'un de l'entreprise).
--    Messages antérieurs à la mise en place, sans lecture propre : on garde l'ancien état.
-- 2. Historique par pages : chantier_messages accepte une borne et une limite (les appels sans
--    ces paramètres, dont l'appli déjà installée, reçoivent toujours tout le fil).
-- 3. Plus de double compte : la cloche ne compte plus les notifications de messages (la bulle
--    Messages les compte), et ouvrir la conversation marque ces notifications lues.

-- ---------- 1. Lectures par personne ----------
create table public.message_reads (
  chantier_id uuid not null references public.chantiers (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (chantier_id, user_id)
);
create index message_reads_user_idx on public.message_reads (user_id);

alter table public.message_reads enable row level security;
-- Chacun lit ses propres lectures ; l'écriture passe par mark_conversation_read.
create policy message_reads_select_own on public.message_reads
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.message_reads from anon, authenticated;
grant select on public.message_reads to authenticated;

/**
 * Message de l'autre partie non lu pour moi : lu après ma dernière lecture. Sans lecture propre,
 * un message antérieur à la mise en place (19/12/2026, 15 h à Paris) garde l'ancien état commun.
 */
create function app.message_unread_for_me(
  p_created_at timestamptz, p_read_at timestamptz, p_my_read_at timestamptz
) returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_my_read_at is null and p_created_at < timestamptz '2026-12-19 14:00:00+00'
      then p_read_at is null
    else p_created_at > coalesce(p_my_read_at, '-infinity'::timestamptz)
  end
$$;

-- ---------- Conversation lue ----------
create or replace function public.mark_conversation_read(p_chantier_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
  v_count integer;
begin
  select * into c from public.chantiers
  where id = p_chantier_id
    and (particulier_id = auth.uid() or (artisan_id = app.my_artisan_id() and app.can_see_chantier(id, artisan_id)));
  if not found then
    raise exception 'Conversation introuvable' using errcode = '42501';
  end if;
  -- « Lu » montré à l'autre partie.
  update public.messages m set read_at = now()
  where m.chantier_id = p_chantier_id and m.read_at is null
    and case when c.particulier_id = auth.uid() then m.author_id is distinct from auth.uid()
      else m.author_id = c.particulier_id end;
  get diagnostics v_count = row_count;
  -- Ma lecture, à moi seul : jusqu'au dernier message du fil à cet instant.
  insert into public.message_reads (chantier_id, user_id, read_at)
  values (p_chantier_id, auth.uid(), coalesce(
    (select max(m.created_at) from public.messages m where m.chantier_id = p_chantier_id),
    clock_timestamp()))
  on conflict (chantier_id, user_id) do update
    set read_at = greatest(public.message_reads.read_at, excluded.read_at);
  delete from public.notifications
  where user_id = auth.uid() and type = 'nouveaux_messages' and status = 'a_envoyer'
    and attempts = 0 and data ->> 'chantier_id' = p_chantier_id::text;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and type = 'nouveaux_messages' and read_at is null
    and data ->> 'chantier_id' = p_chantier_id::text;
  return v_count;
end;
$$;

-- ---------- Non lus ----------
create or replace function public.my_unread_messages()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.messages m
  join public.chantiers c on c.id = m.chantier_id
  left join public.message_reads r on r.chantier_id = c.id and r.user_id = auth.uid()
  where (c.particulier_id = auth.uid()
         or (c.artisan_id = app.my_artisan_id() and app.can_see_chantier(c.id, c.artisan_id)))
    and m.hidden_at is null
    and case when c.particulier_id = auth.uid() then m.author_id is distinct from auth.uid()
      else m.author_id = c.particulier_id end
    and app.message_unread_for_me(m.created_at, m.read_at, r.read_at)
$$;

create or replace function public.my_conversations()
returns table (chantier_id uuid, title text, other_name text, other_avatar_path text,
  last_kind public.message_kind, last_body text, last_mine boolean, last_hidden boolean,
  last_at timestamptz, unread integer, closed boolean)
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
    app.conversation_closed(c.status)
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

-- ---------- 3. La cloche ne compte plus les messages ----------
create or replace function public.my_unread_notifications()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.notifications
  where user_id = auth.uid() and read_at is null and channel <> 'sms'
    and type <> 'nouveaux_messages'
$$;

-- ---------- 2. Historique par pages ----------
drop function public.chantier_messages(uuid);
/**
 * Messages d'une conversation, du plus ancien au plus récent. `p_before` : seulement les messages
 * envoyés avant ce moment ; `p_limit` : les plus récents seulement. Sans ces paramètres : tout.
 */
create function public.chantier_messages(
  p_chantier_id uuid, p_before timestamptz default null, p_limit integer default null
)
returns table (message_id uuid, mine boolean, kind public.message_kind, body text,
  storage_path text, created_at timestamptz, read_at timestamptz, hidden boolean, author_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select * from (
    select m.id as message_id,
      case when c.particulier_id = (select auth.uid()) then m.author_id = (select auth.uid())
        else m.author_id is not null and m.author_id <> c.particulier_id end as mine,
      m.kind,
      case when m.hidden_at is null then m.body end as body,
      case when m.hidden_at is null then m.storage_path end as storage_path,
      m.created_at, m.read_at, m.hidden_at is not null as hidden,
      case when m.author_id is distinct from (select auth.uid()) then
        app.message_author_label(m.author_id, c.artisan_id, c.particulier_id,
          c.particulier_id = (select auth.uid()))
      end as author_name
    from public.messages m
    join public.chantiers c on c.id = m.chantier_id
    where m.chantier_id = p_chantier_id
      and (p_before is null or m.created_at < p_before)
      and (c.particulier_id = (select auth.uid())
           or (c.artisan_id = app.my_artisan_id() and app.can_see_chantier(c.id, c.artisan_id)))
    order by m.created_at desc, m.id desc
    limit least(greatest(coalesce(p_limit, 100000), 1), 100000)
  ) page
  order by page.created_at, page.message_id
$$;
revoke all on function public.chantier_messages(uuid, timestamptz, integer) from public, anon;
grant execute on function public.chantier_messages(uuid, timestamptz, integer) to authenticated;
