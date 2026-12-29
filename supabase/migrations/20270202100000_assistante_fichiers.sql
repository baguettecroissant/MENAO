-- Photos, vidéos et documents dans la discussion avec l'assistante (F-466, ADR 0629).
-- - Le fichier passe par « uploads », comme tout dépôt ; artisan-agent le contrôle, retire ses
--   données cachées et le range dans « assistant-files », privé, lu par la seule personne.
-- - D'une vidéo, seules des images sont gardées.
-- - Une pièce rejoint une dépense ou un chantier par une copie : la discussion s'efface sans rien
--   retirer ailleurs.
-- - La base ne peut pas supprimer un fichier : elle note ceux qui n'ont plus d'usage, artisan-agent
--   les efface à la question suivante, de n'importe quel artisan.

create table public.assistant_files (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.assistant_messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  position smallint not null check (position between 1 and 40),
  kind text not null check (kind in ('photo', 'video', 'document')),
  -- Images d'une même vidéo : même numéro, et la seconde où elles ont été prises.
  clip smallint check (clip between 1 and 10),
  second smallint check (second between 0 and 3600),
  name text not null check (char_length(name) between 1 and 120),
  path text not null unique,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'application/pdf')),
  created_at timestamptz not null default now(),
  check ((kind = 'video') = (clip is not null))
);
create index assistant_files_message_idx on public.assistant_files (message_id, position);
create index assistant_files_user_idx on public.assistant_files (user_id);
create index assistant_files_artisan_idx on public.assistant_files (artisan_id);

