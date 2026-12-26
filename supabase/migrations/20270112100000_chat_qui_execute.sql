-- « Demander à MENAO » qui exécute (F-388, ADR 0557). Le chat répond sur tout appel d'offres, DPGF
-- de l'architecte compris, et prépare des changements que l'artisan applique d'un geste : quantités
-- et prix des postes, revêtements et mesures des pièces, ouvrages ajoutés.

-- 1. Poste ajouté par l'entreprise à un DPGF reçu : il n'est pas dans le document de l'architecte.
alter table public.tender_lines add column added boolean not null default false;
comment on column public.tender_lines.added is
  'Poste ajouté par l''entreprise au DPGF de l''architecte (F-388) : exporté à part, supprimable.';

/*
 * Ajoute des postes à la fin de leur lot. Les lignes suivantes descendent d'autant, de la dernière
 * à la première : chaque place est libre avant d'être prise.
 */
create function app.add_tender_lines(p_tender_id uuid, p_lines jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
  v_last integer;
  r record;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array'
    or jsonb_array_length(p_lines) not between 1 and 100 then
    raise exception 'Postes invalides (100 au plus à la fois).' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_lines) l
    where char_length(btrim(coalesce(l ->> 'designation', ''))) not between 1 and 500
      or coalesce(l ->> 'unit', '') not in
        ('u', 'h', 'jour', 'm', 'ml', 'm2', 'm3', 'kg', 'l', 'forfait')
      or coalesce(l ->> 'quantityMilli', '0') !~ '^\d{1,12}$'
      or coalesce(l ->> 'unitPriceHtCents', '0') !~ '^\d{1,9}$'
  ) then
    raise exception 'Chaque poste doit avoir une désignation, une unité et une quantité.'
      using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_lines) l
    where nullif(l ->> 'lot', '') is not null and not exists (
      select 1 from public.tender_lines tl
      where tl.tender_id = p_tender_id and tl.lot = l ->> 'lot')
  ) then
    raise exception 'Ce lot n''est pas dans l''appel d''offres.' using errcode = '22023';
  end if;
  select coalesce(max(tl.position), 0) into v_last
  from public.tender_lines tl where tl.tender_id = p_tender_id;
  if v_last + jsonb_array_length(p_lines) > 1000 then
    raise exception 'Un DPGF compte 1 000 lignes au plus.' using errcode = '22023';
  end if;

  -- « after » : dernière ligne du lot, sinon du DPGF.
  select jsonb_agg(jsonb_build_object('v', l.v, 'ord', l.ord, 'after', coalesce(
      (select max(tl.position) from public.tender_lines tl
       where tl.tender_id = p_tender_id and tl.lot is not distinct from nullif(l.v ->> 'lot', '')),
      v_last)))
  into v_rows
  from jsonb_array_elements(p_lines) with ordinality as l (v, ord);

  for r in
    select tl.id, tl.position,
      tl.position + (select count(*) from jsonb_array_elements(v_rows) n
        where (n ->> 'after')::integer < tl.position) as place
    from public.tender_lines tl
    where tl.tender_id = p_tender_id
    order by tl.position desc
  loop
    if r.place <> r.position then
      update public.tender_lines set position = r.place where id = r.id;
    end if;
  end loop;

  insert into public.tender_lines (tender_id, position, kind, lot, designation, unit_label, unit,
    quantity_milli, unit_price_ht_cents, price_source, price_reference, quantity_source,
    quantity_detail, added)
  select p_tender_id,
    (n.v ->> 'after')::integer + row_number() over (
      order by (n.v ->> 'after')::integer, (n.v ->> 'ord')::integer),
    'poste', nullif(n.v -> 'v' ->> 'lot', ''), btrim(n.v -> 'v' ->> 'designation'),
    left(coalesce(nullif(n.v -> 'v' ->> 'unitLabel', ''), n.v -> 'v' ->> 'unit'), 20),
    (n.v -> 'v' ->> 'unit')::public.quote_unit,
    (n.v -> 'v' ->> 'quantityMilli')::bigint,
    (n.v -> 'v' ->> 'unitPriceHtCents')::integer,
    case
      when n.v -> 'v' ->> 'unitPriceHtCents' is null then null
      when n.v -> 'v' ->> 'priceSource' in ('bibliotheque', 'menao', 'devis')
        then n.v -> 'v' ->> 'priceSource'
      else 'manuel'
    end,
    left(n.v -> 'v' ->> 'priceReference', 200), 'saisi',
    left(nullif(btrim(coalesce(n.v -> 'v' ->> 'detail', '')), ''), 1000), true
  from jsonb_array_elements(v_rows) as n (v);
  return jsonb_array_length(p_lines);
