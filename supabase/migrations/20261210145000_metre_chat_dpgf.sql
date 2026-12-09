-- « Ajouter au DPGF » depuis une réponse de « Demander à MENAO » (F-269, ADR 0465, points 124 et
-- P2-60 du test de A à Z). Les lignes du métré choisies par l'artisan deviennent des ouvrages du
-- relevé (« Ce qu'il y a à faire »), d'origine « calcul » avec le détail du calcul, rangés dans un
-- lot de l'appel d'offres ; le DPGF les reprend ensuite comme les autres ouvrages (même règle de
-- prix). La réponse est marquée « ajoutée » : une seconde fois, l'ajout est refusé. Les quantités
-- du DPGF sont à revérifier avant l'export.

create function public.artisan_add_plan_chat_works(
  p_tender_id uuid,
  p_message_id uuid,
  p_works jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  v_result jsonb;
  v_last integer;
  v_count integer;
begin
  select m.result into v_result
  from public.tender_chat_messages m
  where m.id = p_message_id and m.tender_id = t.id and m.role = 'menao'
  for update;
  if not found then
    raise exception 'Réponse introuvable.' using errcode = '22023';
  end if;
  if coalesce(v_result ? 'ajoute_au_dpgf', false) then
    raise exception 'Ce métré est déjà dans le relevé.' using errcode = '23505';
  end if;
  if p_works is null or jsonb_typeof(p_works) <> 'array' or jsonb_array_length(p_works) = 0 then
    raise exception 'Aucun ouvrage à ajouter.' using errcode = '22023';
  end if;
  -- Ouvrages vérifiés comme ceux du relevé ; chacun a une quantité et un lot de l'appel d'offres.
  if exists (
    select 1 from app.plan_works_rows(p_works, t.plan_trades) w
    where w.quantity_milli is null or w.trade_code is null or w.trade_code = 'demolition'
  ) then
    raise exception 'Chaque ouvrage doit avoir une quantité et un lot.' using errcode = '22023';
  end if;
  select coalesce(max(w.position), 0) into v_last
  from public.tender_works w where w.tender_id = t.id;
  if v_last + jsonb_array_length(p_works) > 200 then
    raise exception 'Le relevé compte déjà 200 ouvrages.' using errcode = '22023';
  end if;

  insert into public.tender_works (tender_id, position, name, kind, quantity_milli, source,
    detail, trade_code, uncertain, room, removal)
  select t.id, (v_last + w.ord)::smallint, w.name, w.kind, w.quantity_milli, 'calcul',
    w.detail, w.trade_code, false, w.room, false
  from app.plan_works_rows(p_works, t.plan_trades) w;
  get diagnostics v_count = row_count;

  update public.tender_chat_messages
  set result = coalesce(result, '{}'::jsonb) || jsonb_build_object('ajoute_au_dpgf', now())
  where id = p_message_id;
  update public.tenders set quantities_checked_at = null where id = t.id;
  return v_count;
end;
$$;
revoke execute on function public.artisan_add_plan_chat_works(uuid, uuid, jsonb) from public, anon;
grant execute on function public.artisan_add_plan_chat_works(uuid, uuid, jsonb) to authenticated;

-- DPGF recalculé depuis le relevé (après un ajout depuis le chat, ou « Créer le DPGF » de
-- nouveau) : un prix saisi par l'artisan, repris par le site, garde son origine « manuel ».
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
    quantity_detail)
  select t.id, l.ord::smallint, l.v ->> 'kind', left(l.v ->> 'lot', 300), left(l.v ->> 'code', 40),
    left(l.v ->> 'designation', 500), left(l.v ->> 'unitLabel', 20),
    (l.v ->> 'unit')::public.quote_unit, (l.v ->> 'quantityMilli')::bigint,
    (l.v ->> 'unitPriceHtCents')::integer,
    case
      when l.v ->> 'unitPriceHtCents' is null then null
      when l.v ->> 'priceSource' = 'bibliotheque' then 'bibliotheque'
      when l.v ->> 'priceSource' = 'manuel' then 'manuel'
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
