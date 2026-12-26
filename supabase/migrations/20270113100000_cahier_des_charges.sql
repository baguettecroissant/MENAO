-- Cahier des charges d'un appel d'offres (CCTP, F-391, ADR 0560) : le texte de la pièce écrite, lu
-- dans le navigateur, est gardé page par page. MENAO montre sous chaque poste l'article qui le
-- décrit, et « Demander à MENAO » peut le citer. Le fichier reste dans le bucket privé tender-files.
create table public.tender_documents (
  id uuid primary key default gen_random_uuid(),
  tender_id uuid not null references public.tenders (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  path text not null unique,
  kind text not null check (kind in ('pdf', 'docx')),
  -- Texte de chaque page ; une page sans texte garde sa place, vide.
  pages text[] not null check (cardinality(pages) between 1 and 600),
  created_at timestamptz not null default now()
);
create index tender_documents_tender_idx on public.tender_documents (tender_id);
comment on table public.tender_documents is
  'Pièces écrites d''un appel d''offres (F-391) : texte par page, fichier dans tender-files.';

alter table public.tender_documents enable row level security;
revoke insert, update, delete, truncate on public.tender_documents from anon, authenticated;

-- Lecture : l'entreprise et les admins, comme les lignes de l'appel d'offres.
create policy "tender_documents : lecture par l'entreprise ou un admin"
  on public.tender_documents for select to authenticated
  using (exists (
    select 1 from public.tenders t
    where t.id = tender_documents.tender_id
      and (t.artisan_id = (select app.my_owned_artisan_id()) or (select app.is_admin()))
  ));

update storage.buckets
set allowed_mime_types = array_append(allowed_mime_types,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
where id = 'tender-files'
  and not ('application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    = any (allowed_mime_types));

-- Ajoute une pièce déjà déposée dans tender-files, avec son texte.
create function public.artisan_add_tender_document(
  p_tender_id uuid, p_name text, p_path text, p_pages text[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_tender(p_tender_id);
  v_id uuid;
begin
  if p_path is null or p_path !~ ('^' || t.artisan_id::text || '/[0-9a-f-]{36}\.(pdf|docx)$') then
    raise exception 'Fichier invalide.' using errcode = '22023';
  end if;
  if p_pages is null or cardinality(p_pages) not between 1 and 600
    or char_length(array_to_string(p_pages, '')) not between 1 and 2000000 then
    raise exception 'Texte absent ou trop long.' using errcode = '22023';
  end if;
  if (select count(*) from public.tender_documents d where d.tender_id = t.id) >= 10 then
    raise exception 'Dix pièces au plus par appel d''offres.' using errcode = '22023';
  end if;
  insert into public.tender_documents (tender_id, name, path, kind, pages)
  values (t.id, coalesce(left(nullif(btrim(coalesce(p_name, '')), ''), 200), 'CCTP'), p_path,
    substring(p_path from '\.(pdf|docx)$'),
    (select array_agg(coalesce(page, '') order by ord)
     from unnest(p_pages) with ordinality as x (page, ord)))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.artisan_add_tender_document(uuid, text, text, text[]) from public, anon;
grant execute on function public.artisan_add_tender_document(uuid, text, text, text[]) to authenticated;

-- Retire une pièce ; renvoie le chemin du fichier, que le site supprime du bucket. Sans condition
-- de formule : l'artisan garde la main sur ses données.
create function public.artisan_remove_tender_document(p_document_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
begin
  delete from public.tender_documents d
  using public.tenders t
  where d.id = p_document_id and t.id = d.tender_id and t.artisan_id = app.my_owned_artisan_id()
  returning d.path into v_path;
  if not found then
    raise exception 'Pièce introuvable.' using errcode = '22023';
  end if;
  return v_path;
end;
$$;
revoke execute on function public.artisan_remove_tender_document(uuid) from public, anon;
grant execute on function public.artisan_remove_tender_document(uuid) to authenticated;

-- Suppression d'un appel d'offres : les chemins des pièces écrites s'ajoutent à ceux du DPGF et des
-- plans. Reprend la version en service (argent au patron seul, 20261211100100).
create or replace function public.artisan_delete_tender(p_tender_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
  v_files jsonb;
  v_documents text[];
begin
  select array_agg(d.path order by d.created_at, d.id) into v_documents
  from public.tender_documents d where d.tender_id = p_tender_id;
  delete from public.tenders
  where id = p_tender_id and artisan_id = app.my_owned_artisan_id()
  returning source_path, plan_files into v_path, v_files;
  if not found then
    raise exception 'Appel d''offres introuvable.' using errcode = '22023';
  end if;
  return array_remove(
    array_prepend(v_path, coalesce(
      (select array_agg(p.path order by p.ord, p.sub)
       from (
         select f.v ->> 'path' as path, f.ord, 0::bigint as sub
         from jsonb_array_elements(v_files) with ordinality as f (v, ord)
         union all
         select z.v ->> 'path', f.ord, z.ord
         from jsonb_array_elements(v_files) with ordinality as f (v, ord),
           jsonb_array_elements(
             case when jsonb_typeof(f.v -> 'tiles') = 'array' then f.v -> 'tiles' else '[]'::jsonb end
             || case when jsonb_typeof(f.v -> 'pages') = 'array' then f.v -> 'pages' else '[]'::jsonb end
             || case when jsonb_typeof(f.v -> 'symbolZones') = 'array' then f.v -> 'symbolZones'
               else '[]'::jsonb end
           ) with ordinality as z (v, ord)
       ) p), '{}'
    )) || coalesce(v_documents, '{}'),
    null
  );
end;
$$;
