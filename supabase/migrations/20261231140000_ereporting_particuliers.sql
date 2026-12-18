-- Lot 121, facture électronique lot D « déclarer les ventes aux particuliers » (F-315, ADR 0505).
-- Une fois l'entreprise reliée à SUPER PDP (lot B) et si le responsable a choisi « MENAO,
-- automatiquement », la relève transmet chaque facture émise à un particulier (une vente) et chaque
-- encaissement ; SUPER PDP les regroupe et les déclare au fisc selon le régime de TVA.
-- 1. Qui déclare (une question, une fois) et suivi des déclarations, sur la liaison.
-- 2. Registre des éléments transmis (identifiant unique : jamais de doublon).
-- 3. Éléments à transmettre (ventes, encaissements, remboursements), calculés depuis les factures.
-- 4. Lecture : bloc de Mon entreprise, mention sous chaque facture, admin.
-- TODO(legal) : catégorie des travaux, encaissements selon le régime, franchise en base,
-- calendrier par régime, absence de mandat : à faire confirmer par l'expert-comptable.

-- ---------------------------------------------------------------------------------------------
-- 1. Qui déclare, et la dernière déclaration
-- ---------------------------------------------------------------------------------------------
alter table public.einvoice_connections
  add column ereporting_by text check (ereporting_by in ('menao', 'autre')),
  -- Jour (Paris) depuis lequel MENAO déclare : rien d'antérieur n'est transmis (pas de doublon
  -- avec celui qui déclarait avant).
  add column ereporting_since date,
  add column ereporting_set_by uuid references auth.users (id) on delete set null,
  add column ereporting_set_at timestamptz,
  -- Dernier régime de TVA donné à SUPER PDP (« simplified:false ») : renvoyé s'il change.
  add column vat_pushed text check (char_length(vat_pushed) <= 40),
  add column last_declaration_status text
    check (last_declaration_status in ('envoyee', 'acceptee', 'refusee')),
  add column last_declaration_period_end date,
  add column last_declaration_at timestamptz,
  add column ereporting_error text check (char_length(ereporting_error) <= 40),
  add column ereporting_error_at timestamptz,
  add constraint einvoice_connections_ereporting_since
    check ((ereporting_by = 'menao') = (ereporting_since is not null));

comment on column public.einvoice_connections.ereporting_by is
  'Qui déclare les ventes aux particuliers (lot 121) : MENAO ou un autre (comptable, logiciel) ; null : pas encore répondu.';

