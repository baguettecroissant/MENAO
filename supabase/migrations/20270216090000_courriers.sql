-- Courriers de l'entreprise (F-489, ADR 0650) : l'assistante ou l'artisan les écrit, MENAO les met en
-- page à l'en-tête des devis. Rien ne part tout seul : l'artisan imprime, envoie ou partage le PDF.
create table public.artisan_letters (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  chantier_id uuid references public.chantiers (id) on delete set null,
  client_id uuid references public.clients (id) on delete set null,
  recipient text not null check (char_length(recipient) between 1 and 120),
  -- Lignes de l'adresse, comme sur l'enveloppe.
  address text[] not null default '{}' check (cardinality(address) <= 6 and char_length(array_to_string(address, '')) <= 400),
  subject text not null check (char_length(subject) between 1 and 200),
  body text not null check (char_length(body) between 1 and 8000),
  -- Date écrite en tête.
  dated date not null default (now() at time zone 'Europe/Paris')::date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.artisan_letters is 'Courriers à en-tête (F-489) : lus et écrits par le patron seul, par les fonctions ci-dessous.';
create index artisan_letters_artisan_idx on public.artisan_letters (artisan_id, updated_at desc);
create index artisan_letters_author_idx on public.artisan_letters (author_id) where author_id is not null;
create index artisan_letters_chantier_idx on public.artisan_letters (chantier_id) where chantier_id is not null;
create index artisan_letters_client_idx on public.artisan_letters (client_id) where client_id is not null;

alter table public.artisan_letters enable row level security;
revoke all on public.artisan_letters from anon, authenticated;
grant select on public.artisan_letters to authenticated;
create policy "artisan_letters : lecture par le patron" on public.artisan_letters
  for select to authenticated using (artisan_id = (select app.my_owned_artisan_id()));

-- Écrit ou reprend un courrier. Sans nom ni adresse, ceux du client ou du chantier sont repris.
create function public.save_letter(p_letter jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_id uuid := (p_letter ->> 'id')::uuid;
  v_chantier uuid := (p_letter ->> 'chantier_id')::uuid;
  v_client uuid := (p_letter ->> 'client_id')::uuid;
  v_name text := left(btrim(coalesce(p_letter ->> 'nom', '')), 120);
  v_subject text := btrim(coalesce(p_letter ->> 'objet', ''));
  v_body text := btrim(coalesce(p_letter ->> 'texte', ''), E' \n\r\t');
  v_address text[];
  -- Écrit au client lui-même, et non à un tiers.
  v_own boolean := coalesce((p_letter ->> 'au_client')::boolean, false);
begin
  if v_artisan is null then
    raise exception 'Réservé au patron de l''entreprise' using errcode = '42501';
  end if;
  if v_chantier is not null then
    select coalesce(v_client, c.client_id) into v_client from public.chantiers c
    where c.id = v_chantier and c.artisan_id = v_artisan;
    if not found then
      raise exception 'Chantier introuvable' using errcode = '42501';
    end if;
  end if;
  if v_client is not null and not exists (select 1 from public.clients k where k.id = v_client and k.artisan_id = v_artisan) then
    raise exception 'Client introuvable' using errcode = '42501';
  end if;
  select coalesce(array_agg(left(btrim(l), 100) order by n) filter (where btrim(l) <> ''), '{}') into v_address
  from (select l, n from jsonb_array_elements_text(case when jsonb_typeof(p_letter -> 'adresse') = 'array'
    then p_letter -> 'adresse' else '[]'::jsonb end) with ordinality x (l, n) limit 6) x;

  -- Un courrier à un tiers (assureur, fournisseur) au sujet d'un chantier garde sa propre adresse.
  if v_client is not null and v_own then
    select coalesce(nullif(v_name, ''), nullif(btrim(k.company_name), ''), nullif(btrim(concat_ws(' ', k.first_name, k.last_name)), ''), ''),
      case when cardinality(v_address) > 0 then v_address
        else array_remove(array[nullif(btrim(k.adresse), ''), nullif(btrim(concat_ws(' ', k.code_postal, k.ville_nom)), '')], null) end
    into v_name, v_address from public.clients k where k.id = v_client;
  end if;
  if v_chantier is not null and v_own then
    select case when cardinality(v_address) > 0 then v_address
        else array_remove(array[nullif(btrim(c.adresse), ''), nullif(btrim(concat_ws(' ', c.code_postal, c.ville_nom)), '')], null) end
    into v_address from public.chantiers c where c.id = v_chantier;
  end if;

  if v_name = '' then
    raise exception 'À qui est ce courrier ?' using errcode = '22023';
  end if;
  if char_length(v_subject) not between 1 and 200 then
    raise exception 'Donnez un objet au courrier, en 200 caractères au plus' using errcode = '22023';
  end if;
  if char_length(v_body) not between 1 and 8000 then
    raise exception 'Écrivez le courrier, en 8 000 caractères au plus' using errcode = '22023';
  end if;
  if not public.consume_rate_limit('courrier:' || v_artisan::text, 60, 3600) then
    raise exception 'Trop de courriers d''un coup : patientez un peu' using errcode = '22023';
  end if;

  if v_id is not null then
    update public.artisan_letters l
    set recipient = v_name, address = v_address, subject = v_subject, body = v_body, chantier_id = v_chantier, client_id = v_client,
      dated = coalesce((p_letter ->> 'le')::date, l.dated), updated_at = clock_timestamp()
    where l.id = v_id and l.artisan_id = v_artisan;
    if not found then
      raise exception 'Ce courrier n''existe plus' using errcode = '22023';
    end if;
    return v_id;
  end if;
  insert into public.artisan_letters (artisan_id, author_id, chantier_id, client_id, recipient, address, subject, body, dated)
  values (v_artisan, (select auth.uid()), v_chantier, v_client, v_name, v_address, v_subject, v_body,
    coalesce((p_letter ->> 'le')::date, (now() at time zone 'Europe/Paris')::date))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.delete_letter(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.artisan_letters l where l.id = p_id and l.artisan_id = app.my_owned_artisan_id();
  if not found then
    raise exception 'Ce courrier n''existe plus' using errcode = '22023';
  end if;
end;
$$;

-- Le courrier et l'en-tête de l'entreprise, pour la page et le PDF. `null` : pas à lui.
create function public.letter_document(p_letter_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('letter', to_jsonb(l) - 'author_id' - 'artisan_id', 'issuer', app.issuer_snapshot(l.artisan_id),
    'signataire', (select nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '') from public.artisans a
      join public.profiles p on p.user_id = a.user_id where a.id = l.artisan_id))
  from public.artisan_letters l where l.id = p_letter_id and l.artisan_id = app.my_owned_artisan_id()
$$;

-- Tous les courriers et l'en-tête en une seule lecture : la page les montre en papier. `null` : pas patron.
create function public.my_letters() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('issuer', app.issuer_snapshot(a.id),
    'signataire', (select nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '') from public.profiles p where p.user_id = a.user_id),
    'letters', coalesce((select jsonb_agg(to_jsonb(l) - 'author_id' - 'artisan_id' order by l.updated_at desc, l.id)
      from (select * from public.artisan_letters x where x.artisan_id = a.id order by x.updated_at desc, x.id limit 300) l), '[]'::jsonb))
  from public.artisans a where a.id = app.my_owned_artisan_id()
$$;

revoke all on function public.save_letter(jsonb), public.delete_letter(uuid), public.letter_document(uuid), public.my_letters()
  from public, anon;
grant execute on function public.save_letter(jsonb), public.delete_letter(uuid), public.letter_document(uuid), public.my_letters()
  to authenticated;

-- ---------------------------------------------------------------------------
-- Le geste de l'assistante : écrit tout de suite, repris ou annulé d'un mot
-- ---------------------------------------------------------------------------
create function app.assistant_run_letter(p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_before public.artisan_letters;
  v_id uuid := (p_args ->> 'courrier_id')::uuid;
begin
  if v_id is not null then
    select * into v_before from public.artisan_letters l where l.id = v_id and l.artisan_id = app.my_owned_artisan_id();
  end if;
  v_id := public.save_letter((p_args - 'courrier_id') || case when v_id is null then '{}'::jsonb else jsonb_build_object('id', v_id) end);
  return (select jsonb_build_object('id', l.id, 'pose', l.updated_at, 'resultat', jsonb_build_object('courrier_id', l.id))
      || case when v_before.id is null then '{}'::jsonb else jsonb_build_object('avant', to_jsonb(v_before)) end
    from public.artisan_letters l where l.id = v_id);
end;
$$;

create function app.assistant_undo_letter(p_undo jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.artisan_letters;
  v_before jsonb := p_undo -> 'avant';
begin
  select * into v from public.artisan_letters l where l.id = (p_undo ->> 'id')::uuid and l.artisan_id = app.my_owned_artisan_id() for update;
  if not found then
    raise exception 'Ce courrier n''existe plus' using errcode = '22023';
  end if;
  if v.updated_at <> (p_undo ->> 'pose')::timestamptz then
    raise exception 'Ce courrier a changé depuis : reprenez-le dans Courriers' using errcode = '22023';
  end if;
  if v_before is null then
    perform public.delete_letter(v.id);
  else
    update public.artisan_letters l set recipient = x.recipient, address = x.address, subject = x.subject, body = x.body, dated = x.dated,
      chantier_id = (select c.id from public.chantiers c where c.id = x.chantier_id),
      client_id = (select k.id from public.clients k where k.id = x.client_id), updated_at = x.updated_at
    from jsonb_populate_record(null::public.artisan_letters, v_before) x where l.id = v.id;
  end if;
end;
$$;
revoke all on function app.assistant_run_letter(jsonb), app.assistant_undo_letter(jsonb) from public, anon, authenticated;

create or replace function app.assistant_run(p_kind text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = 'courrier' then
    return app.assistant_run_letter(p_args);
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

create or replace function app.assistant_undo(p_kind text, p_undo jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_undo ? 'preparation' then
    -- Geste confié, encore programmé : rien ne partira (F-483).
    perform public.assistant_preparation_cancel((p_undo ->> 'preparation')::uuid);
  elsif p_kind = 'courrier' then
    perform app.assistant_undo_letter(p_undo);
  elsif p_kind = 'note_carnet' then
    -- Reprise depuis dans le carnet : elle reste.
    if exists (
      select 1 from public.artisan_notes n
      where n.id = (p_undo ->> 'id')::uuid and n.user_id = (select auth.uid()) and n.updated_at <> n.created_at
    ) then
      raise exception 'Cette note a changé depuis : supprimez-la dans Mes notes' using errcode = '22023';
    end if;
    perform public.delete_my_note((p_undo ->> 'id')::uuid);
  elsif p_kind = 'consigne' then
    if exists (select 1 from public.team_instructions i where i.id = (p_undo ->> 'id')::uuid and i.done_at is not null) then
      raise exception 'C''est déjà fait : la consigne reste' using errcode = '22023';
    end if;
    perform public.delete_team_instruction((p_undo ->> 'id')::uuid);
  elsif p_kind = 'consigne_faite' then
    perform public.set_instruction_done((p_undo ->> 'id')::uuid, false);
  elsif p_kind = any (app.assistant_office_kinds()) then
    perform app.assistant_undo_office(p_kind, p_undo);
  elsif p_kind = any (app.assistant_more_kinds()) then
    perform app.assistant_undo_more(p_kind, p_undo);
  else
    perform app.assistant_undo_second(p_kind, p_undo);
  end if;
end;
$$;

-- La carte ouvre le courrier qu'elle vient d'écrire.
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.assistant_run_action(uuid, text)'::regprocedure);
  v_new text := pg_catalog.replace(v_def, $a$'numero', v_made -> 'numero'))$a$, $a$'numero', v_made -> 'numero', 'courrier', v_made -> 'courrier_id'))$a$);
begin
  if v_new = v_def then
    raise exception 'assistant_run_action : ligne de repère introuvable';
  end if;
  execute v_new;
end;
$do$;
