-- Lot 111 C2a (F-287, ADR 0482) : facture libre et avoir.
--
-- Jusqu'ici, une facture naissait d'un paiement (acompte, démarrage, solde). Deux nouveaux types :
-- - « libre » : petit travail sans devis, pour un client du carnet, payée tout de suite ou à régler ;
-- - « avoir » : annule tout ou partie d'une facture émise ; sur un chantier, il réduit le solde.
-- Même numérotation pour les factures (FAC-), série à part pour les avoirs (AV-).
-- TODO(legal) : série distincte des avoirs, mentions de la facture libre à régler (échéance,
-- pénalités de retard, indemnité forfaitaire de 40 € entre professionnels), avoir déduit de la facture
-- de solde : à faire valider par l'expert-comptable.

-- ---------------------------------------------------------------------------
-- Types de facture (les paiements gardent payment_kind)
-- ---------------------------------------------------------------------------
-- « situation » : factures d'avancement du lot C2b (créées plus tard, aucune ici).
create type public.invoice_kind as enum ('acompte', 'demarrage', 'solde', 'libre', 'avoir', 'situation');

alter table public.invoices
  alter column kind type public.invoice_kind using kind::text::public.invoice_kind;

alter table public.invoices
  alter column payment_id drop not null,
  alter column quote_id drop not null,
  alter column chantier_id drop not null,
  add column client_id uuid references public.clients (id) on delete set null,
  add column credited_invoice_id uuid references public.invoices (id),
  add column reason text check (reason is null or char_length(btrim(reason)) between 1 and 300),
  add column due_on date,
  add column paid_on date,
  add column payment_method text check (payment_method is null
    or payment_method in ('virement', 'cheque', 'especes', 'carte_hors_menao')),
  add column payment_reference text check (payment_reference is null or char_length(payment_reference) <= 140),
  add column issued_by uuid references auth.users (id) on delete set null;

