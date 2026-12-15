-- F-296, lot 112 F2 (ADR 0489) : suite de l'avenant. Acompte demandé à la signature d'un avenant
-- (en option, % libre de 1 à 99, jamais sur un avenant nul ou négatif) ; avenants signés dans les
-- factures de situation (une partie par avenant, moins-values déduites en entier) ; trop-perçu :
-- une moins-value plus grande que le reste à facturer n'est plus refusée, MENAO émet à la
-- signature un avoir (ou plusieurs) du trop-perçu, que l'artisan rembourse (carte via Stripe sur
-- son compte connecté, ou remboursement noté). MENAO ne touche jamais l'argent (CLAUDE.md règle 12).
-- Calculs identiques à @menao/core (amendment.ts, situation.ts).
-- TODO(legal) : mentions de l'avoir après une moins-value et ventilation de sa TVA, délai de
-- remboursement du trop-perçu, acompte d'un avenant signé hors établissement (L221-10, même
-- avertissement sans blocage que le devis), présentation d'une situation avec avenants.

-- ---------------------------------------------------------------------------------------------
-- A. Acompte d'avenant
-- ---------------------------------------------------------------------------------------------
create type public.amendment_payment_mode as enum ('solde', 'acompte');

alter table public.quote_amendments
  add column payment_mode public.amendment_payment_mode not null default 'solde',
  add column deposit_percent smallint check (deposit_percent between 1 and 99),
  add constraint quote_amendments_acompte check ((payment_mode = 'acompte') = (deposit_percent is not null)),
  -- Un brouillon peut passer en négatif ; à l'envoi, un avenant nul ou négatif repasse au solde.
  add constraint quote_amendments_acompte_positif
    check (status = 'brouillon' or payment_mode = 'solde' or total_ttc_cents > 0);

-- Paiement de l'acompte d'un avenant : rattaché à son avenant ; un seul paiement actif par avenant
-- (les autres tranches gardent un seul paiement actif par devis).
alter table public.payments
  add column amendment_id uuid references public.quote_amendments (id),
  add constraint payments_avenant check ((kind = 'acompte_avenant') = (amendment_id is not null));
drop index public.payments_un_actif;
create unique index payments_un_actif on public.payments (quote_id, kind)
  where status in ('en_attente', 'en_cours', 'paye') and amendment_id is null;
create unique index payments_avenant_un_actif on public.payments (amendment_id)
  where status in ('en_attente', 'en_cours', 'paye') and amendment_id is not null;

