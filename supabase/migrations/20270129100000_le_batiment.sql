-- F-434 (ADR 0601) : le bâtiment. L'artisan valide une fois le contour du bâtiment ; dallage, murs,
-- doublage, cloisons, façades et toiture se calculent (packages/core) et entrent au relevé.

-- 1. Le contour et ses mesures, gardés avec le relevé ; le poste du bâtiment d'où vient un ouvrage.
alter table public.tenders add column plan_building jsonb
  check (plan_building is null
    or (jsonb_typeof(plan_building) = 'object' and octet_length(plan_building::text) <= 8000));
alter table public.tender_works add column building text
  check (building in ('decapage', 'fouilles', 'fondations', 'dallage', 'murs', 'plancher',
    'doublage', 'cloisons', 'ravalement', 'echafaudage', 'charpente', 'couverture', 'gouttieres',
    'terrasse', 'releves'));

comment on column public.tenders.plan_building is
  'Contour et mesures du bâtiment validés par l''artisan (F-434).';
comment on column public.tender_works.building is
  'Poste du bâtiment d''où vient cet ouvrage (F-434) ; nul pour les autres.';

-- 2. Enregistrer le bâtiment et ses postes choisis. Les postes d'avant sont remplacés, sauf ceux
--    que l'artisan a corrigés à la main et ne redemande pas.
create function public.artisan_save_plan_building(p_tender_id uuid, p_building jsonb, p_works jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  v_count integer;
  v_free integer;
begin
  if p_building is null or jsonb_typeof(p_building) <> 'object'
    or octet_length(p_building::text) > 8000 then
    raise exception 'Bâtiment invalide.' using errcode = '22023';
  end if;
  if p_works is null or jsonb_typeof(p_works) <> 'array' or jsonb_array_length(p_works) > 15 then
    raise exception 'Postes invalides.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_works) w
    where nullif(w ->> 'building', '') is null or w ->> 'quantityMilli' is null
      or w ->> 'trade' is null or not (w ->> 'trade' = any (t.plan_trades))
  ) or (select count(distinct w ->> 'building') from jsonb_array_elements(p_works) w)
    <> jsonb_array_length(p_works) then
    raise exception 'Postes invalides.' using errcode = '22023';
  end if;

  delete from public.tender_works o
  where o.tender_id = t.id and o.building is not null
    and (o.source = 'calcul'
      or o.building in (select w ->> 'building' from jsonb_array_elements(p_works) w));

  select 200 - count(*) into v_free from public.tender_works where tender_id = t.id;
  if v_free < jsonb_array_length(p_works) then
    raise exception 'Ouvrages invalides (200 au plus).' using errcode = '22023';
  end if;

  insert into public.tender_works (tender_id, position, name, kind, quantity_milli, source, detail,
    trade_code, file_index, page, building)
  select t.id, f.n, w.name, w.kind, w.quantity_milli, 'calcul', w.detail, w.trade_code,
    w.file_index, w.page, p.v ->> 'building'
  from app.plan_works_rows(p_works, t.plan_trades) w
  join jsonb_array_elements(p_works) with ordinality as p (v, ord) on p.ord = w.ord
  -- Places libres : une position ne dépasse jamais 200, même après plusieurs enregistrements.
  join (
    select g.n, row_number() over (order by g.n) as ord
    from generate_series(1, 200) as g (n)
    where not exists (
      select 1 from public.tender_works x where x.tender_id = t.id and x.position = g.n
    )
  ) f on f.ord = w.ord;
  get diagnostics v_count = row_count;

  update public.tenders set plan_building = p_building, quantities_checked_at = null
  where id = t.id;
  return v_count;
end;
$$;
revoke execute on function public.artisan_save_plan_building(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.artisan_save_plan_building(uuid, jsonb, jsonb) to authenticated;

-- 3. Le relevé corrigé garde la provenance d'un poste du bâtiment.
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
      'building', case when o.kind = w.kind then o.building end,
      'revision', case when o.quantity_milli is not distinct from w.quantity_milli then o.revision end
    ) order by w.ord), '[]'::jsonb)
  into v_rows
  from app.plan_works_rows(p_works, app.active_trades()) w
  left join public.tender_works o on o.id = w.work_id and o.tender_id = t.id;

  delete from public.tender_works where tender_id = t.id;
  insert into public.tender_works (tender_id, position, name, kind, quantity_milli, source,
    detail, trade_code, file_index, page, uncertain, room, removal, building, revision)
  select t.id, (v ->> 'ord')::smallint, v ->> 'name', v ->> 'kind', (v ->> 'quantity')::bigint,
    case when (v ->> 'changed')::boolean then 'saisi' else v ->> 'source' end,
    case when (v ->> 'changed')::boolean then null else v ->> 'detail' end,
    v ->> 'trade', (v ->> 'file')::smallint, (v ->> 'page')::smallint,
    case when (v ->> 'changed')::boolean then false else (v ->> 'uncertain')::boolean end,
    v ->> 'room', (v ->> 'removal')::boolean, v ->> 'building',
    nullif(v -> 'revision', 'null'::jsonb)
  from jsonb_array_elements(v_rows) v;
end;
$$;