alter table public.invoices drop constraint invoices_numero_check;
alter table public.invoices
  add constraint invoices_numero_check check (
    numero ~ '^(FAC|AV)-[0-9]{4}-[0-9]{4,}$' and (kind = 'avoir') = (numero like 'AV-%')
  ),
  -- Forme de chaque type : paiement (acompte, démarrage, solde), client du carnet (libre),
  -- facture d'origine et motif (avoir).
  add constraint invoices_forme check (
    case kind
      when 'libre' then payment_id is null and quote_id is null and chantier_id is null
        and client_id is not null and credited_invoice_id is null
      when 'avoir' then payment_id is null and credited_invoice_id is not null and reason is not null
      else payment_id is not null and quote_id is not null and chantier_id is not null
        and credited_invoice_id is null
    end
  ),
  -- Échéance et règlement noté : facture libre seulement (les autres naissent d'un paiement).
  add constraint invoices_reglement check (
    (paid_on is null) = (payment_method is null)
    and (payment_reference is null or paid_on is not null)
    and (paid_on is null or kind = 'libre')
    and (due_on is null or kind = 'libre')
  );

create index invoices_credited_idx on public.invoices (credited_invoice_id) where credited_invoice_id is not null;
create index invoices_client_idx on public.invoices (client_id) where client_id is not null;

-- Numérotation des avoirs : AV-AAAA-NNNN, continue par entreprise et par année.
create table public.credit_note_number_counters (
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  year smallint not null check (year between 2000 and 2999),
  last_number integer not null check (last_number >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (artisan_id, year)
);
create trigger credit_note_number_counters_set_updated_at before update on public.credit_note_number_counters
  for each row execute function app.set_updated_at();
alter table public.credit_note_number_counters enable row level security;
revoke all on public.credit_note_number_counters from anon, authenticated;
grant select on public.credit_note_number_counters to authenticated;
create policy "credit_note_number_counters : lecture par l'équipe MENAO"
  on public.credit_note_number_counters for select to authenticated
  using ((select app.is_staff()));

-- Prochain numéro (facture ou avoir), année de Paris.
create function app.next_document_numero(p_artisan_id uuid, p_avoir boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year smallint := extract(year from (now() at time zone 'Europe/Paris'))::smallint;
  v_number integer;
begin
  if p_avoir then
    insert into public.credit_note_number_counters as k (artisan_id, year, last_number)
    values (p_artisan_id, v_year, 1)
    on conflict (artisan_id, year) do update set last_number = k.last_number + 1
    returning k.last_number into v_number;
    return format('AV-%s-%s', v_year, lpad(v_number::text, 4, '0'));
  end if;
  insert into public.invoice_number_counters as k (artisan_id, year, last_number)
  values (p_artisan_id, v_year, 1)
  on conflict (artisan_id, year) do update set last_number = k.last_number + 1
  returning k.last_number into v_number;
  return format('FAC-%s-%s', v_year, lpad(v_number::text, 4, '0'));
end;
$$;
revoke execute on function app.next_document_numero(uuid, boolean) from public, anon, authenticated;

-- Émetteur figé sur une facture libre ou un avoir (mêmes champs que le devis, ADR 0038).
create function app.issuer_snapshot(p_artisan_id uuid)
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
    'adresse_ligne', a.adresse_ligne,
    'code_postal', a.adresse_code_postal,
    'commune', a.adresse_commune,
    'email', u.email,
    'phone', ap.phone,
    'logo_path', a.logo_path,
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

-- Montant TTC déjà annulé par des avoirs sur une facture.
create function app.invoice_credited_cents(p_invoice_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(a.total_ttc_cents), 0)::bigint
  from public.invoices a
  where a.credited_invoice_id = p_invoice_id
$$;
revoke execute on function app.invoice_credited_cents(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Solde : total signé − paiements reçus − avoirs (règle 5, toujours calculé)
-- ---------------------------------------------------------------------------
create or replace function app.quote_balance(p_quote_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select q.total_ttc_cents
    - coalesce((
      select sum(p.amount_cents) from public.payments p
      where p.quote_id = q.id and p.status = 'paye'
    ), 0)
    - coalesce((
      select sum(a.total_ttc_cents) from public.invoices a
      where a.quote_id = q.id and a.kind = 'avoir'
    ), 0)
  from public.quotes q
  where q.id = p_quote_id
$$;

-- Facture d'un paiement : type de facture explicite ; la facture de solde déduit aussi les avoirs.
create or replace function app.create_payment_invoice(p_payment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payments;
  q public.quotes;
  v_id uuid;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_year smallint := extract(year from (now() at time zone 'Europe/Paris'))::smallint;
  v_number integer;
  v_numero text;
  v_vat jsonb;
  v_ht bigint;
  v_tva bigint;
  v_extra jsonb := '{}'::jsonb;
  v_trigger text;
begin
  select * into p from public.payments where id = p_payment_id;
  if not found or p.status <> 'paye' then
    return null;
  end if;
  select id into v_id from public.invoices where payment_id = p.id;
  if found then
    return v_id;
  end if;
  select * into q from public.quotes where id = p.quote_id;
  v_trigger := case p.kind when 'acompte' then 'signature' when 'demarrage' then 'demarrage' else 'reception' end;

  if p.kind in ('acompte', 'demarrage') then
    v_vat := app.deposit_invoice_vat(q.vat_breakdown, q.total_ttc_cents, p.amount_cents);
  else
    -- Solde : lignes du devis, acomptes et avoirs déduits (TVA déjà facturée ou annulée).
    v_vat := app.balance_invoice_vat(q.vat_breakdown, (
      select coalesce(jsonb_agg(v), '[]'::jsonb)
      from public.invoices i, jsonb_array_elements(i.vat_breakdown) v
      where i.quote_id = q.id and i.kind in ('acompte', 'demarrage', 'avoir')
    ));
    v_extra := jsonb_build_object(
      'lines', q.document -> 'lines',
      'quote_totals', jsonb_build_object(
        'total_ht_cents', q.total_ht_cents,
        'total_tva_cents', q.total_tva_cents,
        'total_ttc_cents', q.total_ttc_cents,
        'vat_breakdown', q.vat_breakdown
      ),
      'deposits', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'numero', i.numero,
          'kind', i.kind,
          'paid_on', i.document #>> '{invoice,paid_on}',
          'total_ttc_cents', i.total_ttc_cents
        ) order by i.issued_on, i.numero), '[]'::jsonb)
        from public.invoices i
        where i.quote_id = q.id and i.kind in ('acompte', 'demarrage', 'avoir')
      )
    );
  end if;
  select coalesce(sum((v ->> 'baseHtCents')::bigint), 0), coalesce(sum((v ->> 'tvaCents')::bigint), 0)
  into v_ht, v_tva
  from jsonb_array_elements(v_vat) v;
  -- Le montant facturé est celui encaissé ; sinon, pas de facture (le paiement reste enregistré,
  -- l'écart est signalé dans les journaux de la base pour l'équipe).
  if v_ht + v_tva <> p.amount_cents then
    raise warning 'Facture non émise : montant incohérent avec le paiement %', p.id;
    return null;
  end if;

  insert into public.invoice_number_counters as k (artisan_id, year, last_number)
  values (p.artisan_id, v_year, 1)
  on conflict (artisan_id, year) do update set last_number = k.last_number + 1
  returning k.last_number into v_number;
  v_numero := format('FAC-%s-%s', v_year, lpad(v_number::text, 4, '0'));

  v_id := gen_random_uuid();
  insert into public.invoices (id, payment_id, quote_id, chantier_id, artisan_id, kind, numero, issued_on,
    total_ht_cents, total_tva_cents, total_ttc_cents, vat_breakdown, document)
  values (v_id, p.id, q.id, p.chantier_id, p.artisan_id, p.kind::text::public.invoice_kind, v_numero, v_today,
    v_ht, v_tva, v_ht + v_tva,
    v_vat, jsonb_build_object(
      'invoice', jsonb_build_object(
        'id', v_id,
        'artisan_id', p.artisan_id,
        'numero', v_numero,
        'kind', p.kind,
        'issued_on', v_today,
        'paid_on', (p.paid_at at time zone 'Europe/Paris')::date,
        'total_ht_cents', v_ht,
        'total_tva_cents', v_tva,
        'total_ttc_cents', v_ht + v_tva,
        'vat_breakdown', v_vat
      ),
      'quote', jsonb_build_object(
        'numero', q.numero,
        'total_ttc_cents', q.total_ttc_cents,
        'deposit_percent', (
          select (t ->> 'percent')::integer from jsonb_array_elements(q.payment_schedule) t
          where t ->> 'trigger' = 'signature' limit 1
        ),
        -- Part de l'échéancier réglée par ce paiement (acompte ou démarrage).
        'tranche_percent', (
          select (t ->> 'percent')::integer from jsonb_array_elements(q.payment_schedule) t
          where t ->> 'trigger' = v_trigger limit 1
        )
      ),
      -- Émetteur, client et chantier figés à l'envoi du devis signé.
      'issuer', q.document -> 'issuer',
      'client', q.document -> 'client',
      'chantier', q.document -> 'chantier'
    ) || v_extra);
  return v_id;
end;
$$;

-- Document d'une facture : aussi sans chantier (facture libre).
create or replace function public.invoice_document(p_invoice_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select i.document || jsonb_build_object('pdf_path', i.pdf_path)
  from public.invoices i
  left join public.chantiers c on c.id = i.chantier_id
  where i.id = p_invoice_id
    and (i.artisan_id = app.my_owned_artisan_id() or c.particulier_id = auth.uid() or app.is_staff())
$$;

-- ---------------------------------------------------------------------------
-- Facture libre
-- ---------------------------------------------------------------------------
-- p_lines : [{designation, quantityMilli, unit, unitLabel?, unitPriceHtCents, vatRateBp}] ;
-- p_paid : {method, receivedOn, reference?} si déjà réglée, sinon échéance (30 jours par défaut).
create function public.artisan_issue_free_invoice(
  p_id uuid,
  p_client_id uuid,
  p_title text,
  p_lines jsonb,
  p_due_on date default null,
  p_paid jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_today date := (now() at time zone 'Europe/Paris')::date;
  cl public.clients;
  v_existing public.invoices;
  v_assujetti boolean;
  v_lines jsonb;
  v_vat jsonb;
  v_ht bigint;
  v_tva bigint;
  v_numero text;
  v_method text;
  v_paid_on date;
  v_reference text;
  v_due date;
  v_title text := btrim(coalesce(p_title, ''));
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select * into v_existing from public.invoices where id = p_id;
  if found then
    if v_existing.artisan_id <> v_artisan or v_existing.kind <> 'libre' then
      raise exception 'Facture introuvable' using errcode = '42501';
    end if;
    return jsonb_build_object('invoice_id', v_existing.id, 'numero', v_existing.numero,
      'total_ttc_cents', v_existing.total_ttc_cents);
  end if;
  select * into cl from public.clients where id = p_client_id and artisan_id = v_artisan;
  if not found then
    raise exception 'Client introuvable' using errcode = '42501';
  end if;
  if cl.archived_at is not null then
    raise exception 'Ce client est archivé' using errcode = '22023';
  end if;
  if char_length(v_title) not between 1 and 200 then
    raise exception 'Donnez un objet à la facture' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Ajoutez au moins une ligne' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) > 100 then
    raise exception 'Une facture libre compte 100 lignes au plus' using errcode = '22023';
  end if;
  select coalesce(assujetti_tva, true) into v_assujetti from public.artisans where id = v_artisan;

  begin
    select jsonb_agg(jsonb_build_object(
        'designation', btrim(l.value ->> 'designation'),
        'quantity_milli', (l.value ->> 'quantityMilli')::integer,
        'unit', ((l.value ->> 'unit')::public.quote_unit)::text,
        'unit_price_ht_cents', (l.value ->> 'unitPriceHtCents')::integer,
        'vat_rate_bp', (l.value ->> 'vatRateBp')::integer,
        'total_ht_cents', app.quote_line_total((l.value ->> 'quantityMilli')::integer,
          (l.value ->> 'unitPriceHtCents')::integer)
      ) || case when nullif(btrim(l.value ->> 'unitLabel'), '') is not null
          then jsonb_build_object('unit_label', btrim(l.value ->> 'unitLabel')) else '{}'::jsonb end
      order by l.ord)
    into v_lines
    from jsonb_array_elements(p_lines) with ordinality as l(value, ord);
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'Lignes de la facture invalides' using errcode = '22023';
  end;
  if exists (
    select 1 from jsonb_array_elements(v_lines) l
    where char_length(coalesce(l ->> 'designation', '')) not between 1 and 200
      or (l ->> 'quantity_milli') is null or (l ->> 'quantity_milli')::integer not between 1 and 100000000
      or (l ->> 'unit_price_ht_cents') is null
      or (l ->> 'unit_price_ht_cents')::integer not between 0 and 100000000
      or char_length(coalesce(l ->> 'unit_label', 'x')) > 20
  ) then
    raise exception 'Lignes de la facture invalides' using errcode = '22023';
  end if;
  -- Franchise en base (art. 293 B du CGI) : 0 % seulement ; sinon 5,5 %, 10 % ou 20 %.
  if exists (
    select 1 from jsonb_array_elements(v_lines) l
    where (l ->> 'vat_rate_bp') is null
      or (l ->> 'vat_rate_bp')::integer not in (0, 550, 1000, 2000)
      or ((l ->> 'vat_rate_bp')::integer = 0) = v_assujetti
  ) then
    raise exception 'Taux de TVA incompatible avec votre régime de TVA' using errcode = '22023';
  end if;

  -- Totaux : mêmes règles que le devis (base par taux, TVA arrondie au centime par taux).
  select coalesce(jsonb_agg(jsonb_build_object('rateBp', rate, 'baseHtCents', base,
      'tvaCents', round(base::numeric * rate / 10000)::bigint) order by rate), '[]'::jsonb)
  into v_vat
  from (
    select (l ->> 'vat_rate_bp')::integer as rate, sum((l ->> 'total_ht_cents')::bigint) as base
    from jsonb_array_elements(v_lines) l
    group by 1
  ) b;
  select coalesce(sum((v ->> 'baseHtCents')::bigint), 0), coalesce(sum((v ->> 'tvaCents')::bigint), 0)
  into v_ht, v_tva
  from jsonb_array_elements(v_vat) v;
  if v_ht + v_tva <= 0 then
    raise exception 'Le total de la facture doit être positif' using errcode = '22023';
  end if;

  if p_paid is not null then
    v_method := p_paid ->> 'method';
    if v_method is null or v_method not in ('virement', 'cheque', 'especes', 'carte_hors_menao') then
      raise exception 'Moyen de règlement inconnu' using errcode = '22023';
    end if;
    begin
      v_paid_on := (p_paid ->> 'receivedOn')::date;
    exception when others then
      raise exception 'Date du règlement invalide' using errcode = '22023';
    end;
    if v_paid_on is null or v_paid_on > v_today then
      raise exception 'La date du règlement ne peut pas être dans le futur' using errcode = '22023';
    end if;
    if v_paid_on < v_today - 366 then
      raise exception 'La date du règlement date de plus d''un an' using errcode = '22023';
    end if;
    v_reference := nullif(btrim(p_paid ->> 'reference'), '');
    if char_length(v_reference) > 140 then
      raise exception 'Référence trop longue (140 caractères au plus)' using errcode = '22023';
    end if;
  else
    v_due := coalesce(p_due_on, v_today + 30);
    if v_due < v_today or v_due > v_today + 365 then
      raise exception 'Échéance invalide (d''aujourd''hui à un an)' using errcode = '22023';
    end if;
  end if;

  v_numero := app.next_document_numero(v_artisan, false);
  insert into public.invoices (id, artisan_id, client_id, kind, numero, issued_on, due_on, paid_on,
    payment_method, payment_reference, issued_by, total_ht_cents, total_tva_cents, total_ttc_cents,
    vat_breakdown, document)
  values (p_id, v_artisan, cl.id, 'libre', v_numero, v_today, v_due, v_paid_on, v_method, v_reference,
    auth.uid(), v_ht, v_tva, v_ht + v_tva, v_vat, jsonb_build_object(
      'invoice', jsonb_strip_nulls(jsonb_build_object(
        'id', p_id,
        'artisan_id', v_artisan,
        'numero', v_numero,
        'kind', 'libre',
        'title', v_title,
        'issued_on', v_today,
        'due_on', v_due,
        'paid_on', v_paid_on,
        'total_ht_cents', v_ht,
        'total_tva_cents', v_tva,
        'total_ttc_cents', v_ht + v_tva,
        'vat_breakdown', v_vat,
        'payment', case when v_method is not null
          then jsonb_strip_nulls(jsonb_build_object('method', v_method, 'reference', v_reference)) end
      )),
      'quote', jsonb_build_object('numero', null, 'total_ttc_cents', v_ht + v_tva, 'deposit_percent', null),
      'issuer', app.issuer_snapshot(v_artisan),
      'client', jsonb_build_object('first_name', cl.first_name, 'last_name', cl.last_name)
        || jsonb_strip_nulls(jsonb_build_object('company', cl.company_name, 'siren', cl.siren,
          'vat_number', cl.vat_number, 'adresse', cl.adresse, 'code_postal', cl.code_postal,
          'ville_nom', cl.ville_nom, 'kind', cl.kind)),
      -- Lieu : l'adresse du client, en une ligne (« voie code postal commune »).
      'chantier', jsonb_build_object('title', v_title,
        'adresse', nullif(concat_ws(' ', nullif(btrim(cl.adresse), ''), cl.code_postal, cl.ville_nom), ''),
        'code_postal', cl.code_postal, 'ville_nom', cl.ville_nom),
      'lines', v_lines
    ));
  return jsonb_build_object('invoice_id', p_id, 'numero', v_numero, 'total_ttc_cents', v_ht + v_tva);
end;
$$;
revoke execute on function public.artisan_issue_free_invoice(uuid, uuid, text, jsonb, date, jsonb) from public, anon;
grant execute on function public.artisan_issue_free_invoice(uuid, uuid, text, jsonb, date, jsonb) to authenticated;

-- Règlement reçu pour une facture libre à régler.
create function public.artisan_settle_invoice(
  p_invoice_id uuid,
  p_method text,
  p_received_on date,
  p_reference text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_today date := (now() at time zone 'Europe/Paris')::date;
  i public.invoices;
  v_reference text := nullif(btrim(p_reference), '');
begin
  select * into i from public.invoices where id = p_invoice_id and artisan_id = v_artisan for update;
  if v_artisan is null or not found then
    raise exception 'Facture introuvable' using errcode = '42501';
  end if;
  if i.kind <> 'libre' then
    raise exception 'Cette facture se règle depuis son chantier' using errcode = '22023';
  end if;
  if i.paid_on is not null then
    raise exception 'Cette facture est déjà réglée' using errcode = '22023';
  end if;
  if app.invoice_credited_cents(i.id) >= i.total_ttc_cents then
    raise exception 'Cette facture est annulée par un avoir' using errcode = '22023';
  end if;
  if p_method is null or p_method not in ('virement', 'cheque', 'especes', 'carte_hors_menao') then
    raise exception 'Moyen de règlement inconnu' using errcode = '22023';
  end if;
  if p_received_on is null or p_received_on > v_today then
    raise exception 'La date du règlement ne peut pas être dans le futur' using errcode = '22023';
  end if;
  if p_received_on < v_today - 366 then
    raise exception 'La date du règlement date de plus d''un an' using errcode = '22023';
  end if;
  if char_length(v_reference) > 140 then
    raise exception 'Référence trop longue (140 caractères au plus)' using errcode = '22023';
  end if;
  update public.invoices set
    paid_on = p_received_on,
    payment_method = p_method,
    payment_reference = v_reference,
    document = jsonb_set(jsonb_set(document, '{invoice,paid_on}', to_jsonb(p_received_on)),
      '{invoice,payment}', jsonb_strip_nulls(jsonb_build_object('method', p_method, 'reference', v_reference))),
    -- Le PDF conservé montrait « à régler » : il est refait à la prochaine ouverture.
    pdf_path = null
  where id = i.id;
end;
$$;
revoke execute on function public.artisan_settle_invoice(uuid, text, date, text) from public, anon;
grant execute on function public.artisan_settle_invoice(uuid, text, date, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Avoir
-- ---------------------------------------------------------------------------
-- p_amount_cents : TTC à annuler ; null = tout ce qui reste de la facture.
create function public.artisan_issue_credit_note(
  p_id uuid,
  p_invoice_id uuid,
  p_amount_cents bigint,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_today date := (now() at time zone 'Europe/Paris')::date;
  o public.invoices;
  v_existing public.invoices;
  v_status public.chantier_status;
  v_remaining bigint;
  v_amount bigint;
  v_rest jsonb;
  v_vat jsonb;
  v_ht bigint;
  v_tva bigint;
  v_numero text;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select * into v_existing from public.invoices where id = p_id;
  if found then
    if v_existing.artisan_id <> v_artisan or v_existing.kind <> 'avoir' then
      raise exception 'Avoir introuvable' using errcode = '42501';
    end if;
    return jsonb_build_object('invoice_id', v_existing.id, 'numero', v_existing.numero,
      'total_ttc_cents', v_existing.total_ttc_cents);
  end if;
  select * into o from public.invoices where id = p_invoice_id and artisan_id = v_artisan for update;
  if not found then
    raise exception 'Facture introuvable' using errcode = '42501';
  end if;
  if o.kind = 'avoir' then
    raise exception 'Un avoir ne s''annule pas par un autre avoir' using errcode = '22023';
  end if;
  if char_length(v_reason) not between 1 and 300 then
    raise exception 'Indiquez le motif de l''avoir' using errcode = '22023';
  end if;

  -- Reste de la facture, taux par taux (facture − avoirs déjà émis).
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
  if v_remaining <= 0 then
    raise exception 'Cette facture est déjà entièrement annulée' using errcode = '22023';
  end if;
  v_amount := coalesce(p_amount_cents, v_remaining);
  if v_amount <= 0 then
    raise exception 'Le montant de l''avoir doit être positif' using errcode = '22023';
  end if;
  if v_amount > v_remaining then
    raise exception 'L''avoir dépasse le montant de la facture (% € au plus)',
      replace(to_char(v_remaining / 100.0, 'FM999999990.00'), '.', ',') using errcode = '22023';
  end if;
  -- Chantier en cours : l'avoir réduit le solde, qui doit rester à régler pour clôturer.
  if o.quote_id is not null then
    select c.status into v_status from public.chantiers c where c.id = o.chantier_id;
    if v_status not in ('cloture', 'annule') and app.quote_balance(o.quote_id) - v_amount < 1 then
      raise exception 'Cet avoir dépasse ce qui reste à régler sur le chantier (% € au plus)',
        replace(to_char(greatest(app.quote_balance(o.quote_id) - 1, 0) / 100.0, 'FM999999990.00'), '.', ',')
        using errcode = '22023';
    end if;
  end if;

  -- Répartition par taux : tout le reste, ou au prorata du TTC (le plus gros taux prend l'arrondi).
  if v_amount = v_remaining then
    v_vat := v_rest;
  else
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
        else floor(v_amount::numeric * ttc / v_remaining)::bigint end as share
      from parts
    ),
    alloc as (
      select rate, coalesce(share, v_amount - coalesce((select sum(s2.share) from shares s2 where s2.rk > 1), 0)) as ttc
      from shares
    )
    select coalesce(jsonb_agg(jsonb_build_object('rateBp', rate,
        'baseHtCents', round(ttc::numeric * 10000 / (10000 + rate))::bigint,
        'tvaCents', ttc - round(ttc::numeric * 10000 / (10000 + rate))::bigint) order by rate), '[]'::jsonb)
    into v_vat
    from alloc
    where ttc > 0;
  end if;
  select coalesce(sum((v ->> 'baseHtCents')::bigint), 0), coalesce(sum((v ->> 'tvaCents')::bigint), 0)
  into v_ht, v_tva
  from jsonb_array_elements(v_vat) v;

  v_numero := app.next_document_numero(v_artisan, true);
  insert into public.invoices (id, artisan_id, quote_id, chantier_id, client_id, credited_invoice_id,
    kind, numero, issued_on, reason, issued_by, total_ht_cents, total_tva_cents, total_ttc_cents,
    vat_breakdown, document)
  values (p_id, v_artisan, o.quote_id, o.chantier_id, o.client_id, o.id, 'avoir', v_numero, v_today,
    v_reason, auth.uid(), v_ht, v_tva, v_ht + v_tva, v_vat, jsonb_build_object(
      'invoice', jsonb_build_object(
        'id', p_id,
        'artisan_id', v_artisan,
        'numero', v_numero,
        'kind', 'avoir',
        'issued_on', v_today,
        'paid_on', null,
        'reason', v_reason,
        'total_ht_cents', v_ht,
        'total_tva_cents', v_tva,
        'total_ttc_cents', v_ht + v_tva,
        'vat_breakdown', v_vat,
        'credited', jsonb_build_object('id', o.id, 'numero', o.numero, 'issued_on', o.issued_on,
          'total_ttc_cents', o.total_ttc_cents)
      ),
      'quote', coalesce(o.document -> 'quote', jsonb_build_object('numero', null)),
      'issuer', app.issuer_snapshot(v_artisan),
      'client', o.document -> 'client',
      'chantier', o.document -> 'chantier'
    ));
  return jsonb_build_object('invoice_id', p_id, 'numero', v_numero, 'total_ttc_cents', v_ht + v_tva);
end;
$$;
revoke execute on function public.artisan_issue_credit_note(uuid, uuid, bigint, text) from public, anon;
grant execute on function public.artisan_issue_credit_note(uuid, uuid, bigint, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Suivi de l'argent : factures libres à régler et encaissées
-- ---------------------------------------------------------------------------
create or replace function app.money_open_items(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    x.item || case when x.item ->> 'tranche' = 'libre' then '{}'::jsonb else jsonb_build_object(
      'derniere_relance', (
        select max(r.sent_at) from public.payment_reminders r
        where r.chantier_id = (x.item ->> 'chantier_id')::uuid and r.kind = (x.item ->> 'tranche')::public.payment_kind
      ),
      'relances', (
        select count(*) from public.payment_reminders r
        where r.chantier_id = (x.item ->> 'chantier_id')::uuid and r.kind = (x.item ->> 'tranche')::public.payment_kind
      )
    ) end
    order by x.item ->> 'depuis'
  ), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'chantier_id', c.id,
      'chantier', c.title,
      'tranche', 'acompte',
      'montant_cents', (
        select sum((s ->> 'amount_cents')::bigint) from jsonb_array_elements(q.payment_schedule) s
        where s ->> 'trigger' = 'signature'
      ),
      'depuis', q.signed_at,
      'echec', coalesce((
        select p.status = 'echoue' from public.payments p
        where p.quote_id = q.id and p.kind = 'acompte' order by p.created_at desc limit 1
      ), false)
    ) as item
    from public.chantiers c
    join lateral (
      select q2.id, q2.signed_at, q2.payment_schedule from public.quotes q2
      where q2.chantier_id = c.id and q2.status = 'signe'
      order by q2.version desc
      limit 1
    ) q on true
    where c.artisan_id = p_artisan_id
      and c.status = 'devis_signe'
      and q.signed_at is not null
      and exists (
        select 1 from jsonb_array_elements(q.payment_schedule) s
        where s ->> 'trigger' = 'signature' and (s ->> 'amount_cents')::bigint > 0
      )
      and not exists (
        select 1 from public.payments p
        where p.quote_id = q.id and p.kind = 'acompte' and p.status in ('en_cours', 'paye')
      )
    union all
    select jsonb_build_object(
      'chantier_id', c.id,
      'chantier', c.title,
      'tranche', 'demarrage',
      'montant_cents', (
        select sum((s ->> 'amount_cents')::bigint) from jsonb_array_elements(q.payment_schedule) s
        where s ->> 'trigger' = 'demarrage'
      ),
      'depuis', (
        select max(e.created_at) from public.chantier_events e
        where e.chantier_id = c.id and e.to_status = 'en_cours'
      ),
      'echec', coalesce((
        select p.status = 'echoue' from public.payments p
        where p.quote_id = q.id and p.kind = 'demarrage' order by p.created_at desc limit 1
      ), false)
    )
    from public.chantiers c
    join lateral (
      select q2.id, q2.payment_schedule from public.quotes q2
      where q2.chantier_id = c.id and q2.status = 'signe'
      order by q2.version desc
      limit 1
    ) q on true
    where c.artisan_id = p_artisan_id
      and c.status in ('en_cours', 'travaux_termines', 'reserves_a_lever')
      and exists (
        select 1 from jsonb_array_elements(q.payment_schedule) s
        where s ->> 'trigger' = 'demarrage' and (s ->> 'amount_cents')::bigint > 0
      )
      and not exists (
        select 1 from public.payments p
        where p.quote_id = q.id and p.kind = 'demarrage' and p.status in ('en_cours', 'paye')
      )
    union all
    select jsonb_build_object(
      'chantier_id', c.id,
      'chantier', c.title,
      'tranche', 'solde',
      'montant_cents', app.quote_balance(q.id),
      'depuis', (
        select max(e.created_at) from public.chantier_events e
        where e.chantier_id = c.id and e.to_status = 'receptionne'
      ),
      'echec', coalesce((
        select p.status = 'echoue' from public.payments p
        where p.quote_id = q.id and p.kind = 'solde' order by p.created_at desc limit 1
      ), false)
    )
    from public.chantiers c
    join lateral (
      select q2.id from public.quotes q2
      where q2.chantier_id = c.id and q2.status = 'signe'
      order by q2.version desc
      limit 1
    ) q on true
    where c.artisan_id = p_artisan_id
      and c.status = 'receptionne'
      and app.quote_balance(q.id) > 0
      and not exists (
        select 1 from public.payments p
        where p.quote_id = q.id and p.kind = 'solde' and p.status in ('en_cours', 'paye')
      )
    union all
    -- Facture libre à régler (lot 111 C2a) : reste dû après avoirs, sans relance automatique.
    select jsonb_build_object(
      'invoice_id', i.id,
      'numero', i.numero,
      'chantier', i.document #>> '{invoice,title}',
      'client', app.client_display_name(i.client_id),
      'tranche', 'libre',
      'montant_cents', i.total_ttc_cents - app.invoice_credited_cents(i.id),
      'depuis', i.created_at,
      'echeance', i.due_on,
      'echec', false
    )
    from public.invoices i
    where i.artisan_id = p_artisan_id
      and i.kind = 'libre'
      and i.paid_on is null
      and i.total_ttc_cents - app.invoice_credited_cents(i.id) > 0
  ) x
$$;

-- Relances automatiques : les factures libres à régler (sans chantier) restent hors du parcours.
create or replace function app.send_auto_payment_reminders(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_item jsonb;
  v_days integer;
  v_step smallint;
  v_count integer := 0;
begin
  for r in
    select a.id from public.artisans a
    join public.payment_reminder_settings s on s.artisan_id = a.id and s.auto
    where a.status = 'valide'
      and coalesce((app.artisan_agents(a.id, p_now) -> 'agents' ->> 'comptable_avance')::boolean, false)
  loop
    for v_item in select x from jsonb_array_elements(app.money_open_items(r.id)) x loop
      -- Facture libre (lot 111 C2a) : pas de relance automatique, pas de chantier.
      continue when v_item ->> 'chantier_id' is null;
      continue when v_item ->> 'depuis' is null;
      v_days := floor(extract(epoch from p_now - (v_item ->> 'depuis')::timestamptz) / 86400);
      v_step := case when v_days >= 30 then 30 when v_days >= 15 then 15 when v_days >= 7 then 7 end;
      continue when v_step is null;
      continue when exists (
        select 1 from public.payment_reminders pr
        where pr.chantier_id = (v_item ->> 'chantier_id')::uuid
          and pr.kind = (v_item ->> 'tranche')::public.payment_kind
          and (pr.step >= v_step or pr.sent_at > p_now - interval '3 days')
      );
      if app.remind_payment(r.id, (v_item ->> 'chantier_id')::uuid, (v_item ->> 'tranche')::public.payment_kind,
          'auto', v_step, p_now) then
        v_count := v_count + 1;
      end if;
    end loop;
  end loop;
  return v_count;
end;
$$;

revoke execute on function app.send_auto_payment_reminders(timestamptz) from public, anon, authenticated;

create or replace function app.money_month(p_artisan_id uuid, p_month date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with b as (
    select date_trunc('month', p_month)::date as d0,
      (date_trunc('month', p_month) + interval '1 month')::date as d1
  ),
  t as (
    select d0, d1, d0::timestamp at time zone 'Europe/Paris' as t0,
      d1::timestamp at time zone 'Europe/Paris' as t1
    from b
  )
  select jsonb_build_object(
    'mois', to_char(t.d0, 'YYYY-MM'),
    'devis_signes', (
      select count(*) from public.quotes q
      where q.artisan_id = p_artisan_id and q.signed_at >= t.t0 and q.signed_at < t.t1
    ),
    'devis_signes_cents', coalesce((
      select sum(q.total_ttc_cents) from public.quotes q
      where q.artisan_id = p_artisan_id and q.signed_at >= t.t0 and q.signed_at < t.t1
    ), 0),
    'encaisse_cents', coalesce((
      select sum(p.amount_cents) from public.payments p
      where p.artisan_id = p_artisan_id and p.status = 'paye' and p.paid_at >= t.t0 and p.paid_at < t.t1
    ), 0) + coalesce((
      -- Factures libres réglées dans le mois (lot 111 C2a).
      select sum(i.total_ttc_cents - app.invoice_credited_cents(i.id)) from public.invoices i
      where i.artisan_id = p_artisan_id and i.kind = 'libre' and i.paid_on >= t.d0 and i.paid_on < t.d1
    ), 0),
    'depenses_cents', coalesce((
      select sum(e.total_ttc_cents) from public.expenses e
      where e.artisan_id = p_artisan_id and e.issued_on >= t.d0 and e.issued_on < t.d1
    ), 0),
    'factures', (
      select count(*) from public.invoices i
      where i.artisan_id = p_artisan_id and i.issued_on >= t.d0 and i.issued_on < t.d1
        and i.kind <> 'avoir'
    )
  )
  from t
$$;
