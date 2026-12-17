-- Lot 118, facture électronique lot A « socle » (F-311, ADR 0502). Avant tout raccordement à
-- SUPER PDP : ce que la plateforme agréée demandera pour chaque facture.
-- 1. TVA de l'artisan : régime (franchise, réel simplifié, réel normal), option pour la TVA sur
--    les débits, immatriculation (RM ou RCS) et capital social, confirmés une fois.
-- 2. Identité figée sur les documents (app.issuer_snapshot) : ces nouvelles informations.
-- 3. Nature de l'opération figée à l'émission (prestation de services ou livraison de biens).
-- 4. Facture émise verrouillée : seuls le règlement, le remboursement et le PDF changent ensuite.
-- 5. Client professionnel : SIREN obligatoire (nouvelles fiches et fiches modifiées).
-- 6. Remboursement fait directement dans Stripe : avoir automatique sur la facture payée, sans
--    effet sur le reste à payer du chantier (l'argent est déjà rendu), artisan prévenu.
-- TODO(legal) : classement des travaux avec fournitures en « prestation de services », mentions
-- de l'option sur les débits et de l'immatriculation, avoir après un remboursement : à faire
-- confirmer par l'expert-comptable.

alter type public.notification_type add value if not exists 'avoir_remboursement';

-- ---------------------------------------------------------------------------
-- 1. TVA de l'artisan
-- ---------------------------------------------------------------------------
alter table public.artisans
  add column regime_tva text
    check (regime_tva in ('franchise', 'reel_simplifie', 'reel_normal')),
  add column tva_sur_debits boolean not null default false,
  add column immatriculation text
    check (char_length(btrim(immatriculation)) between 3 and 120),
  add column capital_social_cents bigint
    check (capital_social_cents between 0 and 100000000000),
  add column tva_confirmee_le timestamptz,
  add constraint artisans_tva_debits check (not tva_sur_debits or regime_tva is distinct from 'franchise');

comment on column public.artisans.regime_tva is
  'Régime de TVA confirmé par l''artisan (lot 118) ; null : pas encore confirmé.';
comment on column public.artisans.tva_sur_debits is
  'Option pour le paiement de la TVA d''après les débits (travaux : à l''encaissement sinon).';

/**
 * « Ma TVA » (lot 118) : régime, option sur les débits, immatriculation et capital, par le
 * responsable de l'entreprise. La franchise en base vaut « ne facture pas la TVA »
 * (assujetti_tva), le réel la facture : les deux restent d'accord.
 */
create function public.save_vat_settings(
  p_regime text,
  p_debits boolean,
  p_immatriculation text default null,
  p_capital_cents bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_immat text := nullif(btrim(coalesce(p_immatriculation, '')), '');
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  if p_regime is null or p_regime not in ('franchise', 'reel_simplifie', 'reel_normal') then
    raise exception 'Choisissez votre régime de TVA' using errcode = '22023';
  end if;
  if p_regime = 'franchise' and coalesce(p_debits, false) then
    raise exception 'L''option sur les débits ne concerne pas la franchise en base' using errcode = '22023';
  end if;
  if v_immat is not null and char_length(v_immat) not between 3 and 120 then
    raise exception 'Immatriculation invalide (RM ou RCS, ville et numéro)' using errcode = '22023';
  end if;
  if p_capital_cents is not null and p_capital_cents not between 0 and 100000000000 then
    raise exception 'Capital social invalide' using errcode = '22023';
  end if;
  update public.artisans set
    regime_tva = p_regime,
    tva_sur_debits = coalesce(p_debits, false),
    assujetti_tva = p_regime <> 'franchise',
    immatriculation = v_immat,
    capital_social_cents = p_capital_cents,
    tva_confirmee_le = now()
  where id = v_artisan;
  return jsonb_build_object('regime_tva', p_regime, 'tva_sur_debits', coalesce(p_debits, false));
end;
$$;
revoke execute on function public.save_vat_settings(text, boolean, text, bigint) from public, anon;
grant execute on function public.save_vat_settings(text, boolean, text, bigint) to authenticated;

/**
 * La question « assujetti à la TVA ? » de l'inscription écrit encore assujetti_tva seule : le
 * régime suit. Sans TVA → franchise (sans option sur les débits) ; TVA après une franchise →
 * régime à confirmer de nouveau (bandeau « Confirmez votre TVA »).
 */
create function app.artisan_vat_consistency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.assujetti_tva is false and new.regime_tva is distinct from 'franchise' and new.regime_tva is not null then
    new.regime_tva := 'franchise';
    new.tva_sur_debits := false;
  elsif new.assujetti_tva is true and new.regime_tva = 'franchise' then
    new.regime_tva := null;
    new.tva_confirmee_le := null;
  end if;
  return new;
end;
$$;
revoke execute on function app.artisan_vat_consistency() from public, anon, authenticated;

create trigger artisans_vat_consistency
  before update of assujetti_tva, regime_tva on public.artisans
  for each row execute function app.artisan_vat_consistency();

-- ---------------------------------------------------------------------------
-- 2. Identité figée sur les documents
-- ---------------------------------------------------------------------------
create or replace function app.issuer_snapshot(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'raison_sociale', a.raison_sociale,
    'nom_commercial', a.nom_commercial,
    'forme_juridique_code', a.forme_juridique_code,
    'siret', a.siret,
    'tva_intracom', a.tva_intracom,
    'assujetti_tva', a.assujetti_tva,
    'regime_tva', a.regime_tva,
    'tva_sur_debits', a.tva_sur_debits,
    'immatriculation', a.immatriculation,
    'capital_social_cents', a.capital_social_cents,
    'adresse_ligne', a.adresse_ligne,
    'code_postal', a.adresse_code_postal,
    'commune', a.adresse_commune,
    'email', u.email,
    'phone', ap.phone,
    'logo_path', a.logo_path,
    'doc_style', app.document_style(a.id),
    'decennale_non_soumis', a.decennale_non_soumis,
    'decennale', (
      select jsonb_build_object('assureur', d.assureur, 'numero', d.numero,
        'couverture', d.couverture, 'date_fin', d.date_fin)
      from public.artisan_documents d
      where d.artisan_id = a.id and d.type = 'decennale' and d.status <> 'refuse'
      order by d.status = 'valide' desc
      limit 1
    )
  )
  from public.artisans a
  left join public.profiles ap on ap.user_id = a.user_id
  left join auth.users u on u.id = a.user_id
  where a.id = p_artisan_id
$$;
revoke execute on function app.issuer_snapshot(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Nature de l'opération, figée à l'émission
-- ---------------------------------------------------------------------------
alter table public.invoices
  add column operation_category text not null default 'services'
    check (operation_category in ('services', 'biens')),
  -- Avoir créé après un remboursement fait dans Stripe : identifiant du remboursement (unique).
  add column stripe_refund_id text unique check (char_length(stripe_refund_id) <= 255),
  add constraint invoices_stripe_refund_avoir check (stripe_refund_id is null or kind = 'avoir');

/**
 * Nature d'après les types de lignes (miroir de operationCategory, @menao/core) : des fournitures
 * seules sont une livraison de biens ; dès qu'il y a de la main-d'œuvre (ou rien de connu), une
 * prestation de services. Jamais « mixte » : la fourniture et pose est une prestation de travaux.
 */
create function app.operation_category(p_types text[])
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when coalesce(cardinality(p_types), 0) > 0
      and not exists (select 1 from unnest(p_types) t where t is distinct from 'materiel')
    then 'biens' else 'services' end
$$;

create function app.invoice_operation_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.credited_invoice_id is not null then
    select o.operation_category into new.operation_category
    from public.invoices o where o.id = new.credited_invoice_id;
  elsif new.quote_id is not null then
    new.operation_category := app.operation_category(array(
      select l.type::text from public.quote_lines l where l.quote_id = new.quote_id));
  else
    new.operation_category := app.operation_category(array(
      select l ->> 'type' from jsonb_array_elements(coalesce(new.document -> 'lines', '[]'::jsonb)) l));
  end if;
  new.operation_category := coalesce(new.operation_category, 'services');
  new.document := jsonb_set(new.document, '{invoice,operation_category}',
    to_jsonb(new.operation_category));
  return new;
end;
$$;
revoke execute on function app.invoice_operation_category() from public, anon, authenticated;

create trigger invoices_operation_category
  before insert on public.invoices
  for each row execute function app.invoice_operation_category();

-- ---------------------------------------------------------------------------
-- 4. Facture émise verrouillée
-- ---------------------------------------------------------------------------
/**
 * Une facture émise ne change plus (elle sera transmise ou déclarée telle quelle) : seuls le
 * règlement, le remboursement d'un trop-perçu et le PDF conservé sont notés ensuite. Toute
 * correction passe par un avoir.
 */
create function app.invoice_frozen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.payment_id, new.quote_id, new.chantier_id, new.artisan_id, new.kind, new.numero,
      new.issued_on, new.total_ht_cents, new.total_tva_cents, new.total_ttc_cents, new.vat_breakdown,
      new.client_id, new.credited_invoice_id, new.reason, new.due_on, new.issued_by,
      new.amendment_id, new.retention_cents, new.operation_category, new.stripe_refund_id,
      new.created_at)
    is distinct from
     (old.id, old.payment_id, old.quote_id, old.chantier_id, old.artisan_id, old.kind, old.numero,
      old.issued_on, old.total_ht_cents, old.total_tva_cents, old.total_ttc_cents, old.vat_breakdown,
      old.client_id, old.credited_invoice_id, old.reason, old.due_on, old.issued_by,
      old.amendment_id, old.retention_cents, old.operation_category, old.stripe_refund_id,
      old.created_at)
    or (new.document #- '{invoice,paid_on}' #- '{invoice,payment}' #- '{invoice,refund_status}')
      is distinct from (old.document #- '{invoice,paid_on}' #- '{invoice,payment}' #- '{invoice,refund_status}')
  then
    raise exception 'Une facture émise ne se modifie plus : faites un avoir' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function app.invoice_frozen() from public, anon, authenticated;

create trigger invoices_frozen
  before update on public.invoices
  for each row execute function app.invoice_frozen();

-- ---------------------------------------------------------------------------
-- 5. Client professionnel : SIREN obligatoire
-- ---------------------------------------------------------------------------
-- Non validée sur l'existant : une ancienne fiche sans SIREN reste lisible, mais ne s'enregistre
-- plus sans lui.
alter table public.clients
  add constraint clients_pro_siren check (kind <> 'pro' or siren is not null) not valid;

-- ---------------------------------------------------------------------------
-- 6. Remboursement fait dans Stripe : avoir automatique
-- ---------------------------------------------------------------------------
-- Ces avoirs ne réduisent pas le reste à payer du chantier : le prix baisse, mais l'argent a déjà
-- été rendu au client. Ils restent hors des déductions de la facture de solde et de la base de la
-- retenue (le paiement compté, lui, n'a pas changé).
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
      where p.quote_id = q.id and p.status = 'paye' and p.kind::text <> 'retenue'
    ), 0)
    - coalesce((
      select sum(r.retention_cents) from public.invoices r
      where r.quote_id = q.id and r.kind = 'solde'
    ), 0)
    - coalesce((
      select sum(s.total_ttc_cents) from public.invoices s
      where s.quote_id = q.id and s.kind = 'situation'
    ), 0)
    - coalesce((
      select sum(a.total_ttc_cents) from public.invoices a
      where a.quote_id = q.id and a.kind = 'avoir' and a.amendment_id is null
        and a.stripe_refund_id is null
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

create or replace function app.retention_credits_cents(p_quote_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(i.total_ttc_cents), 0)::bigint from public.invoices i
  where i.quote_id = p_quote_id and i.kind = 'avoir' and i.amendment_id is null
    and i.stripe_refund_id is null
$$;

do $do$
declare
  v_def text;
  v_old text := $a$(i.kind = 'avoir' and i.amendment_id is null and not exists ($a$;
  v_new text := $b$(i.kind = 'avoir' and i.amendment_id is null and i.stripe_refund_id is null and not exists ($b$;
begin
  v_def := pg_catalog.pg_get_functiondef('app.create_payment_invoice(uuid)'::regprocedure);
  if (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_old, '')))
      / pg_catalog.length(v_old) <> 2 then
    raise exception 'app.create_payment_invoice : texte attendu introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_old, v_new);
end;
$do$;

/** Répartition par taux d'un avoir de p_amount TTC sur le reste d'une facture (au prorata). */
create function app.credit_note_vat(p_invoice_id uuid, p_amount bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o public.invoices;
  v_rest jsonb;
  v_remaining bigint;
  v_vat jsonb;
begin
  select * into o from public.invoices where id = p_invoice_id;
  select coalesce(jsonb_agg(jsonb_build_object(
      'rateBp', (v ->> 'rateBp')::integer,
      'baseHtCents', (v ->> 'baseHtCents')::bigint - coalesce(c.base, 0),
      'tvaCents', (v ->> 'tvaCents')::bigint - coalesce(c.tva, 0)
    ) order by (v ->> 'rateBp')::integer), '[]'::jsonb)
  into v_rest
  from jsonb_array_elements(o.vat_breakdown) v
  left join (
    select (x ->> 'rateBp')::integer as rate, sum((x ->> 'baseHtCents')::bigint) as base,
      sum((x ->> 'tvaCents')::bigint) as tva
    from public.invoices a, jsonb_array_elements(a.vat_breakdown) x
    where a.credited_invoice_id = o.id
    group by 1
  ) c on c.rate = (v ->> 'rateBp')::integer;
  v_remaining := o.total_ttc_cents - app.invoice_credited_cents(o.id);
  if p_amount >= v_remaining then
    return v_rest;
  end if;
  with parts as (
    select (r ->> 'rateBp')::integer as rate,
      (r ->> 'baseHtCents')::bigint + (r ->> 'tvaCents')::bigint as ttc,
      row_number() over (order by (r ->> 'baseHtCents')::bigint + (r ->> 'tvaCents')::bigint desc,
        (r ->> 'rateBp')::integer) as rk
    from jsonb_array_elements(v_rest) r
    where (r ->> 'baseHtCents')::bigint + (r ->> 'tvaCents')::bigint > 0
  ),
  shares as (
    select rate, rk, case when rk = 1 then null
      else floor(p_amount::numeric * ttc / v_remaining)::bigint end as share
    from parts
  ),
  alloc as (
    select rate, coalesce(share, p_amount - coalesce((select sum(s2.share) from shares s2 where s2.rk > 1), 0)) as ttc
    from shares
  )
  select coalesce(jsonb_agg(jsonb_build_object('rateBp', rate,
      'baseHtCents', round(ttc::numeric * 10000 / (10000 + rate))::bigint,
      'tvaCents', ttc - round(ttc::numeric * 10000 / (10000 + rate))::bigint) order by rate), '[]'::jsonb)
  into v_vat
  from alloc
  where ttc > 0;
  return v_vat;
end;
$$;
revoke execute on function app.credit_note_vat(uuid, bigint) from public, anon, authenticated;

/**
 * Remboursement vu dans Stripe sur le compte connecté de l'artisan (webhook, service seulement) :
 * avoir sur la facture du paiement remboursé, une seule fois par remboursement. Résultats :
 * avoir | deja | inconnu | incoherent | sans_facture | deja_annulee.
 * Les remboursements lancés depuis MENAO (trop-perçu d'un avenant) ont déjà leur avoir : le
 * webhook les écarte avant d'appeler cette fonction.
 */
create function public.record_stripe_refund(
  p_stripe_account_id text,
  p_payment_intent_id text,
  p_refund_id text,
  p_amount_cents bigint
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice uuid;
  o public.invoices;
  v_user uuid;
  v_remaining bigint;
  v_amount bigint;
  v_vat jsonb;
  v_ht bigint;
  v_tva bigint;
  v_numero text;
  v_id uuid := gen_random_uuid();
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_reason text := 'Remboursement fait dans Stripe';
begin
  if p_refund_id is null or p_payment_intent_id is null or coalesce(p_amount_cents, 0) <= 0 then
    return 'incoherent';
  end if;
  if exists (select 1 from public.invoices where stripe_refund_id = p_refund_id)
    or exists (
      select 1 from public.invoices i, jsonb_array_elements(coalesce(i.stripe_refunds, '[]'::jsonb)) r
      where r ->> 'refund_id' = p_refund_id
    ) then
    return 'deja';
  end if;
  -- Facture du paiement : tranche du chantier, ou situation payée par le lien.
  select i.id into v_invoice
  from public.payments p join public.invoices i on i.payment_id = p.id
  where p.stripe_payment_intent_id = p_payment_intent_id and p.status = 'paye'
  limit 1;
  if v_invoice is null then
    select ip.invoice_id into v_invoice from public.invoice_payments ip
    where ip.stripe_payment_intent_id = p_payment_intent_id and ip.status = 'paye'
    limit 1;
  end if;
  if v_invoice is null then
    return case when exists (
      select 1 from public.payments p
      where p.stripe_payment_intent_id = p_payment_intent_id and p.status = 'paye'
    ) then 'sans_facture' else 'inconnu' end;
  end if;
  select * into o from public.invoices where id = v_invoice for update;
  select a.user_id into v_user from public.artisans a
  where a.id = o.artisan_id and a.stripe_account_id = p_stripe_account_id;
  if not found then
    return 'incoherent';
  end if;
  v_remaining := o.total_ttc_cents - app.invoice_credited_cents(o.id);
  if v_remaining <= 0 then
    return 'deja_annulee';
  end if;
  v_amount := least(p_amount_cents, v_remaining);
  v_vat := app.credit_note_vat(o.id, v_amount);
  select coalesce(sum((v ->> 'baseHtCents')::bigint), 0), coalesce(sum((v ->> 'tvaCents')::bigint), 0)
  into v_ht, v_tva
  from jsonb_array_elements(v_vat) v;

  v_numero := app.next_document_numero(o.artisan_id, true);
  insert into public.invoices (id, artisan_id, quote_id, chantier_id, client_id, credited_invoice_id,
    kind, numero, issued_on, reason, total_ht_cents, total_tva_cents, total_ttc_cents,
    vat_breakdown, stripe_refund_id, document)
  values (v_id, o.artisan_id, o.quote_id, o.chantier_id, o.client_id, o.id, 'avoir', v_numero, v_today,
    v_reason, v_ht, v_tva, v_ht + v_tva, v_vat, p_refund_id, jsonb_build_object(
      'invoice', jsonb_build_object(
        'id', v_id,
        'artisan_id', o.artisan_id,
        'numero', v_numero,
        'kind', 'avoir',
        'issued_on', v_today,
        'paid_on', null,
        'reason', v_reason,
        'stripe_refund', true,
        'total_ht_cents', v_ht,
        'total_tva_cents', v_tva,
        'total_ttc_cents', v_ht + v_tva,
        'vat_breakdown', v_vat,
        'credited', jsonb_build_object('id', o.id, 'numero', o.numero, 'issued_on', o.issued_on,
          'total_ttc_cents', o.total_ttc_cents)
      ),
      'quote', coalesce(o.document -> 'quote', jsonb_build_object('numero', null)),
      'issuer', coalesce(o.document -> 'issuer', app.issuer_snapshot(o.artisan_id)),
      'client', o.document -> 'client',
      'chantier', o.document -> 'chantier'
    ));
  if v_user is not null then
    perform app.notify(v_user, 'avoir_remboursement'::public.notification_type, jsonb_strip_nulls(
      jsonb_build_object(
        'destinataire', 'artisan',
        'chantier_id', o.chantier_id,
        'titre', (select c.title from public.chantiers c where c.id = o.chantier_id),
        'facture', o.numero,
        'avoir', v_numero,
        'invoice_id', v_id,
        'montant', v_ht + v_tva
      )));
  end if;
  return 'avoir';
end;
$$;
revoke execute on function public.record_stripe_refund(text, text, text, bigint) from public, anon, authenticated;
grant execute on function public.record_stripe_refund(text, text, text, bigint) to service_role;