alter table public.assistant_files enable row level security;
-- Écriture par artisan-agent seulement.
revoke all on public.assistant_files from anon, authenticated;
grant select on public.assistant_files to authenticated;
create policy "assistant_files : lecture par la personne" on public.assistant_files
  for select to authenticated
  using (user_id = (select auth.uid()) and artisan_id = (select app.my_artisan_id()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('assistant-files', 'assistant-files', false, 10485760,
  array['image/jpeg', 'image/png', 'application/pdf']);
create policy "assistant-files : lecture par la personne" on storage.objects
  for select to authenticated
  using (bucket_id = 'assistant-files' and exists (
    select 1 from public.assistant_files f where f.path = objects.name
  ));

-- ---------------------------------------------------------------------------
-- Fichiers sans usage
-- ---------------------------------------------------------------------------
create table public.assistant_trash (
  id bigint generated always as identity primary key,
  bucket text not null check (bucket in ('assistant-files', 'expense-documents', 'chantier-photos')),
  path text not null,
  created_at timestamptz not null default now()
);
alter table public.assistant_trash enable row level security;
revoke all on public.assistant_trash from anon, authenticated;

create function app.trash_assistant_file() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.assistant_trash (bucket, path) values ('assistant-files', old.path);
  return null;
end;
$$;
revoke execute on function app.trash_assistant_file() from public, anon, authenticated;
create trigger assistant_files_trash after delete on public.assistant_files
  for each row execute function app.trash_assistant_file();

-- Copies faites pour un geste écarté, annulé ou jamais confirmé.
create function app.trash_assistant_copies() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(old.args -> 'pieces') is distinct from 'array' then
    return null;
  end if;
  if (tg_op = 'DELETE' and old.status = 'a_confirmer')
    or (tg_op = 'UPDATE' and old.status <> new.status and new.status in ('ecartee', 'annulee')) then
    insert into public.assistant_trash (bucket, path)
    select p ->> 'bucket', p ->> 'path' from jsonb_array_elements(old.args -> 'pieces') p;
  end if;
  return null;
end;
$$;
revoke execute on function app.trash_assistant_copies() from public, anon, authenticated;
create trigger assistant_actions_trash after delete or update of status on public.assistant_actions
  for each row execute function app.trash_assistant_copies();

-- ---------------------------------------------------------------------------
-- Gestes : la dépense garde sa pièce et ses lignes ; les photos rejoignent un chantier
-- ---------------------------------------------------------------------------

-- Photos rangées avec les contrôles des écrans : au suivi une fois les travaux planifiés, sinon avec
-- la visite. Hors MENAO, personne n'est prévenu : le geste se défait.
create function app.assistant_run_photos(p_chantier uuid, p_pieces jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_status public.chantier_status;
  v_client uuid;
  v_path text;
  v_paths text[] := '{}';
  v_done text;
begin
  select c.status, c.particulier_id into v_status, v_client
  from public.chantiers c where c.id = p_chantier and c.artisan_id = app.assistant_artisan();
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  for v_path in select p ->> 'path' from jsonb_array_elements(p_pieces) p loop
    if v_path is null or split_part(v_path, '/', 1) <> p_chantier::text then
      raise exception 'Photo introuvable' using errcode = '22023';
    end if;
    v_done := case when app.chantier_journal_open(v_status)
      then public.record_chantier_photo(p_chantier, v_user, v_path)
      else public.record_visit_photo(p_chantier, v_user, v_path) end;
    if v_done = 'limit' then
      raise exception 'Ce chantier a déjà toutes ses photos' using errcode = '22023';
    elsif v_done = 'locked' then
      raise exception 'Les photos se rangent dans un chantier dès qu''une visite est fixée, et jusqu''à la fin des travaux'
        using errcode = '22023';
    elsif v_done <> 'ok' then
      raise exception 'Chantier introuvable' using errcode = '42501';
    end if;
    v_paths := v_paths || v_path;
  end loop;
  return case when v_client is null then jsonb_build_object('photos', to_jsonb(v_paths)) end;
end;
$$;

-- Un client sans compte MENAO n'a personne à prévenir : sa photo ou son message au suivi était refusé.
create or replace function app.notify_chantier_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
begin
  select * into c from public.chantiers where id = new.chantier_id;
  if c.particulier_id is null then
    return new;
  end if;
  insert into public.notifications as n (user_id, type, data, send_after)
  values (c.particulier_id, 'chantier_nouveautes', jsonb_build_object(
      'chantier_id', c.id,
      'titre', c.title,
      'artisan', app.artisan_display_name(c.artisan_id),
      'photos', (new.kind = 'photo')::int,
      'messages', (new.kind = 'message')::int
    ), now() + interval '10 minutes')
  on conflict (user_id, (data ->> 'chantier_id'))
    where type = 'chantier_nouveautes' and status = 'a_envoyer' and attempts = 0
  do update set data = n.data || jsonb_build_object(
    'photos', (n.data ->> 'photos')::int + (excluded.data ->> 'photos')::int,
    'messages', (n.data ->> 'messages')::int + (excluded.data ->> 'messages')::int
  );
  return new;
end;
$$;

create or replace function app.assistant_run_second(p_kind text, p_args jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.assistant_artisan();
  v_chantier uuid := (p_args ->> 'chantier_id')::uuid;
  v_piece jsonb := p_args -> 'pieces' -> 0;
  v_id uuid;
  v_before uuid[];
  v_after uuid[];
begin
  case p_kind
    when 'depense' then
      -- L'argent est au patron seul (ADR 0466), une fois l'entreprise vérifiée.
      if v_artisan is null or app.my_pro_artisan_id() is distinct from v_artisan then
        raise exception 'Les dépenses sont au patron, une fois l''entreprise vérifiée'
          using errcode = '42501';
      end if;
      if v_piece is not null and split_part(v_piece ->> 'path', '/', 1) <> v_artisan::text then
        raise exception 'Pièce introuvable' using errcode = '22023';
      end if;
      v_id := public.artisan_save_expense(null,
        ((p_args -> 'depense') - 'origin')
          || case when v_piece is null then '{}'::jsonb else '{"origin": "lecture_ia"}'::jsonb end,
        case when v_piece is not null then p_args -> 'lignes' end);
      if v_piece is not null then
        update public.expenses
        set document_path = v_piece ->> 'path', document_mime = v_piece ->> 'mime'
        where id = v_id;
      end if;
      return jsonb_strip_nulls(jsonb_build_object('id', v_id, 'piece', v_piece -> 'path'));
    when 'photos_chantier' then
      return app.assistant_run_photos(v_chantier, p_args -> 'pieces');
    when 'equipe' then
      if app.my_manager_artisan_id() is null or not exists (
        select 1 from public.chantiers c
        where c.id = v_chantier and c.artisan_id = app.my_manager_artisan_id()
      ) then
        raise exception 'Chantier introuvable' using errcode = '42501';
      end if;
      v_before := app.chantier_team_ids(v_chantier);
      v_after := array(
        select distinct u from (
          select unnest(v_before)
          union all
          select x::uuid from jsonb_array_elements_text(p_args -> 'ajouter') x
        ) t (u)
        where not (p_args -> 'retirer') ? u::text
        order by u
      );
      perform public.set_chantier_team(v_chantier, v_after);
      return jsonb_build_object('avant', to_jsonb(v_before), 'apres', to_jsonb(v_after));
    else
      return app.assistant_run_first(p_kind, p_args);
  end case;
end;
$$;

create or replace function app.assistant_undo_second(p_kind text, p_undo jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := (p_undo ->> 'id')::uuid;
  v_chantier uuid := (p_undo ->> 'chantier_id')::uuid;
  v_photos text[];
begin
  case p_kind
    when 'depense' then
      -- Une pièce ajoutée depuis ne disparaît pas avec la dépense ; celle du geste, si.
      if exists (
        select 1 from public.expenses e
        where e.id = v_id and e.artisan_id = app.my_pro_artisan_id()
          and e.document_path is not null and e.document_path is distinct from p_undo ->> 'piece'
      ) then
        raise exception 'Une pièce est jointe à cette dépense : supprimez-la depuis sa page'
          using errcode = '22023';
      end if;
      delete from public.expenses e
      where e.id = v_id and e.artisan_id = app.my_pro_artisan_id();
    when 'photos_chantier' then
      if not exists (
        select 1 from public.chantiers c
        where c.id = v_chantier and c.artisan_id = app.assistant_artisan()
      ) then
        raise exception 'Chantier introuvable' using errcode = '42501';
      end if;
      v_photos := array(select jsonb_array_elements_text(p_undo -> 'photos'));
      delete from public.chantier_updates
      where chantier_id = v_chantier and kind = 'photo' and storage_path = any (v_photos);
      delete from public.visit_photos
      where chantier_id = v_chantier and storage_path = any (v_photos);
    when 'equipe' then
      if to_jsonb(app.chantier_team_ids(v_chantier)) is distinct from p_undo -> 'apres' then
        raise exception 'L''équipe de ce chantier a changé depuis : corrigez-la dans sa page'
          using errcode = '22023';
      end if;
      perform public.set_chantier_team(v_chantier,
        array(select x::uuid from jsonb_array_elements_text(p_undo -> 'avant') x));
    else
      perform app.assistant_undo_first(p_kind, p_undo);
  end case;
end;
$$;
revoke all on function app.assistant_run_photos(uuid, jsonb), app.assistant_run_second(text, jsonb),
  app.assistant_undo_second(text, jsonb) from public, anon, authenticated;

-- Le fil rend aussi les pièces de chaque message.
create or replace function public.my_assistant_thread(p_limit integer default 30, p_before timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 60);
begin
  return jsonb_build_object(
    -- Les écrans montrent leur bouton « + ».
    'joindre', true,
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'role', m.role,
        'status', case when m.status = 'en_cours' and m.created_at < now() - interval '3 minutes'
                       then 'echec' else m.status end,
        'content', m.content,
        'result', m.result,
        'created_at', m.created_at,
        'fichiers', coalesce((
          select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'clip', f.clip,
            'second', f.second, 'name', f.name, 'path', f.path, 'mime', f.mime) order by f.position)
          from public.assistant_files f where f.message_id = m.id
        ), '[]'::jsonb),
        'actions', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', a.id, 'kind', a.kind, 'args', a.args - '{lignes,couts,champs,horaires,pieces}'::text[], 'view', a.view, 'status', a.status,
            'reversible', a.undo is not null, 'done_at', a.done_at
          ) order by a.position, a.created_at)
          from public.assistant_actions a where a.message_id = m.id
        ), '[]'::jsonb)
      ) order by m.created_at)
      from (
        select * from public.assistant_messages x
        where x.user_id = v_user and x.artisan_id = v_artisan
          and (p_before is null or x.created_at < p_before)
        order by x.created_at desc
        limit v_limit
      ) m
    ), '[]'::jsonb),
    'rappels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'texte', r.body, 'le', r.remind_at, 'chantier_id', r.chantier_id,
        'chantier', (select c.title from public.chantiers c where c.id = r.chantier_id)
      ) order by r.remind_at)
      from public.assistant_reminders r
      where r.user_id = v_user and r.artisan_id = v_artisan and r.sent_at is null
    ), '[]'::jsonb),
    'memoire', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'texte', n.body) order by n.created_at)
      from public.assistant_notes n
      where n.user_id = v_user and n.artisan_id = v_artisan
    ), '[]'::jsonb)
  );
end;
$$;
