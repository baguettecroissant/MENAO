-- Dossier de plans qui se complète (F-392, ADR 0561) : un plan ajouté après coup est lu seul et
-- complète le relevé sans l'effacer ; ce qu'il change est proposé à l'artisan, pièce par pièce. Un
-- dossier long est lu en plusieurs passages, et MENAO sait dire quelles pages il a lues en détail.

-- 1. Fichiers déjà lus (les premiers de la liste : un plan s'ajoute toujours à la fin), et valeurs
--    d'un plan ajouté qui attendent la décision de l'artisan.
alter table public.tenders
  add column plan_files_read smallint not null default 0 check (plan_files_read between 0 and 10);
comment on column public.tenders.plan_files_read is
  'Nombre de plans déjà lus, à partir du premier (F-392) : les suivants ont été ajoutés après.';
update public.tenders set plan_files_read = jsonb_array_length(plan_files)
where source_kind = 'plan' and imported_at is not null;

alter table public.tender_rooms add column revision jsonb;
comment on column public.tender_rooms.revision is
  'Ce que dit un plan ajouté (F-392) : areaCm2 (null : la pièce n''y est plus), perimeterMm, file, page.';
alter table public.tender_works add column revision jsonb;
comment on column public.tender_works.revision is
  'Quantité écrite sur un plan ajouté (F-392) : quantityMilli, file, page.';

-- 2. Fichiers déposés : mêmes contrôles à la création et à l'ajout. 24 pages de PDF en images au
--    lieu de 12, et le nombre de pages du PDF.
create or replace function app.plan_pdf_pages(p_pages jsonb, p_artisan uuid)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_pages is null or jsonb_typeof(p_pages) = 'null' then
    return '[]'::jsonb;
  end if;
  if jsonb_typeof(p_pages) <> 'array' then
    raise exception 'Fichier invalide.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_pages) > 24 or exists (
    select 1 from jsonb_array_elements(p_pages) z
    where coalesce(z ->> 'path', '') !~ ('^' || p_artisan::text || '/[0-9a-f-]{36}\.jpg$')
      or coalesce(z ->> 'page', '') !~ '^[1-9]\d{0,2}$'
  ) then
    raise exception 'Fichier invalide.' using errcode = '22023';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
        'path', z.v ->> 'path',
        'page', (z.v ->> 'page')::integer
      ) order by z.ord), '[]'::jsonb)
    from jsonb_array_elements(p_pages) with ordinality as z (v, ord)
  );
end;
$$;

create function app.plan_files(p_files jsonb, p_artisan uuid, p_current jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_files jsonb;
begin
  if p_files is null or jsonb_typeof(p_files) <> 'array'
    or jsonb_array_length(p_files) not between 1 and 10
    or jsonb_array_length(p_files) + jsonb_array_length(p_current) > 10 then
    raise exception 'Déposez de 1 à 10 plans.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_files) f
    where coalesce(f ->> 'path', '') !~ ('^' || p_artisan::text || '/[0-9a-f-]{36}\.(pdf|jpg|png)$')
  ) then
    raise exception 'Fichier invalide.' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'path', f.v ->> 'path',
      'name', left(coalesce(nullif(btrim(coalesce(f.v ->> 'name', '')), ''), 'Plan'), 200),
      'kind', substring(f.v ->> 'path' from '\.(pdf|jpg|png)$'),
      -- Zones agrandies : seulement pour une photo.
      'tiles', case
        when f.v ->> 'path' ~ '\.pdf$' then '[]'::jsonb
        else app.plan_tiles(f.v -> 'tiles', p_artisan)
      end,
      -- Pages rendues en images : seulement pour un PDF.
      'pages', case
        when f.v ->> 'path' ~ '\.pdf$' then app.plan_pdf_pages(f.v -> 'pages', p_artisan)
        else '[]'::jsonb
      end,
      'pageCount', case
        when f.v ->> 'path' ~ '\.pdf$' and f.v ->> 'pageCount' ~ '^[1-9]\d{0,3}$'
          then (f.v ->> 'pageCount')::integer
      end,
      -- Zones agrandies pour la seconde lecture des symboles (ADR 0338).
      'symbolZones', app.plan_symbol_zones(f.v -> 'symbolZones', p_artisan)
    ) order by f.ord), '[]'::jsonb)
  into v_files
  from jsonb_array_elements(p_files) with ordinality as f (v, ord);
  v_files := p_current || v_files;

  -- Un même fichier ne sert qu'une fois : plans, zones et pages confondus.
  if exists (
    select 1
    from (
      select f ->> 'path' as path from jsonb_array_elements(v_files) f
      union all
      select z ->> 'path' from jsonb_array_elements(v_files) f,
        jsonb_array_elements(coalesce(f -> 'tiles', '[]'::jsonb) || coalesce(f -> 'pages', '[]'::jsonb)
          || coalesce(f -> 'symbolZones', '[]'::jsonb)) z
    ) p
    group by p.path having count(*) > 1
  ) then
    raise exception 'Fichier invalide.' using errcode = '22023';
  end if;
  return v_files;