-- Factures : avenant de la facture d'acompte d'avenant ou de l'avoir de trop-perçu ; remboursement
-- du trop-perçu (à faire, fait par carte via Stripe ou noté par l'entreprise).
alter table public.invoices
  add column amendment_id uuid references public.quote_amendments (id),
  add column refund_status text check (refund_status in ('a_rembourser', 'rembourse')),
  add column refunded_on date,
  add column refund_method text
    check (refund_method in ('stripe', 'virement', 'cheque', 'especes', 'carte_hors_menao')),
  -- Remboursements Stripe : [{payment_intent_id, refund_id, amount_cents}] (un par paiement carte).
  add column stripe_refunds jsonb check (jsonb_typeof(stripe_refunds) = 'array'),
  add constraint invoices_avenant check (
    (kind <> 'acompte_avenant' or amendment_id is not null)
    and (amendment_id is null or (kind in ('acompte_avenant', 'avoir') and quote_id is not null))
  ),
  add constraint invoices_remboursement check (
    (refund_status is null or (kind = 'avoir' and amendment_id is not null))
    and ((refund_status = 'rembourse') = (refunded_on is not null))
    and ((refund_status = 'rembourse') = (refund_method is not null))
    and (stripe_refunds is null or refund_method = 'stripe')
  );
create index invoices_amendment_idx on public.invoices (amendment_id) where amendment_id is not null;
create index payments_amendment_idx on public.payments (amendment_id) where amendment_id is not null;

/** Acompte d'un avenant (amendmentPayment de @menao/core) : au centime inférieur, jamais si ≤ 0. */
create function app.amendment_deposit_cents(
  p_total_ttc_cents bigint,
  p_mode public.amendment_payment_mode,
  p_percent smallint
)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case when p_mode = 'acompte' and p_total_ttc_cents > 0 and coalesce(p_percent, 0) > 0
    then floor(p_total_ttc_cents::numeric * p_percent / 100)::bigint else 0 end
$$;
revoke execute on function app.amendment_deposit_cents(bigint, public.amendment_payment_mode, smallint)
  from public, anon, authenticated;

/**
 * Part d'un montant répartie entre les taux d'un avenant d'un même sens (p_sign 1 : bases en plus,
 * pour l'acompte ; -1 : bases en moins, pour l'avoir de trop-perçu), au prorata de leur TTC, comme
 * l'acompte du devis (app.deposit_invoice_vat). Identique à amendmentDepositVat et
 * amendmentCreditVat de @menao/core.
 */
create function app.amendment_share_vat(p_vat jsonb, p_amount bigint, p_sign integer)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select app.deposit_invoice_vat(
    coalesce(jsonb_agg(jsonb_build_object(
      'rateBp', (v ->> 'rateBp')::integer,
      'baseHtCents', p_sign * (v ->> 'baseHtCents')::bigint,
      'tvaCents', p_sign * (v ->> 'tvaCents')::bigint
    ) order by o), '[]'::jsonb),
    coalesce(sum(p_sign * ((v ->> 'baseHtCents')::bigint + (v ->> 'tvaCents')::bigint)), 0)::bigint,
    p_amount)
  from jsonb_array_elements(coalesce(p_vat, '[]'::jsonb)) with ordinality as x(v, o)
  where sign((v ->> 'baseHtCents')::bigint) = p_sign
$$;
revoke execute on function app.amendment_share_vat(jsonb, bigint, integer) from public, anon, authenticated;

/** Statuts du chantier où l'acompte d'un avenant se paie encore (ensuite, il est dans le solde). */
create function app.amendment_deposit_open(p_status public.chantier_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status in ('devis_signe', 'acompte_paye', 'planifie', 'en_cours', 'travaux_termines', 'reserves_a_lever')
$$;
revoke execute on function app.amendment_deposit_open(public.chantier_status) from public, anon, authenticated;

-- Brouillon : paiement de l'avenant en plus (patron ou chef d'équipe, comme le reste du brouillon).
-- p_payment_mode : 'solde' (ajouté au solde) ou 'acompte' (p_deposit_percent de 1 à 99) ; null = inchangé.
drop function public.artisan_save_amendment(uuid, uuid, jsonb, integer, text, text);

create function public.artisan_save_amendment(
  p_id uuid,
  p_chantier_id uuid,
  p_lines jsonb,
  p_extra_days integer,
  p_transcript text default null,
  p_language text default null,
  p_payment_mode text default null,
  p_deposit_percent integer default null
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
  v_mode text := nullif(btrim(p_payment_mode), '');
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
  -- Paiement (lot 112 F2) : null = inchangé (ajouté au solde pour un nouveau brouillon).
  if v_mode is not null and v_mode not in ('solde', 'acompte') then
    raise exception 'Paiement de l''avenant invalide' using errcode = '22023';
  end if;
  if v_mode = 'acompte' and (p_deposit_percent is null or p_deposit_percent not between 1 and 99) then
    raise exception 'Acompte de l''avenant : un pourcentage entier de 1 à 99' using errcode = '22023';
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
      transcript_language, payment_mode, deposit_percent)
    values (q.id, c.id, v_artisan, v_extra, v_transcript, v_language,
      coalesce(v_mode, 'solde')::public.amendment_payment_mode,
      case when v_mode = 'acompte' then p_deposit_percent end)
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
        else coalesce(v_language, transcript_language) end,
      payment_mode = coalesce(v_mode::public.amendment_payment_mode, payment_mode),
      deposit_percent = case when v_mode is null then deposit_percent
        when v_mode = 'acompte' then p_deposit_percent end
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
revoke execute on function public.artisan_save_amendment(uuid, uuid, jsonb, integer, text, text, text, integer) from public, anon;
grant execute on function public.artisan_save_amendment(uuid, uuid, jsonb, integer, text, text, text, integer) to authenticated;

-- Document de l'avenant : paiement (mode, %, acompte, reste au solde). Les avenants déjà envoyés
-- gardent leur document figé (« payment » : « solde ») ; leur état (app.amendment_state) le donne aussi.
create or replace function app.amendment_build_document(p_id uuid, p_number integer default null)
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
      -- Paiement (lot 112 F2) : ajouté au solde, ou acompte à la signature et le reste au solde.
      'payment', a.payment_mode,
      'payment_mode', a.payment_mode,
      'deposit_percent', a.deposit_percent,
      'deposit_cents', app.amendment_deposit_cents(a.total_ttc_cents, a.payment_mode, a.deposit_percent),
      'to_balance_cents', a.total_ttc_cents
        - app.amendment_deposit_cents(a.total_ttc_cents, a.payment_mode, a.deposit_percent),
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


-- Notifications de l'avenant : acompte demandé et avoir de trop-perçu.
create or replace function app.amendment_notification_data(p_id uuid)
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
    'jours', a.extra_days,
    -- Lot 112 F2 : acompte demandé (en %, sans montant : la notification est aussi copiée au chef
    -- d'équipe) et avoir de trop-perçu émis à la signature.
    'acompte_pourcent', case when a.payment_mode = 'acompte' and a.total_ttc_cents > 0 then a.deposit_percent end,
    'avoir_numero', (select string_agg(i.numero, ', ' order by i.numero) from public.invoices i
      where i.amendment_id = a.id and i.kind = 'avoir'),
    'avoir_invoice_id', (select i.id from public.invoices i
      where i.amendment_id = a.id and i.kind = 'avoir' order by i.numero limit 1)
  )
  from public.quote_amendments a
  join public.chantiers c on c.id = a.chantier_id
  join public.quotes q on q.id = a.quote_id
  where a.id = p_id
$$;

/**
 * État d'un avenant pour ses documents (patron, particulier, client du carnet) : statut et dates,
 * paiement, acompte (montant, état, facture), trop-perçu (avoirs, remboursement).
 * deposit.status : a_payer | en_cours | paye | au_solde (chantier réceptionné : compris dans le solde).
 * refund.status : a_rembourser | rembourse.
 */
create function app.amendment_state(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'status', a.status,
    'sent_at', a.sent_at,
    'signed_at', a.signed_at,
    'refused_at', a.refused_at,
    'cancelled_at', a.cancelled_at,
    'signed_pdf_path', a.signed_pdf_path,
    'payment_mode', a.payment_mode,
    'deposit_percent', a.deposit_percent,
    'deposit_cents', d.cents,
    'to_balance_cents', a.total_ttc_cents - d.cents,
    'deposit', case when a.status = 'signe' and d.cents > 0 then jsonb_build_object(
      'amount_cents', d.cents,
      'status', case
        when p.status = 'paye' then 'paye'
        when p.status = 'en_cours' then 'en_cours'
        when not app.amendment_deposit_open(c.status) then 'au_solde'
        else 'a_payer' end,
      'can_pay', p.status is distinct from 'paye' and p.status is distinct from 'en_cours'
        and app.amendment_deposit_open(c.status),
      'payment_id', p.id,
      'paid_on', (p.paid_at at time zone 'Europe/Paris')::date,
      'method', p.method,
      'invoice_id', i.id,
      'invoice_numero', i.numero
    ) end,
    'credit_notes', coalesce(r.notes, '[]'::jsonb),
    'refund', case when r.to_refund > 0 then jsonb_build_object(
      'amount_cents', r.to_refund,
      'status', case when r.pending = 0 then 'rembourse' else 'a_rembourser' end,
      'refunded_on', r.refunded_on,
      'can_refund_by_card', exists (
        select 1 from public.payments cp
        where cp.chantier_id = a.chantier_id and cp.method = 'stripe' and cp.status = 'paye'
          and cp.stripe_payment_intent_id is not null
      )
    ) end
  )
  from public.quote_amendments a
  join public.chantiers c on c.id = a.chantier_id
  cross join lateral (
    select app.amendment_deposit_cents(a.total_ttc_cents, a.payment_mode, a.deposit_percent) as cents
  ) d
  left join lateral (
    select p2.* from public.payments p2
    where p2.amendment_id = a.id and p2.status in ('en_attente', 'en_cours', 'paye')
    order by p2.created_at desc limit 1
  ) p on true
  left join public.invoices i on i.payment_id = p.id
  cross join lateral (
    select jsonb_agg(jsonb_build_object(
        'invoice_id', v.id,
        'numero', v.numero,
        'issued_on', v.issued_on,
        'amount_cents', v.total_ttc_cents,
        'credited_numero', o.numero,
        'refund_status', v.refund_status,
        'refunded_on', v.refunded_on,
        'refund_method', v.refund_method
      ) order by v.numero) as notes,
      coalesce(sum(v.total_ttc_cents) filter (where v.refund_status is not null), 0)::bigint as to_refund,
      count(*) filter (where v.refund_status = 'a_rembourser') as pending,
      max(v.refunded_on) as refunded_on
    from public.invoices v
    join public.invoices o on o.id = v.credited_invoice_id
    where v.amendment_id = a.id and v.kind = 'avoir'
  ) r
  where a.id = p_id
$$;
revoke execute on function app.amendment_state(uuid) from public, anon, authenticated;

/** Document de l'avenant : état complet (paiement, acompte, trop-perçu). Mêmes droits qu'en F1. */
create or replace function public.amendment_document(p_amendment_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when a.status = 'brouillon' then app.amendment_build_document(a.id)
    else a.document
  end || jsonb_build_object('state', app.amendment_state(a.id))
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

/** Même document pour le client du carnet, par le lien du devis signé. */
create or replace function public.client_amendment_document(p_token text, p_amendment_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select a.document || jsonb_build_object('state', app.amendment_state(a.id))
  from public.quote_amendments a
  where a.id = p_amendment_id
    and a.status <> 'brouillon'
    and a.quote_id = (app.quote_link_of(p_token)).quote_id
$$;

/** Avenants envoyés du devis ouvert par le lien : avec l'acompte et le trop-perçu. */
create or replace function public.client_amendments(p_token text)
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
    'can_answer', a.status = 'envoye' and app.amendment_open(c.status),
    'payment_mode', a.payment_mode,
    'deposit', s.state -> 'deposit',
    'refund', s.state -> 'refund'
  ) order by a.number desc), '[]'::jsonb)
  from public.quote_amendments a
  join public.chantiers c on c.id = a.chantier_id
  cross join lateral (select app.amendment_state(a.id) as state) s
  where a.status <> 'brouillon'
    and a.quote_id = (app.quote_link_of(p_token)).quote_id
$$;

-- ---------------------------------------------------------------------------------------------
-- C. Trop-perçu : avoir émis à la signature, remboursement par l'artisan
-- ---------------------------------------------------------------------------------------------
/**
 * Avoirs de trop-perçu d'un avenant signé (une seule fois) : quand le reste à facturer devient
 * négatif, son montant est crédité sur les factures du devis, de la plus récente à la plus
 * ancienne, chacune jusqu'à son reste non crédité (overpaymentAllocation de @menao/core). TVA au
 * prorata des taux en moins de l'avenant (amendmentCreditVat). À rembourser au client si la facture
 * créditée était payée ; sur une situation pas encore réglée, l'avoir réduit seulement ce qui est dû.
 * TODO(legal) : mentions de l'avoir de trop-perçu et ventilation de sa TVA, à faire valider.
 */
