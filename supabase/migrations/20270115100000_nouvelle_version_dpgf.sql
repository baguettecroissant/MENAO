-- Nouvelle version d'un DPGF (F-396, ADR 0565) : l'architecte renvoie son tableau modifié. Les
-- postes retrouvés gardent leur prix ; ce qui a changé est marqué jusqu'à ce que l'artisan l'ait vu.

alter table public.tender_lines
  add column revision jsonb
    constraint tender_lines_revision_check
    check (revision is null or (jsonb_typeof(revision) = 'object' and pg_column_size(revision) <= 4000));
comment on column public.tender_lines.revision is
  'Ce qui a changé depuis la version précédente du DPGF : { new } ou { quantityMilli, ownQuantityMilli, designation, unitLabel } d''avant (F-396). Null : rien, ou déjà vu.';

alter table public.tenders
  add column dpgf_version jsonb
    constraint tenders_dpgf_version_check
    check (dpgf_version is null
      or (jsonb_typeof(dpgf_version) = 'object' and jsonb_typeof(dpgf_version -> 'removed') = 'array'
        and jsonb_array_length(dpgf_version -> 'removed') <= 1000));
comment on column public.tenders.dpgf_version is
  'Dernière version reçue du DPGF, tant que ses changements ne sont pas vus : { at, totalHtCents, removed: [{ code, designation, unitLabel, quantityMilli, unitPriceHtCents }] } (F-396).';

/*
 * Remplace le DPGF d'un appel d'offres par sa nouvelle version, en une fois : fichier, lignes, prix
 * repris et changements. Une ligne reprise garde son identifiant (previousId), à condition d'être de
 * cet appel d'offres. Plans reliés, cahier des charges, TVA et suivi ne bougent pas. Renvoie le
 * chemin de l'ancien fichier, à effacer du seau.
 */
create function public.artisan_replace_tender_dpgf(
  p_tender_id uuid,
  p_source_path text,
  p_source_name text,
  p_sheet jsonb,
  p_lines jsonb,
  p_version jsonb
)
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

  -- Lignes d'avant, avec le détail des postes ajoutés par l'entreprise.
  select coalesce(jsonb_object_agg(tl.id, tl.quantity_detail), '{}'::jsonb) into v_old
  from public.tender_lines tl where tl.tender_id = t.id;

  delete from public.tender_lines where tender_id = t.id;
  insert into public.tender_lines (id, tender_id, position, kind, lot, code, designation, unit_label,
    unit, architect_quantity_milli, quantity_milli, unit_price_ht_cents, price_source,
    price_reference, sheet_row, quantity_source, quantity_detail, added, revision)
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
    case when (n.v ->> 'added')::boolean then 'saisi' end,
    case when (n.v ->> 'added')::boolean then v_old ->> (n.v ->> 'previousId') end,
    coalesce((n.v ->> 'added')::boolean, false),
    nullif(n.v -> 'revision', 'null'::jsonb)
  from jsonb_array_elements(p_lines) with ordinality as n (v, ord);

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

/* « C'est vu » : les changements de la dernière version ne sont plus signalés. */
create function public.artisan_dismiss_tender_version(p_tender_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_tender(p_tender_id);
begin
  update public.tender_lines set revision = null where tender_id = t.id and revision is not null;
  update public.tenders set dpgf_version = null where id = t.id;
end;
$$;

revoke execute on function public.artisan_replace_tender_dpgf(uuid, text, text, jsonb, jsonb, jsonb) from public, anon;
revoke execute on function public.artisan_dismiss_tender_version(uuid) from public, anon;
grant execute on function public.artisan_replace_tender_dpgf(uuid, text, text, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.artisan_dismiss_tender_version(uuid) to authenticated;
