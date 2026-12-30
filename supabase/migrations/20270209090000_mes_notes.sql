-- « Mes notes », le carnet de l'artisan (F-481, ADR 0642).
-- - Une note : un texte, des photos, ou les deux ; rangée, si la personne le veut, avec un de ses
--   chantiers ou un client de son carnet. Privée : ni le client, ni le reste de l'équipe, ni
--   l'équipe MENAO ne la lisent. Les notes d'équipe d'un chantier (chantier_notes) ne changent pas.
-- - Photos : « uploads », puis process-upload les contrôle et les range dans « note-photos ».
--   Une photo retirée rejoint la corbeille des fichiers, vidée par artisan-agent.
-- - L'assistante lit ces notes et peut en garder une (geste « note_carnet »), qui se défait.

create table public.artisan_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  -- Vide : la note tient dans ses photos.
  body text not null default '' check (char_length(body) <= 5000),
  chantier_id uuid references public.chantiers (id) on delete set null,
  client_id uuid references public.clients (id) on delete set null,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint artisan_notes_un_seul_lien check (chantier_id is null or client_id is null)
);
create index artisan_notes_user_idx on public.artisan_notes (user_id, updated_at desc);
create index artisan_notes_artisan_idx on public.artisan_notes (artisan_id);
create index artisan_notes_chantier_idx on public.artisan_notes (chantier_id) where chantier_id is not null;
create index artisan_notes_client_idx on public.artisan_notes (client_id) where client_id is not null;

create table public.artisan_note_photos (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.artisan_notes (id) on delete cascade,
  path text not null unique,
  created_at timestamptz not null default clock_timestamp()
);
create index artisan_note_photos_note_idx on public.artisan_note_photos (note_id, created_at);

-- Lecture par la personne ; toute écriture passe par les fonctions ci-dessous.
alter table public.artisan_notes enable row level security;
alter table public.artisan_note_photos enable row level security;
revoke all on public.artisan_notes, public.artisan_note_photos from anon, authenticated;
grant select on public.artisan_notes, public.artisan_note_photos to authenticated;
create policy "artisan_notes : lecture par la personne" on public.artisan_notes
  for select to authenticated
  using (user_id = (select auth.uid()) and artisan_id = (select app.my_artisan_id()));
