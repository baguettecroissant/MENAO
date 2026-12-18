-- Facture électronique, lot E (lot 122, F-317, ADR 0506) : envoi des factures aux clients
-- professionnels par SUPER PDP. Une fois l'entreprise reliée (lot B), chaque facture à un client
-- qui a un SIREN, émise depuis la liaison, part en facture électronique (Factur-X) ; les statuts
-- officiels reviennent à chaque relève ; « Encaissée » (fr:212) est renvoyé au paiement.
-- Client sans adresse dans l'annuaire : PDF habituel, et la facture est déclarée avec les ventes
-- aux particuliers (lot D).

-- ---------------------------------------------------------------------------------------------
-- 1. Registre des envois
-- ---------------------------------------------------------------------------------------------
create table public.einvoice_emissions (
  invoice_id uuid primary key references public.invoices (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  state text not null check (state in (
    'a_envoyer', 'sans_plateforme', 'en_correction', 'deposee', 'recue', 'prise_en_charge',
    'approuvee', 'litige', 'suspendue', 'refusee', 'rejetee', 'encaissee'
  )),
  -- Facture chez SUPER PDP (identifiant entier) et adresse du client dans l'annuaire.
  platform_invoice_id bigint,
  recipient text check (char_length(recipient) between 1 and 80),
  attempts integer not null default 0 check (attempts >= 0),
  -- Code court (règle de contrôle, reseau, plateforme…), jamais de donnée personnelle.
  last_error text check (char_length(last_error) <= 40),
  -- Refus, litige ou suspension : code motif et message du client.
  reason_code text check (char_length(reason_code) <= 40),
  client_note text check (char_length(client_note) <= 300),
  sent_at timestamptz,
  encaissee_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index einvoice_emissions_artisan_idx on public.einvoice_emissions (artisan_id, state);
create unique index einvoice_emissions_platform_idx
  on public.einvoice_emissions (artisan_id, platform_invoice_id)
  where platform_invoice_id is not null;
create trigger einvoice_emissions_set_updated_at
  before update on public.einvoice_emissions
  for each row execute function app.set_updated_at();

alter table public.einvoice_emissions enable row level security;
revoke all on public.einvoice_emissions from anon, authenticated;
grant select on public.einvoice_emissions to authenticated;
create policy "einvoice_emissions : lecture par l'entreprise (argent) et l'équipe MENAO"
  on public.einvoice_emissions for select to authenticated
  using (artisan_id = (select app.my_manager_artisan_id()) or (select app.is_staff()));

-- Statuts des factures envoyées : dernier événement lu chez SUPER PDP (strictement croissant).
alter table public.einvoice_connections
  add column emission_event_cursor bigint not null default 0 check (emission_event_cursor >= 0);

-- ---------------------------------------------------------------------------------------------
-- 2. Client professionnel
-- ---------------------------------------------------------------------------------------------
-- SIREN du client figé sur la facture (9 chiffres), ou null.
create function app.invoice_client_siren(p_document jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(x.s, '') from (
    select regexp_replace(coalesce(p_document -> 'client' ->> 'siren', ''), '\s', '', 'g') as s
  ) x
  where x.s ~ '^[0-9]{9}$'
$$;
revoke execute on function app.invoice_client_siren(jsonb) from public, anon, authenticated;

-- Vente déclarée avec les particuliers (lot D) : sans SIREN ni TVA, ou client sans plateforme.
create or replace function app.invoice_is_b2c(p_invoice public.invoices)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (
    coalesce(nullif(btrim(p_invoice.document -> 'client' ->> 'siren'), ''),
             nullif(btrim(p_invoice.document -> 'client' ->> 'vat_number'), '')) is null
    and not exists (
      select 1 from public.invoices o
      where o.id = p_invoice.credited_invoice_id
        and coalesce(nullif(btrim(o.document -> 'client' ->> 'siren'), ''),
                     nullif(btrim(o.document -> 'client' ->> 'vat_number'), '')) is not null
    )
  ) or exists (
    select 1 from public.einvoice_emissions e
    where e.invoice_id = p_invoice.id and e.state = 'sans_plateforme'
  )
$$;
revoke execute on function app.invoice_is_b2c(public.invoices) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Relève (clé de service)
-- ---------------------------------------------------------------------------------------------
/**
 * Factures à envoyer : client avec SIREN, émises depuis `p_since`, jamais envoyées ou à retenter
 * (5 tentatives au plus). Les plus anciennes d'abord.
 */
create function public.einvoice_outbox(p_artisan_id uuid, p_since date, p_limit integer default 25)
returns table (
  invoice_id uuid,
  document jsonb,
  pdf_path text,
  attempts integer,
  last_error text
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.document, i.pdf_path, coalesce(e.attempts, 0), e.last_error
  from public.invoices i
  left join public.einvoice_emissions e on e.invoice_id = i.id
  where i.artisan_id = p_artisan_id
    and i.issued_on >= p_since
    and app.invoice_client_siren(i.document) is not null
    and (e.invoice_id is null or (e.state in ('a_envoyer', 'en_correction') and e.attempts < 5))
  order by i.issued_on, i.created_at
  limit greatest(1, least(coalesce(p_limit, 25), 100))
$$;
revoke execute on function public.einvoice_outbox(uuid, date, integer) from public, anon, authenticated;
grant execute on function public.einvoice_outbox(uuid, date, integer) to service_role;

/**
 * Factures envoyées et payées dont « Encaissée » (fr:212) reste à renvoyer : prestations de
 * services au réel, TVA à l'encaissement (miroir de `ereportingPaymentsRequired`, @menao/core).
 */
create function public.einvoice_cash_items(p_artisan_id uuid)
returns table (
  invoice_id uuid,
  platform_invoice_id bigint,
  paid_on date,
  vat_breakdown jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.invoice_id, e.platform_invoice_id, i.paid_on, i.vat_breakdown
  from public.einvoice_emissions e
  join public.invoices i on i.id = e.invoice_id
  join public.artisans a on a.id = i.artisan_id
  where e.artisan_id = p_artisan_id
    and e.platform_invoice_id is not null
    and e.encaissee_sent_at is null
    and e.state not in ('refusee', 'rejetee', 'encaissee', 'en_correction')
    and i.paid_on is not null
    and i.kind <> 'avoir'
    and coalesce(i.operation_category, 'services') = 'services'
    and a.regime_tva in ('reel_simplifie', 'reel_normal')
    and not coalesce(a.tva_sur_debits, false)
  order by i.paid_on
  limit 50
$$;
revoke execute on function public.einvoice_cash_items(uuid) from public, anon, authenticated;
grant execute on function public.einvoice_cash_items(uuid) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 4. Lecture : la mention sous chaque facture (lot D + lot E)
-- ---------------------------------------------------------------------------------------------
create or replace function public.my_invoice_ereporting()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
  v_c public.einvoice_connections;
  v_since date;
  v_emissions jsonb;
begin
  if v_artisan is null then
    return null;
  end if;
  select * into v_c from public.einvoice_connections c where c.artisan_id = v_artisan;
  v_since := case when found and v_c.status = 'reliee'
    then (v_c.connected_at at time zone 'Europe/Paris')::date end;
  -- Factures aux pros : état de l'envoi, ou « à envoyer » depuis la liaison.
  select coalesce(jsonb_object_agg(x.id, x.v), '{}'::jsonb) into v_emissions
  from (
    select i.id, jsonb_strip_nulls(jsonb_build_object(
      'state', coalesce(e.state, 'a_envoyer'),
      'reason', e.reason_code,
      'note', e.client_note)) as v
    from public.invoices i
    left join public.einvoice_emissions e on e.invoice_id = i.id
    where i.artisan_id = v_artisan
      and (e.invoice_id is not null
        or (v_since is not null and i.issued_on >= v_since
          and app.invoice_client_siren(i.document) is not null))
    order by i.issued_on desc, i.created_at desc
    limit 500
  ) x;
  if v_c.artisan_id is null or v_c.ereporting_by is distinct from 'menao' or v_c.status = 'deliee' then
    return jsonb_build_object('declarant', v_c.ereporting_by, 'invoices', '{}'::jsonb,
      'emissions', v_emissions);
  end if;
  return jsonb_build_object(
    'declarant', v_c.ereporting_by,
    'since', v_c.ereporting_since,
    'emissions', v_emissions,
    'invoices', coalesce((
      select jsonb_object_agg(x.id, jsonb_build_object('pro', x.pro, 'status', x.status))
      from (
        select i.id, not app.invoice_is_b2c(i) as pro,
          case
            when r.data_status is not null then r.data_status
            when r.sent_at is not null then 'pending'
            when r.attempts >= 5 then 'echec'
          end as status
        from public.invoices i
        left join public.einvoice_reports r
          on r.artisan_id = i.artisan_id and r.external_id = 'tx-' || i.id::text
        where i.artisan_id = v_artisan
        order by i.issued_on desc, i.created_at desc
        limit 500
      ) x
    ), '{}'::jsonb)
  );
end;
$$;
revoke execute on function public.my_invoice_ereporting() from public, anon;
grant execute on function public.my_invoice_ereporting() to authenticated;

-- Admin : envois bloqués, refus, litiges et factures restées sans nouvelles depuis 5 jours.
create function public.admin_einvoice_emissions()
returns table (
  invoice_id uuid,
  artisan_id uuid,
  raison_sociale text,
  numero text,
  state text,
  reason_code text,
  last_error text,
  attempts integer,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app.is_staff() then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  return query
  select e.invoice_id, e.artisan_id, a.raison_sociale, i.numero, e.state, e.reason_code,
    e.last_error, e.attempts, e.updated_at
  from public.einvoice_emissions e
  join public.invoices i on i.id = e.invoice_id
  join public.artisans a on a.id = e.artisan_id
  where e.state in ('en_correction', 'rejetee', 'refusee', 'litige', 'suspendue')
    or (e.state = 'a_envoyer' and e.attempts > 0)
    or (e.state in ('deposee', 'recue') and e.updated_at < now() - interval '5 days')
  order by (e.state in ('en_correction', 'rejetee')) desc, e.updated_at desc
  limit 200;
end;
$$;
revoke execute on function public.admin_einvoice_emissions() from public, anon;
grant execute on function public.admin_einvoice_emissions() to authenticated;

-- Admin : « Renvoyer » une facture corrigée (nouvelle série de 5 tentatives).
create function public.admin_einvoice_retry(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.is_staff() then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  update public.einvoice_emissions
  set state = 'a_envoyer', attempts = 0, last_error = null
  where invoice_id = p_invoice_id and state in ('en_correction', 'a_envoyer', 'rejetee')
    and platform_invoice_id is null;
  if not found then
    raise exception 'non_renvoyable' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.admin_einvoice_retry(uuid) from public, anon;
grant execute on function public.admin_einvoice_retry(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 5. E-mail au client : une copie, si la facture part en facture électronique (décision 4)
-- ---------------------------------------------------------------------------------------------
-- Facture qui partira (ou est partie) en facture électronique : client avec SIREN, entreprise
-- reliée, émise depuis la liaison, et pas « sans plateforme ».
create function app.invoice_goes_electronic(p_invoice_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.invoices i
    join public.einvoice_connections c on c.artisan_id = i.artisan_id
    where i.id = p_invoice_id
      and c.status = 'reliee'
      and i.issued_on >= (c.connected_at at time zone 'Europe/Paris')::date
      and app.invoice_client_siren(i.document) is not null
      and not exists (
        select 1 from public.einvoice_emissions e
        where e.invoice_id = i.id and e.state in ('sans_plateforme', 'en_correction')
      )
  )
$$;
revoke execute on function app.invoice_goes_electronic(uuid) from public, anon, authenticated;

create or replace function app.enqueue_client_money_email(p_chantier_id uuid, p_moment text, p_data jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
  cl public.clients;
  q public.quotes;
  v_invoice uuid;
begin
  select * into c from public.chantiers where id = p_chantier_id;
  if c.client_id is null then
    return false;
  end if;
  select * into cl from public.clients where id = c.client_id;
  if cl.email is null then
    return false;
  end if;
  select * into q from public.quotes where chantier_id = c.id and status = 'signe'
  order by version desc limit 1;
  if not found then
    return false;
  end if;
  v_invoice := case when coalesce(p_data ->> 'invoice_id', '') ~ '^[0-9a-f-]{36}$'
    then (p_data ->> 'invoice_id')::uuid end;
  insert into public.notifications (client_id, type, channel, data)
  values (cl.id, 'devis_client', 'email', jsonb_strip_nulls(jsonb_build_object(
    'moment', p_moment,
    'lien', app.new_quote_link(q.id, 'email'),
    'quote_id', q.id,
    'chantier_id', c.id,
    'titre', c.title,
    'artisan', app.artisan_display_name(c.artisan_id),
    'numero', q.numero,
    -- Lot 122 : la facture part aussi en facture électronique, l'e-mail n'en est qu'une copie.
    'einvoice_copie', case when v_invoice is not null and app.invoice_goes_electronic(v_invoice)
      then true end
  ) || coalesce(p_data, '{}'::jsonb)));
  return true;
end;
$$;
revoke execute on function app.enqueue_client_money_email(uuid, text, jsonb) from public, anon, authenticated;