create function app.issue_overpayment_credit_notes(p_amendment_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.quote_amendments;
  o record;
  v_left bigint;
  v_share bigint;
  v_vat jsonb;
  v_ht bigint;
  v_tva bigint;
  v_id uuid;
  v_numero text;
  v_reason text;
  v_paid boolean;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_count integer := 0;
begin
  select * into a from public.quote_amendments where id = p_amendment_id;
  if not found or a.status <> 'signe' then
    return 0;
  end if;
  if exists (select 1 from public.invoices where amendment_id = a.id and kind = 'avoir') then
    return 0;
  end if;
  v_left := -app.quote_balance(a.quote_id);
  if v_left <= 0 then
    return 0;
  end if;
  v_reason := format('Trop-perçu après l''avenant n° %s', a.number);
  for o in
    select i.*, i.total_ttc_cents - app.invoice_credited_cents(i.id) as remaining
    from public.invoices i
    where i.quote_id = a.quote_id and i.kind <> 'avoir'
    order by i.issued_on desc, i.created_at desc, i.numero desc
  loop
    exit when v_left <= 0;
    continue when o.remaining <= 0;
    v_share := least(v_left, o.remaining);
    v_vat := app.amendment_share_vat(a.vat_breakdown, v_share, -1);
    select coalesce(sum((v ->> 'baseHtCents')::bigint), 0), coalesce(sum((v ->> 'tvaCents')::bigint), 0)
    into v_ht, v_tva
    from jsonb_array_elements(v_vat) v;
    if v_ht + v_tva <> v_share then
      raise warning 'Avoir de trop-perçu non émis : répartition impossible pour l''avenant %', a.id;
      exit;
    end if;
    v_paid := o.payment_id is not null or o.paid_on is not null;
    v_id := gen_random_uuid();
    v_numero := app.next_document_numero(a.artisan_id, true);
    insert into public.invoices (id, artisan_id, quote_id, chantier_id, client_id, credited_invoice_id,
      amendment_id, kind, numero, issued_on, reason, total_ht_cents, total_tva_cents, total_ttc_cents,
      vat_breakdown, refund_status, document)
    values (v_id, a.artisan_id, a.quote_id, a.chantier_id, o.client_id, o.id, a.id, 'avoir', v_numero,
      v_today, v_reason, v_ht, v_tva, v_share, v_vat,
      case when v_paid then 'a_rembourser' end,
      jsonb_build_object(
        'invoice', jsonb_build_object(
          'id', v_id,
          'artisan_id', a.artisan_id,
          'numero', v_numero,
          'kind', 'avoir',
          'issued_on', v_today,
          'paid_on', null,
          'reason', v_reason,
          'total_ht_cents', v_ht,
          'total_tva_cents', v_tva,
          'total_ttc_cents', v_share,
          'vat_breakdown', v_vat,
          'credited', jsonb_build_object('id', o.id, 'numero', o.numero, 'issued_on', o.issued_on,
            'total_ttc_cents', o.total_ttc_cents),
          'overpayment', true,
          'refund_status', case when v_paid then 'a_rembourser' end
        ),
        'amendment', jsonb_build_object(
          'id', a.id,
          'number', a.number,
          'signed_on', (a.signed_at at time zone 'Europe/Paris')::date,
          'total_ttc_cents', a.total_ttc_cents
        ),
        'quote', coalesce(o.document -> 'quote', jsonb_build_object('numero', null)),
        'issuer', app.issuer_snapshot(a.artisan_id),
        'client', o.document -> 'client',
        'chantier', o.document -> 'chantier'
      ));
    v_left := v_left - v_share;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke execute on function app.issue_overpayment_credit_notes(uuid) from public, anon, authenticated;

/**
 * Signature enregistrée (webhook DocuSeal, service seulement), sans effet si elle l'est déjà ou si
 * l'avenant ne peut plus être signé. Lot 112 F2 : acompte demandé (paiement en attente, si
 * l'entreprise reçoit les paiements par carte) et avoir de trop-perçu, avant le journal (les
 * notifications de la signature les mentionnent).
 */
create or replace function public.record_amendment_signature(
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
  v_deposit bigint;
  v_account text;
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

  -- Acompte de l'avenant : paiement en attente (une seule fois), payable par carte ou noté.
  v_deposit := app.amendment_deposit_cents(a.total_ttc_cents, a.payment_mode, a.deposit_percent);
  if v_deposit > 0 then
    select stripe_account_id into v_account from public.artisans where id = a.artisan_id;
    if v_account is not null and not exists (
      select 1 from public.payments
      where amendment_id = a.id and status in ('en_attente', 'en_cours', 'paye')
    ) then
      insert into public.payments (quote_id, chantier_id, artisan_id, kind, amendment_id, amount_cents,
        stripe_account_id)
      values (a.quote_id, a.chantier_id, a.artisan_id, 'acompte_avenant', a.id, v_deposit, v_account);
    end if;
  end if;

  -- Trop-perçu : avoir(s) émis tout de suite, le remboursement reste à faire par l'artisan.
  perform app.issue_overpayment_credit_notes(a.id);

  perform public.transition_chantier(a.chantier_id, 'avenant_signe', jsonb_build_object(
    'amendment_id', a.id,
    'numero', format('Avenant n° %s', a.number),
    'quote_id', a.quote_id,
    'montant_ttc', a.total_ttc_cents));
  return 'signe';
end;
$$;

/** Le particulier paie l'acompte d'un avenant signé (deposit-checkout ouvre ensuite Stripe). */
create function public.particulier_start_amendment_deposit(p_amendment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.quote_amendments;
  c public.chantiers;
  q public.quotes;
  ar public.artisans;
  p public.payments;
  v_amount bigint;
  v_found boolean;
  v_previous text;
begin
  select a2.* into a from public.quote_amendments a2
  join public.chantiers c2 on c2.id = a2.chantier_id
  where a2.id = p_amendment_id and a2.status <> 'brouillon' and c2.particulier_id = auth.uid()
  for update of a2;
  if not found then
    raise exception 'Avenant introuvable' using errcode = '42501';
  end if;
  if a.status <> 'signe' then
    raise exception 'L''acompte se paie une fois l''avenant signé' using errcode = '22023';
  end if;
  v_amount := app.amendment_deposit_cents(a.total_ttc_cents, a.payment_mode, a.deposit_percent);
  if v_amount <= 0 then
    raise exception 'Aucun acompte n''est prévu par cet avenant' using errcode = '22023';
  end if;
  select * into c from public.chantiers where id = a.chantier_id;
  if not app.amendment_deposit_open(c.status) then
    raise exception 'L''acompte de cet avenant est compris dans le solde' using errcode = '22023';
  end if;
  select * into q from public.quotes where id = a.quote_id;
  select * into ar from public.artisans where id = a.artisan_id;
  if ar.stripe_account_id is null or not ar.connect_charges_enabled then
    raise exception 'L''artisan ne peut pas encore recevoir de paiement : réessayez plus tard'
      using errcode = '22023';
  end if;

  select * into p from public.payments
  where amendment_id = a.id and status in ('en_attente', 'en_cours', 'paye')
  for update;
  v_found := found;
  v_previous := p.stripe_checkout_session_id;
  if v_found and p.status = 'paye' then
    raise exception 'L''acompte de cet avenant est déjà payé' using errcode = '22023';
  elsif v_found and p.status = 'en_cours' then
    raise exception 'Un paiement de l''acompte est déjà en cours (virement en attente)' using errcode = '22023';
  elsif v_found and (p.stripe_account_id is distinct from ar.stripe_account_id or p.amount_cents <> v_amount) then
    -- Compte Stripe changé depuis la signature : l'ancien paiement en attente ne vaut plus.
    update public.payments set status = 'annule' where id = p.id;
    v_found := false;
  end if;
  if not v_found then
    insert into public.payments (quote_id, chantier_id, artisan_id, kind, amendment_id, amount_cents,
      stripe_account_id)
    values (a.quote_id, a.chantier_id, a.artisan_id, 'acompte_avenant', a.id, v_amount, ar.stripe_account_id)
    returning * into p;
  end if;

  return jsonb_build_object(
    'payment_id', p.id,
    'quote_id', a.quote_id,
    'amendment_id', a.id,
    'chantier_id', a.chantier_id,
    'amount_cents', p.amount_cents,
    'stripe_account_id', p.stripe_account_id,
    'previous_session_id', coalesce(p.stripe_checkout_session_id, v_previous),
    'numero', q.numero,
    'avenant', a.number,
    'client_email', (select email from auth.users where id = auth.uid())
  );
end;
$$;
revoke execute on function public.particulier_start_amendment_deposit(uuid) from public, anon;
grant execute on function public.particulier_start_amendment_deposit(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Paiement par carte (webhook Stripe) : l'acompte d'un avenant est retrouvé par son avenant.
-- ---------------------------------------------------------------------------------------------
drop function public.record_payment(uuid, public.payment_kind, text, text, text, bigint, public.payment_status);

create function public.record_payment(
  p_quote_id uuid,
  p_kind public.payment_kind,
  p_stripe_account_id text,
  p_session_id text,
  p_payment_intent_id text,
  p_amount_cents bigint,
  p_status public.payment_status,
  p_amendment_id uuid default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payments;
  c public.chantiers;
begin
  select * into p from public.payments
  where quote_id = p_quote_id and kind = p_kind and status in ('en_attente', 'en_cours', 'paye')
    -- Acompte d'un avenant : plusieurs par devis, retrouvé par son avenant (métadonnée Stripe).
    and amendment_id is not distinct from case when p_kind = 'acompte_avenant' then p_amendment_id end
  for update;
  if not found then
    return 'inconnu';
  end if;
  if p.stripe_account_id <> p_stripe_account_id or p.amount_cents <> p_amount_cents then
    return 'incoherent';
  end if;
  if p.status = 'paye' then
    return 'deja_paye';
  end if;

  if p_status = 'paye' then
    update public.payments set status = 'paye', paid_at = now(),
      stripe_checkout_session_id = coalesce(p_session_id, stripe_checkout_session_id),
      stripe_payment_intent_id = coalesce(p_payment_intent_id, stripe_payment_intent_id)
    where id = p.id;
    perform app.create_payment_invoice(p.id);
    -- L'argent est reçu dans tous les cas ; le chantier avance s'il attend ce paiement.
    select * into c from public.chantiers where id = p.chantier_id;
    if p.kind = 'acompte' and c.status = 'devis_signe' then
      perform public.transition_chantier(p.chantier_id, 'acompte_paye', jsonb_build_object(
        'payment_id', p.id, 'montant', p.amount_cents));
    elsif p.kind = 'solde' and c.status = 'receptionne' then
      perform public.transition_chantier(p.chantier_id, 'solde_paye', jsonb_build_object(
        'payment_id', p.id, 'montant', p.amount_cents));
    elsif p.kind = 'acompte_avenant' then
      -- Acompte d'un avenant (lot 112 F2) : facture émise, le chantier ne change pas d'état.
      null;
    elsif p.kind = 'demarrage' then
      -- Inscrit au journal du chantier comme l'acompte (F-268), sans changer son état.
      if exists (select 1 from public.chantier_transitions t
                 where t.from_status = c.status and t.event = 'demarrage_paye') then
        perform public.transition_chantier(p.chantier_id, 'demarrage_paye', jsonb_build_object(
          'payment_id', p.id, 'montant', p.amount_cents));
      end if;
      perform app.notify(a.user_id, 'demarrage_paye'::public.notification_type, jsonb_build_object(
        'destinataire', 'artisan',
        'chantier_id', c.id,
        'titre', c.title,
        'client', cp.first_name,
        'montant', p.amount_cents
      ))
      from public.artisans a
      left join public.profiles cp on cp.user_id = c.particulier_id
      where a.id = c.artisan_id;
      perform app.notify(c.particulier_id, 'demarrage_paye'::public.notification_type, jsonb_build_object(
        'destinataire', 'client',
        'chantier_id', c.id,
        'titre', c.title,
        'artisan', app.artisan_display_name(c.artisan_id),
        'montant', p.amount_cents
      ));
    end if;
    return 'paye';
  elsif p_status = 'en_cours' then
    update public.payments set status = 'en_cours',
      stripe_checkout_session_id = coalesce(p_session_id, stripe_checkout_session_id),
      stripe_payment_intent_id = coalesce(p_payment_intent_id, stripe_payment_intent_id)
    where id = p.id;
    return 'en_cours';
  elsif p_status in ('echoue', 'annule') then
    -- Une ancienne session (remplacée ou expirée) ne remet pas en cause le paiement courant.
    if p.stripe_checkout_session_id is distinct from p_session_id then
      return 'ignore';
    end if;
    update public.payments set status = p_status where id = p.id;
    return p_status::text;
  end if;
  return 'ignore';
end;
$$;
revoke execute on function public.record_payment(uuid, public.payment_kind, text, text, text, bigint, public.payment_status, uuid)
  from public, anon, authenticated;
grant execute on function public.record_payment(uuid, public.payment_kind, text, text, text, bigint, public.payment_status, uuid)
  to service_role;

-- ---------------------------------------------------------------------------------------------
-- Règlement noté : aussi l'acompte d'un avenant (p_amendment_id) ; le solde reprend les acomptes
-- d'avenant non réglés.
-- ---------------------------------------------------------------------------------------------
drop function public.artisan_record_settlement(uuid, uuid, public.payment_kind, text, date, text);

create function public.artisan_record_settlement(
  p_id uuid,
  p_chantier_id uuid,
  p_kind public.payment_kind,
  p_method text,
  p_received_on date,
  p_reference text default null,
  p_amendment_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  c public.chantiers;
  q public.quotes;
  p public.payments;
  v_amount bigint;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_reference text := nullif(btrim(coalesce(p_reference, '')), '');
  v_invoice uuid;
  a public.quote_amendments;
  v_amendment uuid := case when p_kind = 'acompte_avenant' then p_amendment_id end;
begin
  if v_artisan is null then
    raise exception 'Réservé à l''entreprise' using errcode = '42501';
  end if;
  select * into p from public.payments where id = p_id;
  if found then
    if p.artisan_id <> v_artisan then
      raise exception 'Règlement introuvable' using errcode = '42501';
    end if;
    return jsonb_build_object('payment_id', p.id, 'amount_cents', p.amount_cents,
      'invoice_id', (select i.id from public.invoices i where i.payment_id = p.id),
      'numero', (select i.numero from public.invoices i where i.payment_id = p.id));
  end if;
  if p_method is null or p_method not in ('virement', 'cheque', 'especes', 'carte_hors_menao') then
    raise exception 'Moyen de règlement inconnu' using errcode = '22023';
  end if;
  if p_received_on is null or p_received_on > v_today or p_received_on < v_today - 366 then
    raise exception 'Date de réception invalide (pas dans le futur, moins d''un an)' using errcode = '22023';
  end if;
  if char_length(coalesce(v_reference, '')) > 140 then
    raise exception 'Référence trop longue (140 caractères au plus)' using errcode = '22023';
  end if;

  select * into c from public.chantiers
  where id = p_chantier_id and artisan_id = v_artisan
  for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  select * into q from public.quotes
  where chantier_id = c.id and status = 'signe'
  order by version desc limit 1;
  if not found then
    raise exception 'Devis signé introuvable' using errcode = '22023';
  end if;

  if p_kind = 'acompte_avenant' then
    -- Acompte d'un avenant signé (lot 112 F2), jusqu'à la réception (ensuite compris dans le solde).
    select * into a from public.quote_amendments
    where id = v_amendment and chantier_id = c.id and quote_id = q.id;
    if not found then
      raise exception 'Avenant introuvable' using errcode = '42501';
    end if;
    if a.status <> 'signe' then
      raise exception 'L''acompte d''un avenant se note une fois l''avenant signé' using errcode = '22023';
    end if;
    if not app.amendment_deposit_open(c.status) then
      raise exception 'L''acompte de cet avenant est compris dans le solde' using errcode = '22023';
    end if;
    v_amount := app.amendment_deposit_cents(a.total_ttc_cents, a.payment_mode, a.deposit_percent);
  elsif p_kind = 'acompte' then
    if c.status <> 'devis_signe' then
      raise exception 'L''acompte se note juste après la signature du devis' using errcode = '22023';
    end if;
    select coalesce(sum((s ->> 'amount_cents')::bigint), 0) into v_amount
    from jsonb_array_elements(q.payment_schedule) s where s ->> 'trigger' = 'signature';
  elsif p_kind = 'demarrage' then
    if c.status not in ('en_cours', 'travaux_termines', 'reserves_a_lever') then
      raise exception 'Le paiement au démarrage se note une fois les travaux commencés, avant la réception'
        using errcode = '22023';
    end if;
    select coalesce(sum((s ->> 'amount_cents')::bigint), 0) into v_amount
    from jsonb_array_elements(q.payment_schedule) s where s ->> 'trigger' = 'demarrage';
  else
    if c.status <> 'receptionne' then
      raise exception 'Le solde se note une fois la réception des travaux faite' using errcode = '22023';
    end if;
    -- Le paiement au démarrage non réglé est compris dans le solde (comme pour la carte).
    if exists (select 1 from public.payments where quote_id = q.id and kind = 'demarrage' and status = 'en_cours') then
      raise exception 'Le paiement au démarrage est en cours par carte : le solde se note ensuite' using errcode = '22023';
    end if;
    if exists (select 1 from public.payments where quote_id = q.id and kind = 'acompte_avenant' and status = 'en_cours') then
      raise exception 'L''acompte d''un avenant est en cours par carte : le solde se note ensuite' using errcode = '22023';
    end if;
    -- Acomptes d'avenant non réglés : compris dans le solde (comme le démarrage).
    update public.payments set status = 'annule'
    where quote_id = q.id and kind in ('demarrage', 'acompte_avenant') and status = 'en_attente';
    v_amount := app.quote_balance(q.id);
  end if;
  if coalesce(v_amount, 0) <= 0 then
    raise exception 'Rien n''est à régler pour cette étape' using errcode = '22023';
  end if;

  -- Un paiement par carte de la même étape : payé ou en cours, rien à noter ; ouvert par le client
  -- depuis moins de 24 h (durée de vie d'une session Stripe), on attend pour éviter un double paiement.
  select * into p from public.payments
  where quote_id = q.id and kind = p_kind and status in ('en_attente', 'en_cours', 'paye')
    and amendment_id is not distinct from v_amendment
  for update;
  if found then
    if p.status = 'paye' then
      raise exception 'Cette étape est déjà réglée' using errcode = '22023';
    elsif p.status = 'en_cours' then
      raise exception 'Le client est en train de payer par carte : attendez le résultat' using errcode = '22023';
    elsif p.stripe_checkout_session_id is not null and p.updated_at > now() - interval '24 hours' then
      raise exception 'Le client a ouvert le paiement par carte il y a moins de 24 h : réessayez plus tard'
        using errcode = '22023';
    end if;
    update public.payments set status = 'annule' where id = p.id;
  end if;

  insert into public.payments (id, quote_id, chantier_id, artisan_id, kind, amendment_id, amount_cents, status,
    paid_at, method, reference, recorded_by)
  values (p_id, q.id, c.id, v_artisan, p_kind, v_amendment, v_amount, 'paye',
    case when p_received_on = v_today then now()
         else (p_received_on + time '12:00') at time zone 'Europe/Paris' end,
    p_method, v_reference, auth.uid())
  returning * into p;

  v_invoice := app.create_payment_invoice(p.id);
  update public.invoices
  set document = jsonb_set(document, '{invoice,payment}', jsonb_strip_nulls(jsonb_build_object(
    'method', p.method, 'reference', p.reference)))
  where id = v_invoice;

  if p_kind = 'acompte' then
    perform public.transition_chantier(c.id, 'acompte_paye', jsonb_build_object(
      'payment_id', p.id, 'montant', p.amount_cents, 'moyen', p.method));
  elsif p_kind = 'solde' then
    perform public.transition_chantier(c.id, 'solde_paye', jsonb_build_object(
      'payment_id', p.id, 'montant', p.amount_cents, 'moyen', p.method));
  elsif p_kind = 'demarrage' and exists (select 1 from public.chantier_transitions t
                where t.from_status = c.status and t.event = 'demarrage_paye') then
    perform public.transition_chantier(c.id, 'demarrage_paye', jsonb_build_object(
      'payment_id', p.id, 'montant', p.amount_cents, 'moyen', p.method));
  end if;

  return jsonb_build_object('payment_id', p.id, 'amount_cents', p.amount_cents, 'invoice_id', v_invoice,
    'numero', (select i.numero from public.invoices i where i.id = v_invoice));
end;
$$;
revoke execute on function public.artisan_record_settlement(uuid, uuid, public.payment_kind, text, date, text, uuid)
  from public, anon;
grant execute on function public.artisan_record_settlement(uuid, uuid, public.payment_kind, text, date, text, uuid)
  to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Reste à facturer au solde : total + avenants signés − paiements − situations − avoirs
-- commerciaux (sauf ceux qui annulent une situation) + avoirs de trop-perçu (remboursés au
-- client : ils rendent de l'argent payé, ils ne sont pas une remise). Après un avoir de trop-perçu,
-- le solde vaut 0 (jamais négatif).
-- ---------------------------------------------------------------------------------------------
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
      where a.quote_id = q.id and a.kind = 'avoir' and a.amendment_id is null
        and not exists (
          select 1 from public.invoices o where o.id = a.credited_invoice_id and o.kind = 'situation'
        )
    ), 0)
    + coalesce((
      select sum(t.total_ttc_cents) from public.invoices t
      where t.quote_id = q.id and t.kind = 'avoir' and t.amendment_id is not null
    ), 0)
  from public.quotes q
  where q.id = p_quote_id
$$;


-- ---------------------------------------------------------------------------------------------
-- Remboursement du trop-perçu : noté par le patron, ou par carte (Edge Function refund-create)
-- ---------------------------------------------------------------------------------------------
/** « À rembourser » (Argent) : avoirs de trop-perçu pas encore remboursés, du plus ancien au plus récent. */
create function app.money_refund_items(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'invoice_id', i.id,
    'numero', i.numero,
    'chantier_id', c.id,
    'chantier', c.title,
    'amendment_id', a.id,
    'avenant', a.number,
    'client', coalesce(nullif(i.document #>> '{client,company}', ''), nullif(btrim(concat_ws(' ',
      i.document #>> '{client,first_name}', i.document #>> '{client,last_name}')), '')),
    'montant_cents', i.total_ttc_cents,
    'depuis', i.created_at,
    'can_refund_by_card', exists (
      select 1 from public.payments p
      where p.chantier_id = c.id and p.method = 'stripe' and p.status = 'paye'
        and p.stripe_payment_intent_id is not null
    )
  ) order by i.created_at, i.numero), '[]'::jsonb)
  from public.invoices i
  join public.chantiers c on c.id = i.chantier_id
  join public.quote_amendments a on a.id = i.amendment_id
  where i.artisan_id = p_artisan_id and i.kind = 'avoir' and i.refund_status = 'a_rembourser'
$$;
revoke execute on function app.money_refund_items(uuid) from public, anon, authenticated;

/** Remboursement noté par le patron (virement, chèque, espèces, carte hors MENAO). */
create function public.artisan_record_refund(
  p_invoice_id uuid,
  p_method text,
  p_refunded_on date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_on date := coalesce(p_refunded_on, (now() at time zone 'Europe/Paris')::date);
  i public.invoices;
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select * into i from public.invoices
  where id = p_invoice_id and artisan_id = v_artisan and kind = 'avoir' and amendment_id is not null
    and refund_status is not null
  for update;
  if not found then
    raise exception 'Avoir introuvable' using errcode = '42501';
  end if;
  if i.refund_status = 'rembourse' then
    return jsonb_build_object('invoice_id', i.id, 'refund_status', i.refund_status,
      'refunded_on', i.refunded_on, 'refund_method', i.refund_method);
  end if;
  if p_method is null or p_method not in ('virement', 'cheque', 'especes', 'carte_hors_menao') then
    raise exception 'Moyen de remboursement inconnu' using errcode = '22023';
  end if;
  if v_on > v_today then
    raise exception 'La date du remboursement ne peut pas être dans le futur' using errcode = '22023';
  end if;
  if v_on < v_today - 366 then
    raise exception 'La date du remboursement date de plus d''un an' using errcode = '22023';
  end if;
  update public.invoices set
    refund_status = 'rembourse',
    refunded_on = v_on,
    refund_method = p_method,
    document = jsonb_set(document, '{invoice,refund_status}', '"rembourse"'::jsonb)
  where id = i.id;
  return jsonb_build_object('invoice_id', i.id, 'refund_status', 'rembourse', 'refunded_on', v_on,
    'refund_method', p_method);
end;
$$;
revoke execute on function public.artisan_record_refund(uuid, text, date) from public, anon;
grant execute on function public.artisan_record_refund(uuid, text, date) to authenticated;

/**
 * Remboursement par carte, préparé pour l'Edge Function refund-create (patron seul) : compte Stripe
 * de l'entreprise et paiements par carte du chantier à rembourser, du plus récent au plus ancien,
 * chacun jusqu'à ce qui n'en a pas déjà été remboursé. Remboursement Stripe sur le compte connecté
 * de l'artisan, sans application_fee (CLAUDE.md règle 12).
 * Retour : {invoice_id, numero, amount_cents, stripe_account_id, refunds: [{payment_intent_id, amount_cents}]}.
 */
create function public.artisan_start_refund(p_invoice_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  i public.invoices;
  v_account text;
  v_left bigint;
  v_share bigint;
  v_refunds jsonb := '[]'::jsonb;
  r record;
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select * into i from public.invoices
  where id = p_invoice_id and artisan_id = v_artisan and kind = 'avoir' and amendment_id is not null
    and refund_status is not null;
  if not found then
    raise exception 'Avoir introuvable' using errcode = '42501';
  end if;
  if i.refund_status = 'rembourse' then
    raise exception 'Ce trop-perçu est déjà remboursé' using errcode = '22023';
  end if;
  select stripe_account_id into v_account from public.artisans where id = v_artisan;
  if v_account is null then
    raise exception 'Aucun compte de paiement : notez le remboursement' using errcode = '22023';
  end if;
  v_left := i.total_ttc_cents;
  for r in
    select p.stripe_payment_intent_id as pi,
      p.amount_cents - coalesce((
        select sum((x ->> 'amount_cents')::bigint)
        from public.invoices v, jsonb_array_elements(v.stripe_refunds) x
        where v.chantier_id = p.chantier_id and v.stripe_refunds is not null
          and x ->> 'payment_intent_id' = p.stripe_payment_intent_id
      ), 0) as refundable
    from public.payments p
    where p.chantier_id = i.chantier_id and p.method = 'stripe' and p.status = 'paye'
      and p.stripe_payment_intent_id is not null and p.stripe_account_id = v_account
    order by p.paid_at desc, p.created_at desc
  loop
    exit when v_left <= 0;
    continue when r.refundable <= 0;
    v_share := least(v_left, r.refundable);
    v_refunds := v_refunds || jsonb_build_array(jsonb_build_object('payment_intent_id', r.pi,
      'amount_cents', v_share));
    v_left := v_left - v_share;
  end loop;
  if v_left > 0 then
    raise exception 'Les paiements par carte ne couvrent pas ce remboursement : notez-le (virement, chèque…)'
      using errcode = '22023';
  end if;
  return jsonb_build_object('invoice_id', i.id, 'numero', i.numero, 'amount_cents', i.total_ttc_cents,
    'stripe_account_id', v_account, 'refunds', v_refunds);
end;
$$;
revoke execute on function public.artisan_start_refund(uuid) from public, anon;
grant execute on function public.artisan_start_refund(uuid) to authenticated;

/**
 * Remboursement par carte fait (Edge Function refund-create, service seulement) : p_refunds =
 * [{payment_intent_id, refund_id, amount_cents}], total égal à l'avoir. Idempotent.
 * Retour : 'rembourse' | 'deja_rembourse'.
 */
create function public.record_refund(p_invoice_id uuid, p_refunds jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  i public.invoices;
  v_total bigint;
begin
  select * into i from public.invoices
  where id = p_invoice_id and kind = 'avoir' and amendment_id is not null and refund_status is not null
  for update;
  if not found then
    raise exception 'Avoir introuvable' using errcode = '22023';
  end if;
  if i.refund_status = 'rembourse' then
    return 'deja_rembourse';
  end if;
  if p_refunds is null or jsonb_typeof(p_refunds) <> 'array' or jsonb_array_length(p_refunds) = 0
     or jsonb_array_length(p_refunds) > 50
     or exists (
       select 1 from jsonb_array_elements(p_refunds) x
       where jsonb_typeof(x) <> 'object'
         or coalesce(x ->> 'payment_intent_id', '') !~ '^pi_[A-Za-z0-9_]{1,250}$'
         or coalesce(x ->> 'refund_id', '') !~ '^re_[A-Za-z0-9_]{1,250}$'
         or jsonb_typeof(x -> 'amount_cents') is distinct from 'number'
         or (x ->> 'amount_cents')::numeric <= 0
         or (x ->> 'amount_cents')::numeric <> trunc((x ->> 'amount_cents')::numeric)
     ) then
    raise exception 'Remboursements invalides' using errcode = '22023';
  end if;
  select sum((x ->> 'amount_cents')::bigint) into v_total from jsonb_array_elements(p_refunds) x;
  if v_total <> i.total_ttc_cents then
    raise exception 'Le remboursement ne correspond pas à l''avoir' using errcode = '22023';
  end if;
  update public.invoices set
    refund_status = 'rembourse',
    refunded_on = (now() at time zone 'Europe/Paris')::date,
    refund_method = 'stripe',
    stripe_refunds = p_refunds,
    document = jsonb_set(document, '{invoice,refund_status}', '"rembourse"'::jsonb)
  where id = i.id;
  return 'rembourse';
end;
$$;
revoke execute on function public.record_refund(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.record_refund(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------
-- B. Situations avec avenants signés (même calcul que situationAmounts de @menao/core) : une
-- partie par avenant signé avec des plus-values (« avenant:<id> » dans p_progress), moins-values
-- déduites en entier, acompte de l'avenant repris sur sa partie. Sans avenant : inchangé.
-- Document figé : situation.amendments [{id, key, number, signed_on, ht_cents, previous_percent,
-- percent, period_ht_cents, work_ht_cents, moins_ht_cents, moins_period_ht_cents,
-- deposit_ttc_cents}], situation.moins_period_ht_cents, situation.amendment_deposits_ttc_cents.
-- ---------------------------------------------------------------------------------------------
create or replace function public.artisan_issue_situation(
  p_id uuid,
  p_chantier_id uuid,
  p_progress jsonb,
  p_due_on date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_existing public.invoices;
  c public.chantiers;
  q public.quotes;
  v_number integer;
  v_prev jsonb;
  v_prev_am jsonb;
  v_am_rows jsonb;
  v_moins_period bigint;
  v_am_deposits bigint;
  v_am_work bigint;
  v_am_gross bigint;
  v_progress jsonb := '{}'::jsonb;
  v_key text;
  v_value jsonb;
  v_pct integer;
  v_before integer;
  v_raised boolean := false;
  v_complete boolean;
  v_deposits bigint;
  v_vat jsonb;
  v_ht bigint;
  v_tva bigint;
  v_rows jsonb;
  v_work bigint;
  v_gross bigint;
  v_numero text;
  v_due date;
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select * into v_existing from public.invoices where id = p_id;
  if found then
    if v_existing.artisan_id <> v_artisan or v_existing.kind <> 'situation' then
      raise exception 'Situation introuvable' using errcode = '42501';
    end if;
    return jsonb_build_object('invoice_id', v_existing.id, 'numero', v_existing.numero,
      'total_ttc_cents', v_existing.total_ttc_cents,
      'number', (v_existing.document #>> '{situation,number}')::integer);
  end if;
  perform app.plan_right_artisan(v_artisan, 'situations');

  select * into c from public.chantiers where id = p_chantier_id and artisan_id = v_artisan;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if c.status not in ('planifie', 'en_cours', 'travaux_termines') then
    raise exception 'Une situation se fait pendant les travaux, avant la réception' using errcode = '22023';
  end if;
  select * into q from public.quotes
  where chantier_id = c.id and status = 'signe'
  order by version desc limit 1
  for update;
  if not found then
    raise exception 'Aucun devis signé sur ce chantier' using errcode = '22023';
  end if;
  if p_progress is null or jsonb_typeof(p_progress) <> 'object' then
    raise exception 'Avancement invalide' using errcode = '22023';
  end if;
  v_due := coalesce(p_due_on, v_today + 30);
  if v_due < v_today or v_due > v_today + 365 then
    raise exception 'Échéance invalide : entre aujourd''hui et dans un an' using errcode = '22023';
  end if;

  -- Situation précédente : son avancement, et toutes les parts déjà facturées.
  select count(*) + 1 into v_number from public.invoices where quote_id = q.id and kind = 'situation';
  select coalesce(document #> '{situation,progress}', '{}'::jsonb),
    coalesce(document #> '{situation,amendments}', '[]'::jsonb)
  into v_prev, v_prev_am
  from public.invoices where quote_id = q.id and kind = 'situation'
  order by (document #>> '{situation,number}')::integer desc limit 1;
  v_prev := coalesce(v_prev, '{}'::jsonb);
  v_prev_am := coalesce(v_prev_am, '[]'::jsonb);

  -- Parties du devis (options exclues), puis une par avenant signé avec des plus-values (clé
  -- « avenant:<id> », lot 112 F2) ; avancement de chacune : jamais en baisse, 0 à 100 %.
  for v_key in
    select k from (
      select coalesce(btrim(l.section), '') as k, 0 as g, min(l.position)::integer as o
      from public.quote_lines l
      where l.quote_id = q.id and not l.is_option
      group by 1 having sum(l.total_ht_cents) > 0
      union all
      select 'avenant:' || a.id::text, 1, a.number
      from public.quote_amendments a
      where a.quote_id = q.id and a.status = 'signe' and a.signed_at <= now() and a.plus_ht_cents > 0
    ) parts
    order by g, o
  loop
    v_before := coalesce((v_prev ->> v_key)::integer, 0);
    v_value := p_progress -> v_key;
    if v_value is null then
      v_pct := v_before;
    elsif jsonb_typeof(v_value) <> 'number' or (v_value #>> '{}')::numeric <> trunc((v_value #>> '{}')::numeric)
        or (v_value #>> '{}')::numeric not between 0 and 100 then
      raise exception 'Avancement invalide : un pourcentage entier de 0 à 100' using errcode = '22023';
    else
      v_pct := (v_value #>> '{}')::integer;
    end if;
    if v_pct < v_before then
      raise exception 'L''avancement ne peut pas baisser (faites un avoir)' using errcode = '22023';
    end if;
    if v_pct > v_before then
      v_raised := true;
    end if;
    v_progress := v_progress || jsonb_build_object(v_key, v_pct);
  end loop;
  if exists (select 1 from jsonb_object_keys(p_progress) k where not v_progress ? k) then
    raise exception 'Partie inconnue dans l''avancement' using errcode = '22023';
  end if;
  if not v_raised then
    raise exception 'Aucun avancement depuis la situation précédente' using errcode = '22023';
  end if;
  select bool_and((value #>> '{}')::integer = 100) into v_complete from jsonb_each(v_progress);
  if v_complete then
    raise exception 'Le dernier pourcentage se facture avec le solde, à la réception' using errcode = '22023';
  end if;

  -- Acomptes payés (signature et démarrage), repris au prorata.
  select coalesce(sum(p.amount_cents), 0) into v_deposits
  from public.payments p
  where p.quote_id = q.id and p.status = 'paye' and p.kind in ('acompte', 'demarrage');
  v_deposits := least(greatest(v_deposits, 0), q.total_ttc_cents);

  -- Cumul par taux (même calcul que @menao/core), moins les situations précédentes.
  with lines as (
    select l.vat_rate_bp as rate, l.total_ht_cents::numeric as ht,
      (v_progress ->> coalesce(btrim(l.section), ''))::integer as pct
    from public.quote_lines l
    where l.quote_id = q.id and not l.is_option
  ),
  per_rate as (
    select rate, sum(ht) as lines_ht, sum(ht * pct) as done from lines group by rate
  ),
  quote_part as (
    select (v ->> 'rateBp')::integer as rate,
      case when coalesce(r.lines_ht, 0) > 0 and q.total_ttc_cents > 0
        then round(r.done * (v ->> 'baseHtCents')::numeric * (q.total_ttc_cents - v_deposits)
          / (100 * r.lines_ht * q.total_ttc_cents))::bigint
        else 0 end as base
    from jsonb_array_elements(q.vat_breakdown) v
    left join per_rate r on r.rate = (v ->> 'rateBp')::integer
  ),
  -- Avenants signés (situationAmounts de @menao/core) : plus-values × avancement de leur partie ×
  -- (TTC des plus − acompte payé de l'avenant) ÷ TTC des plus, arrondi par avenant et par taux ;
  -- moins-values déduites en entier.
  am as (
    select a.id, coalesce((v_progress ->> ('avenant:' || a.id::text))::integer, 0) as pct,
      (select coalesce(sum(b.base + round(b.base * b.rate / 10000)), 0) from (
         select l.vat_rate_bp::numeric as rate, sum(l.total_ht_cents)::numeric as base
         from public.quote_amendment_lines l
         where l.amendment_id = a.id and l.direction = 'plus'
         group by 1) b) as plus_ttc,
      (select coalesce(sum(p.amount_cents), 0) from public.payments p
       where p.amendment_id = a.id and p.status = 'paye')::numeric as deposit
    from public.quote_amendments a
    where a.quote_id = q.id and a.status = 'signe' and a.signed_at <= now()
  ),
  am_part as (
    select l.vat_rate_bp::integer as rate,
      case when a.plus_ttc > 0
        then round(sum(l.total_ht_cents)::numeric * a.pct
          * (a.plus_ttc - least(greatest(a.deposit, 0), a.plus_ttc)) / (100 * a.plus_ttc))
        else round(sum(l.total_ht_cents)::numeric * a.pct / 100) end::bigint as base
    from am a
    join public.quote_amendment_lines l on l.amendment_id = a.id and l.direction = 'plus'
    group by l.vat_rate_bp, a.id, a.pct, a.plus_ttc, a.deposit
  ),
  am_moins as (
    select l.vat_rate_bp::integer as rate, -sum(l.total_ht_cents)::bigint as base
    from am a
    join public.quote_amendment_lines l on l.amendment_id = a.id and l.direction = 'moins'
    group by 1
  ),
  cumul as (
    select rate, sum(base)::bigint as base from (
      select rate, base from quote_part
      union all select rate, base from am_part
      union all select rate, base from am_moins
    ) x
    group by rate
  ),
  before as (
    select (x ->> 'rateBp')::integer as rate, sum((x ->> 'baseHtCents')::bigint) as base,
      sum((x ->> 'tvaCents')::bigint) as tva
    from public.invoices s, jsonb_array_elements(s.vat_breakdown) x
    where s.quote_id = q.id and s.kind = 'situation'
    group by 1
  ),
  delta as (
    select cu.rate,
      greatest(cu.base - coalesce(b.base, 0), 0) as base,
      greatest(round(cu.base::numeric * cu.rate / 10000)::bigint - coalesce(b.tva, 0), 0) as tva
    from cumul cu left join before b on b.rate = cu.rate
  )
  select coalesce(jsonb_agg(jsonb_build_object('rateBp', rate, 'baseHtCents', base, 'tvaCents', tva)
      order by rate) filter (where base > 0 or tva > 0), '[]'::jsonb),
    coalesce(sum(base), 0), coalesce(sum(tva), 0)
  into v_vat, v_ht, v_tva
  from delta;
  if v_ht + v_tva <= 0 then
    raise exception 'Rien de plus à facturer pour cet avancement' using errcode = '22023';
  end if;
  if app.quote_balance(q.id) - (v_ht + v_tva) < 1 then
    raise exception 'Cette situation dépasse ce qui reste à facturer (% € au plus)',
      replace(to_char(greatest(app.quote_balance(q.id) - 1, 0) / 100.0, 'FM999999990.00'), '.', ',')
      using errcode = '22023';
  end if;

  -- Lignes du document : une par partie, travaux de la période HT (avant remise et acomptes).
  select coalesce(jsonb_agg(jsonb_build_object(
      'title', nullif(g.key, ''),
      'ht_cents', g.ht,
      'previous_percent', coalesce((v_prev ->> g.key)::integer, 0),
      'percent', (v_progress ->> g.key)::integer,
      'period_ht_cents', round(g.ht * ((v_progress ->> g.key)::integer
        - coalesce((v_prev ->> g.key)::integer, 0)) / 100.0)::bigint
    ) order by g.first), '[]'::jsonb),
    coalesce(sum(g.ht * (v_progress ->> g.key)::integer), 0), coalesce(sum(g.ht), 0)
  into v_rows, v_work, v_gross
  from (
    select coalesce(btrim(l.section), '') as key, sum(l.total_ht_cents) as ht, min(l.position) as first
    from public.quote_lines l
    where l.quote_id = q.id and not l.is_option
    group by 1 having sum(l.total_ht_cents) > 0
  ) g;

  -- Parties des avenants : marché HT (plus-values), avancement, fait HT ; moins-values déduites en
  -- entier à la première situation qui suit la signature.
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id,
      'key', 'avenant:' || a.id::text,
      'number', a.number,
      'signed_on', (a.signed_at at time zone 'Europe/Paris')::date,
      'ht_cents', a.plus_ht_cents,
      'previous_percent', coalesce((v_prev ->> ('avenant:' || a.id::text))::integer, 0),
      'percent', coalesce((v_progress ->> ('avenant:' || a.id::text))::integer, 0),
      'period_ht_cents', round(a.plus_ht_cents * (coalesce((v_progress ->> ('avenant:' || a.id::text))::integer, 0)
        - coalesce((v_prev ->> ('avenant:' || a.id::text))::integer, 0)) / 100.0)::bigint,
      'work_ht_cents', round(a.plus_ht_cents
        * coalesce((v_progress ->> ('avenant:' || a.id::text))::integer, 0) / 100.0)::bigint,
      'moins_ht_cents', a.moins_ht_cents,
      'moins_period_ht_cents', case when v_prev_am @> jsonb_build_array(jsonb_build_object('id', a.id))
        then 0 else a.moins_ht_cents end,
      'deposit_ttc_cents', (select coalesce(sum(p.amount_cents), 0) from public.payments p
        where p.amendment_id = a.id and p.status = 'paye')
    ) order by a.number), '[]'::jsonb),
    coalesce(sum(case when v_prev_am @> jsonb_build_array(jsonb_build_object('id', a.id))
      then 0 else a.moins_ht_cents end), 0),
    coalesce(sum(a.plus_ht_cents * coalesce((v_progress ->> ('avenant:' || a.id::text))::integer, 0)
      - a.moins_ht_cents * 100), 0),
    coalesce(sum(a.plus_ht_cents - a.moins_ht_cents), 0),
    coalesce(sum((select coalesce(sum(p.amount_cents), 0) from public.payments p
      where p.amendment_id = a.id and p.status = 'paye')), 0)
  into v_am_rows, v_moins_period, v_am_work, v_am_gross, v_am_deposits
  from public.quote_amendments a
  where a.quote_id = q.id and a.status = 'signe' and a.signed_at <= now();
  v_work := v_work + v_am_work;
  v_gross := v_gross + v_am_gross;

  v_numero := app.next_document_numero(v_artisan, false);
  insert into public.invoices (id, artisan_id, quote_id, chantier_id, kind, numero, issued_on, due_on,
    issued_by, total_ht_cents, total_tva_cents, total_ttc_cents, vat_breakdown, document)
  values (p_id, v_artisan, q.id, c.id, 'situation', v_numero, v_today, v_due, auth.uid(),
    v_ht, v_tva, v_ht + v_tva, v_vat, jsonb_build_object(
      'invoice', jsonb_build_object(
        'id', p_id,
        'artisan_id', v_artisan,
        'numero', v_numero,
        'kind', 'situation',
        'issued_on', v_today,
        'due_on', v_due,
        'paid_on', null,
        'total_ht_cents', v_ht,
        'total_tva_cents', v_tva,
        'total_ttc_cents', v_ht + v_tva,
        'vat_breakdown', v_vat
      ),
      'situation', jsonb_build_object(
        'number', v_number,
        'progress', v_progress,
        'rows', v_rows,
        'work_ht_cents', case when v_gross > 0 then round(greatest(v_work, 0) / 100.0)::bigint else 0 end,
        'work_percent', case when v_gross > 0
          then least(100, floor(greatest(v_work, 0)::numeric / v_gross))::integer else 0 end,
        'deposits_ttc_cents', v_deposits,
        -- Lot 112 F2 : avenants signés (vide sans avenant).
        'amendments', v_am_rows,
        'moins_period_ht_cents', v_moins_period,
        'amendment_deposits_ttc_cents', v_am_deposits
      ),
      'quote', jsonb_build_object(
        'numero', q.numero,
        'total_ht_cents', q.total_ht_cents,
        'total_ttc_cents', q.total_ttc_cents
      ),
      -- Émetteur, client et chantier figés à l'envoi du devis signé, comme les autres factures.
      'issuer', q.document -> 'issuer',
      'client', q.document -> 'client',
      'chantier', q.document -> 'chantier'
    ));
  return jsonb_build_object('invoice_id', p_id, 'numero', v_numero, 'total_ttc_cents', v_ht + v_tva,
    'number', v_number);
end;
$$;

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
      -- Envoi : plus de refus pour une moins-value plus grande que le reste à facturer (avoir de
      -- trop-perçu à la signature) ; un avenant nul ou négatif n'a jamais d'acompte.
      ('public.artisan_send_amendment(uuid)',
       $a$  perform app.amendment_check_balance(q.id, a.total_ttc_cents);
$a$,
       $b$  if a.total_ttc_cents <= 0 and a.payment_mode <> 'solde' then
    update public.quote_amendments set payment_mode = 'solde', deposit_percent = null where id = a.id;
  end if;
$b$,
       1),
      ('app.amendment_signable(public.quote_amendments)',
       $a$  perform app.amendment_check_balance(a.quote_id, a.total_ttc_cents);
$a$,
       $b$  -- Lot 112 F2 : plus de refus pour trop-perçu (avoir émis à la signature).
$b$,
       1),
      -- Solde payé par carte : les acomptes d'avenant non réglés y sont compris.
      ('public.particulier_start_balance(uuid)',
       $a$kind = 'demarrage' and status = 'en_cours'$a$,
       $b$kind in ('demarrage', 'acompte_avenant') and status = 'en_cours'$b$,
       1),
      ('public.particulier_start_balance(uuid)',
       $a$kind = 'demarrage' and status = 'en_attente'$a$,
       $b$kind in ('demarrage', 'acompte_avenant') and status = 'en_attente'$b$,
       1),
      -- Facture d'acompte d'un avenant : TVA au prorata des taux en plus de l'avenant.
      ('app.create_payment_invoice(uuid)',
       $a$  if p.kind in ('acompte', 'demarrage') then$a$,
       $b$  if p.kind = 'acompte_avenant' then
    select jsonb_build_object('amendment', jsonb_build_object(
        'id', am.id,
        'number', am.number,
        'signed_on', (am.signed_at at time zone 'Europe/Paris')::date,
        'total_ht_cents', am.total_ht_cents,
        'total_tva_cents', am.total_tva_cents,
        'total_ttc_cents', am.total_ttc_cents,
        'deposit_percent', am.deposit_percent
      )), app.amendment_share_vat(am.vat_breakdown, p.amount_cents, 1)
    into v_extra, v_vat
    from public.quote_amendments am where am.id = p.amendment_id;
  elsif p.kind in ('acompte', 'demarrage') then$b$,
       1),
      ('app.create_payment_invoice(uuid)',
       $a$when 'demarrage' then 'demarrage' else 'reception' end$a$,
       $b$when 'demarrage' then 'demarrage' when 'acompte_avenant' then 'avenant' else 'reception' end$b$,
       1),
      -- Facture de solde : acomptes d'avenant déduits ; avoirs de trop-perçu rajoutés (remboursés).
      ('app.create_payment_invoice(uuid)',
       $a$(i.kind in ('acompte', 'demarrage', 'situation') or (i.kind = 'avoir' and not exists ($a$,
       $b$(i.kind in ('acompte', 'demarrage', 'situation', 'acompte_avenant')
        or (i.kind = 'avoir' and i.amendment_id is not null)
        or (i.kind = 'avoir' and i.amendment_id is null and not exists ($b$,
       2),
      ('app.create_payment_invoice(uuid)',
       $a$select coalesce(jsonb_agg(v), '[]'::jsonb)$a$,
       $b$select coalesce(jsonb_agg(case when i.kind = 'avoir' and i.amendment_id is not null
        then jsonb_build_object('rateBp', (v ->> 'rateBp')::integer,
          'baseHtCents', -(v ->> 'baseHtCents')::bigint, 'tvaCents', -(v ->> 'tvaCents')::bigint)
        else v end), '[]'::jsonb)$b$,
       1),
      ('app.create_payment_invoice(uuid)',
       $a$          'total_ttc_cents', i.total_ttc_cents
        ) order by i.issued_on, i.numero)$a$,
       $b$          -- Avoir de trop-perçu : montant négatif (rendu au client, rajouté au reste).
          'total_ttc_cents', case when i.kind = 'avoir' and i.amendment_id is not null
            then -i.total_ttc_cents else i.total_ttc_cents end,
          'avenant', (select am.number from public.quote_amendments am where am.id = i.amendment_id)
        ) order by i.issued_on, i.numero)$b$,
       1),
      ('app.create_payment_invoice(uuid)',
       $a$insert into public.invoices (id, payment_id, quote_id,$a$,
       $b$insert into public.invoices (id, payment_id, amendment_id, quote_id,$b$,
       1),
      ('app.create_payment_invoice(uuid)',
       $a$values (v_id, p.id, q.id,$a$,
       $b$values (v_id, p.id, p.amendment_id, q.id,$b$,
       1),
      -- Argent : avoirs de trop-perçu à rembourser, à part de ce qui reste à encaisser.
      ('public.my_money_overview(timestamp with time zone)',
       $a$    'a_encaisser', app.money_open_items(a.id),$a$,
       $b$    'a_encaisser', app.money_open_items(a.id),
    'a_rembourser', app.money_refund_items(a.id),$b$,
       1),
      -- « À encaisser » : acompte d'un avenant signé, jusqu'à la réception (relances comme un acompte).
      ('app.money_open_items(uuid)',
       $a$    union all
    -- Facture libre à régler (lot 111 C2a)$a$,
       $b$    union all
    -- Acompte d'un avenant signé (lot 112 F2) : dû jusqu'à la réception, ensuite compris dans le solde.
    select jsonb_build_object(
      'chantier_id', c.id,
      'chantier', c.title,
      'tranche', 'acompte_avenant',
      'amendment_id', a.id,
      'avenant', a.number,
      'montant_cents', app.amendment_deposit_cents(a.total_ttc_cents, a.payment_mode, a.deposit_percent),
      'depuis', a.signed_at,
      'echec', coalesce((
        select p.status = 'echoue' from public.payments p
        where p.amendment_id = a.id order by p.created_at desc limit 1
      ), false)
    )
    from public.quote_amendments a
    join public.chantiers c on c.id = a.chantier_id
    where a.artisan_id = p_artisan_id
      and a.status = 'signe'
      and app.amendment_deposit_cents(a.total_ttc_cents, a.payment_mode, a.deposit_percent) > 0
      and app.amendment_deposit_open(c.status)
      and not exists (
        select 1 from public.payments p
        where p.amendment_id = a.id and p.status in ('en_cours', 'paye')
      )
    union all
    -- Facture libre à régler (lot 111 C2a)$b$,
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