end;
$$;

create or replace function public.artisan_create_plan_tender(p_name text, p_files jsonb, p_trades text[], p_client_name text DEFAULT NULL::text, p_due_on date DEFAULT NULL::date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.tender_artisan();
  v_files jsonb;
  v_trades text[];
  v_id uuid;
begin
  if nullif(btrim(coalesce(p_name, '')), '') is null then
    raise exception 'Nom du projet obligatoire.' using errcode = '22023';
  end if;
  v_files := app.plan_files(p_files, v_artisan, '[]'::jsonb);

  select coalesce(array_agg(distinct c), '{}') into v_trades from unnest(p_trades) c;
  if cardinality(v_trades) not between 1 and 20 or exists (
    select 1 from unnest(v_trades) c
    where not exists (select 1 from public.trades tr where tr.code = c and tr.active)
  ) then
    raise exception 'Choisissez au moins un métier.' using errcode = '22023';
  end if;

  insert into public.tenders (artisan_id, name, client_name, due_on, source_kind, plan_files,
    plan_trades, vat_rate_bp)
  select v_artisan, btrim(p_name), nullif(btrim(coalesce(p_client_name, '')), ''), p_due_on,
    'plan', v_files, v_trades, case when a.assujetti_tva is false then 0 else 2000 end
  from public.artisans a where a.id = v_artisan
  returning id into v_id;
  return v_id;
end;
$$;

/* Plans ajoutés à un dossier : à la suite des autres, lus ensuite par la fonction tender-sheet. */
create function public.artisan_add_plan_files(p_tender_id uuid, p_files jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  v_files jsonb := app.plan_files(p_files, t.artisan_id, t.plan_files);
begin
  update public.tenders set plan_files = v_files where id = t.id;
  return jsonb_array_length(v_files);
end;
$$;

/* Plans ajoutés mais pas lus, retirés du dossier : rend les fichiers à effacer du bucket. */
create function public.artisan_drop_unread_plans(p_tender_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  v_paths text[];
begin
  -- Un dossier garde toujours ses plans de départ : sans eux, il ne reste qu'à le supprimer.
  if t.plan_files_read = 0 then
    raise exception 'Ces plans n''ont pas encore été lus.' using errcode = '22023';
  end if;
  select coalesce(array_agg(p.path), '{}') into v_paths
  from (
    select f.v ->> 'path' as path
    from jsonb_array_elements(t.plan_files) with ordinality as f (v, ord)
    where f.ord > t.plan_files_read
    union all
    select z ->> 'path'
    from jsonb_array_elements(t.plan_files) with ordinality as f (v, ord),
      jsonb_array_elements(coalesce(f.v -> 'tiles', '[]'::jsonb) || coalesce(f.v -> 'pages', '[]'::jsonb)
        || coalesce(f.v -> 'symbolZones', '[]'::jsonb)) z
    where f.ord > t.plan_files_read
  ) p;
  update public.tenders
  set plan_files = (
    select coalesce(jsonb_agg(f.v order by f.ord), '[]'::jsonb)
    from jsonb_array_elements(t.plan_files) with ordinality as f (v, ord)
    where f.ord <= t.plan_files_read
  )
  where id = t.id;
  return v_paths;
end;
$$;

-- 3. Première lecture : tous les fichiers sont lus ; douze tracés gardés au lieu de quatre.
create or replace function public.artisan_import_plan_reading(p_tender_id uuid, p_rooms jsonb, p_counts jsonb, p_scale text DEFAULT NULL::text, p_works jsonb DEFAULT '[]'::jsonb, p_pages jsonb DEFAULT '[]'::jsonb, p_levels jsonb DEFAULT '[]'::jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  v_rooms integer;
  v_works integer;
begin
  delete from public.tender_rooms where tender_id = t.id;
  insert into public.tender_rooms (tender_id, position, level, name, area_cm2, perimeter_mm,
    height_mm, wet, habitable, source, file_index, page, uncertain)
  select t.id, r.ord::smallint, r.level, r.name, r.area_cm2, r.perimeter_mm, r.height_mm, r.wet,
    r.habitable, case when r.source = 'saisi' then 'plan' else r.source end, r.file_index, r.page,
    r.uncertain
  from app.plan_rooms_rows(p_rooms) r;
  get diagnostics v_rooms = row_count;

  delete from public.tender_works where tender_id = t.id;
  insert into public.tender_works (tender_id, position, name, kind, quantity_milli, source,
    detail, trade_code, file_index, page, uncertain)
  select t.id, w.ord::smallint, w.name, w.kind, w.quantity_milli,
    case when w.source = 'saisi' then 'plan' else w.source end,
    case when w.source = 'calcul' then w.detail end, w.trade_code, w.file_index, w.page,
    w.uncertain
  from app.plan_works_rows(coalesce(p_works, '[]'::jsonb), t.plan_trades) w;
  get diagnostics v_works = row_count;

  update public.tenders
  set plan_counts = app.plan_counts(coalesce(p_counts, '{}'::jsonb)),
    plan_scale = left(nullif(btrim(coalesce(p_scale, '')), ''), 40),
    plan_pages = app.plan_pages(p_pages),
    plan_levels = app.plan_levels(p_levels),
    plan_files_read = jsonb_array_length(plan_files),
    imported_at = now()
  where id = t.id;
  return v_rooms + v_works;
end;
$$;

create or replace function public.artisan_import_plan_traces(p_tender_id uuid, p_traces jsonb, p_estimates jsonb DEFAULT '[]'::jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  v_count integer;
begin
  if p_traces is null or jsonb_typeof(p_traces) <> 'array' then
    raise exception 'Tracés invalides.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_traces) > 12 or octet_length(p_traces::text) > 600000 then
    raise exception 'Tracés invalides.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_traces) x
    where coalesce(x ->> 'file', '') !~ '^(10|[1-9])$'
      or coalesce(x ->> 'width', '') !~ '^[1-9]\d{2,3}$'
      or coalesce(x ->> 'height', '') !~ '^[1-9]\d{2,3}$'
      or coalesce(x ->> 'umPerPx', '') !~ '^[1-9]\d{1,6}$'
      or jsonb_typeof(x -> 'rooms') is distinct from 'array'
      or jsonb_array_length(case when jsonb_typeof(x -> 'rooms') = 'array' then x -> 'rooms'
        else '[]'::jsonb end) > 60
  ) then
    raise exception 'Tracés invalides.' using errcode = '22023';
  end if;
  if p_estimates is null or jsonb_typeof(p_estimates) <> 'array' then
    raise exception 'Estimations invalides.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_estimates) > 200
    or exists (
      select 1 from jsonb_array_elements(p_estimates) e
      where coalesce(e ->> 'position', '') !~ '^[1-9]\d{0,2}$'
        or coalesce(e ->> 'areaCm2', '') !~ '^[1-9]\d{0,8}$'
        or coalesce(e ->> 'perimeterMm', '') !~ '^[1-9]\d{0,6}$'
    ) then
    raise exception 'Estimations invalides.' using errcode = '22023';
  end if;

  update public.tender_rooms r
  set area_cm2 = (e ->> 'areaCm2')::integer,
    perimeter_mm = coalesce(r.perimeter_mm, (e ->> 'perimeterMm')::integer),
    source = 'estime',
    uncertain = false
  from jsonb_array_elements(p_estimates) e
  where r.tender_id = t.id
    and r.position = (e ->> 'position')::smallint
    and r.area_cm2 is null
    and (e ->> 'areaCm2')::bigint between 1 and 100000000
    and (e ->> 'perimeterMm')::bigint between 1 and 2000000;
  get diagnostics v_count = row_count;

  update public.tenders set plan_traces = p_traces where id = t.id;
  return v_count;
end;
$$;

/* Appareils comptés sur une page, gardés avec son type : les étages s'additionnent ensuite. */
create function app.plan_page_counts(p_counts jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
  from jsonb_each(app.plan_counts(
    case when jsonb_typeof(p_counts) = 'object' then p_counts else '{}'::jsonb end
  )) e
  where jsonb_typeof(e.value) = 'number'
$$;

create or replace function app.plan_page_labels(p_labels jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'file', (l.v ->> 'file')::integer,
      'page', (l.v ->> 'page')::integer,
      'label', left(btrim(coalesce(l.v ->> 'label', '')), 80),
      'role', l.v ->> 'role',
      'counts', app.plan_page_counts(l.v -> 'counts')
    ) order by l.ord), '[]'::jsonb)
  from jsonb_array_elements(
    case when jsonb_typeof(p_labels) = 'array' then p_labels else '[]'::jsonb end
  ) with ordinality as l (v, ord)
  where l.ord <= 100
    and coalesce(l.v ->> 'file', '') ~ '^(10|[1-9])$'
    and coalesce(l.v ->> 'page', '') ~ '^[1-9]\d{0,2}$'
    and l.v ->> 'role' in ('existant', 'projet', 'inconnu')
$$;

/* Autres quantités données par un plan ajouté, gardées en attente sur leur ouvrage. */
create function app.revise_plan_works(p_tender_id uuid, p_revisions jsonb)
returns void
language sql
set search_path = ''
as $$
  update public.tender_works x
  set revision = jsonb_build_object(
    'quantityMilli', (f ->> 'quantityMilli')::bigint,
    'file', (f ->> 'file')::smallint,
    'page', (f ->> 'page')::smallint)
  from jsonb_array_elements(coalesce(p_revisions, '[]'::jsonb)) f
  where x.tender_id = p_tender_id and x.id = (f ->> 'id')::uuid
    and (f ->> 'quantityMilli')::bigint between 1 and 10000000000
    and (x.kind <> 'nombre' or (f ->> 'quantityMilli')::bigint % 1000 = 0)
$$;

-- 4. Lecture d'un plan ajouté : pièces et ouvrages nouveaux à la suite, mesures manquantes remplies,
--    autres valeurs gardées en attente. Rien de ce que l'artisan a saisi n'est remplacé.
create function public.artisan_add_plan_reading(p_tender_id uuid, p_reading jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  r jsonb := coalesce(p_reading, '{}'::jsonb);
  v_rooms jsonb;
  v_works jsonb;
  v_base integer;
  v_added integer;
  v_count integer;
begin
  if jsonb_typeof(r) <> 'object' then
    raise exception 'Lecture invalide.' using errcode = '22023';
  end if;
  -- Deux lectures lancées en même temps ne s'ajoutent pas l'une à l'autre.
  if (r ->> 'filesRead')::integer is distinct from t.plan_files_read then
    raise exception 'Ces plans viennent d''être lus.' using errcode = '40001';
  end if;
  v_rooms := coalesce(r -> 'rooms', '[]'::jsonb);
  v_works := coalesce(r -> 'works', '[]'::jsonb);

  select coalesce(max(position), 0) into v_base from public.tender_rooms where tender_id = t.id;
  insert into public.tender_rooms (tender_id, position, level, name, area_cm2, perimeter_mm,
    height_mm, wet, habitable, source, file_index, page, uncertain)
  select t.id, (v_base + x.ord)::smallint, x.level, x.name, x.area_cm2, x.perimeter_mm, x.height_mm,
    x.wet, x.habitable, case when x.source = 'saisi' then 'plan' else x.source end, x.file_index,
    x.page, x.uncertain
  from app.plan_rooms_rows(v_rooms) x
  where v_base + x.ord <= 200;
  get diagnostics v_added = row_count;

  update public.tender_rooms x
  set area_cm2 = coalesce(x.area_cm2, (f ->> 'areaCm2')::integer),
    perimeter_mm = coalesce(x.perimeter_mm, (f ->> 'perimeterMm')::integer),
    height_mm = coalesce(x.height_mm, (f ->> 'heightMm')::integer),
    source = case when x.area_cm2 is null and f ->> 'areaCm2' is not null then 'plan' else x.source end
  from jsonb_array_elements(coalesce(r -> 'fills', '[]'::jsonb)) f
  where x.tender_id = t.id and x.id = (f ->> 'id')::uuid;

  update public.tender_rooms x
  set revision = jsonb_build_object(
    'areaCm2', (f ->> 'areaCm2')::integer,
    'perimeterMm', (f ->> 'perimeterMm')::integer,
    'file', (f ->> 'file')::smallint,
    'page', (f ->> 'page')::smallint)
  from jsonb_array_elements(coalesce(r -> 'roomRevisions', '[]'::jsonb)) f
  where x.tender_id = t.id and x.id = (f ->> 'id')::uuid;

  select coalesce(max(position), 0) into v_base from public.tender_works where tender_id = t.id;
  insert into public.tender_works (tender_id, position, name, kind, quantity_milli, source,
    detail, trade_code, file_index, page, uncertain)
  select t.id, (v_base + w.ord)::smallint, w.name, w.kind, w.quantity_milli,
    case when w.source = 'saisi' then 'plan' else w.source end,
    case when w.source = 'calcul' then w.detail end, w.trade_code, w.file_index, w.page,
    w.uncertain
  from app.plan_works_rows(v_works, app.active_trades()) w
  where v_base + w.ord <= 200;
  get diagnostics v_count = row_count;

  perform app.revise_plan_works(t.id, r -> 'workRevisions');

  update public.tenders
  set plan_counts = case when r ? 'counts' then app.plan_counts(r -> 'counts') else plan_counts end,
    plan_scale = coalesce(plan_scale, left(nullif(btrim(coalesce(r ->> 'scale', '')), ''), 40)),
    plan_pages = app.plan_pages(plan_pages || coalesce(r -> 'pages', '[]'::jsonb)),
    plan_levels = app.plan_levels(plan_levels || coalesce(r -> 'levels', '[]'::jsonb)),
    plan_files_read = jsonb_array_length(plan_files),
    quantities_checked_at = null
  where id = t.id;
  return v_added + v_count;
end;
$$;

-- 5. Lecture en détail d'un passage de plus (tracés, symboles, ouvrages écrits, revêtements),
--    enregistrée d'un seul coup. Un lot écarté faute de mention revient quand un plan le demande.
create function public.artisan_add_plan_details(p_tender_id uuid, p_details jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  d jsonb := coalesce(p_details, '{}'::jsonb);
  v_works jsonb;
  v_idle text[];
  v_new text[];
  v_lots text[];
  v_base integer;
  v_count integer := 0;
begin
  if jsonb_typeof(d) <> 'object' then
    raise exception 'Lecture invalide.' using errcode = '22023';
  end if;
  if (d ->> 'pagesRead')::integer is distinct from jsonb_array_length(t.plan_page_labels) then
    raise exception 'Ces pages viennent d''être lues.' using errcode = '40001';
  end if;
  if d ? 'traces' then
    perform public.artisan_import_plan_traces(t.id, d -> 'traces', coalesce(d -> 'estimates', '[]'::jsonb));
  end if;
  if d ? 'symbols' then
    perform public.artisan_import_plan_symbols(t.id, d -> 'symbols', d -> 'legend', '{}'::jsonb,
      coalesce(d -> 'labels', t.plan_page_labels));
  end if;
  if d ? 'counts' then
    update public.tenders set plan_counts = app.plan_counts(d -> 'counts') where id = t.id;
  end if;

  v_works := coalesce(d -> 'works', '[]'::jsonb);
  select coalesce(max(position), 0) into v_base from public.tender_works where tender_id = t.id;
  insert into public.tender_works (tender_id, position, name, kind, quantity_milli, source,
    detail, trade_code, file_index, page, uncertain, room, removal)
  select t.id, (v_base + w.ord)::smallint, w.name, w.kind, w.quantity_milli,
    case when w.source = 'saisi' then 'plan' else w.source end,
    case when w.source = 'calcul' then w.detail end, w.trade_code, w.file_index, w.page,
    w.uncertain, w.room, w.removal
  from app.plan_works_rows(v_works, app.active_trades()) w
  where v_base + w.ord <= 200;
  get diagnostics v_count = row_count;
  perform app.revise_plan_works(t.id, d -> 'workRevisions');

  select coalesce(array_agg(x), '{}') into v_idle
  from jsonb_array_elements_text(coalesce(d -> 'idle', '[]'::jsonb)) x;
  select coalesce(array_agg(distinct c.code order by c.code), '{}') into v_new
  from (
    select case when w.removal then 'demolition' else w.trade_code end as code
    from public.tender_works w where w.tender_id = t.id and w.position > v_base
    union
    select x from jsonb_array_elements_text(coalesce(d -> 'lots', '[]'::jsonb)) x
    where x = any (app.active_trades())
  ) c
  where c.code is not null and c.code <> all (t.plan_trades);
  v_lots := (array(
    select x.c from unnest(t.plan_trades) with ordinality as x (c, ord)
    where x.c <> all (v_idle) order by x.ord
  ) || v_new)[1:20];
  if coalesce(cardinality(v_lots), 0) > 0 then
    update public.tenders
    set plan_trades = v_lots,
      plan_lots_idle = array(
        select distinct x from unnest(t.plan_lots_idle || t.plan_trades) x
        where x <> all (v_lots) order by x)
    where id = t.id;
  end if;

  if jsonb_array_length(coalesce(d -> 'finishes', '[]'::jsonb)) > 0 then
    perform public.artisan_import_plan_finishes(t.id, d -> 'finishes');
  end if;
  if v_count > 0 or jsonb_array_length(coalesce(d -> 'workRevisions', '[]'::jsonb)) > 0 then
    update public.tenders set quantities_checked_at = null where id = t.id;
  end if;
  return v_count;
end;
$$;

-- 6. Décision de l'artisan : une valeur validée ou corrigée efface celle qui attendait ; une pièce
--    que le nouveau plan ne montre plus se retire.
create or replace function public.artisan_save_plan_rooms(p_tender_id uuid, p_rooms jsonb, p_counts jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  v_rows jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
      'ord', r.ord, 'level', r.level, 'name', r.name, 'area', r.area_cm2,
      'perimeter', r.perimeter_mm, 'height', r.height_mm, 'wet', r.wet, 'habitable', r.habitable,
      'changed', o.id is null or (o.level, o.name, o.area_cm2, o.perimeter_mm, o.height_mm, o.wet,
        o.habitable) is distinct from (r.level, r.name, r.area_cm2, r.perimeter_mm, r.height_mm,
        r.wet, r.habitable),
      'source', o.source, 'file', o.file_index, 'page', o.page, 'uncertain', o.uncertain,
      'floor', o.floor, 'walls', o.walls, 'ceiling', o.ceiling, 'tile', o.tile_height_mm,
      'floorNote', o.floor_note, 'wallsNote', o.walls_note, 'ceilingNote', o.ceiling_note,
      -- Autre surface donnée par un plan ajouté : elle attend, sauf si l'artisan vient de trancher.
      'revision', case when o.area_cm2 is not distinct from r.area_cm2 then o.revision end
    ) order by r.ord), '[]'::jsonb)
  into v_rows
  from app.plan_rooms_rows(p_rooms) r
  left join public.tender_rooms o on o.id = r.room_id and o.tender_id = t.id;

  delete from public.tender_rooms where tender_id = t.id;
  insert into public.tender_rooms (tender_id, position, level, name, area_cm2, perimeter_mm,
    height_mm, wet, habitable, source, file_index, page, uncertain, floor, walls, ceiling,
    tile_height_mm, floor_note, walls_note, ceiling_note, revision)
  select t.id, (v ->> 'ord')::smallint, v ->> 'level', v ->> 'name', (v ->> 'area')::integer,
    (v ->> 'perimeter')::integer, (v ->> 'height')::integer, (v ->> 'wet')::boolean,
    (v ->> 'habitable')::boolean,
    case when (v ->> 'changed')::boolean then 'saisi' else v ->> 'source' end,
    (v ->> 'file')::smallint, (v ->> 'page')::smallint,
    case when (v ->> 'changed')::boolean then false else (v ->> 'uncertain')::boolean end,
    v ->> 'floor', v ->> 'walls', v ->> 'ceiling', (v ->> 'tile')::integer,
    v ->> 'floorNote', v ->> 'wallsNote', v ->> 'ceilingNote', nullif(v -> 'revision', 'null'::jsonb)
  from jsonb_array_elements(v_rows) v;

  update public.tenders
  set plan_counts = app.plan_counts(coalesce(p_counts, '{}'::jsonb))
  where id = t.id;
end;
$$;

create or replace function public.artisan_save_plan_works(p_tender_id uuid, p_works jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  v_rows jsonb;
begin
  -- Ouvrages fusionnés avec l'existant, gardés en mémoire avant de remplacer le relevé.
  select coalesce(jsonb_agg(jsonb_build_object(
      'ord', w.ord, 'name', w.name, 'kind', w.kind, 'quantity', w.quantity_milli,
      'trade', w.trade_code,
      'changed', o.id is null
        or (o.kind, o.quantity_milli) is distinct from (w.kind, w.quantity_milli),
      'source', o.source, 'detail', o.detail, 'file', o.file_index, 'page', o.page,
      'uncertain', o.uncertain, 'room', o.room, 'removal', coalesce(o.removal, false),
      'revision', case when o.quantity_milli is not distinct from w.quantity_milli then o.revision end
    ) order by w.ord), '[]'::jsonb)
  into v_rows
  from app.plan_works_rows(p_works, app.active_trades()) w
  left join public.tender_works o on o.id = w.work_id and o.tender_id = t.id;

  delete from public.tender_works where tender_id = t.id;
  insert into public.tender_works (tender_id, position, name, kind, quantity_milli, source,
    detail, trade_code, file_index, page, uncertain, room, removal, revision)
  select t.id, (v ->> 'ord')::smallint, v ->> 'name', v ->> 'kind', (v ->> 'quantity')::bigint,
    case when (v ->> 'changed')::boolean then 'saisi' else v ->> 'source' end,
    case when (v ->> 'changed')::boolean then null else v ->> 'detail' end,
    v ->> 'trade', (v ->> 'file')::smallint, (v ->> 'page')::smallint,
    case when (v ->> 'changed')::boolean then false else (v ->> 'uncertain')::boolean end,
    v ->> 'room', (v ->> 'removal')::boolean, nullif(v -> 'revision', 'null'::jsonb)
  from jsonb_array_elements(v_rows) v;
end;
$$;

create or replace function public.artisan_check_plan_point(p_tender_id uuid, p_key text, p_target uuid DEFAULT NULL::uuid, p_value bigint DEFAULT NULL::bigint, p_height_mm integer DEFAULT NULL::integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  v_kind text := split_part(coalesce(p_key, ''), ':', 1);
  v_type text := substr(coalesce(p_key, ''), char_length(v_kind) + 2);
  v_value bigint := null;
begin
  if p_key is null or char_length(p_key) > 240 or v_kind not in ('piece', 'ouvrage', 'symbole')
    or v_type = '' then
    raise exception 'Point à vérifier invalide.' using errcode = '22023';
  end if;
  if not t.plan_checks ? p_key
    and (select count(*) from jsonb_object_keys(t.plan_checks)) >= 500 then
    raise exception 'Trop de points vérifiés sur cet appel d''offres.' using errcode = '22023';
  end if;

  if v_kind = 'piece' then
    if p_target is null or p_value is null or p_value not between 1 and 100000000
      or (p_height_mm is not null and p_height_mm not between 1500 and 10000) then
      raise exception 'Surface ou hauteur invalide.' using errcode = '22023';
    end if;
    -- Surface du plan ajouté retenue : son périmètre et sa page viennent avec elle.
    update public.tender_rooms r
    set area_cm2 = p_value::integer,
      perimeter_mm = case when (r.revision ->> 'areaCm2')::bigint = p_value
        then coalesce((r.revision ->> 'perimeterMm')::integer, r.perimeter_mm) else r.perimeter_mm end,
      file_index = case when (r.revision ->> 'areaCm2')::bigint = p_value
        then coalesce((r.revision ->> 'file')::smallint, r.file_index) else r.file_index end,
      page = case when (r.revision ->> 'areaCm2')::bigint = p_value
        then (r.revision ->> 'page')::smallint else r.page end,
      height_mm = coalesce(p_height_mm, r.height_mm),
      source = 'saisi',
      uncertain = false,
      revision = null
    where r.id = p_target and r.tender_id = t.id;
    if not found then
      raise exception 'Pièce introuvable.' using errcode = '22023';
    end if;
    v_value := p_value;
  elsif v_kind = 'ouvrage' then
    if p_target is null or p_value is null or p_value not between 1 and 10000000000 then
      raise exception 'Quantité invalide.' using errcode = '22023';
    end if;
    update public.tender_works w
    set quantity_milli = p_value,
      source = 'saisi',
      detail = null,
      uncertain = false,
      file_index = case when (w.revision ->> 'quantityMilli')::bigint = p_value
        then coalesce((w.revision ->> 'file')::smallint, w.file_index) else w.file_index end,
      page = case when (w.revision ->> 'quantityMilli')::bigint = p_value
        then (w.revision ->> 'page')::smallint else w.page end,
      revision = null
    where w.id = p_target and w.tender_id = t.id
      and (w.kind <> 'nombre' or p_value % 1000 = 0);
    if not found then
      raise exception 'Ouvrage introuvable ou quantité invalide.' using errcode = '22023';
    end if;
    v_value := p_value;
  else
    update public.tenders
    set plan_symbols = (
      select coalesce(jsonb_agg(
          case when s.v ->> 'type' = v_type then s.v || '{"doubt": false}'::jsonb else s.v end
          order by s.ord), '[]'::jsonb)
      from jsonb_array_elements(t.plan_symbols) with ordinality as s (v, ord)
    )
    where id = t.id;
  end if;

  update public.tenders
  set plan_checks = plan_checks || jsonb_build_object(p_key, v_value),
    quantities_checked_at = null
  where id = t.id;
end;
$$;

create function public.artisan_remove_plan_room(p_tender_id uuid, p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
begin
  delete from public.tender_rooms where id = p_room_id and tender_id = t.id;
  if not found then
    raise exception 'Pièce introuvable.' using errcode = '22023';
  end if;
  update public.tenders set quantities_checked_at = null where id = t.id;
end;
$$;

revoke execute on function
  app.plan_files(jsonb, uuid, jsonb),
  app.plan_page_counts(jsonb),
  app.revise_plan_works(uuid, jsonb)
from public, anon, authenticated;
revoke execute on function
  public.artisan_add_plan_files(uuid, jsonb),
  public.artisan_drop_unread_plans(uuid),
  public.artisan_add_plan_reading(uuid, jsonb),
  public.artisan_add_plan_details(uuid, jsonb),
  public.artisan_remove_plan_room(uuid, uuid)
from public, anon;
grant execute on function
  public.artisan_add_plan_files(uuid, jsonb),
  public.artisan_drop_unread_plans(uuid),
  public.artisan_add_plan_reading(uuid, jsonb),
  public.artisan_add_plan_details(uuid, jsonb),
  public.artisan_remove_plan_room(uuid, uuid)
to authenticated;