end;
$$;
revoke execute on function app.add_tender_lines(uuid, jsonb) from public, anon, authenticated;

-- Postes ajoutés à la main dans un DPGF reçu. Celui fait depuis des plans se recalcule : un ouvrage
-- s'y ajoute au relevé.
create function public.artisan_add_tender_lines(p_tender_id uuid, p_lines jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_tender(p_tender_id);
begin
  if t.source_kind is not distinct from 'plan' then
    raise exception 'Ce DPGF se calcule depuis les plans : ajoutez l''ouvrage au relevé.'
      using errcode = '22023';
  end if;
  return app.add_tender_lines(t.id, p_lines);
end;
$$;
revoke execute on function public.artisan_add_tender_lines(uuid, jsonb) from public, anon;
grant execute on function public.artisan_add_tender_lines(uuid, jsonb) to authenticated;

-- Retire un poste ajouté ; jamais un poste de l'architecte.
create function public.artisan_remove_tender_line(p_line_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.tender_lines tl
  where tl.id = p_line_id and tl.added and exists (
    select 1 from public.tenders x
    where x.id = tl.tender_id and x.artisan_id = app.tender_artisan());
  if not found then
    raise exception 'Ce poste ne se retire pas.' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function public.artisan_remove_tender_line(uuid) from public, anon;
grant execute on function public.artisan_remove_tender_line(uuid) to authenticated;

-- 2. Conversation sur tout appel d'offres de l'entreprise, plus seulement ceux faits de plans.
create or replace function public.artisan_save_plan_chat(
  p_tender_id uuid,
  p_question text,
  p_answer text,
  p_result jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_tender(p_tender_id);
  v_quota jsonb := app.plan_chat_quota(t.artisan_id);
  v_id uuid;
begin
  if (v_quota ->> 'used')::int >= (v_quota ->> 'limit')::int then
    raise exception 'Questions du mois épuisées.' using errcode = '53400';
  end if;
  if p_question is null or char_length(btrim(p_question)) not between 1 and 2000
    or p_answer is null or char_length(btrim(p_answer)) not between 1 and 6000 then
    raise exception 'Message invalide.' using errcode = '22023';
  end if;
  if p_result is not null and jsonb_typeof(p_result) <> 'object' then
    raise exception 'Résultat invalide.' using errcode = '22023';
  end if;
  insert into public.tender_chat_messages (tender_id, artisan_id, author_id, role, content)
  values (t.id, t.artisan_id, (select auth.uid()), 'artisan', btrim(p_question));
  insert into public.tender_chat_messages (tender_id, artisan_id, role, content, result, created_at)
  values (t.id, t.artisan_id, 'menao', btrim(p_answer), p_result, now() + interval '1 millisecond')
  returning id into v_id;
  return v_id;
end;
$$;

-- 3. Ouvrages ajoutés au relevé des plans : même règle depuis un métré et depuis une action.
create function app.add_plan_works(p_tender_id uuid, p_trades text[], p_works jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last integer;
  v_count integer;
begin
  if p_works is null or jsonb_typeof(p_works) <> 'array' or jsonb_array_length(p_works) = 0 then
    raise exception 'Aucun ouvrage à ajouter.' using errcode = '22023';
  end if;
  -- Ouvrages vérifiés comme ceux du relevé ; chacun a une quantité et un lot de l'appel d'offres.
  if exists (
    select 1 from app.plan_works_rows(p_works, p_trades) w
    where w.quantity_milli is null or w.trade_code is null or w.trade_code = 'demolition'
  ) then
    raise exception 'Chaque ouvrage doit avoir une quantité et un lot.' using errcode = '22023';
  end if;
  select coalesce(max(w.position), 0) into v_last
  from public.tender_works w where w.tender_id = p_tender_id;
  if v_last + jsonb_array_length(p_works) > 200 then
    raise exception 'Le relevé compte déjà 200 ouvrages.' using errcode = '22023';
  end if;
  insert into public.tender_works (tender_id, position, name, kind, quantity_milli, source,
    detail, trade_code, uncertain, room, removal)
  select p_tender_id, (v_last + w.ord)::smallint, w.name, w.kind, w.quantity_milli, 'calcul',
    w.detail, w.trade_code, false, w.room, false
  from app.plan_works_rows(p_works, p_trades) w;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke execute on function app.add_plan_works(uuid, text[], jsonb) from public, anon, authenticated;

create or replace function public.artisan_add_plan_chat_works(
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
  v_count := app.add_plan_works(t.id, t.plan_trades, p_works);
  update public.tender_chat_messages
  set result = coalesce(result, '{}'::jsonb) || jsonb_build_object('ajoute_au_dpgf', now())
  where id = p_message_id;
  update public.tenders set quantities_checked_at = null where id = t.id;
  return v_count;
end;
$$;

-- 4. Changements proposés dans une réponse et choisis par l'artisan : tout ou rien, une seule fois
-- chacun. p_changes : { lines, finishes, measures, works, added }.
create function public.artisan_apply_plan_chat(
  p_message_id uuid,
  p_actions integer[],
  p_changes jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.tender_chat_messages;
  t public.tenders;
  v_done jsonb;
  v_changes jsonb := coalesce(p_changes, '{}'::jsonb);
begin
  select * into m from public.tender_chat_messages
  where id = p_message_id and role = 'menao' and artisan_id = app.tender_artisan()
  for update;
  if not found then
    raise exception 'Réponse introuvable.' using errcode = '22023';
  end if;
  t := app.my_tender(m.tender_id);
  v_done := coalesce(m.result -> 'actions_faites', '[]'::jsonb);
  if p_actions is null or cardinality(p_actions) = 0 or jsonb_typeof(v_changes) <> 'object'
    or exists (
      select 1 from unnest(p_actions) a
      where a is null or a < 0
        or a >= coalesce(jsonb_array_length(m.result -> 'actions'), 0)) then
    raise exception 'Changement invalide.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_actions) a where v_done @> to_jsonb(a)) then
    raise exception 'Ce changement est déjà fait.' using errcode = '23505';
  end if;

  update public.tender_lines tl
  set quantity_milli = (l ->> 'quantityMilli')::bigint,
    unit_price_ht_cents = (l ->> 'unitPriceHtCents')::integer,
    price_source = case
      when l ->> 'unitPriceHtCents' is null then null
      when (l ->> 'unitPriceHtCents')::integer is not distinct from tl.unit_price_ht_cents
        then tl.price_source
      when l ->> 'priceSource' in ('bibliotheque', 'menao', 'devis') then l ->> 'priceSource'
      else 'manuel'
    end,
    price_reference = case
      when (l ->> 'unitPriceHtCents')::integer is not distinct from tl.unit_price_ht_cents
        then tl.price_reference
      else left(l ->> 'priceReference', 200)
    end,
    quantity_source = case
      when tl.quantity_source is not null
        and (l ->> 'quantityMilli')::bigint is distinct from tl.quantity_milli then 'saisi'
      else tl.quantity_source
    end
  from jsonb_array_elements(coalesce(v_changes -> 'lines', '[]'::jsonb)) l
  where tl.tender_id = t.id and tl.kind = 'poste' and tl.id = (l ->> 'id')::uuid;

  if jsonb_array_length(coalesce(v_changes -> 'finishes', '[]'::jsonb)) > 0 then
    perform public.artisan_save_plan_finishes(t.id, v_changes -> 'finishes');
  end if;
  if jsonb_array_length(coalesce(v_changes -> 'measures', '[]'::jsonb)) > 0 then
    perform app.my_plan_tender(t.id);
    update public.tender_rooms r
    set area_cm2 = (x ->> 'areaCm2')::integer,
      perimeter_mm = (x ->> 'perimeterMm')::integer,
      height_mm = (x ->> 'heightMm')::integer,
      source = 'saisi',
      uncertain = false
    from jsonb_array_elements(v_changes -> 'measures') x
    where r.tender_id = t.id and r.id = (x ->> 'id')::uuid;
  end if;
  if jsonb_array_length(coalesce(v_changes -> 'works', '[]'::jsonb)) > 0 then
    perform app.my_plan_tender(t.id);
    perform app.add_plan_works(t.id, t.plan_trades, v_changes -> 'works');
  end if;
  if jsonb_array_length(coalesce(v_changes -> 'added', '[]'::jsonb)) > 0 then
    perform public.artisan_add_tender_lines(t.id, v_changes -> 'added');
  end if;

  update public.tender_chat_messages
  set result = result || jsonb_build_object('actions_faites', v_done || to_jsonb(p_actions))
  where id = m.id;
  update public.tenders set quantities_checked_at = null where id = t.id;
end;
$$;
revoke execute on function public.artisan_apply_plan_chat(uuid, integer[], jsonb) from public, anon;
grant execute on function public.artisan_apply_plan_chat(uuid, integer[], jsonb) to authenticated;

-- 5. PDF de l'offre : un poste ajouté par l'entreprise y est signalé. Réservé au patron (ADR 0466).
create or replace function public.tender_document(p_tender_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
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
        'added', l.added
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
$$;
