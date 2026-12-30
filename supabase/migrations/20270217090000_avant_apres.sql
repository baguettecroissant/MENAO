-- L'avant et l'après d'un chantier fini, sur la fiche de l'artisan (F-490, ADR 0651). Rien ne se voit
-- sans l'accord du client, et chacun des deux peut retirer les photos quand il veut.

create table public.chantier_showcases (
  id uuid primary key default gen_random_uuid(),
  chantier_id uuid not null unique references public.chantiers (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  body text check (char_length(body) between 1 and 400),
  -- Photos privées du chantier (« chantier-photos ») ; sans « avant », une seule photo.
  before_path text check (char_length(before_path) <= 300),
  after_path text not null check (char_length(after_path) <= 300),
  status text not null default 'demandee' check (status in ('demandee', 'accordee', 'publiee', 'refusee', 'retiree')),
  -- Client du carnet, sans espace MENAO : l'artisan certifie avoir son accord.
  declared boolean not null default false,
  asked_at timestamptz not null default now(),
  answered_at timestamptz,
  published_at timestamptz,
  -- Copies publiques (« portfolio »), posées par process-upload après l'accord.
  public_before text check (char_length(public_before) <= 300),
  public_after text check (char_length(public_after) <= 300),
  check (status <> 'publiee' or public_after is not null)
);
create index chantier_showcases_artisan_idx on public.chantier_showcases (artisan_id, published_at desc);
alter table public.chantier_showcases enable row level security;
revoke all on public.chantier_showcases from anon, authenticated;
grant select on public.chantier_showcases to authenticated;
create policy "chantier_showcases : lecture par le patron, le client ou l'équipe MENAO" on public.chantier_showcases
  for select to authenticated using (
    artisan_id = (select app.my_owned_artisan_id())
    or (select app.is_staff())
    or exists (select 1 from public.chantiers c where c.id = chantier_id and c.particulier_id = (select auth.uid()))
  );

-- Même taille au plus que les photos du chantier : la copie passe toujours.
update storage.buckets set file_size_limit = 10485760 where id = 'portfolio';

-- Une photo de ce chantier : prise à la visite ou pendant les travaux.
create function app.chantier_photo(p_chantier uuid, p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.visit_photos v where v.chantier_id = p_chantier and v.storage_path = p_path)
    or exists (select 1 from public.chantier_updates u
      where u.chantier_id = p_chantier and u.kind = 'photo' and u.storage_path = p_path)
$$;

-- Les photos proposées d'office : la toute première et la dernière.
create function app.chantier_photo_ends(p_chantier uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select array[(array_agg(p.path order by p.at))[1], (array_agg(p.path order by p.at desc))[1]]
  from (
    select v.storage_path as path, v.created_at as at from public.visit_photos v where v.chantier_id = p_chantier
    union all
    select u.storage_path, u.created_at from public.chantier_updates u
    where u.chantier_id = p_chantier and u.kind = 'photo' and u.storage_path is not null
  ) p
$$;

-- L'artisan demande. Le message part dans la conversation, écrit par lui.
create function public.ask_showcase(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.chantiers;
  s public.chantier_showcases;
  v_ends text[];
  v_before text := nullif(p ->> 'avant', '');
  v_after text := nullif(p ->> 'apres', '');
  v_title text := btrim(coalesce(p ->> 'titre', ''));
  v_body text := nullif(btrim(coalesce(p ->> 'texte', '')), '');
  v_message text := btrim(coalesce(p ->> 'message', ''));
  v_own boolean;
  v_id uuid;
begin
  select * into c from public.chantiers x
  where x.id = (p ->> 'chantier_id')::uuid and x.artisan_id = app.my_owned_artisan_id();
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if c.status not in ('travaux_termines', 'reserves_a_lever', 'receptionne', 'cloture') then
    raise exception 'Les travaux doivent être finis' using errcode = '22023';
  end if;
  select * into s from public.chantier_showcases x where x.chantier_id = c.id for update;
  if s.status = 'refusee' then
    raise exception 'Votre client a déjà dit non' using errcode = '22023';
  elsif s.status in ('demandee', 'accordee', 'publiee') then
    raise exception 'La demande est déjà faite' using errcode = '22023';
  elsif s.status = 'retiree' and not s.declared and s.answered_at is not null then
    raise exception 'Ces photos ont été retirées' using errcode = '22023';
  end if;
  if v_after is null then
    v_ends := app.chantier_photo_ends(c.id);
    v_after := v_ends[2];
    v_before := nullif(coalesce(v_before, v_ends[1]), v_after);
  end if;
  if v_after is null then
    raise exception 'Ajoutez d''abord une photo au chantier' using errcode = '22023';
  end if;
  if not app.chantier_photo(c.id, v_after) or v_before = v_after
    or (v_before is not null and not app.chantier_photo(c.id, v_before)) then
    raise exception 'Photo introuvable sur ce chantier' using errcode = '22023';
  end if;
  if char_length(v_title) not between 3 and 80 or char_length(coalesce(v_body, '')) > 400 then
    raise exception 'Titre de 3 à 80 caractères, texte de 400 au plus' using errcode = '22023';
  end if;
  v_own := c.particulier_id is null;
  if v_own and not coalesce((p ->> 'accord')::boolean, false) then
    raise exception 'L''accord de votre client est nécessaire' using errcode = '22023';
  end if;

  insert into public.chantier_showcases as x (chantier_id, artisan_id, title, body, before_path, after_path, status, declared, answered_at)
  values (c.id, c.artisan_id, v_title, v_body, v_before, v_after,
    case when v_own then 'accordee' else 'demandee' end, v_own, case when v_own then now() end)
  on conflict (chantier_id) do update set title = excluded.title, body = excluded.body, before_path = excluded.before_path,
    after_path = excluded.after_path, status = excluded.status, declared = excluded.declared, asked_at = now(),
    answered_at = excluded.answered_at, published_at = null, public_before = null, public_after = null
  returning x.id into v_id;
  if not v_own then
    perform public.send_message(c.id, v_message);
  end if;
  return v_id;
end;
$$;

-- Le client répond. Son oui l'écrit aussi dans la conversation.
create function public.answer_showcase(p_id uuid, p_ok boolean, p_message text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.chantier_showcases;
begin
  select x.* into s from public.chantier_showcases x
  join public.chantiers c on c.id = x.chantier_id and c.particulier_id = (select auth.uid())
  where x.id = p_id for update of x;
  if not found then
    raise exception 'Demande introuvable' using errcode = '42501';
  end if;
  if p_ok is null then
    raise exception 'Réponse attendue' using errcode = '22023';
  end if;
  if s.status <> 'demandee' then
    raise exception 'Vous avez déjà répondu' using errcode = '22023';
  end if;
  update public.chantier_showcases set status = case when p_ok then 'accordee' else 'refusee' end, answered_at = now()
  where id = s.id;
  if p_ok and btrim(coalesce(p_message, '')) <> '' then
    perform public.send_message(s.chantier_id, p_message);
  end if;
end;
$$;

-- process-upload : l'accord donné, quelles photos copier et dans quel dossier.
create function public.showcase_to_publish(p_id uuid, p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('artisan_id', s.artisan_id, 'avant', s.before_path, 'apres', s.after_path)
  from public.chantier_showcases s
  join public.chantiers c on c.id = s.chantier_id
  join public.artisans a on a.id = s.artisan_id
  where s.id = p_id and s.status = 'accordee' and p_user in (c.particulier_id, a.user_id)
$$;

create function public.showcase_published(p_id uuid, p_before text, p_after text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.chantier_showcases set status = 'publiee', published_at = now(), public_before = p_before, public_after = p_after
  where id = p_id and status = 'accordee' and starts_with(p_after, artisan_id::text || '/')
    and (p_before is null or starts_with(p_before, artisan_id::text || '/'));
  return found;
end;
$$;

-- Retirée par l'un ou par l'autre : les copies publiques à effacer.
create function public.showcase_withdraw(p_id uuid, p_user uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  s public.chantier_showcases;
begin
  select x.* into s from public.chantier_showcases x
  join public.chantiers c on c.id = x.chantier_id
  join public.artisans a on a.id = x.artisan_id
  where x.id = p_id and p_user in (c.particulier_id, a.user_id) for update of x;
  if not found or s.status = 'refusee' then
    return null;
  end if;
  update public.chantier_showcases set status = 'retiree', published_at = null, public_before = null, public_after = null,
    -- Retirée par l'artisan avant la réponse du client : il pourra la refaire.
    answered_at = case when s.status = 'demandee' then null else coalesce(answered_at, now()) end
  where id = s.id;
  return array_remove(array[s.public_before, s.public_after], null);
end;
$$;

-- La fiche publique : ni nom, ni adresse, ni prix. Un client parti de MENAO n'y est plus.
create function public.artisan_showcases(p_artisan_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'titre', s.title, 'texte', s.body, 'avant', s.public_before,
      'apres', s.public_after, 'ville', s.ville_nom) order by s.published_at desc), '[]'::jsonb)
  from (
    select x.*, c.ville_nom from public.chantier_showcases x
    join public.chantiers c on c.id = x.chantier_id
    where x.artisan_id = p_artisan_id and x.status = 'publiee' and (x.declared or c.particulier_id is not null)
      and (app.artisan_is_visible(p_artisan_id) or p_artisan_id = app.my_owned_artisan_id())
    order by x.published_at desc limit 12
  ) s
$$;

revoke all on function app.chantier_photo(uuid, text), app.chantier_photo_ends(uuid) from public, anon, authenticated;
revoke all on function public.ask_showcase(jsonb), public.answer_showcase(uuid, boolean, text) from public, anon;
grant execute on function public.ask_showcase(jsonb), public.answer_showcase(uuid, boolean, text) to authenticated;
revoke all on function public.showcase_to_publish(uuid, uuid), public.showcase_published(uuid, text, text),
  public.showcase_withdraw(uuid, uuid) from public, anon, authenticated;
grant execute on function public.showcase_to_publish(uuid, uuid), public.showcase_published(uuid, text, text),
  public.showcase_withdraw(uuid, uuid) to service_role;
revoke all on function public.artisan_showcases(uuid) from public;
grant execute on function public.artisan_showcases(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Le geste de l'assistante : la demande part après son oui, comme un message.
-- ---------------------------------------------------------------------------
create or replace function app.assistant_run(p_kind text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = 'courrier' then
    return app.assistant_run_letter(p_args);
  elsif p_kind = 'avant_apres' then
    return jsonb_build_object('id', public.ask_showcase(p_args));
  elsif p_kind = 'note_carnet' then
    if coalesce(btrim(p_args ->> 'texte'), '') = '' then
      raise exception 'Note vide' using errcode = '22023';
    end if;
    return jsonb_build_object('id', public.save_my_note(p_args ->> 'texte', null,
      (p_args ->> 'chantier_id')::uuid, (p_args ->> 'client_id')::uuid));
  elsif p_kind = 'consigne' then
    return jsonb_build_object('id', public.save_team_instruction((p_args ->> 'user_id')::uuid, p_args ->> 'texte',
      (p_args ->> 'pour_le')::date, (p_args ->> 'chantier_id')::uuid));
  elsif p_kind = 'consigne_faite' then
    perform public.set_instruction_done((p_args ->> 'id')::uuid, true, p_args ->> 'mot');
    return jsonb_build_object('id', p_args ->> 'id');
  elsif p_kind = any (app.assistant_office_kinds()) then
    return app.assistant_run_office(p_kind, p_args);
  elsif p_kind = any (app.assistant_more_kinds()) then
    return app.assistant_run_more(p_kind, p_args);
  end if;
  return app.assistant_run_second(p_kind, p_args);
end;
$$;
