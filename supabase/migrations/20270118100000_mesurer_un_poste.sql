-- Mesurer un poste sur les plans (F-404, ADR 0573) : la quantité d'un poste, tracée par l'artisan, garde
-- ses tracés et son calcul ; corrigée à la main ou par le chat, elle les perd.
alter table public.tender_lines add column quantity_marks jsonb
  check (quantity_marks is null or (kind = 'poste' and jsonb_typeof(quantity_marks) = 'object'
    and octet_length(quantity_marks::text) <= 200000));
comment on column public.tender_lines.quantity_marks is
  'Mesure de l''artisan sur les plans (F-404) : {way, heightMm, marks: [{kind, name, file, page, points, amount, minus}], before: {quantityMilli, source, detail}}.';

create function app.forget_line_marks()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- La mesure en cours remplace la précédente ; toute autre correction l'efface.
  if new.quantity_marks is not distinct from old.quantity_marks then
    new.quantity_marks := null;
    new.quantity_detail := null;
  end if;
  return new;
end;
$$;
create trigger tender_lines_forget_marks before update on public.tender_lines
  for each row
  when (old.quantity_marks is not null and new.quantity_milli is distinct from old.quantity_milli)
  execute function app.forget_line_marks();

/** Quantité mesurée d'un poste ; `p_marks` null : la mesure est retirée, la quantité d'avant revient. */
create function public.artisan_measure_tender_line(
  p_line_id uuid,
  p_quantity_milli bigint default null,
  p_detail text default null,
  p_marks jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders;
  l public.tender_lines;
  v_before jsonb;
begin
  select tl.* into l from public.tender_lines tl where tl.id = p_line_id and tl.kind = 'poste';
  if not found then
    raise exception 'Poste introuvable.' using errcode = '22023';
  end if;
  t := app.my_tender(l.tender_id);
  -- Ce que valait le poste avant sa première mesure.
  v_before := coalesce(l.quantity_marks -> 'before', jsonb_build_object(
    'quantityMilli', l.quantity_milli, 'source', l.quantity_source, 'detail', l.quantity_detail));
  if p_marks is null then
    update public.tender_lines
    set quantity_milli = (v_before ->> 'quantityMilli')::bigint,
      quantity_source = v_before ->> 'source',
      quantity_detail = v_before ->> 'detail',
      quantity_marks = null
    where id = l.id and quantity_marks is not null;
    return t.id;
  end if;
  if coalesce(p_quantity_milli, 0) <= 0 or p_quantity_milli > 1000000000000
    or jsonb_typeof(p_marks) <> 'object' or jsonb_typeof(p_marks -> 'marks') is distinct from 'array'
    or jsonb_array_length(p_marks -> 'marks') not between 1 and 100 then
    raise exception 'Mesure invalide.' using errcode = '22023';
  end if;
  -- Les tracés d'avant d'abord : la quantité change ensuite sans passer pour une correction.
  update public.tender_lines set quantity_marks = null
  where id = l.id and quantity_marks is not null;
  update public.tender_lines
  set quantity_milli = p_quantity_milli,
    quantity_source = 'trace',
    quantity_detail = left(p_detail, 1000),
    quantity_marks = p_marks || jsonb_build_object('before', v_before)
  where id = l.id;
  return t.id;
end;
$$;
revoke execute on function public.artisan_measure_tender_line(uuid, bigint, text, jsonb) from public, anon;
grant execute on function public.artisan_measure_tender_line(uuid, bigint, text, jsonb) to authenticated;

-- Recalcul du DPGF des plans : les mesures suivent leur poste.
create or replace function public.artisan_import_plan_lines(p_tender_id uuid, p_lines jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  v_count integer;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) > 1000 then
    raise exception 'Lignes invalides (1 000 au plus).' using errcode = '22023';
  end if;
  delete from public.tender_lines where tender_id = t.id;
  insert into public.tender_lines (tender_id, position, kind, lot, code, designation, unit_label,
    unit, quantity_milli, unit_price_ht_cents, price_source, price_reference, quantity_source,
    quantity_detail, quantity_marks)
  select t.id, l.ord::smallint, l.v ->> 'kind', left(l.v ->> 'lot', 300), left(l.v ->> 'code', 40),
    left(l.v ->> 'designation', 500), left(l.v ->> 'unitLabel', 20),
    (l.v ->> 'unit')::public.quote_unit, (l.v ->> 'quantityMilli')::bigint,
    (l.v ->> 'unitPriceHtCents')::integer,
    case
      when l.v ->> 'unitPriceHtCents' is null then null
      when l.v ->> 'priceSource' in ('bibliotheque', 'menao', 'manuel') then l.v ->> 'priceSource'
      else 'devis'
    end,
    left(l.v ->> 'priceReference', 200),
    case
      when l.v ->> 'kind' <> 'poste' then null
      when l.v ->> 'source' in ('plan', 'calcul', 'photo', 'manque', 'saisi', 'estime', 'trace',
        'partiel', 'compte', 'compte_verif')
        then l.v ->> 'source'
      else 'manque'
    end,
    left(l.v ->> 'detail', 1000),
    -- Quantité mesurée par l'artisan (F-404) : elle suit son poste.
    case when l.v ->> 'kind' = 'poste' then nullif(l.v -> 'marks', 'null'::jsonb) end
  from jsonb_array_elements(p_lines) with ordinality as l (v, ord);
  get diagnostics v_count = row_count;
  update public.tenders
  set imported_at = now(), quantities_checked_at = null
  where id = t.id;
  return v_count;
end;
$$;

-- Nouvelle version du DPGF : une mesure reste avec son poste.
create or replace function public.artisan_replace_tender_dpgf(p_tender_id uuid, p_source_path text, p_source_name text, p_sheet jsonb, p_lines jsonb, p_version jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_tender(p_tender_id);
  v_old jsonb;
begin
  if t.source_kind is not distinct from 'plan' then
    raise exception 'Ce DPGF se calcule depuis les plans : il n''a pas de fichier de l''architecte.'
      using errcode = '22023';
  end if;
  if coalesce(p_source_path, '') !~ ('^' || t.artisan_id::text || '/[0-9a-f-]{36}\.(xlsx|pdf)$')
    or p_source_path is not distinct from t.source_path then
    raise exception 'Fichier invalide.' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array'
    or jsonb_array_length(p_lines) not between 1 and 1000 then
    raise exception 'Un DPGF compte 1 000 lignes au plus.' using errcode = '22023';
  end if;

  -- Lignes d'avant, avec le détail des postes ajoutés par l'entreprise et ses mesures (F-404).
  select coalesce(jsonb_object_agg(tl.id, jsonb_build_object('detail', tl.quantity_detail,
    'quantity', tl.quantity_milli, 'marks', tl.quantity_marks)), '{}'::jsonb) into v_old
  from public.tender_lines tl where tl.tender_id = t.id;

  delete from public.tender_lines where tender_id = t.id;
  insert into public.tender_lines (id, tender_id, position, kind, lot, code, designation, unit_label,
    unit, architect_quantity_milli, quantity_milli, unit_price_ht_cents, price_source,
    price_reference, sheet_row, quantity_source, quantity_detail, added, revision, quantity_marks)
  select case when v_old ? (n.v ->> 'previousId') then (n.v ->> 'previousId')::uuid
      else gen_random_uuid() end,
    t.id, n.ord::smallint, n.v ->> 'kind',
    left(n.v ->> 'lot', 300), left(n.v ->> 'code', 40), left(n.v ->> 'designation', 500),
    left(n.v ->> 'unitLabel', 20), (n.v ->> 'unit')::public.quote_unit,
    (n.v ->> 'architectQuantityMilli')::bigint, (n.v ->> 'quantityMilli')::bigint,
    (n.v ->> 'unitPriceHtCents')::integer,
    case
      when n.v ->> 'unitPriceHtCents' is null then null
      when n.v ->> 'priceSource' in ('devis', 'bibliotheque', 'menao') then n.v ->> 'priceSource'
      else 'manuel'
    end,
    left(n.v ->> 'priceReference', 200), (n.v ->> 'sheetRow')::integer,
    case when k.marks is not null then 'trace' when (n.v ->> 'added')::boolean then 'saisi' end,
    case when k.marks is not null or (n.v ->> 'added')::boolean then k.old ->> 'detail' end,
    coalesce((n.v ->> 'added')::boolean, false),
    nullif(n.v -> 'revision', 'null'::jsonb),
    -- Mesure retirée plus tard : c'est la nouvelle quantité de l'architecte qui revient.
    case when (n.v ->> 'added')::boolean then k.marks
      else k.marks || jsonb_build_object('before', jsonb_build_object(
        'quantityMilli', (n.v ->> 'architectQuantityMilli')::bigint)) end
  from jsonb_array_elements(p_lines) with ordinality as n (v, ord)
  -- Une mesure reste tant que la quantité retenue est la sienne.
  cross join lateral (select v_old -> (n.v ->> 'previousId') as old,
    case when n.v ->> 'kind' = 'poste'
        and v_old -> (n.v ->> 'previousId') ->> 'quantity' = n.v ->> 'quantityMilli'
      then nullif(v_old -> (n.v ->> 'previousId') -> 'marks', 'null'::jsonb) end as marks) k;

  update public.tenders
  set source_path = p_source_path,
    source_name = left(nullif(btrim(coalesce(p_source_name, '')), ''), 200),
    source_kind = substring(p_source_path from '\.(xlsx|pdf)$'),
    sheet = coalesce(p_sheet, '{}'::jsonb),
    imported_at = now(),
    -- Rien n'a changé : rien à signaler.
    dpgf_version = case when jsonb_typeof(p_version) = 'object' then jsonb_build_object(
      'at', now(),
      'totalHtCents', p_version -> 'totalHtCents',
      'removed', coalesce(p_version -> 'removed', '[]'::jsonb)) end
  where id = t.id;
  return t.source_path;
end;
$$;