-- ---------------------------------------------------------------------------------------------
-- 2. Registre des éléments transmis
-- ---------------------------------------------------------------------------------------------
create table public.einvoice_reports (
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  -- « tx-<facture> », « enc-<facture> », « rbt-<avoir> », « ret-<paiement> » : aussi l'identifiant
  -- d'idempotence chez SUPER PDP.
  external_id text not null check (external_id ~ '^(tx|enc|rbt|ret)-[0-9a-f-]{36}$'),
  kind text not null check (kind in ('transaction', 'payment')),
  invoice_id uuid references public.invoices (id) on delete set null,
  report_date date not null,
  platform_id bigint,
  data_status text check (data_status in ('pending', 'to_send', 'sent', 'error')),
  sent_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  last_error text check (char_length(last_error) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (artisan_id, external_id)
);
create index einvoice_reports_invoice_idx on public.einvoice_reports (invoice_id);
create index einvoice_reports_open_idx on public.einvoice_reports (artisan_id, platform_id)
  where data_status is distinct from 'sent';
create trigger einvoice_reports_set_updated_at
  before update on public.einvoice_reports
  for each row execute function app.set_updated_at();

alter table public.einvoice_reports enable row level security;
revoke all on public.einvoice_reports from anon, authenticated;
grant select on public.einvoice_reports to authenticated;
create policy "einvoice_reports : lecture par l'entreprise (argent) et l'équipe MENAO"
  on public.einvoice_reports for select to authenticated
  using (artisan_id = (select app.my_manager_artisan_id()) or (select app.is_staff()));

-- ---------------------------------------------------------------------------------------------
-- Le responsable choisit qui déclare (et peut changer). Passer à MENAO fixe la date de départ au
-- jour même : ce qui précède reste à celui qui déclarait.
-- ---------------------------------------------------------------------------------------------
create function public.artisan_set_ereporting(p_by text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_c public.einvoice_connections;
  v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  if v_artisan is null then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  if p_by is null or p_by not in ('menao', 'autre') then
    raise exception 'choix_invalide' using errcode = '22023';
  end if;
  select * into v_c from public.einvoice_connections c where c.artisan_id = v_artisan for update;
  if not found or v_c.status = 'deliee' then
    raise exception 'non_reliee' using errcode = '22023';
  end if;
  update public.einvoice_connections set
    ereporting_by = p_by,
    ereporting_since = case
      when p_by = 'autre' then null
      when v_c.ereporting_by = 'menao' then v_c.ereporting_since
      else v_today end,
    ereporting_set_by = auth.uid(),
    ereporting_set_at = now(),
    updated_at = now()
  where artisan_id = v_artisan;
  return jsonb_build_object('ereporting_by', p_by);
end;
$$;
revoke execute on function public.artisan_set_ereporting(text) from public, anon;
grant execute on function public.artisan_set_ereporting(text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Éléments à transmettre (clé de service, Edge Function einvoice-sync)
-- ---------------------------------------------------------------------------------------------
/**
 * Facture à un particulier : le document figé ne porte ni SIREN ni TVA intracommunautaire du
 * client (ni la facture qu'un avoir annule). Les clients professionnels relèvent du lot E.
 */
create function app.invoice_is_b2c(p_invoice public.invoices)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(p_invoice.document -> 'client' ->> 'siren'), ''),
                  nullif(btrim(p_invoice.document -> 'client' ->> 'vat_number'), '')) is null
    and not exists (
      select 1 from public.invoices o
      where o.id = p_invoice.credited_invoice_id
        and coalesce(nullif(btrim(o.document -> 'client' ->> 'siren'), ''),
                     nullif(btrim(o.document -> 'client' ->> 'vat_number'), '')) is not null
    )
$$;
revoke execute on function app.invoice_is_b2c(public.invoices) from public, anon, authenticated;

/**
 * Ventes et encaissements datés à partir de `p_from`, pas encore transmis (ou à retenter) :
 *  - vente : chaque facture à un particulier, avoir compris (signe -1), à sa date d'émission ;
 *  - encaissement (si `p_payments`, prestations de services seulement) : la facture payée (paiement
 *    Stripe lié, ou règlement noté), le remboursement d'un avoir, la retenue de garantie payée.
 * Miroir de `ereportingPaymentsRequired` (@menao/core) pour `p_payments`.
 */
create function public.ereporting_items(
  p_artisan_id uuid,
  p_from date,
  p_payments boolean,
  p_limit integer default 200
)
returns table (
  external_id text,
  kind text,
  invoice_id uuid,
  report_date date,
  category text,
  lines jsonb,
  sign integer,
  amount_cents bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with b2c as (
    select i.* from public.invoices i
    where i.artisan_id = p_artisan_id and app.invoice_is_b2c(i)
  ),
  items as (
    -- Ventes
    select 'tx-' || i.id::text as external_id, 'transaction' as kind, i.id as invoice_id,
      i.issued_on as report_date, i.operation_category as category, i.vat_breakdown as lines,
      case when i.kind = 'avoir' then -1 else 1 end as sign, 0::bigint as amount_cents
    from b2c i
    where i.issued_on >= p_from
    union all
    -- Facture payée
    select 'enc-' || i.id::text, 'payment', i.id,
      coalesce((p.paid_at at time zone 'Europe/Paris')::date, i.paid_on),
      i.operation_category, i.vat_breakdown, 1,
      coalesce(p.amount_cents, i.total_ttc_cents - coalesce(i.retention_cents, 0))
    from b2c i
    left join public.payments p on p.id = i.payment_id and p.status = 'paye'
    where p_payments and i.kind <> 'avoir' and i.operation_category = 'services'
      and coalesce((p.paid_at at time zone 'Europe/Paris')::date, i.paid_on) >= p_from
    union all
    -- Avoir remboursé : noté (avenant) ou par Stripe (avoir automatique, le jour du remboursement)
    select 'rbt-' || i.id::text, 'payment', i.id,
      coalesce(i.refunded_on, case when i.stripe_refund_id is not null then i.issued_on end),
      i.operation_category, i.vat_breakdown, -1, i.total_ttc_cents
    from b2c i
    where p_payments and i.kind = 'avoir' and i.operation_category = 'services'
      and coalesce(i.refunded_on, case when i.stripe_refund_id is not null then i.issued_on end) >= p_from
    union all
    -- Retenue de garantie payée : taux de la facture de solde
    select 'ret-' || p.id::text, 'payment', s.id, (p.paid_at at time zone 'Europe/Paris')::date,
      s.operation_category, s.vat_breakdown, 1, p.amount_cents
    from public.payments p
    join b2c s on s.quote_id = p.quote_id and s.kind = 'solde'
    where p_payments and p.artisan_id = p_artisan_id and p.kind = 'retenue' and p.status = 'paye'
      and s.operation_category = 'services'
      and (p.paid_at at time zone 'Europe/Paris')::date >= p_from
  )
  select it.external_id, it.kind, it.invoice_id, it.report_date, it.category, it.lines, it.sign,
    it.amount_cents
  from items it
  left join public.einvoice_reports r
    on r.artisan_id = p_artisan_id and r.external_id = it.external_id
  where it.amount_cents >= 0
    and (r.external_id is null or (r.sent_at is null and r.attempts < 5))
  order by it.report_date, it.kind desc, it.external_id
  limit greatest(1, least(coalesce(p_limit, 200), 500))
$$;
revoke execute on function public.ereporting_items(uuid, date, boolean, integer) from public, anon, authenticated;
grant execute on function public.ereporting_items(uuid, date, boolean, integer) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 4. Lecture
-- ---------------------------------------------------------------------------------------------
create or replace function public.my_einvoice_connection()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_c public.einvoice_connections;
  v_month_start timestamptz := date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
  v_month integer;
  v_tx integer;
  v_pay integer;
  v_failed integer;
begin
  if v_artisan is null then
    return null;
  end if;
  select * into v_c from public.einvoice_connections c where c.artisan_id = v_artisan;
  select count(*) into v_month from public.received_einvoices r
  where r.artisan_id = v_artisan and r.platform = 'superpdp' and r.created_at >= v_month_start;
  select count(*) filter (where r.kind = 'transaction'), count(*) filter (where r.kind = 'payment')
  into v_tx, v_pay
  from public.einvoice_reports r
  where r.artisan_id = v_artisan and r.sent_at >= v_month_start;
  select count(*) into v_failed from public.einvoice_reports r
  where r.artisan_id = v_artisan
    and (r.data_status = 'error' or (r.sent_at is null and r.attempts >= 5));
  return jsonb_build_object(
    'open', app.setting_enabled('factures_electroniques_actives'),
    'status', case when v_c.artisan_id is null then null else v_c.status end,
    'env', v_c.env,
    'company_name', v_c.company_name,
    'directory_identifier', v_c.directory_identifier,
    'keep_elsewhere', coalesce(v_c.keep_elsewhere, false),
    'last_sync_at', v_c.last_sync_at,
    'connected_at', v_c.connected_at,
    'received_this_month', v_month,
    'ereporting_by', v_c.ereporting_by,
    'ereporting_since', v_c.ereporting_since,
    'last_declaration_status', v_c.last_declaration_status,
    'last_declaration_period_end', v_c.last_declaration_period_end,
    'reported_transactions_this_month', coalesce(v_tx, 0),
    'reported_payments_this_month', coalesce(v_pay, 0),
    'reports_in_correction', coalesce(v_failed, 0) + case when v_c.last_declaration_status = 'refusee' then 1 else 0 end
  );
end;
$$;

/**
 * Mention sous les factures (Argent, site et appli) : qui déclare, depuis quand, et pour chaque
 * facture récente si elle est à un client pro et l'état de sa vente chez SUPER PDP.
 */
create function public.my_invoice_ereporting()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
  v_c public.einvoice_connections;
begin
  if v_artisan is null then
    return null;
  end if;
  select * into v_c from public.einvoice_connections c where c.artisan_id = v_artisan;
  if not found or v_c.ereporting_by is distinct from 'menao' or v_c.status = 'deliee' then
    return jsonb_build_object('declarant', v_c.ereporting_by, 'invoices', '{}'::jsonb);
  end if;
  return jsonb_build_object(
    'declarant', v_c.ereporting_by,
    'since', v_c.ereporting_since,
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

-- Admin : la déclaration s'ajoute au suivi des entreprises reliées (type de retour changé).
drop function public.admin_einvoice_connections();
create function public.admin_einvoice_connections()
returns table (
  artisan_id uuid,
  raison_sociale text,
  env text,
  status text,
  last_sync_at timestamptz,
  last_error text,
  last_error_at timestamptz,
  received_count bigint,
  statuses_pending bigint,
  statuses_failed bigint,
  connected_at timestamptz,
  ereporting_by text,
  reports_sent bigint,
  reports_failed bigint,
  last_declaration_status text,
  last_declaration_period_end date,
  ereporting_error text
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
  select c.artisan_id, a.raison_sociale, c.env, c.status, c.last_sync_at, c.last_error,
    c.last_error_at,
    (select count(*) from public.received_einvoices r
     where r.artisan_id = c.artisan_id and r.platform = 'superpdp'),
    (select count(*) from public.received_einvoices r
     where r.artisan_id = c.artisan_id and r.platform = 'superpdp' and r.status_to_send is not null),
    (select count(*) from public.received_einvoices r
     where r.artisan_id = c.artisan_id and r.platform = 'superpdp' and r.status_error is not null),
    c.connected_at,
    c.ereporting_by,
    (select count(*) from public.einvoice_reports e
     where e.artisan_id = c.artisan_id and e.sent_at is not null),
    (select count(*) from public.einvoice_reports e
     where e.artisan_id = c.artisan_id
       and (e.data_status = 'error' or (e.sent_at is null and e.attempts >= 5))),
    c.last_declaration_status,
    c.last_declaration_period_end,
    c.ereporting_error
  from public.einvoice_connections c
  join public.artisans a on a.id = c.artisan_id
  order by (c.last_declaration_status = 'refusee') desc nulls last,
    greatest(c.last_error_at, c.ereporting_error_at) desc nulls last, c.connected_at desc;
end;
$$;
revoke execute on function public.admin_einvoice_connections() from public, anon;
grant execute on function public.admin_einvoice_connections() to authenticated;
