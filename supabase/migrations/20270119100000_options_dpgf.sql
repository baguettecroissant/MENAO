-- Options et variantes d'un DPGF (F-414, ADR 0583) : chiffrées à part de l'offre de base. MENAO les
-- reconnaît à leurs titres ; seul le choix de l'artisan se garde ici.
alter table public.tender_lines add column option boolean
  check (option is null or kind = 'poste');
comment on column public.tender_lines.option is
  'Choix de l''artisan (F-414) : true, en option, hors du total ; false, dans l''offre de base ; null, d''après les titres du DPGF.';

/** Postes en option et postes ramenés dans l'offre de base ; les autres suivent les titres du DPGF. */
create function public.artisan_set_tender_options(p_tender_id uuid, p_options uuid[], p_base uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_tender(p_tender_id);
begin
  update public.tender_lines tl
  set option = n.option
  from (
    select l.id,
      case
        when l.id = any (coalesce(p_options, '{}')) then true
        when l.id = any (coalesce(p_base, '{}')) then false
      end as option
    from public.tender_lines l
    where l.tender_id = t.id and l.kind = 'poste'
  ) n
  where tl.id = n.id and tl.option is distinct from n.option;
end;
$$;
revoke execute on function public.artisan_set_tender_options(uuid, uuid[], uuid[]) from public, anon;
grant execute on function public.artisan_set_tender_options(uuid, uuid[], uuid[]) to authenticated;

-- PDF et Excel : l'option de chaque poste.
CREATE OR REPLACE FUNCTION public.tender_document(p_tender_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'tender', jsonb_build_object(
      'id', t.id,
      'name', t.name,
      'client_name', t.client_name,
      'due_on', t.due_on,
      'vat_rate_bp', t.vat_rate_bp,
      'issued_on', (now() at time zone 'Europe/Paris')::date
    ),
    'lines', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'kind', l.kind,
        'lot', l.lot,
        'code', l.code,
        'designation', l.designation,
        'unit_label', l.unit_label,
        'unit', l.unit,
        'architect_quantity_milli', l.architect_quantity_milli,
        'quantity_milli', l.quantity_milli,
        'unit_price_ht_cents', l.unit_price_ht_cents,
        'added', l.added,
        'option', l.option
      ) order by l.position), '[]'::jsonb)
      from public.tender_lines l
      where l.tender_id = t.id
    ),
    'issuer', jsonb_build_object(
      'raison_sociale', a.raison_sociale,
      'nom_commercial', a.nom_commercial,
      'forme_juridique_code', a.forme_juridique_code,
      'siret', a.siret,
      'tva_intracom', a.tva_intracom,
      'assujetti_tva', a.assujetti_tva,
      'adresse_ligne', a.adresse_ligne,
      'code_postal', a.adresse_code_postal,
      'commune', a.adresse_commune,
      'email', u.email,
      'phone', ap.phone,
      'logo_path', a.logo_path,
      'decennale', (
        select jsonb_build_object('assureur', d.assureur, 'numero', d.numero,
          'couverture', d.couverture, 'date_fin', d.date_fin)
        from public.artisan_documents d
        where d.artisan_id = a.id and d.type = 'decennale' and d.status <> 'refuse'
        order by d.status = 'valide' desc
        limit 1
      )
    )
  )
  from public.tenders t
  join public.artisans a on a.id = t.artisan_id
  left join public.profiles ap on ap.user_id = a.user_id
  left join auth.users u on u.id = a.user_id
  where t.id = p_tender_id and t.artisan_id = app.my_owned_artisan_id()
    and (t.source_kind is distinct from 'plan' or t.quantities_checked_at is not null)
$function$;

-- Nouvelle version du DPGF : le choix de l'artisan suit son poste.
CREATE OR REPLACE FUNCTION public.artisan_replace_tender_dpgf(p_tender_id uuid, p_source_path text, p_source_name text, p_sheet jsonb, p_lines jsonb, p_version jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  -- Lignes d'avant : détail des postes ajoutés par l'entreprise, ses mesures (F-404), ses options (F-414).
  select coalesce(jsonb_object_agg(tl.id, jsonb_build_object('detail', tl.quantity_detail,
    'quantity', tl.quantity_milli, 'marks', tl.quantity_marks, 'option', tl.option)), '{}'::jsonb) into v_old
  from public.tender_lines tl where tl.tender_id = t.id;

  delete from public.tender_lines where tender_id = t.id;
  insert into public.tender_lines (id, tender_id, position, kind, lot, code, designation, unit_label,
    unit, architect_quantity_milli, quantity_milli, unit_price_ht_cents, price_source,
    price_reference, sheet_row, quantity_source, quantity_detail, added, revision, quantity_marks, option)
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
        'quantityMilli', (n.v ->> 'architectQuantityMilli')::bigint)) end,
    case when n.v ->> 'kind' = 'poste' then (k.old ->> 'option')::boolean end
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
$function$;

-- DPGF recalculé depuis les plans : de même.
CREATE OR REPLACE FUNCTION public.artisan_import_plan_lines(p_tender_id uuid, p_lines jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    quantity_detail, quantity_marks, option)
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
    case when l.v ->> 'kind' = 'poste' then nullif(l.v -> 'marks', 'null'::jsonb) end,
    -- Option choisie par l'artisan (F-414) : elle suit son poste, elle aussi.
    case when l.v ->> 'kind' = 'poste' then (l.v ->> 'option')::boolean end
  from jsonb_array_elements(p_lines) with ordinality as l (v, ord);
  get diagnostics v_count = row_count;
  update public.tenders
  set imported_at = now(), quantities_checked_at = null
  where id = t.id;
  return v_count;
end;
$function$;