create policy "artisan_note_photos : lecture par la personne" on public.artisan_note_photos
  for select to authenticated
  using (exists (select 1 from public.artisan_notes n where n.id = note_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('note-photos', 'note-photos', false, 10485760, array['image/jpeg', 'image/png']);
create policy "note-photos : lecture par la personne" on storage.objects
  for select to authenticated
  using (bucket_id = 'note-photos' and exists (
    select 1 from public.artisan_note_photos p where p.path = objects.name
  ));

alter table public.assistant_trash drop constraint assistant_trash_bucket_check;
alter table public.assistant_trash add constraint assistant_trash_bucket_check
  check (bucket in ('assistant-files', 'expense-documents', 'chantier-photos', 'note-photos'));
create function app.trash_note_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.assistant_trash (bucket, path) values ('note-photos', old.path);
  return null;
end;
$$;
create trigger artisan_note_photos_trash after delete on public.artisan_note_photos
  for each row execute function app.trash_note_photo();

-- ---------------------------------------------------------------------------
-- Lire
-- ---------------------------------------------------------------------------
-- Les notes de la personne : épinglées d'abord, puis les dernières écrites. Un chantier qu'elle ne
-- voit plus (ouvrier retiré) ne se nomme plus.
create function public.my_notes(p_chantier_id uuid default null, p_client_id uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
begin
  return coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', n.id, 'texte', n.body, 'epinglee', n.pinned, 'le', n.updated_at, 'creee_le', n.created_at,
      'chantier', (
        select jsonb_build_object('id', c.id, 'titre', c.title, 'client', app.assistant_client_name(c))
        from public.chantiers c
        where c.id = n.chantier_id and app.user_can_see_chantier(v_user, c.id, c.artisan_id)
      ),
      'client', (
        select jsonb_build_object('id', k.id, 'nom', coalesce(nullif(btrim(k.company_name), ''),
          nullif(btrim(concat_ws(' ', k.first_name, k.last_name)), ''), 'Client'))
        from public.clients k where k.id = n.client_id
      ),
      'photos', (
        select jsonb_agg(jsonb_build_object('id', p.id, 'path', p.path) order by p.created_at, p.id)
        from public.artisan_note_photos p where p.note_id = n.id
      )
    )) order by n.pinned desc, n.updated_at desc, n.id)
    from public.artisan_notes n
    where n.user_id = v_user and n.artisan_id = v_artisan
      and (p_chantier_id is null or n.chantier_id = p_chantier_id)
      and (p_client_id is null or n.client_id = p_client_id)
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Écrire
-- ---------------------------------------------------------------------------
create function public.save_my_note(
  p_texte text, p_id uuid default null, p_chantier_id uuid default null, p_client_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
  v_text text := btrim(coalesce(p_texte, ''), E' \n\r\t');
  v_id uuid;
begin
  if char_length(v_text) > 5000 then
    raise exception 'Une note compte 5 000 caractères au plus' using errcode = '22023';
  end if;
  if p_chantier_id is not null and p_client_id is not null then
    raise exception 'Une note se range avec un chantier ou avec un client' using errcode = '22023';
  end if;
  if p_chantier_id is not null and not app.user_can_see_chantier(v_user, p_chantier_id, (
    select c.artisan_id from public.chantiers c where c.id = p_chantier_id and c.artisan_id = v_artisan
  )) then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if p_client_id is not null and not exists (
    select 1 from public.clients k where k.id = p_client_id and k.artisan_id = v_artisan
  ) then
    raise exception 'Client introuvable' using errcode = '42501';
  end if;
  if not public.consume_rate_limit('note:' || v_user::text, 60, 60) then
    raise exception 'Trop de notes d''un coup : patientez une minute' using errcode = '22023';
  end if;
  if p_id is not null then
    update public.artisan_notes n
    set body = v_text, chantier_id = p_chantier_id, client_id = p_client_id, updated_at = now()
    where n.id = p_id and n.user_id = v_user and n.artisan_id = v_artisan
    returning n.id into v_id;
    if v_id is null then
      raise exception 'Cette note n''existe plus' using errcode = '22023';
    end if;
    return v_id;
  end if;
  if (select count(*) from public.artisan_notes n where n.user_id = v_user) >= 2000 then
    raise exception 'Deux mille notes au plus : supprimez-en quelques-unes' using errcode = '22023';
  end if;
  insert into public.artisan_notes (user_id, artisan_id, body, chantier_id, client_id)
  values (v_user, v_artisan, v_text, p_chantier_id, p_client_id)
  returning id into v_id;
  return v_id;
end;
$$;

-- Épingler ne change pas la date de la note.
create function public.pin_my_note(p_id uuid, p_epinglee boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.artisan_notes n set pinned = coalesce(p_epinglee, false)
  where n.id = p_id and n.user_id = (select auth.uid()) and n.artisan_id = app.assistant_artisan();
  if not found then
    raise exception 'Cette note n''existe plus' using errcode = '22023';
  end if;
end;
$$;

create function public.delete_my_note(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.artisan_notes n
  where n.id = p_id and n.user_id = (select auth.uid()) and n.artisan_id = app.assistant_artisan();
end;
$$;

create function public.delete_my_note_photo(p_photo_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.artisan_note_photos p
  using public.artisan_notes n
  where p.id = p_photo_id and n.id = p.note_id
    and n.user_id = (select auth.uid()) and n.artisan_id = app.assistant_artisan();
end;
$$;

-- Photo contrôlée et rangée par process-upload (clé serveur), pour la personne qui l'a déposée.
create function public.record_note_photo(p_note_id uuid, p_user_id uuid, p_storage_path text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.artisan_notes n
  where n.id = p_note_id and n.user_id = p_user_id and n.artisan_id = app.artisan_id_of(p_user_id)
  for update;
  if not found then
    return 'forbidden';
  end if;
  if (select count(*) from public.artisan_note_photos p where p.note_id = p_note_id) >= 10 then
    return 'limit';
  end if;
  insert into public.artisan_note_photos (note_id, path) values (p_note_id, p_storage_path);
  update public.artisan_notes set updated_at = now() where id = p_note_id;
  return 'ok';
end;
$$;

-- Membre retiré de l'entreprise : ses notes partent avec le reste.
create function app.forget_member_notes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.artisan_notes where user_id = old.user_id and artisan_id = old.artisan_id;
  return null;
end;
$$;
create trigger artisan_members_forget_notes after delete on public.artisan_members
  for each row execute function app.forget_member_notes();

-- ---------------------------------------------------------------------------
-- L'assistante garde une note
-- ---------------------------------------------------------------------------
create or replace function app.assistant_run(p_kind text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = 'note_carnet' then
    if coalesce(btrim(p_args ->> 'texte'), '') = '' then
      raise exception 'Note vide' using errcode = '22023';
    end if;
    return jsonb_build_object('id', public.save_my_note(p_args ->> 'texte', null,
      (p_args ->> 'chantier_id')::uuid, (p_args ->> 'client_id')::uuid));
  elsif p_kind = any (app.assistant_office_kinds()) then
    return app.assistant_run_office(p_kind, p_args);
  elsif p_kind = any (app.assistant_more_kinds()) then
    return app.assistant_run_more(p_kind, p_args);
  end if;
  return app.assistant_run_second(p_kind, p_args);
end;
$$;

create or replace function app.assistant_undo(p_kind text, p_undo jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = 'note_carnet' then
    -- Reprise depuis dans le carnet : elle reste.
    if exists (
      select 1 from public.artisan_notes n
      where n.id = (p_undo ->> 'id')::uuid and n.user_id = (select auth.uid()) and n.updated_at <> n.created_at
    ) then
      raise exception 'Cette note a changé depuis : supprimez-la dans Mes notes' using errcode = '22023';
    end if;
    perform public.delete_my_note((p_undo ->> 'id')::uuid);
  elsif p_kind = any (app.assistant_office_kinds()) then
    perform app.assistant_undo_office(p_kind, p_undo);
  elsif p_kind = any (app.assistant_more_kinds()) then
    perform app.assistant_undo_more(p_kind, p_undo);
  else
    perform app.assistant_undo_second(p_kind, p_undo);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------------
revoke all on function app.trash_note_photo(), app.forget_member_notes() from public, anon, authenticated;
revoke all on function public.record_note_photo(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.record_note_photo(uuid, uuid, text) to service_role;
revoke all on function public.my_notes(uuid, uuid), public.save_my_note(text, uuid, uuid, uuid),
  public.pin_my_note(uuid, boolean), public.delete_my_note(uuid), public.delete_my_note_photo(uuid)
  from public, anon;
grant execute on function public.my_notes(uuid, uuid), public.save_my_note(text, uuid, uuid, uuid),
  public.pin_my_note(uuid, boolean), public.delete_my_note(uuid), public.delete_my_note_photo(uuid)
  to authenticated;
