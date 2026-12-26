-- Prix de la bibliothèque MENAO dans un appel d'offres (F-378, ADR 0548).
--
-- Un poste sans ouvrage ni devis de l'entreprise peut prendre le prix d'un ouvrage MENAO. La source
-- est dite (« menao ») : l'artisan ne doit jamais croire que ce prix vient de ses propres devis.

alter table public.tender_lines drop constraint tender_lines_price_source_check;
alter table public.tender_lines add constraint tender_lines_price_source_check
  check (price_source is null or price_source in ('devis', 'manuel', 'bibliotheque', 'menao'));

create or replace function public.artisan_import_tender_lines(p_tender_id uuid, p_sheet jsonb, p_lines jsonb)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  t public.tenders := app.my_tender(p_tender_id);
  v_count integer;
begin
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) > 1000 then
    raise exception 'Lignes invalides (1 000 au plus).' using errcode = '22023';
  end if;
  delete from public.tender_lines where tender_id = t.id;
  insert into public.tender_lines (tender_id, position, kind, lot, code, designation, unit_label, unit,
    architect_quantity_milli, quantity_milli, unit_price_ht_cents, price_source, price_reference, sheet_row)
  select t.id, l.ord::smallint, l.v ->> 'kind', left(l.v ->> 'lot', 300), left(l.v ->> 'code', 40),
    left(l.v ->> 'designation', 500), left(l.v ->> 'unitLabel', 20), (l.v ->> 'unit')::public.quote_unit,
    (l.v ->> 'quantityMilli')::bigint, (l.v ->> 'quantityMilli')::bigint,
    (l.v ->> 'unitPriceHtCents')::integer,
    case
      when l.v ->> 'unitPriceHtCents' is null then null
      when l.v ->> 'priceSource' in ('bibliotheque', 'menao') then l.v ->> 'priceSource'
      else 'devis'
    end,
    left(l.v ->> 'priceReference', 200), (l.v ->> 'sheetRow')::integer
  from jsonb_array_elements(p_lines) with ordinality as l (v, ord);
  get diagnostics v_count = row_count;
  update public.tenders
  set sheet = coalesce(p_sheet, '{}'::jsonb), imported_at = now()
  where id = t.id;
  return v_count;
end;
$$;

create or replace function public.artisan_import_plan_lines(p_tender_id uuid, p_lines jsonb)
returns integer
language plpgsql
security definer
set search_path to ''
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
    quantity_detail)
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
    left(l.v ->> 'detail', 1000)
  from jsonb_array_elements(p_lines) with ordinality as l (v, ord);
  get diagnostics v_count = row_count;
  update public.tenders
  set imported_at = now(), quantities_checked_at = null
  where id = t.id;
  return v_count;
end;
$$;
