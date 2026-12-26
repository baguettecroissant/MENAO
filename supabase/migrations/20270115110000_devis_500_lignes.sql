-- Un devis compte 500 lignes au plus, au lieu de 200 (F-397, ADR 0566) : le DPGF d'une entreprise qui
-- répond sur plusieurs lots passe en devis sans être coupé. Fonctions reprises de leur version en
-- service : seule la limite change.

alter table public.quote_lines drop constraint quote_lines_position_check;
alter table public.quote_lines add constraint quote_lines_position_check
  check (position between 1 and 500);
alter table public.quote_line_costs drop constraint quote_line_costs_position_check;
alter table public.quote_line_costs add constraint quote_line_costs_position_check
  check (position between 1 and 500);
alter table public.quote_templates drop constraint quote_templates_lines_check;
alter table public.quote_templates add constraint quote_templates_lines_check
  check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 500);

create or replace function public.artisan_save_quote_draft(p_chantier_id uuid, p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_chantier public.chantiers;
  v_assujetti boolean;
  v_quote uuid;
begin
  select * into v_chantier from public.chantiers
  where id = p_chantier_id and artisan_id = app.my_owned_artisan_id()
  for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if v_chantier.status not in ('rdv_planifie', 'devis_en_revision') then
    raise exception 'Ce chantier n''attend pas de devis' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Lignes du devis invalides' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) > 500 then
    raise exception 'Un devis compte 500 lignes au plus' using errcode = '22023';
  end if;
  select coalesce(assujetti_tva, true) into v_assujetti from public.artisans where id = v_chantier.artisan_id;

  select id into v_quote from public.quotes
  where chantier_id = p_chantier_id and status = 'brouillon'
  for update;
  if not found then
    insert into public.quotes (chantier_id, artisan_id, version)
    values (p_chantier_id, v_chantier.artisan_id,
      coalesce((select max(version) from public.quotes where chantier_id = p_chantier_id), 0) + 1)
    returning id into v_quote;
  end if;

  delete from public.quote_lines where quote_id = v_quote;
  insert into public.quote_lines (quote_id, position, type, designation, description, quantity_milli,
    unit, unit_price_ht_cents, vat_rate_bp, total_ht_cents, section, is_option, unit_label)
  select v_quote, l.ord::smallint,
    (l.value ->> 'type')::public.quote_line_type,
    btrim(l.value ->> 'designation'),
    nullif(btrim(l.value ->> 'description'), ''),
    (l.value ->> 'quantityMilli')::integer,
    (l.value ->> 'unit')::public.quote_unit,
    (l.value ->> 'unitPriceHtCents')::integer,
    (l.value ->> 'vatRateBp')::smallint,
    app.quote_line_total((l.value ->> 'quantityMilli')::integer, (l.value ->> 'unitPriceHtCents')::integer),
    -- Lot 111 (F-284) : partie, ligne en option, unité libre ; absents = comme avant.
    nullif(btrim(l.value ->> 'section'), ''),
    coalesce((l.value ->> 'isOption')::boolean, false),
    nullif(btrim(l.value ->> 'unitLabel'), '')
  from jsonb_array_elements(p_lines) with ordinality as l(value, ord);

  -- Au moins une ligne comptée dans le total quand le devis en a (les options ne suffisent pas).
  if exists (select 1 from public.quote_lines where quote_id = v_quote)
     and not exists (select 1 from public.quote_lines where quote_id = v_quote and not is_option) then
    raise exception 'Un devis ne peut pas contenir que des options' using errcode = '22023';
  end if;

  -- Franchise en base (art. 293 B du CGI) : 0 % seulement ; sinon 5,5 %, 10 % ou 20 %.
  if exists (
    select 1 from public.quote_lines
    where quote_id = v_quote and (vat_rate_bp = 0) = v_assujetti
  ) then
    raise exception 'Taux de TVA incompatible avec votre régime de TVA' using errcode = '22023';
  end if;

  perform app.refresh_quote_totals(v_quote);
  return v_quote;
end;
$$;

create or replace function public.artisan_save_quote_costs(p_quote_id uuid, p_costs jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.library_artisan();
begin
  if not exists (
    select 1 from public.quotes q
    where q.id = p_quote_id and q.artisan_id = v_artisan and q.status = 'brouillon'
  ) then
    raise exception 'Devis introuvable.' using errcode = '22023';
  end if;
  if p_costs is null or jsonb_typeof(p_costs) <> 'array' or jsonb_array_length(p_costs) > 500 then
    raise exception 'Coûts invalides.' using errcode = '22023';
  end if;
  delete from public.quote_line_costs where quote_id = p_quote_id;
  insert into public.quote_line_costs (quote_id, position, unit_cost_cents, work_id, origin)
  select p_quote_id, (c ->> 'position')::smallint, (c ->> 'unitCostCents')::integer,
    w.id,
    case when jsonb_typeof(c -> 'origin') = 'object' and pg_column_size(c -> 'origin') <= 4000
      then c -> 'origin' end
  from jsonb_array_elements(p_costs) c
  left join public.artisan_works w
    on w.id::text = c ->> 'workId' and w.artisan_id = v_artisan
  where c ->> 'unitCostCents' is not null
    or w.id is not null
    or (jsonb_typeof(c -> 'origin') = 'object' and pg_column_size(c -> 'origin') <= 4000)
  on conflict (quote_id, position) do nothing;
end;
$$;
