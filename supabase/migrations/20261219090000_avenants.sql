-- F-295, lot 112 F1 (ADR 0488) : avenants. Un changement pendant les travaux s'ajoute au devis
-- signé sans jamais le modifier : lignes en plus (plus-values) et en moins (moins-values), en
-- quantités et prix positifs, le sens porte le signe. Total du chantier = devis signé + avenants
-- signés. F1 : le montant d'un avenant est toujours ajouté au solde (acompte d'avenant, situations,
-- avoir et export en F2). Signature du client obligatoire pour tout avenant, même une moins-value.
-- Le chef d'équipe prépare un brouillon (dicté) ; seul le patron l'envoie, le fait signer ou
-- l'annule. Calculs identiques à @menao/core (amendment.ts).
-- TODO(legal) : mentions obligatoires d'un avenant (référence au devis, ce qui change, nouveau
-- prix, nouveau délai) et délai de rétractation d'un avenant signé hors établissement, à faire
-- valider par l'avocate.

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------
create type public.amendment_status as enum ('brouillon', 'envoye', 'signe', 'refuse', 'annule');
create type public.amendment_direction as enum ('plus', 'moins');

create table public.quote_amendments (
  id uuid primary key default gen_random_uuid(),
  -- Devis signé auquel l'avenant s'ajoute (un devis avec des avenants ne se supprime pas).
  quote_id uuid not null references public.quotes (id),
  chantier_id uuid not null references public.chantiers (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  -- Numéro donné à l'envoi, sans trou et jamais repris (un avenant annulé garde le sien).
  number integer check (number between 1 and 20),
  status public.amendment_status not null default 'brouillon',
  transcript text check (char_length(transcript) <= 5000),
  transcript_language text check (transcript_language ~ '^[a-z]{2}$'),
  -- Effet sur le planning, en jours ouvrés (négatif : chantier raccourci).
  extra_days integer not null default 0 check (extra_days between -120 and 120),
  plus_ht_cents bigint not null default 0 check (plus_ht_cents >= 0),
  moins_ht_cents bigint not null default 0 check (moins_ht_cents >= 0),
  -- Totaux signés : négatifs pour une moins-value.
  total_ht_cents bigint not null default 0,
  total_tva_cents bigint not null default 0,
  total_ttc_cents bigint not null default 0,
  -- Même forme que quotes.vat_breakdown ([{rateBp, baseHtCents, tvaCents}]), bases signées.
  vat_breakdown jsonb not null default '[]'::jsonb check (jsonb_typeof(vat_breakdown) = 'array'),
  -- Document figé à l'envoi (PDF, page du client).
  document jsonb check (jsonb_typeof(document) = 'object'),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  sent_at timestamptz,
  signed_at timestamptz,
  refused_at timestamptz,
  cancelled_at timestamptz,
  signed_pdf_path text check (char_length(signed_pdf_path) <= 500),
  signature_proof_path text check (char_length(signature_proof_path) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint quote_amendments_numero_unique unique (quote_id, number),
  constraint quote_amendments_numero check ((status = 'brouillon') = (number is null)),
  constraint quote_amendments_document check ((status = 'brouillon') = (document is null)),
  constraint quote_amendments_totaux check (
    total_ht_cents = plus_ht_cents - moins_ht_cents
    and total_ttc_cents = total_ht_cents + total_tva_cents
  )
);
create index quote_amendments_chantier_idx on public.quote_amendments (chantier_id, created_at);
create index quote_amendments_artisan_idx on public.quote_amendments (artisan_id);
create trigger quote_amendments_set_updated_at before update on public.quote_amendments
  for each row execute function app.set_updated_at();

create table public.quote_amendment_lines (
  id uuid primary key default gen_random_uuid(),
  amendment_id uuid not null references public.quote_amendments (id) on delete cascade,
  position smallint not null check (position between 1 and 50),
  direction public.amendment_direction not null,
  type public.quote_line_type not null,
  designation text not null check (char_length(designation) between 1 and 200),
  description text check (char_length(description) <= 1000),
  -- Quantité ajoutée ou retirée, toujours positive (le sens porte le signe).
  quantity_milli integer not null check (quantity_milli between 1 and 100000000),
  unit public.quote_unit not null,
  unit_price_ht_cents bigint not null check (unit_price_ht_cents between 0 and 100000000),
  vat_rate_bp smallint not null check (vat_rate_bp in (0, 550, 1000, 2000)),
  -- Arrondi de quantité × prix, comme lineTotalHtCents (@menao/core).
  total_ht_cents bigint not null check (total_ht_cents between 0 and 1000000000),
  -- Ligne du devis signé reprise (moins-value ou changement de quantité).
  quote_line_id uuid references public.quote_lines (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (amendment_id, position)
);
create index quote_amendment_lines_quote_line_idx on public.quote_amendment_lines (quote_line_id)
  where quote_line_id is not null;

-- Lecture : l'équipe MENAO ; le patron ; le chef d'équipe, ses propres brouillons ; le
-- particulier du chantier, une fois l'avenant envoyé. Aucune écriture directe : les fonctions
-- ci-dessous seulement.
alter table public.quote_amendments enable row level security;
create policy "quote_amendments : lecture par les parties du chantier" on public.quote_amendments
  for select to authenticated
  using (
    (select app.is_staff())
    or artisan_id = (select app.my_owned_artisan_id())
    or (artisan_id = (select app.my_manager_artisan_id()) and created_by = (select auth.uid())
      and status = 'brouillon')
    or (status <> 'brouillon' and exists (
      select 1 from public.chantiers c
      where c.id = quote_amendments.chantier_id and c.particulier_id = (select auth.uid())
    ))
  );
revoke insert, update, delete on public.quote_amendments from anon, authenticated;

alter table public.quote_amendment_lines enable row level security;
create policy "quote_amendment_lines : lecture comme l'avenant" on public.quote_amendment_lines
  for select to authenticated
  using (exists (
    select 1 from public.quote_amendments a where a.id = quote_amendment_lines.amendment_id
  ));
revoke insert, update, delete on public.quote_amendment_lines from anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Calculs (identiques à amendmentTotals de @menao/core) : base par taux signée = plus-values −
-- moins-values ; TVA = signe(base) × arrondi(|base| × taux / 10 000), la moitié loin de zéro ;
-- taux à base nulle omis.
-- ---------------------------------------------------------------------------------------------
create function app.amendment_refresh(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plus bigint;
  v_moins bigint;
  v_vat jsonb;
  v_tva bigint;
begin
  select coalesce(sum(l.total_ht_cents) filter (where l.direction = 'plus'), 0),
    coalesce(sum(l.total_ht_cents) filter (where l.direction = 'moins'), 0)
  into v_plus, v_moins
  from public.quote_amendment_lines l
  where l.amendment_id = p_id;

  with rates as (
    select l.vat_rate_bp::integer as rate,
      sum(case when l.direction = 'moins' then -l.total_ht_cents else l.total_ht_cents end)::bigint as base
    from public.quote_amendment_lines l
    where l.amendment_id = p_id
    group by 1
    having sum(case when l.direction = 'moins' then -l.total_ht_cents else l.total_ht_cents end) <> 0
  ),
  vat as (
    select rate, base, (sign(base) * round(abs(base)::numeric * rate / 10000))::bigint as tva from rates
  )
  select coalesce(jsonb_agg(jsonb_build_object('rateBp', rate, 'baseHtCents', base, 'tvaCents', tva)
      order by rate), '[]'::jsonb),
    coalesce(sum(tva), 0)::bigint
  into v_vat, v_tva
  from vat;

  update public.quote_amendments set
    plus_ht_cents = v_plus,
    moins_ht_cents = v_moins,
    total_ht_cents = v_plus - v_moins,
    total_tva_cents = v_tva,
    total_ttc_cents = v_plus - v_moins + v_tva,
    vat_breakdown = v_vat
  where id = p_id;
end;
$$;
revoke execute on function app.amendment_refresh(uuid) from public, anon, authenticated;

/** Avenant possible entre la signature du devis et la réception (AMENDMENT_OPEN_STATUSES). */
create function app.amendment_open(p_status public.chantier_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status in ('devis_signe', 'acompte_paye', 'planifie', 'en_cours', 'travaux_termines')
$$;
revoke execute on function app.amendment_open(public.chantier_status) from public, anon, authenticated;

/**
 * Document de l'avenant (PDF, page du client) : lignes, totaux, devis signé, total du chantier
 * avant et après ; émetteur, client et chantier repris du document du devis signé. Figé à l'envoi.
 */
create function app.amendment_build_document(p_id uuid, p_number integer default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'amendment', jsonb_build_object(
      'id', a.id,
      'artisan_id', a.artisan_id,
      'number', coalesce(p_number, a.number),
      'issued_on', (now() at time zone 'Europe/Paris')::date,
      'extra_days', a.extra_days,
      -- F1 : toujours ajouté au solde, à la réception.
      'payment', 'solde',
      'lines', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'direction', l.direction,
          'type', l.type,
          'designation', l.designation,
          'description', l.description,
          'quantity_milli', l.quantity_milli,
          'unit', l.unit,
          'unit_price_ht_cents', l.unit_price_ht_cents,
          'vat_rate_bp', l.vat_rate_bp,
          'total_ht_cents', l.total_ht_cents
        ) order by l.position), '[]'::jsonb)
        from public.quote_amendment_lines l
        where l.amendment_id = a.id
      ),
      'plus_ht_cents', a.plus_ht_cents,
      'moins_ht_cents', a.moins_ht_cents,
      'total_ht_cents', a.total_ht_cents,
      'total_tva_cents', a.total_tva_cents,
      'total_ttc_cents', a.total_ttc_cents,
      'vat_breakdown', a.vat_breakdown
    ),
    'quote', jsonb_build_object(
      'id', q.id,
      'numero', q.numero,
      'signed_on', (q.signed_at at time zone 'Europe/Paris')::date,
      'total_ht_cents', q.total_ht_cents,
      'total_tva_cents', q.total_tva_cents,
      'total_ttc_cents', q.total_ttc_cents
    ),
    'contract', jsonb_build_object(
      'quote_ttc_cents', q.total_ttc_cents,
      'signed_amendments_ttc_cents', s.ttc,
      'before_ttc_cents', q.total_ttc_cents + s.ttc,
      'after_ttc_cents', q.total_ttc_cents + s.ttc + a.total_ttc_cents
    ),
    'issuer', q.document -> 'issuer',
    'client', q.document -> 'client',
    'chantier', q.document -> 'chantier'
  )
  from public.quote_amendments a
  join public.quotes q on q.id = a.quote_id
  cross join lateral (
    select coalesce(sum(o.total_ttc_cents), 0)::bigint as ttc
    from public.quote_amendments o
    where o.quote_id = a.quote_id and o.status = 'signe' and o.id <> a.id
  ) s
  where a.id = p_id
$$;
revoke execute on function app.amendment_build_document(uuid, integer) from public, anon, authenticated;

/** Données des notifications d'un avenant (montant sans signe, le sens à part). */
create function app.amendment_notification_data(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'chantier_id', c.id,
    'titre', c.title,
    'amendment_id', a.id,
    'quote_id', a.quote_id,
    'avenant', a.number,
    'numero', q.numero,
    'montant_ttc', abs(a.total_ttc_cents),
    'sens', case when a.total_ttc_cents < 0 then 'moins' else 'plus' end,
    'jours', a.extra_days
  )
  from public.quote_amendments a
  join public.chantiers c on c.id = a.chantier_id
  join public.quotes q on q.id = a.quote_id
  where a.id = p_id
$$;
revoke execute on function app.amendment_notification_data(uuid) from public, anon, authenticated;

/** Moins-value au plus : le solde à la réception doit rester d'au moins 1 centime. */
create function app.amendment_check_balance(p_quote_id uuid, p_total_ttc_cents bigint)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_balance bigint := app.quote_balance(p_quote_id);
begin
  if p_total_ttc_cents < 0 and v_balance + p_total_ttc_cents < 1 then
    raise exception 'Cette moins-value dépasse ce qui reste à payer au solde (% € au plus)',
      replace(to_char(greatest(v_balance - 1, 0) / 100.0, 'FM999999990.00'), '.', ',')
      using errcode = '22023';
  end if;
end;
$$;
revoke execute on function app.amendment_check_balance(uuid, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Brouillon : patron ou chef d'équipe
-- ---------------------------------------------------------------------------------------------
-- p_lines : [{direction, type, designation, description?, quantityMilli, unit, unitPriceHtCents,
-- vatRateBp, quoteLineId?}] ; remplace toutes les lignes. p_transcript et p_language : dernière
-- dictée (gardée si absente).
create function public.artisan_save_amendment(
  p_id uuid,
  p_chantier_id uuid,
  p_lines jsonb,
  p_extra_days integer,
  p_transcript text default null,
  p_language text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := app.my_owned_artisan_id();
  v_artisan uuid := coalesce(app.my_owned_artisan_id(), app.my_manager_artisan_id());
  c public.chantiers;
  q public.quotes;
  a public.quote_amendments;
  v_assujetti boolean;
  v_line jsonb;
  v_ord bigint;
  v_qty numeric;
  v_price numeric;
  v_rate numeric;
  v_transcript text := nullif(btrim(p_transcript), '');
  v_language text := nullif(lower(btrim(p_language)), '');
  v_extra integer := coalesce(p_extra_days, 0);
begin
  if v_artisan is null then
    raise exception 'Réservé à l''entreprise (patron ou chef d''équipe)' using errcode = '42501';
  end if;
  select * into c from public.chantiers where id = p_chantier_id and artisan_id = v_artisan for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if not app.amendment_open(c.status) then
    raise exception 'Un avenant se fait entre la signature du devis et la réception des travaux'
      using errcode = '22023';
  end if;
  select * into q from public.quotes
  where chantier_id = c.id and status = 'signe'
  order by version desc limit 1;
  if not found then
    raise exception 'Aucun devis signé sur ce chantier' using errcode = '22023';
  end if;
  if v_extra not between -120 and 120 then
    raise exception 'Effet sur le planning invalide : 120 jours au plus' using errcode = '22023';
  end if;
  if char_length(v_transcript) > 5000 then
    raise exception 'Dictée trop longue (5 000 caractères au plus)' using errcode = '22023';
  end if;
  if v_language is not null and v_language !~ '^[a-z]{2}$' then
    raise exception 'Langue de la dictée invalide' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Lignes de l''avenant invalides' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) > 50 then
    raise exception 'Un avenant compte 50 lignes au plus' using errcode = '22023';
  end if;
  select coalesce(assujetti_tva, true) into v_assujetti from public.artisans where id = v_artisan;

  -- Lignes : sens, nature, désignation, quantité et prix positifs, TVA selon le régime.
  for v_line, v_ord in select value, ordinality from jsonb_array_elements(p_lines) with ordinality loop
    if jsonb_typeof(v_line) <> 'object'
       or coalesce(v_line ->> 'direction', '') not in ('plus', 'moins')
       or coalesce(v_line ->> 'type', '') not in (select unnest(enum_range(null::public.quote_line_type))::text)
       or coalesce(v_line ->> 'unit', '') not in (select unnest(enum_range(null::public.quote_unit))::text) then
      raise exception 'Ligne % de l''avenant invalide', v_ord using errcode = '22023';
    end if;
    if char_length(coalesce(btrim(v_line ->> 'designation'), '')) not between 1 and 200 then
      raise exception 'Ligne % : indiquez une désignation (200 caractères au plus)', v_ord using errcode = '22023';
    end if;
    if char_length(btrim(v_line ->> 'description')) > 1000 then
      raise exception 'Ligne % : description trop longue (1 000 caractères au plus)', v_ord using errcode = '22023';
    end if;
    if jsonb_typeof(v_line -> 'quantityMilli') is distinct from 'number'
       or jsonb_typeof(v_line -> 'unitPriceHtCents') is distinct from 'number'
       or jsonb_typeof(v_line -> 'vatRateBp') is distinct from 'number' then
      raise exception 'Ligne % de l''avenant invalide', v_ord using errcode = '22023';
    end if;
    v_qty := (v_line ->> 'quantityMilli')::numeric;
    v_price := (v_line ->> 'unitPriceHtCents')::numeric;
    v_rate := (v_line ->> 'vatRateBp')::numeric;
    if v_qty <> trunc(v_qty) or v_qty not between 1 and 100000000 then
      raise exception 'Ligne % : quantité invalide', v_ord using errcode = '22023';
    end if;
    if v_price <> trunc(v_price) or v_price not between 0 and 100000000 then
      raise exception 'Ligne % : prix invalide', v_ord using errcode = '22023';
    end if;
    if round(v_qty * v_price / 1000) > 1000000000 then
      raise exception 'Ligne % : montant trop élevé', v_ord using errcode = '22023';
    end if;
    -- Franchise en base (art. 293 B du CGI) : 0 % seulement ; sinon 5,5 %, 10 % ou 20 %.
    if v_rate not in (0, 550, 1000, 2000) or (v_rate = 0) = v_assujetti then
      raise exception 'Taux de TVA incompatible avec votre régime de TVA' using errcode = '22023';
    end if;
  end loop;

  if p_id is null then
    if (select count(*) from public.quote_amendments
        where chantier_id = c.id and status = 'brouillon') >= 20 then
      raise exception 'Vingt brouillons d''avenant au plus sur un chantier' using errcode = '22023';
    end if;
    insert into public.quote_amendments (quote_id, chantier_id, artisan_id, extra_days, transcript,
      transcript_language)
    values (q.id, c.id, v_artisan, v_extra, v_transcript, v_language)
    returning * into a;
  else
    select * into a from public.quote_amendments where id = p_id for update;
    if not found or a.chantier_id <> c.id
       or (v_owner is null and a.created_by is distinct from auth.uid()) then
      raise exception 'Avenant introuvable' using errcode = '42501';
    end if;
    if a.status <> 'brouillon' then
      raise exception 'Cet avenant est déjà envoyé : il ne se modifie plus' using errcode = '22023';
    end if;
    update public.quote_amendments set
      quote_id = q.id,
      extra_days = v_extra,
      transcript = coalesce(v_transcript, transcript),
      transcript_language = case when v_transcript is not null then v_language
        else coalesce(v_language, transcript_language) end
    where id = a.id;
  end if;

  delete from public.quote_amendment_lines where amendment_id = a.id;
  insert into public.quote_amendment_lines (amendment_id, position, direction, type, designation,
    description, quantity_milli, unit, unit_price_ht_cents, vat_rate_bp, total_ht_cents, quote_line_id)
  select a.id, l.ord::smallint,
    (l.value ->> 'direction')::public.amendment_direction,
    (l.value ->> 'type')::public.quote_line_type,
    btrim(l.value ->> 'designation'),
    nullif(btrim(l.value ->> 'description'), ''),
    (l.value ->> 'quantityMilli')::integer,
    (l.value ->> 'unit')::public.quote_unit,
    (l.value ->> 'unitPriceHtCents')::bigint,
    (l.value ->> 'vatRateBp')::smallint,
    round((l.value ->> 'quantityMilli')::numeric * (l.value ->> 'unitPriceHtCents')::numeric / 1000)::bigint,
    -- Ligne reprise : seulement une ligne du devis signé.
    (select ql.id from public.quote_lines ql
     where ql.quote_id = q.id
       and ql.id::text = case when l.value ->> 'quoteLineId'
         ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then l.value ->> 'quoteLineId' end)
  from jsonb_array_elements(p_lines) with ordinality as l(value, ord);

  perform app.amendment_refresh(a.id);
  return a.id;
end;
$$;
revoke execute on function public.artisan_save_amendment(uuid, uuid, jsonb, integer, text, text) from public, anon;
grant execute on function public.artisan_save_amendment(uuid, uuid, jsonb, integer, text, text) to authenticated;

/** Brouillon supprimé : par le patron ou par son auteur. */
create function public.artisan_delete_amendment(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := app.my_owned_artisan_id();
  v_artisan uuid := coalesce(app.my_owned_artisan_id(), app.my_manager_artisan_id());
  a public.quote_amendments;
begin
  select * into a from public.quote_amendments where id = p_id for update;
  if not found or v_artisan is null or a.artisan_id <> v_artisan
     or (v_owner is null and a.created_by is distinct from auth.uid()) then
    raise exception 'Avenant introuvable' using errcode = '42501';
  end if;
  if a.status <> 'brouillon' then
    raise exception 'Un avenant envoyé ne se supprime pas : annulez-le' using errcode = '22023';
  end if;
  delete from public.quote_amendments where id = a.id;
end;
$$;
revoke execute on function public.artisan_delete_amendment(uuid) from public, anon;
grant execute on function public.artisan_delete_amendment(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Envoi, annulation : patron seul
-- ---------------------------------------------------------------------------------------------
create function public.artisan_send_amendment(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := app.my_owned_artisan_id();
  a public.quote_amendments;
  c public.chantiers;
  q public.quotes;
  v_number integer;
begin
  if v_owner is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select * into a from public.quote_amendments where id = p_id and artisan_id = v_owner for update;
  if not found then
    raise exception 'Avenant introuvable' using errcode = '42501';
  end if;
  if a.status <> 'brouillon' then
    raise exception 'Cet avenant est déjà envoyé' using errcode = '22023';
  end if;
  select * into c from public.chantiers where id = a.chantier_id;
  if not app.amendment_open(c.status) then
    raise exception 'Un avenant se fait entre la signature du devis et la réception des travaux'
      using errcode = '22023';
  end if;
  -- Verrou sur le devis : deux envois en même temps ne prennent pas le même numéro.
  select * into q from public.quotes where id = a.quote_id for update;
  if q.status <> 'signe' then
    raise exception 'Aucun devis signé sur ce chantier' using errcode = '22023';
  end if;
  if not exists (select 1 from public.quote_amendment_lines where amendment_id = a.id) then
    raise exception 'Ajoutez au moins une ligne à l''avenant' using errcode = '22023';
  end if;
  if exists (select 1 from public.quote_amendment_lines where amendment_id = a.id and unit_price_ht_cents = 0) then
    raise exception 'Complétez les prix avant d''envoyer' using errcode = '22023';
  end if;
  select coalesce(max(number), 0) + 1 into v_number from public.quote_amendments where quote_id = q.id;
  if v_number > 20 then
    raise exception 'Vingt avenants au plus sur un devis : faites un nouveau devis' using errcode = '22023';
  end if;
  perform app.amendment_check_balance(q.id, a.total_ttc_cents);

  update public.quote_amendments set
    status = 'envoye',
    number = v_number,
    sent_at = now(),
    document = app.amendment_build_document(a.id, v_number)
  where id = a.id;
  perform public.transition_chantier(c.id, 'avenant_envoye', jsonb_build_object(
    'amendment_id', a.id,
    'numero', format('Avenant n° %s', v_number),
    'quote_id', q.id,
    'montant_ttc', a.total_ttc_cents));
  return jsonb_build_object('amendment_id', a.id, 'number', v_number, 'chantier_id', c.id,
    'total_ttc_cents', a.total_ttc_cents);
end;
$$;
revoke execute on function public.artisan_send_amendment(uuid) from public, anon;
grant execute on function public.artisan_send_amendment(uuid) to authenticated;

/** Avenant envoyé, pas encore signé : annulé (il garde son numéro), signatures abandonnées. */
create function public.artisan_cancel_amendment(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := app.my_owned_artisan_id();
  a public.quote_amendments;
begin
  if v_owner is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select * into a from public.quote_amendments where id = p_id and artisan_id = v_owner for update;
  if not found then
    raise exception 'Avenant introuvable' using errcode = '42501';
  end if;
  if a.status <> 'envoye' then
    raise exception 'Seul un avenant envoyé et pas encore signé s''annule' using errcode = '22023';
  end if;
  update public.quote_amendments set status = 'annule', cancelled_at = now() where id = a.id;
  update public.signature_requests set status = 'abandonnee'
  where amendment_id = a.id and status = 'en_attente';
end;
$$;
revoke execute on function public.artisan_cancel_amendment(uuid) from public, anon;
grant execute on function public.artisan_cancel_amendment(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Refus par le client (espace MENAO ou lien du devis)
-- ---------------------------------------------------------------------------------------------
create function app.refuse_amendment(p_id uuid, p_par text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.quote_amendments;
  c public.chantiers;
begin
  select * into a from public.quote_amendments where id = p_id for update;
  if a.status is distinct from 'envoye' then
    raise exception 'Cet avenant n''attend plus de réponse' using errcode = '22023';
  end if;
  update public.quote_amendments set status = 'refuse', refused_at = now() where id = a.id;
  update public.signature_requests set status = 'abandonnee'
  where amendment_id = a.id and status = 'en_attente';
  select * into c from public.chantiers where id = a.chantier_id;
  perform app.notify(ar.user_id, 'avenant_refuse'::public.notification_type,
    app.amendment_notification_data(a.id) || jsonb_build_object(
      'client', coalesce(cp.first_name, app.client_display_name(c.client_id)),
      'par', p_par))
  from public.artisans ar
  left join public.profiles cp on cp.user_id = c.particulier_id
  where ar.id = c.artisan_id;
end;
$$;
revoke execute on function app.refuse_amendment(uuid, text) from public, anon, authenticated;

create function public.particulier_refuse_amendment(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.quote_amendments a
    join public.chantiers c on c.id = a.chantier_id
    where a.id = p_id and a.status <> 'brouillon' and c.particulier_id = auth.uid()
  ) then
    raise exception 'Avenant introuvable' using errcode = '42501';
  end if;
  perform app.refuse_amendment(p_id, 'espace');
end;
$$;
revoke execute on function public.particulier_refuse_amendment(uuid) from public, anon;
grant execute on function public.particulier_refuse_amendment(uuid) to authenticated;

-- Client du carnet : le lien du devis signé (reçu à la signature ou avec l'avenant) reste valable
-- après la signature (app.quote_link_of) ; il ouvre les avenants de ce devis seulement.
create function public.client_refuse_amendment(p_token text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.quote_links;
begin
  l := app.quote_link_of(p_token);
  if l.id is null then
    raise exception 'Lien introuvable ou expiré' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.quote_amendments a
    where a.id = p_id and a.quote_id = l.quote_id and a.status <> 'brouillon'
  ) then
    raise exception 'Avenant introuvable' using errcode = '42501';
  end if;
  perform app.refuse_amendment(p_id, 'lien');
end;
$$;
revoke execute on function public.client_refuse_amendment(text, uuid) from public;
grant execute on function public.client_refuse_amendment(text, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Journal : avenant envoyé et signé, sans changer l'état (comme le paiement du démarrage).
-- ---------------------------------------------------------------------------------------------
insert into public.chantier_transitions (from_status, event, to_status)
select s, e, s
from unnest(array['devis_signe', 'acompte_paye', 'planifie', 'en_cours', 'travaux_termines']::public.chantier_status[]) s,
  unnest(array['avenant_envoye', 'avenant_signe']::public.chantier_event[]) e;

-- ---------------------------------------------------------------------------------------------
-- Signature (DocuSeal, comme le devis) : une demande par avenant
-- ---------------------------------------------------------------------------------------------
alter table public.signature_requests
  add column amendment_id uuid references public.quote_amendments (id) on delete cascade;
alter table public.signature_requests drop constraint signature_requests_un_document;
alter table public.signature_requests add constraint signature_requests_un_document
  check (num_nonnulls(quote_id, reception_id, amendment_id) = 1);
create index signature_requests_amendment_idx on public.signature_requests (amendment_id);
create unique index signature_requests_amendment_en_attente on public.signature_requests (amendment_id)
  where status = 'en_attente';

alter policy "signature_requests : lecture par les parties du chantier ou l'" on public.signature_requests
  using (
    (select app.is_staff())
    or exists (
      select 1 from public.quotes q join public.chantiers c on c.id = q.chantier_id
      where q.id = signature_requests.quote_id
        and (c.particulier_id = (select auth.uid()) or q.artisan_id = (select app.my_manager_artisan_id()))
    )
    or exists (
      select 1 from public.receptions r join public.chantiers c on c.id = r.chantier_id
      where r.id = signature_requests.reception_id
        and (c.particulier_id = (select auth.uid()) or r.artisan_id = (select app.my_manager_artisan_id()))
    )
    or exists (
      select 1 from public.quote_amendments a join public.chantiers c on c.id = a.chantier_id
      where a.id = signature_requests.amendment_id
        and (c.particulier_id = (select auth.uid()) or a.artisan_id = (select app.my_owned_artisan_id()))
    )
  );

/** Contrôles communs avant d'ouvrir une signature : avenant envoyé, chantier ouvert, solde. */
create function app.amendment_signable(a public.quote_amendments)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if a.status <> 'envoye'
     or not app.amendment_open((select status from public.chantiers where id = a.chantier_id)) then
    raise exception 'Cet avenant ne peut plus être signé' using errcode = '22023';
  end if;
  perform app.amendment_check_balance(a.quote_id, a.total_ttc_cents);
end;
$$;
revoke execute on function app.amendment_signable(public.quote_amendments) from public, anon, authenticated;

/** Cases à cocher : toutes obligatoires. */
create function app.amendment_check_consents(p_consents jsonb, p_cases text[], p_message text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_consent text;
begin
  foreach v_consent in array p_cases loop
    if jsonb_typeof(p_consents -> v_consent) is distinct from 'boolean'
       or not (p_consents ->> v_consent)::boolean then
      raise exception '%', p_message using errcode = '22023';
    end if;
  end loop;
end;
$$;
revoke execute on function app.amendment_check_consents(jsonb, text[], text) from public, anon, authenticated;

/** Le particulier signe l'avenant depuis son espace. */
create function public.particulier_start_amendment_signature(p_amendment_id uuid, p_consents jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.quote_amendments;
  c public.chantiers;
  r public.signature_requests;
begin
  select a2.* into a from public.quote_amendments a2
  join public.chantiers c2 on c2.id = a2.chantier_id
  where a2.id = p_amendment_id and a2.status <> 'brouillon' and c2.particulier_id = auth.uid()
  for update of a2;
  if not found then
    raise exception 'Avenant introuvable' using errcode = '42501';
  end if;
  perform app.amendment_signable(a);
  perform app.amendment_check_consents(p_consents, array['document', 'cgu_prestataire'],
    'Cochez toutes les cases pour signer l''avenant');
  select * into c from public.chantiers where id = a.chantier_id;

  select * into r from public.signature_requests where amendment_id = a.id and status = 'en_attente';
  if not found then
    insert into public.signature_requests (amendment_id, consents)
    values (a.id, jsonb_build_object(
      'acceptees_le', now(),
      'cases', jsonb_build_array('document', 'cgu_prestataire'),
      'versions', coalesce(p_consents -> 'versions', '{}'::jsonb),
      'avenant', a.number,
      'par', 'espace'
    ))
    returning * into r;
  end if;

  return jsonb_build_object(
    'request_id', r.id,
    'amendment_id', a.id,
    'quote_id', a.quote_id,
    'chantier_id', a.chantier_id,
    'signing_url', r.signing_url,
    'signer', (
      select jsonb_build_object(
        'name', nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''),
        'email', u.email,
        'phone', coalesce(rq.contact_phone, p.phone)
      )
      from auth.users u
      left join public.profiles p on p.user_id = u.id
      left join public.requests rq on rq.id = c.request_id
      where u.id = auth.uid()
    )
  );
end;
$$;
revoke execute on function public.particulier_start_amendment_signature(uuid, jsonb) from public, anon;
grant execute on function public.particulier_start_amendment_signature(uuid, jsonb) to authenticated;

/** Le client du carnet signe l'avenant par le lien du devis signé. */
create function public.client_start_amendment_signature(
  p_token text,
  p_amendment_id uuid,
  p_consents jsonb,
  p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.quote_links;
  a public.quote_amendments;
  c public.chantiers;
  cl public.clients;
  r public.signature_requests;
  v_email text := lower(nullif(btrim(p_email), ''));
begin
  l := app.quote_link_of(p_token);
  if l.id is null then
    raise exception 'Lien introuvable ou expiré' using errcode = '42501';
  end if;
  select * into a from public.quote_amendments
  where id = p_amendment_id and quote_id = l.quote_id and status <> 'brouillon'
  for update;
  if not found then
    raise exception 'Avenant introuvable' using errcode = '42501';
  end if;
  perform app.amendment_signable(a);
  perform app.amendment_check_consents(p_consents, array['document', 'cgu_prestataire'],
    'Cochez toutes les cases pour signer l''avenant');
  select * into c from public.chantiers where id = a.chantier_id;
  select * into cl from public.clients where id = c.client_id for update;
  if cl.email is null then
    if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(v_email) > 254 then
      raise exception 'Indiquez votre adresse e-mail pour recevoir l''avenant signé' using errcode = '22023';
    end if;
    update public.clients set email = v_email where id = cl.id returning * into cl;
  end if;

  select * into r from public.signature_requests where amendment_id = a.id and status = 'en_attente';
  if not found then
    insert into public.signature_requests (amendment_id, consents)
    values (a.id, jsonb_build_object(
      'acceptees_le', now(),
      'cases', jsonb_build_array('document', 'cgu_prestataire'),
      'versions', coalesce(p_consents -> 'versions', '{}'::jsonb),
      'avenant', a.number,
      'par', 'lien'
    ))
    returning * into r;
  end if;

  return jsonb_build_object(
    'request_id', r.id,
    'amendment_id', a.id,
    'quote_id', a.quote_id,
    'chantier_id', a.chantier_id,
    'signing_url', r.signing_url,
    'signer', jsonb_build_object(
      'name', coalesce(nullif(btrim(concat_ws(' ', cl.first_name, cl.last_name)), ''), cl.company_name),
      'email', cl.email,
      'phone', cl.phone
    )
  );
end;
$$;
revoke execute on function public.client_start_amendment_signature(text, uuid, jsonb, text) from public;
grant execute on function public.client_start_amendment_signature(text, uuid, jsonb, text) to anon, authenticated;

/**
 * Signature sur place, sur le téléphone du patron (comme le devis, ADR 0484) : elle remplace une
 * signature déjà ouverte. Particulier (du carnet ou de MENAO) : contrat hors établissement, case
 * de rétractation et annexe du PDF.
 * TODO(legal) : délai de rétractation d'un avenant signé hors établissement, à faire valider.
 */
create function public.artisan_start_onsite_amendment_signature(
  p_amendment_id uuid,
  p_consents jsonb,
  p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := app.my_owned_artisan_id();
  a public.quote_amendments;
  c public.chantiers;
  cl public.clients;
  r public.signature_requests;
  v_email text := lower(nullif(btrim(p_email), ''));
  v_retractation boolean;
  v_cases text[];
  v_signer jsonb;
begin
  if v_owner is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select * into a from public.quote_amendments where id = p_amendment_id and artisan_id = v_owner for update;
  if not found then
    raise exception 'Avenant introuvable' using errcode = '42501';
  end if;
  perform app.amendment_signable(a);
  select * into c from public.chantiers where id = a.chantier_id;
  if c.origin = 'client' then
    select * into cl from public.clients where id = c.client_id for update;
  end if;
  v_retractation := not (c.origin = 'client' and cl.kind = 'pro');
  v_cases := array['document', 'cgu_prestataire']
    || case when v_retractation then array['retractation'] else array[]::text[] end;
  perform app.amendment_check_consents(p_consents, v_cases,
    'Le client doit cocher toutes les cases pour signer');

  if c.origin = 'client' then
    if cl.email is null then
      if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
         or char_length(v_email) > 254 then
        raise exception 'Indiquez l''adresse e-mail du client : il y reçoit le code et l''avenant signé'
          using errcode = '22023';
      end if;
      update public.clients set email = v_email where id = cl.id returning * into cl;
    end if;
    v_signer := jsonb_build_object(
      'name', coalesce(nullif(btrim(concat_ws(' ', cl.first_name, cl.last_name)), ''), cl.company_name),
      'email', cl.email,
      'phone', cl.phone
    );
  else
    select jsonb_build_object(
        'name', nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''),
        'email', u.email,
        'phone', coalesce(rq.contact_phone, p.phone)
      ) into v_signer
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join public.requests rq on rq.id = c.request_id
    where u.id = c.particulier_id;
    if v_signer ->> 'email' is null then
      raise exception 'Ce client n''a pas d''adresse e-mail : envoyez-lui l''avenant' using errcode = '22023';
    end if;
  end if;

  update public.signature_requests set status = 'abandonnee'
  where amendment_id = a.id and status = 'en_attente';
  insert into public.signature_requests (amendment_id, consents)
  values (a.id, jsonb_build_object(
    'acceptees_le', now(),
    'cases', to_jsonb(v_cases),
    'versions', coalesce(p_consents -> 'versions', '{}'::jsonb),
    'avenant', a.number,
    'par', 'sur_place',
    'hors_etablissement', v_retractation,
    'ouverte_par', auth.uid()
  ))
  returning * into r;

  return jsonb_build_object(
    'request_id', r.id,
    'amendment_id', a.id,
    'quote_id', a.quote_id,
    'chantier_id', c.id,
    'retractation', v_retractation,
    'signer', v_signer
  );
end;
$$;
revoke execute on function public.artisan_start_onsite_amendment_signature(uuid, jsonb, text) from public, anon;
grant execute on function public.artisan_start_onsite_amendment_signature(uuid, jsonb, text) to authenticated;

/**
 * Planning à la signature : jours ouvrés ajoutés après le dernier jour de travaux (mêmes heures),
 * ou derniers jours à venir retirés. Rien quand le chantier n'a pas de jours de travaux.
 */
create function app.amendment_shift_planning(p_chantier_id uuid, p_days integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.chantier_work_slots;
  v_from date;
  v_start time;
  v_end time;
begin
  if coalesce(p_days, 0) = 0 then
    return;
  end if;
  select * into w from public.chantier_work_slots
  where chantier_id = p_chantier_id
  order by starts_at desc
  limit 1;
  if not found then
    return;
  end if;
  if p_days > 0 then
    v_start := (w.starts_at at time zone 'Europe/Paris')::time;
    v_end := (w.ends_at at time zone 'Europe/Paris')::time;
    if v_end <= v_start then
      v_end := least(v_start + interval '8 hours', time '23:59');
    end if;
    v_from := greatest((w.starts_at at time zone 'Europe/Paris')::date,
      (now() at time zone 'Europe/Paris')::date);
    insert into public.chantier_work_slots (chantier_id, artisan_id, starts_at, ends_at, created_by)
    select w.chantier_id, w.artisan_id, (d + v_start) at time zone 'Europe/Paris',
      (d + v_end) at time zone 'Europe/Paris', null
    from (
      select g::date as d from generate_series(v_from + 1, v_from + p_days * 2 + 7, interval '1 day') g
      where extract(isodow from g) < 6
      order by g
      limit p_days
    ) days;
  else
    delete from public.chantier_work_slots
    where id in (
      select s.id from public.chantier_work_slots s
      where s.chantier_id = p_chantier_id and s.starts_at > now()
      order by s.starts_at desc
      limit -p_days
    );
  end if;
end;
$$;
revoke execute on function app.amendment_shift_planning(uuid, integer) from public, anon, authenticated;

/**
 * Signature enregistrée (webhook DocuSeal, service seulement), sans effet si elle l'est déjà ou si
 * l'avenant ne peut plus être signé (annulé, refusé, chantier réceptionné).
 */
create function public.record_amendment_signature(
  p_request_id uuid,
  p_signed_at timestamptz,
  p_signed_pdf_path text,
  p_proof_path text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.signature_requests;
  a public.quote_amendments;
begin
  select * into r from public.signature_requests
  where id = p_request_id and amendment_id is not null
  for update;
  if not found then
    raise exception 'Procédure de signature introuvable' using errcode = '22023';
  end if;
  if r.status = 'signee' then
    return 'deja_signe';
  end if;
  if r.status = 'abandonnee' then
    return 'remplace';
  end if;
  select * into a from public.quote_amendments where id = r.amendment_id for update;
  if a.status <> 'envoye'
     or not app.amendment_open((select status from public.chantiers where id = a.chantier_id)) then
    update public.signature_requests set status = 'abandonnee' where id = r.id;
    return 'non_signable';
  end if;

  update public.signature_requests set status = 'signee', completed_at = p_signed_at where id = r.id;
  update public.quote_amendments set status = 'signe', signed_at = p_signed_at,
    signed_pdf_path = p_signed_pdf_path, signature_proof_path = p_proof_path
  where id = a.id;
  perform app.amendment_shift_planning(a.chantier_id, a.extra_days);
  perform public.transition_chantier(a.chantier_id, 'avenant_signe', jsonb_build_object(
    'amendment_id', a.id,
    'numero', format('Avenant n° %s', a.number),
    'quote_id', a.quote_id,
    'montant_ttc', a.total_ttc_cents));
  return 'signe';
end;
$$;
revoke execute on function public.record_amendment_signature(uuid, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.record_amendment_signature(uuid, timestamptz, text, text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Argent : total du chantier = devis signé + avenants signés
-- ---------------------------------------------------------------------------------------------
-- Reste à facturer au solde : total + avenants signés − paiements − situations − avoirs (sauf
-- ceux qui annulent une situation).
create or replace function app.quote_balance(p_quote_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select q.total_ttc_cents
    + coalesce((
      select sum(am.total_ttc_cents) from public.quote_amendments am
      where am.quote_id = q.id and am.status = 'signe'
    ), 0)
    - coalesce((
      select sum(p.amount_cents) from public.payments p
      where p.quote_id = q.id and p.status = 'paye'
    ), 0)
    - coalesce((
      select sum(s.total_ttc_cents) from public.invoices s
      where s.quote_id = q.id and s.kind = 'situation'
    ), 0)
    - coalesce((
      select sum(a.total_ttc_cents) from public.invoices a
      where a.quote_id = q.id and a.kind = 'avoir'
        and not exists (
          select 1 from public.invoices o where o.id = a.credited_invoice_id and o.kind = 'situation'
        )
    ), 0)
  from public.quotes q
  where q.id = p_quote_id
$$;

/**
 * TVA du contrat : celle du devis signé, plus celle des avenants signés, fusionnées par taux (bases
 * et TVA additionnées, nouveaux taux ajoutés à la fin). Les taux du devis restent, même à zéro.
 */
create function app.contract_vat(p_quote_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select (v ->> 'rateBp')::integer as rate, (v ->> 'baseHtCents')::bigint as b,
      (v ->> 'tvaCents')::bigint as t, o
    from public.quotes q, jsonb_array_elements(q.vat_breakdown) with ordinality as x(v, o)
    where q.id = p_quote_id
  ),
  am as (
    select (v ->> 'rateBp')::integer as rate, sum((v ->> 'baseHtCents')::bigint) as b,
      sum((v ->> 'tvaCents')::bigint) as t
    from public.quote_amendments a, jsonb_array_elements(a.vat_breakdown) v
    where a.quote_id = p_quote_id and a.status = 'signe'
    group by 1
  ),
  merged as (
    select coalesce(base.rate, am.rate) as rate,
      coalesce(base.b, 0) + coalesce(am.b, 0) as b,
      coalesce(base.t, 0) + coalesce(am.t, 0) as t,
      base.o
    from base full join am on am.rate = base.rate
  )
  select coalesce(jsonb_agg(jsonb_build_object('rateBp', rate, 'baseHtCents', b, 'tvaCents', t)
      order by o nulls last, rate) filter (where o is not null or b <> 0 or t <> 0), '[]'::jsonb)
  from merged
$$;
revoke execute on function app.contract_vat(uuid) from public, anon, authenticated;

/** Avenants signés repris sur la facture de solde (rien sans avenant : les factures d'avant ne changent pas). */
create function app.amendments_invoice_extra(p_quote_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when count(a.id) = 0 then '{}'::jsonb else jsonb_build_object(
    'amendments', jsonb_agg(jsonb_build_object(
      'numero', a.number,
      'signed_on', (a.signed_at at time zone 'Europe/Paris')::date,
      'total_ht_cents', a.total_ht_cents,
      'total_tva_cents', a.total_tva_cents,
      'total_ttc_cents', a.total_ttc_cents,
      'lines', a.document #> '{amendment,lines}'
    ) order by a.number),
    'contract_total_ttc_cents', max(q.total_ttc_cents) + sum(a.total_ttc_cents),
    'quote_signed_on', (max(q.signed_at) at time zone 'Europe/Paris')::date
  ) end
  from public.quotes q
  left join public.quote_amendments a on a.quote_id = q.id and a.status = 'signe'
  where q.id = p_quote_id
$$;
revoke execute on function app.amendments_invoice_extra(uuid) from public, anon, authenticated;

/** E-mail au client du carnet : avenant à signer, ou signé, avec un nouveau lien du devis signé. */
create function app.enqueue_client_amendment_email(p_amendment_id uuid, p_moment text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.quote_amendments;
  c public.chantiers;
  cl public.clients;
begin
  select * into a from public.quote_amendments where id = p_amendment_id;
  select * into c from public.chantiers where id = a.chantier_id;
  if c.client_id is null then
    return false;
  end if;
  select * into cl from public.clients where id = c.client_id;
  if cl.email is null then
    return false;
  end if;
  insert into public.notifications (client_id, type, channel, data)
  values (cl.id, 'devis_client', 'email', jsonb_strip_nulls(app.amendment_notification_data(a.id)
    || jsonb_build_object(
      'moment', p_moment,
      'lien', app.new_quote_link(a.quote_id, 'email'),
      'artisan', app.artisan_display_name(c.artisan_id)
    )));
  return true;
end;
$$;
revoke execute on function app.enqueue_client_amendment_email(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Fonctions existantes complétées en place (texte attendu vérifié, sinon la migration échoue).
-- ---------------------------------------------------------------------------------------------
do $do$
declare
  v_patch record;
  v_def text;
begin
  for v_patch in
    select * from (values
      -- Facture de solde : TVA du devis et des avenants signés.
      ('app.create_payment_invoice(uuid)',
       $a$v_vat := app.balance_invoice_vat(q.vat_breakdown, ($a$,
       $b$v_vat := app.balance_invoice_vat(app.contract_vat(q.id), ($b$,
       1),
      -- Facture de solde : avenants signés et total des travaux (seulement s'il y en a).
      ('app.create_payment_invoice(uuid)',
       $a$    v_extra := jsonb_build_object($a$,
       $b$    v_extra := app.amendments_invoice_extra(q.id) || jsonb_build_object($b$,
       1),
      -- Une demande de signature d'avenant n'est jamais enregistrée comme celle du devis.
      ('public.record_quote_signature(uuid, timestamp with time zone, text, text)',
       $a$select * into r from public.signature_requests where id = p_request_id for update;$a$,
       $b$select * into r from public.signature_requests where id = p_request_id and quote_id is not null for update;$b$,
       1),
      -- Chef d'équipe : avenant signé (les travaux en plus peuvent commencer) ou refusé, sans montant.
      ('app.share_notification_with_team()',
       $a$'litige_ouvert', 'litige_clos', 'secretaire_message', 'demarrage_paye'$a$,
       $b$'litige_ouvert', 'litige_clos', 'secretaire_message', 'demarrage_paye',
    'avenant_signe', 'avenant_refuse'$b$,
       1),
      -- Avenant envoyé (au particulier, ou par e-mail au client du carnet) et signé (à l'artisan).
      ('app.notify_chantier_event()',
       $a$  elsif new.event = 'acompte_paye' then$a$,
       $b$  elsif new.event = 'avenant_envoye' then
    select * into c from public.chantiers where id = new.chantier_id;
    perform app.notify(c.particulier_id, 'avenant_recu'::public.notification_type,
      app.amendment_notification_data((new.details ->> 'amendment_id')::uuid)
        || jsonb_build_object('artisan', app.artisan_display_name(c.artisan_id)));
    if c.client_id is not null then
      perform app.enqueue_client_amendment_email((new.details ->> 'amendment_id')::uuid, 'avenant');
    end if;
  elsif new.event = 'avenant_signe' then
    select * into c from public.chantiers where id = new.chantier_id;
    perform app.notify(a.user_id, 'avenant_signe'::public.notification_type,
      app.amendment_notification_data((new.details ->> 'amendment_id')::uuid)
        || jsonb_build_object('client', coalesce(cp.first_name, app.client_display_name(c.client_id))))
    from public.artisans a
    left join public.profiles cp on cp.user_id = c.particulier_id
    where a.id = c.artisan_id;
    if c.client_id is not null then
      perform app.enqueue_client_amendment_email((new.details ->> 'amendment_id')::uuid, 'avenant_signe');
    end if;
  elsif new.event = 'acompte_paye' then$b$,
       1)
    ) as t(signature, old_text, new_text, expected)
  loop
    v_def := pg_catalog.pg_get_functiondef(v_patch.signature::regprocedure);
    if (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_patch.old_text, '')))
        / pg_catalog.length(v_patch.old_text) <> v_patch.expected then
      raise exception 'Fonction % : texte attendu introuvable (%)', v_patch.signature, v_patch.old_text;
    end if;
    execute pg_catalog.replace(v_def, v_patch.old_text, v_patch.new_text);
  end loop;
end;
$do$;

-- ---------------------------------------------------------------------------------------------
-- Document de l'avenant (PDF, pages) et avenants vus par le lien du devis
-- ---------------------------------------------------------------------------------------------
/**
 * Document de l'avenant : figé à l'envoi, calculé tant que c'est un brouillon. Patron ; chef
 * d'équipe pour son brouillon ; particulier du chantier et équipe MENAO une fois envoyé.
 */
create function public.amendment_document(p_amendment_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when a.status = 'brouillon' then app.amendment_build_document(a.id)
    else a.document
  end || jsonb_build_object('state', jsonb_build_object(
    'status', a.status,
    'sent_at', a.sent_at,
    'signed_at', a.signed_at,
    'refused_at', a.refused_at,
    'cancelled_at', a.cancelled_at,
    'signed_pdf_path', a.signed_pdf_path
  ))
  from public.quote_amendments a
  join public.chantiers c on c.id = a.chantier_id
  where a.id = p_amendment_id
    and (
      a.artisan_id = app.my_owned_artisan_id()
      or (a.status = 'brouillon' and a.artisan_id = app.my_manager_artisan_id()
        and a.created_by = auth.uid())
      or (a.status <> 'brouillon' and (c.particulier_id = auth.uid() or app.is_staff()))
    )
$$;
revoke execute on function public.amendment_document(uuid) from public, anon;
grant execute on function public.amendment_document(uuid) to authenticated;

/** Même document pour le client du carnet, par le lien du devis signé. */
create function public.client_amendment_document(p_token text, p_amendment_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select a.document || jsonb_build_object('state', jsonb_build_object(
    'status', a.status,
    'sent_at', a.sent_at,
    'signed_at', a.signed_at,
    'refused_at', a.refused_at,
    'cancelled_at', a.cancelled_at,
    'signed_pdf_path', a.signed_pdf_path
  ))
  from public.quote_amendments a
  where a.id = p_amendment_id
    and a.status <> 'brouillon'
    and a.quote_id = (app.quote_link_of(p_token)).quote_id
$$;
revoke execute on function public.client_amendment_document(text, uuid) from public;
grant execute on function public.client_amendment_document(text, uuid) to anon, authenticated;

/** Avenants envoyés du devis ouvert par le lien (page du client du carnet), du plus récent au plus ancien. */
create function public.client_amendments(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'number', a.number,
    'status', a.status,
    'total_ttc_cents', a.total_ttc_cents,
    'extra_days', a.extra_days,
    'sent_at', a.sent_at,
    'signed_at', a.signed_at,
    'refused_at', a.refused_at,
    'cancelled_at', a.cancelled_at,
    'can_answer', a.status = 'envoye' and app.amendment_open(c.status)
  ) order by a.number desc), '[]'::jsonb)
  from public.quote_amendments a
  join public.chantiers c on c.id = a.chantier_id
  where a.status <> 'brouillon'
    and a.quote_id = (app.quote_link_of(p_token)).quote_id
$$;
revoke execute on function public.client_amendments(text) from public;
grant execute on function public.client_amendments(text) to anon, authenticated;
