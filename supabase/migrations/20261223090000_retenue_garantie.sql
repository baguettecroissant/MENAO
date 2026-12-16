-- F-299, lot 114 « Retenue de garantie » (ADR 0492) :
-- 1. Option du devis (éteinte par défaut, toutes formules) : retenue de 1 à 5 % prise sur les
--    factures, ou remplacée par une caution bancaire (simple mention, rien de retenu, aucun suivi).
-- 2. Retenue figée sur chaque facture de situation et sur la facture de solde, jamais sur les
--    acomptes : retenue cumulée = taux × travaux TTC facturés à date (avenants signés compris,
--    avoirs déduits), chaque situation retient la différence, le solde complète jusqu'à taux ×
--    total TTC du chantier (même calcul que retention.ts de @menao/core). La facture garde son
--    montant total ; seul le « net à payer » est encaissé. La retenue est une somme à part :
--    jamais due avant l'échéance, jamais un impayé, jamais relancée avant d'être réclamée.
-- 3. Échéance = réception (PV signé, sinon date saisie par l'artisan) + 1 an ; alerte à l'artisan
--    30 jours avant puis le jour J, une seule fois chacune, rien si payée ou bloquée.
-- 4. « Réclamer » : e-mail au client avec le lien pour payer (lot 113) ; la retenue entre alors dans
--    les sommes dues du lien et dans les relances J+7/J+15/J+30. Payée par carte (link-checkout,
--    webhook), virement annoncé confirmé ou règlement noté : un paiement « retenue », sans facture.
-- 5. Réserve : le client la signale (lien ou espace) ; retenue bloquée, relances arrêtées, artisan
--    prévenu ; « Réserve levée » : le client est prévenu, la retenue redevient due ou réclamable.
-- MENAO ne touche jamais l'argent (CLAUDE.md règle 12) : payée sur le compte de l'artisan.
-- TODO(legal) : retenue de garantie avec un particulier (loi n° 71-584 du 16 juillet 1971), mention
-- au devis, plafond de 5 % et caution de substitution, forme et délai de la réserve (opposition
-- motivée, lettre recommandée ?), délai de paiement et pénalités à la libération.

-- ---------------------------------------------------------------------------------------------
-- 1. Option du devis
-- ---------------------------------------------------------------------------------------------
alter table public.quotes
  add column retention_mode text check (retention_mode in ('retenue', 'caution')),
  add column retention_percent smallint check (retention_percent between 1 and 5),
  add constraint quotes_retenue_garantie check ((retention_mode = 'retenue') = (retention_percent is not null)
    or (retention_mode is null and retention_percent is null));

-- Retenue figée sur la facture (situation ou solde) ; 0 ailleurs.
alter table public.invoices
  add column retention_cents bigint not null default 0 check (retention_cents >= 0),
  add constraint invoices_retenue check (retention_cents = 0 or kind in ('situation', 'solde'));

/** Option « Retenue de garantie » d'un brouillon : null (éteinte), « retenue » (1 à 5 %) ou « caution ». */
create function public.artisan_set_quote_retention(p_quote_id uuid, p_mode text, p_percent integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mode text := nullif(btrim(coalesce(p_mode, '')), '');
begin
  if v_mode is not null and v_mode not in ('retenue', 'caution') then
    raise exception 'Retenue de garantie invalide' using errcode = '22023';
  end if;
  if v_mode = 'retenue' and (p_percent is null or p_percent not between 1 and 5) then
    raise exception 'Retenue de garantie : de 1 à 5 %%' using errcode = '22023';
  end if;
  update public.quotes set
    retention_mode = v_mode,
    retention_percent = case when v_mode = 'retenue' then p_percent end
  where id = p_quote_id and status = 'brouillon' and artisan_id = app.my_owned_artisan_id();
  if not found then
    raise exception 'Brouillon introuvable' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.artisan_set_quote_retention(uuid, text, integer) from public, anon;
grant execute on function public.artisan_set_quote_retention(uuid, text, integer) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Suivi de la retenue d'un chantier (une ligne dès qu'une facture retient quelque chose)
-- ---------------------------------------------------------------------------------------------
create table public.chantier_retentions (
  chantier_id uuid primary key references public.chantiers (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  quote_id uuid not null references public.quotes (id) on delete cascade,
  percent smallint not null check (percent between 1 and 5),
  -- Date de réception saisie par l'artisan, quand le chantier n'a pas de PV signé.
  received_on date,
  -- « Réclamer » : la retenue devient due (lien pour payer, relances).
  claimed_at timestamptz,
  -- Alertes à l'artisan, une seule fois chacune.
  alert_j30_at timestamptz,
  alert_day_at timestamptz,
  -- Réserve signalée par le client : la retenue est bloquée jusqu'à sa levée.
  reserve_text text check (char_length(reserve_text) between 3 and 1000),
  reserve_at timestamptz,
  reserve_source text check (reserve_source in ('lien', 'espace')),
  reserve_lifted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chantier_retentions_reserve check (
    (reserve_at is null) = (reserve_text is null)
    and (reserve_at is null) = (reserve_source is null)
    and (reserve_lifted_at is null or reserve_at is not null))
);
create index chantier_retentions_artisan_idx on public.chantier_retentions (artisan_id);
create trigger chantier_retentions_set_updated_at
  before update on public.chantier_retentions
  for each row execute function app.set_updated_at();
alter table public.chantier_retentions enable row level security;
create policy "chantier_retentions : lecture par l'entreprise, le particulier ou l'équipe MENAO"
  on public.chantier_retentions for select to authenticated
  using (
    artisan_id = (select app.my_manager_artisan_id())
    or exists (select 1 from public.chantiers c
               where c.id = chantier_id and c.particulier_id = (select auth.uid()))
    or (select app.is_staff())
  );
revoke all on public.chantier_retentions from anon, authenticated;
grant select on public.chantier_retentions to authenticated;

/** Avoirs du devis qui réduisent les travaux facturés (tous, sauf ceux de trop-perçu). */
create function app.retention_credits_cents(p_quote_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(i.total_ttc_cents), 0)::bigint from public.invoices i
  where i.quote_id = p_quote_id and i.kind = 'avoir' and i.amendment_id is null
$$;
revoke execute on function app.retention_credits_cents(uuid) from public, anon, authenticated;

/** Total TTC du chantier pour la retenue : devis + avenants signés − avoirs. */
create function app.retention_base_cents(p_quote_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select q.total_ttc_cents
    + coalesce((select sum(a.total_ttc_cents) from public.quote_amendments a
                where a.quote_id = q.id and a.status = 'signe'), 0)
    - app.retention_credits_cents(q.id)
  from public.quotes q
  where q.id = p_quote_id
$$;
revoke execute on function app.retention_base_cents(uuid) from public, anon, authenticated;

/**
 * Travaux TTC facturés à date pour un avancement (situationAmounts de @menao/core sans acomptes) :
 * lignes du devis × avancement de leur partie, ramenées à la base après remise ; plus-values des
 * avenants signés × avancement de leur partie ; moins-values en entier ; TVA arrondie par taux.
 */
create function app.situation_work_ttc_cents(p_quote_id uuid, p_progress jsonb)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  with lines as (
    select l.vat_rate_bp as rate, l.total_ht_cents::numeric as ht,
      coalesce((p_progress ->> coalesce(btrim(l.section), ''))::integer, 0) as pct
    from public.quote_lines l
    where l.quote_id = p_quote_id and not l.is_option
  ),
  per_rate as (
    select rate, sum(ht) as lines_ht, sum(ht * pct) as done from lines group by rate
  ),
  quote_part as (
    select (v ->> 'rateBp')::integer as rate,
      case when coalesce(r.lines_ht, 0) > 0
        then round(r.done * (v ->> 'baseHtCents')::numeric / (100 * r.lines_ht))::bigint
        else 0 end as base
    from public.quotes q
    cross join lateral jsonb_array_elements(q.vat_breakdown) v
    left join per_rate r on r.rate = (v ->> 'rateBp')::integer
    where q.id = p_quote_id
  ),
  am_part as (
    select l.vat_rate_bp::integer as rate,
      round(sum(l.total_ht_cents)::numeric
        * coalesce((p_progress ->> ('avenant:' || a.id::text))::integer, 0) / 100)::bigint as base
    from public.quote_amendments a
    join public.quote_amendment_lines l on l.amendment_id = a.id and l.direction = 'plus'
    where a.quote_id = p_quote_id and a.status = 'signe' and a.signed_at <= now()
    group by l.vat_rate_bp, a.id
  ),
  am_moins as (
    select l.vat_rate_bp::integer as rate, -sum(l.total_ht_cents)::bigint as base
    from public.quote_amendments a
    join public.quote_amendment_lines l on l.amendment_id = a.id and l.direction = 'moins'
    where a.quote_id = p_quote_id and a.status = 'signe' and a.signed_at <= now()
    group by 1
  ),
  cumul as (
    select rate, sum(base)::bigint as base from (
      select rate, base from quote_part
      union all select rate, base from am_part
      union all select rate, base from am_moins
    ) x
    group by rate
  )
  select coalesce(sum(greatest(base, 0) + greatest(round(base::numeric * rate / 10000)::bigint, 0)), 0)::bigint
  from cumul
$$;
revoke execute on function app.situation_work_ttc_cents(uuid, jsonb) from public, anon, authenticated;

/**
 * Retenue de la facture de solde (p_balance : son total TTC) : taux × total du chantier − retenues
 * déjà prises, jamais négative ni plus grande que le solde. 0 sans retenue sur le devis.
 */
create function app.balance_retention_cents(p_quote_id uuid, p_balance bigint)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case when q.retention_mode = 'retenue' then
      least(greatest(
        round(greatest(app.retention_base_cents(q.id), 0)::numeric * q.retention_percent / 100)::bigint
        - coalesce((select sum(i.retention_cents) from public.invoices i
                    where i.quote_id = q.id and i.kind in ('situation', 'solde')), 0),
        0), greatest(coalesce(p_balance, 0), 0))
    else 0 end
    from public.quotes q
    where q.id = p_quote_id
  ), 0)::bigint
$$;
revoke execute on function app.balance_retention_cents(uuid, bigint) from public, anon, authenticated;

/** Date de réception : PV signé du chantier, sinon la date saisie par l'artisan. */
create function app.retention_received_on(p_chantier_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select (r.signed_at at time zone 'Europe/Paris')::date from public.receptions r
     where r.chantier_id = p_chantier_id and r.status = 'signe' and r.signed_at is not null
     order by r.signed_at desc limit 1),
    (select cr.received_on from public.chantier_retentions cr where cr.chantier_id = p_chantier_id)
  )
$$;
revoke execute on function app.retention_received_on(uuid) from public, anon, authenticated;

-- Retenue figée à l'émission d'une situation ou du solde ; mention de la caution sur toutes les
-- factures du devis (sauf les avoirs). Sans option sur le devis : rien ne change.
create function app.invoice_retention()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.quotes;
  v_prev bigint;
  v_cumul bigint;
  v_ret bigint;
  v_base bigint;
  v_received date;
  v_retention jsonb;
begin
  if new.quote_id is null or new.kind = 'avoir' then
    return new;
  end if;
  select * into q from public.quotes where id = new.quote_id;
  if q.retention_mode = 'caution' then
    new.document := new.document || jsonb_build_object('invoice',
      coalesce(new.document -> 'invoice', '{}'::jsonb) || '{"retention": {"mode": "caution"}}'::jsonb);
    return new;
  end if;
  if q.retention_mode is distinct from 'retenue' or new.kind not in ('situation', 'solde') then
    return new;
  end if;
  select coalesce(sum(i.retention_cents), 0) into v_prev
  from public.invoices i where i.quote_id = q.id and i.kind in ('situation', 'solde');
  if new.kind = 'situation' then
    v_cumul := round(greatest(app.situation_work_ttc_cents(q.id, coalesce(new.document #> '{situation,progress}', '{}'::jsonb))
      - app.retention_credits_cents(q.id), 0)::numeric * q.retention_percent / 100)::bigint;
    v_ret := least(greatest(v_cumul - v_prev, 0), new.total_ttc_cents);
  else
    v_ret := app.balance_retention_cents(q.id, new.total_ttc_cents);
    v_base := app.retention_base_cents(q.id);
    v_received := app.retention_received_on(new.chantier_id);
  end if;
  new.retention_cents := v_ret;
  v_retention := jsonb_strip_nulls(jsonb_build_object(
    'mode', 'retenue',
    'percent', q.retention_percent,
    'cents', v_ret,
    'cumulative_cents', v_prev + v_ret,
    'final', new.kind = 'solde',
    'base_cents', v_base,
    'release_on', (v_received + interval '1 year')::date
  ));
  new.document := new.document || jsonb_build_object('invoice',
    coalesce(new.document -> 'invoice', '{}'::jsonb) || jsonb_build_object('retention', v_retention));
  if v_ret > 0 then
    insert into public.chantier_retentions (chantier_id, artisan_id, quote_id, percent)
    values (new.chantier_id, new.artisan_id, q.id, q.retention_percent)
    on conflict (chantier_id) do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function app.invoice_retention() from public, anon, authenticated;
create trigger invoices_retention
  before insert on public.invoices
  for each row execute function app.invoice_retention();

-- ---------------------------------------------------------------------------------------------
-- 3. Reste à facturer et somme due au solde
-- ---------------------------------------------------------------------------------------------
-- Reste à facturer (comme avant) : le paiement de la retenue n'y entre pas, la retenue de la
-- facture de solde est facturée (le solde payé en est net).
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

/** Somme due au solde : reste à facturer − retenue que la facture de solde prendra. */
create function app.balance_due_cents(p_quote_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select b.v - app.balance_retention_cents(p_quote_id, b.v)
  from (select app.quote_balance(p_quote_id) as v) b
$$;
revoke execute on function app.balance_due_cents(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. État de la retenue d'un chantier (une seule source pour les écrans, le lien et les relances)
-- ---------------------------------------------------------------------------------------------
/**
 * Retenue du devis signé : null sans option ; {mode: caution} ; ou la retenue : taux, retenu sur
 * les factures, retenue que prendra le solde, total, réception et libération, réclamation,
 * réserve, paiement, et l'état (en_cours, a_venir, liberable, reclamee, bloquee, payee).
 * `held_cents` : ce qui n'est pas encore dû (ni payé ni réclamé, ou bloqué).
 */
create function app.chantier_retention_of(p_chantier_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case q.retention_mode
    when 'caution' then jsonb_build_object('mode', 'caution')
    when 'retenue' then (
      select jsonb_build_object(
        'mode', 'retenue',
        'percent', q.retention_percent,
        'retained_cents', s.retained,
        'balance_retention_cents', s.pending,
        'total_cents', s.retained + s.pending,
        'target_cents', round(greatest(app.retention_base_cents(q.id), 0)::numeric * q.retention_percent / 100)::bigint,
        'received_on', s.received_on,
        'release_on', (s.received_on + interval '1 year')::date,
        'claimed_at', r.claimed_at,
        'reserve', case when r.reserve_at is not null then jsonb_build_object(
          'text', r.reserve_text, 'at', r.reserve_at, 'lifted_at', r.reserve_lifted_at) end,
        'paid_at', s.paid_at,
        'in_progress', s.in_progress,
        'held_cents', case when s.paid_at is null and (r.claimed_at is null
            or (r.reserve_at is not null and r.reserve_lifted_at is null))
          then s.retained + s.pending else 0 end,
        'state', case
          when s.paid_at is not null then 'payee'
          when r.reserve_at is not null and r.reserve_lifted_at is null then 'bloquee'
          when r.claimed_at is not null then 'reclamee'
          when (s.received_on + interval '1 year')::date <= (now() at time zone 'Europe/Paris')::date then 'liberable'
          when s.received_on is not null then 'a_venir'
          else 'en_cours' end
      )
      from (
        select
          coalesce((select sum(i.retention_cents) from public.invoices i
                    where i.quote_id = q.id and i.kind in ('situation', 'solde')), 0)::bigint as retained,
          case when exists (select 1 from public.invoices i where i.quote_id = q.id and i.kind = 'solde') then 0
            else app.balance_retention_cents(q.id, app.quote_balance(q.id)) end as pending,
          app.retention_received_on(c.id) as received_on,
          (select max(p.paid_at) from public.payments p
           where p.quote_id = q.id and p.kind::text = 'retenue' and p.status = 'paye') as paid_at,
          exists (select 1 from public.payments p
                  where p.quote_id = q.id and p.kind::text = 'retenue' and p.status = 'en_cours') as in_progress
      ) s
      left join public.chantier_retentions r on r.chantier_id = c.id
    )
  end
  from public.chantiers c
  join lateral (
    select q2.* from public.quotes q2
    where q2.chantier_id = c.id and q2.status = 'signe'
    order by q2.version desc
    limit 1
  ) q on true
  where c.id = p_chantier_id
$$;
revoke execute on function app.chantier_retention_of(uuid) from public, anon, authenticated;

/** Retenue encore à payer (règlement noté) : ce qui est retenu sur les factures, sinon 0. */
create function app.retention_unpaid_cents(p_chantier_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case when v ->> 'mode' = 'retenue' and v ->> 'state' <> 'payee'
    then (v ->> 'retained_cents')::bigint else 0 end
  from (select app.chantier_retention_of(p_chantier_id) as v) x
$$;
revoke execute on function app.retention_unpaid_cents(uuid) from public, anon, authenticated;

/** « Retenues de garantie » dans Argent : retenues pas encore payées, la plus proche d'abord. */
create function app.money_retentions(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(rv.v || jsonb_build_object(
      'chantier_id', c.id,
      'chantier', c.title,
      'client', coalesce(app.client_display_name(c.client_id),
        nullif(btrim(concat_ws(' ', cp.first_name, cp.last_name)), ''))
    ) order by rv.v ->> 'release_on' nulls last, c.title), '[]'::jsonb)
  from public.chantier_retentions r
  join public.chantiers c on c.id = r.chantier_id
  left join public.profiles cp on cp.user_id = c.particulier_id
  cross join lateral (select app.chantier_retention_of(c.id) as v) rv
  where r.artisan_id = p_artisan_id
    and rv.v ->> 'mode' = 'retenue'
    and rv.v ->> 'state' <> 'payee'
    and (rv.v ->> 'total_cents')::bigint > 0
$$;
revoke execute on function app.money_retentions(uuid) from public, anon, authenticated;

/** Retenues libérables pas encore réclamées (récapitulatif du soir). */
create function app.retentions_to_claim(p_artisan_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.chantier_retentions r
  cross join lateral (select app.chantier_retention_of(r.chantier_id) as v) rv
  where r.artisan_id = p_artisan_id and rv.v ->> 'state' = 'liberable'
$$;
revoke execute on function app.retentions_to_claim(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 5. Actions de l'artisan
-- ---------------------------------------------------------------------------------------------
/** Date de réception saisie (chantier sans PV signé) ; renvoie la date de libération. Patron. */
create function public.artisan_set_retention_reception(p_chantier_id uuid, p_received_on date)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  perform 1 from public.chantier_retentions where chantier_id = p_chantier_id and artisan_id = v_artisan for update;
  if not found then
    raise exception 'Retenue introuvable' using errcode = '42501';
  end if;
  if exists (select 1 from public.receptions r
             where r.chantier_id = p_chantier_id and r.status = 'signe' and r.signed_at is not null) then
    raise exception 'La date de réception est celle du procès-verbal signé' using errcode = '22023';
  end if;
  if p_received_on is null or p_received_on > v_today or p_received_on < v_today - 3650 then
    raise exception 'Date de réception invalide (pas dans le futur)' using errcode = '22023';
  end if;
  update public.chantier_retentions set received_on = p_received_on where chantier_id = p_chantier_id;
  return (p_received_on + interval '1 year')::date;
end;
$$;
revoke execute on function public.artisan_set_retention_reception(uuid, date) from public, anon;
grant execute on function public.artisan_set_retention_reception(uuid, date) to authenticated;

/**
 * « Réclamer » (à l'échéance, sans réserve en cours) : la retenue devient due ; le client reçoit
 * l'e-mail avec le lien pour payer (client du carnet) ou une notification (particulier). Rejoué :
 * rien de plus. Patron seulement.
 */
create function public.artisan_claim_retention(p_chantier_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  cr public.chantier_retentions;
  c public.chantiers;
  v jsonb;
  v_company text;
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select * into cr from public.chantier_retentions
  where chantier_id = p_chantier_id and artisan_id = v_artisan
  for update;
  if not found then
    raise exception 'Retenue introuvable' using errcode = '42501';
  end if;
  v := app.chantier_retention_of(p_chantier_id);
  case v ->> 'state'
    when 'reclamee' then
      return cr.claimed_at;
    when 'payee' then
      raise exception 'Cette retenue est déjà payée' using errcode = '22023';
    when 'bloquee' then
      raise exception 'Une réserve est signalée : levez-la avant de réclamer la retenue' using errcode = '22023';
    when 'liberable' then
      null;
    else
      raise exception 'La retenue n''est pas encore libérable' using errcode = '22023';
  end case;
  if (v ->> 'retained_cents')::bigint <= 0 then
    raise exception 'Rien n''est retenu sur ce chantier' using errcode = '22023';
  end if;
  update public.chantier_retentions set claimed_at = now() where chantier_id = p_chantier_id;
  select * into c from public.chantiers where id = p_chantier_id;
  select coalesce(a.nom_commercial, a.raison_sociale, app.artisan_display_name(a.id)) into v_company
  from public.artisans a where a.id = c.artisan_id;
  if c.particulier_id is not null then
    perform app.notify(c.particulier_id, 'paiement_relance', jsonb_build_object(
      'chantier_id', c.id,
      'titre', c.title,
      'artisan', v_company,
      'tranche', 'retenue',
      'montant', (v ->> 'retained_cents')::bigint
    ));
  else
    perform app.enqueue_client_money_email(c.id, 'retenue', jsonb_build_object(
      'artisan', v_company,
      'tranche', 'retenue',
      'montant', (v ->> 'retained_cents')::bigint,
      'echeance', v ->> 'release_on'
    ));
  end if;
  return now();
end;
$$;
revoke execute on function public.artisan_claim_retention(uuid) from public, anon;
grant execute on function public.artisan_claim_retention(uuid) to authenticated;

/** « Réserve levée » : la retenue redevient due (ou réclamable) ; le client est prévenu. Patron. */
create function public.artisan_lift_retention_reserve(p_chantier_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  cr public.chantier_retentions;
  c public.chantiers;
  v_company text;
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select * into cr from public.chantier_retentions
  where chantier_id = p_chantier_id and artisan_id = v_artisan
  for update;
  if not found then
    raise exception 'Retenue introuvable' using errcode = '42501';
  end if;
  if cr.reserve_lifted_at is not null then
    return cr.reserve_lifted_at;
  end if;
  if cr.reserve_at is null then
    raise exception 'Aucune réserve en cours' using errcode = '22023';
  end if;
  update public.chantier_retentions set reserve_lifted_at = now() where chantier_id = p_chantier_id;
  select * into c from public.chantiers where id = p_chantier_id;
  select coalesce(a.nom_commercial, a.raison_sociale, app.artisan_display_name(a.id)) into v_company
  from public.artisans a where a.id = c.artisan_id;
  if c.particulier_id is not null then
    perform app.notify(c.particulier_id, 'retenue_reserve_levee', jsonb_build_object(
      'chantier_id', c.id,
      'titre', c.title,
      'artisan', v_company
    ));
  else
    perform app.enqueue_client_money_email(c.id, 'reserve_levee', jsonb_build_object('artisan', v_company));
  end if;
  return now();
end;
$$;
revoke execute on function public.artisan_lift_retention_reserve(uuid) from public, anon;
grant execute on function public.artisan_lift_retention_reserve(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. Réserve signalée par le client
-- ---------------------------------------------------------------------------------------------
/** Réserve sur la retenue : bloquée, relances arrêtées, artisan prévenu. Une seule à la fois. */
create function app.report_retention_reserve(p_chantier_id uuid, p_text text, p_source text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text text := btrim(coalesce(p_text, ''));
  cr public.chantier_retentions;
  c public.chantiers;
  v jsonb;
begin
  if char_length(v_text) < 3 or char_length(v_text) > 1000 then
    raise exception 'Décrivez la réserve en quelques mots (1 000 caractères au plus)' using errcode = '22023';
  end if;
  select * into cr from public.chantier_retentions where chantier_id = p_chantier_id for update;
  if not found then
    raise exception 'Aucune retenue de garantie sur ce chantier' using errcode = '22023';
  end if;
  v := app.chantier_retention_of(p_chantier_id);
  if v ->> 'state' = 'payee' then
    raise exception 'La retenue de garantie est déjà payée' using errcode = '22023';
  end if;
  if v ->> 'state' = 'bloquee' then
    return cr.reserve_at;
  end if;
  update public.chantier_retentions set
    reserve_text = v_text, reserve_at = now(), reserve_source = p_source, reserve_lifted_at = null
  where chantier_id = p_chantier_id;
  select * into c from public.chantiers where id = p_chantier_id;
  perform app.notify(a.user_id, 'retenue_reserve'::public.notification_type, jsonb_build_object(
    'destinataire', 'artisan',
    'chantier_id', c.id,
    'titre', c.title,
    'client', coalesce(cp.first_name, app.client_display_name(c.client_id)),
    'reserve', v_text
  ))
  from public.artisans a
  left join public.profiles cp on cp.user_id = c.particulier_id
  where a.id = c.artisan_id;
  return now();
end;
$$;
revoke execute on function app.report_retention_reserve(uuid, text, text) from public, anon, authenticated;

/** « Signaler une réserve » depuis le lien (client du carnet, sans compte). */
create function public.client_report_retention_reserve(p_token text, p_text text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_chantier uuid := app.link_chantier_id(p_token);
begin
  if v_chantier is null then
    raise exception 'Lien introuvable' using errcode = '42501';
  end if;
  return app.report_retention_reserve(v_chantier, p_text, 'lien');
end;
$$;
revoke execute on function public.client_report_retention_reserve(text, text) from public;
grant execute on function public.client_report_retention_reserve(text, text) to anon, authenticated;

/** Même chose depuis l'espace du particulier, sur son chantier. */
create function public.particulier_report_retention_reserve(p_chantier_id uuid, p_text text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.chantiers c
                 where c.id = p_chantier_id and c.particulier_id = (select auth.uid())) then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  return app.report_retention_reserve(p_chantier_id, p_text, 'espace');
end;
$$;
revoke execute on function public.particulier_report_retention_reserve(uuid, text) from public, anon;
grant execute on function public.particulier_report_retention_reserve(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 7. Alertes à l'artisan : 30 jours avant l'échéance, puis le jour J (une fois chacune)
-- ---------------------------------------------------------------------------------------------
create function app.send_retention_alerts(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  v_release date;
  v_moment text;
  v_count integer := 0;
begin
  for r in
    select cr.chantier_id, cr.alert_j30_at, cr.alert_day_at, c.title, c.client_id, c.particulier_id,
      a.user_id, rv.v
    from public.chantier_retentions cr
    join public.chantiers c on c.id = cr.chantier_id
    join public.artisans a on a.id = cr.artisan_id
    cross join lateral (select app.chantier_retention_of(cr.chantier_id) as v) rv
    where cr.alert_day_at is null
      and rv.v ->> 'state' in ('a_venir', 'liberable')
      and (rv.v ->> 'total_cents')::bigint > 0
    for update of cr
  loop
    v_release := (r.v ->> 'release_on')::date;
    v_moment := case when v_today >= v_release then 'jour'
                     when v_today >= v_release - 30 and r.alert_j30_at is null then 'j30' end;
    continue when v_moment is null;
    perform app.notify(r.user_id, 'retenue_echeance'::public.notification_type, jsonb_build_object(
      'destinataire', 'artisan',
      'moment', v_moment,
      'chantier_id', r.chantier_id,
      'titre', r.title,
      'client', coalesce(app.client_display_name(r.client_id), (select nullif(btrim(concat_ws(' ',
        p.first_name, p.last_name)), '') from public.profiles p where p.user_id = r.particulier_id)),
      'montant', (r.v ->> 'total_cents')::bigint,
      'echeance', v_release
    ));
    if v_moment = 'jour' then
      update public.chantier_retentions set alert_day_at = p_now, alert_j30_at = coalesce(alert_j30_at, p_now)
      where chantier_id = r.chantier_id;
    else
      update public.chantier_retentions set alert_j30_at = p_now where chantier_id = r.chantier_id;
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke execute on function app.send_retention_alerts(timestamptz) from public, anon, authenticated;
select cron.schedule('menao-retenues-garantie', '15 6 * * *', 'select app.send_retention_alerts()');

-- Retenue payée par carte depuis le lien : reçu au client du carnet (pas de nouvelle facture).
create function app.retention_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status = 'paye' then
    return null;
  end if;
  if new.method = 'stripe' then
    perform app.enqueue_client_money_email(new.chantier_id, 'recu', jsonb_build_object(
      'tranche', 'retenue',
      'montant', new.amount_cents
    ));
  end if;
  return null;
end;
$$;
revoke execute on function app.retention_paid() from public, anon, authenticated;
create trigger payments_retention_paid
  after insert or update of status on public.payments
  for each row when (new.kind::text = 'retenue' and new.status = 'paye')
  execute function app.retention_paid();

-- Virement annoncé : aussi pour la retenue réclamée.
alter table public.transfer_notices
  drop constraint transfer_notices_due_key_check,
  drop constraint transfer_notices_kind_check;
alter table public.transfer_notices
  add constraint transfer_notices_due_key_check check (
    due_key ~ '^(acompte|demarrage|solde|retenue|(avenant|situation):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'),
  add constraint transfer_notices_kind_check check (
    kind in ('acompte', 'demarrage', 'solde', 'acompte_avenant', 'situation', 'retenue'));

-- ---------------------------------------------------------------------------------------------
-- 8. Fonctions existantes complétées en place (texte attendu vérifié, sinon la migration échoue)
-- ---------------------------------------------------------------------------------------------
do $do$
declare
  v_patch record;
  v_def text;
begin
  for v_patch in
    select * from (values
      -- « À encaisser » : situations nettes de leur retenue (0 sur une facture libre).
      ('app.money_open_items(uuid)',
       $a$i.total_ttc_cents - app.invoice_credited_cents(i.id)$a$,
       $b$i.total_ttc_cents - i.retention_cents - app.invoice_credited_cents(i.id)$b$,
       4),
      -- Solde : net de la retenue que la facture de solde prendra.
      ('app.money_open_items(uuid)',
       $a$app.quote_balance(q.id)$a$,
       $b$app.balance_due_cents(q.id)$b$,
       2),
      -- Retenue réclamée : due (lien, relances), sauf réserve en cours ou paiement en cours.
      ('app.money_open_items(uuid)',
       $a$    union all
    -- Facture libre à régler (lot 111 C2a)$a$,
       $b$    union all
    -- Retenue de garantie réclamée (lot 114) : due à l'échéance, une fois réclamée, sans réserve.
    select jsonb_build_object(
      'chantier_id', c.id,
      'chantier', c.title,
      'tranche', 'retenue',
      'montant_cents', (rv.v ->> 'retained_cents')::bigint,
      'depuis', r.claimed_at,
      'echeance', rv.v ->> 'release_on',
      'echec', coalesce((
        select p.status = 'echoue' from public.payments p
        where p.chantier_id = c.id and p.kind::text = 'retenue' order by p.created_at desc limit 1
      ), false)
    )
    from public.chantier_retentions r
    join public.chantiers c on c.id = r.chantier_id
    cross join lateral (select app.chantier_retention_of(c.id) as v) rv
    where r.artisan_id = p_artisan_id
      and rv.v ->> 'state' = 'reclamee'
      and not (rv.v ->> 'in_progress')::boolean
      and (rv.v ->> 'retained_cents')::bigint > 0
    union all
    -- Facture libre à régler (lot 111 C2a)$b$,
       1),
      -- Encaissé du mois : situations nettes de leur retenue.
      ('app.money_month(uuid, date)',
       $a$sum(i.total_ttc_cents - app.invoice_credited_cents(i.id))$a$,
       $b$sum(i.total_ttc_cents - i.retention_cents - app.invoice_credited_cents(i.id))$b$,
       1),
      -- Le paiement de la retenue n'a pas de facture (il solde celles déjà émises).
      ('app.money_paid_without_invoice(uuid, timestamp with time zone)',
       $a$    and not exists (select 1 from public.invoices i where i.payment_id = p.id)$a$,
       $b$    and p.kind::text <> 'retenue'
    and not exists (select 1 from public.invoices i where i.payment_id = p.id)$b$,
       1),
      ('app.create_payment_invoice(uuid)',
       $a$  select * into q from public.quotes where id = p.quote_id;
$a$,
       $b$  select * into q from public.quotes where id = p.quote_id;
  -- Retenue de garantie payée (lot 114) : pas de nouvelle facture.
  if p.kind::text = 'retenue' then
    return null;
  end if;
$b$,
       1),
      -- Facture de solde : son total moins sa retenue est ce qui a été encaissé.
      ('app.create_payment_invoice(uuid)',
       $a$  if v_ht + v_tva <> p.amount_cents then$a$,
       $b$  if v_ht + v_tva - (case when p.kind = 'solde' then app.balance_retention_cents(q.id, v_ht + v_tva) else 0 end)
      <> p.amount_cents then$b$,
       1),
      ('public.particulier_start_balance(uuid)',
       $a$v_amount := app.quote_balance(q.id);$a$,
       $b$v_amount := app.balance_due_cents(q.id);$b$,
       1),
      ('public.artisan_record_settlement(uuid, uuid, public.payment_kind, text, date, text, uuid)',
       $a$    v_amount := app.quote_balance(q.id);$a$,
       $b$    v_amount := app.balance_due_cents(q.id);$b$,
       1),
      -- Retenue reçue (virement confirmé, chèque…) : ce qui est retenu sur les factures.
      ('public.artisan_record_settlement(uuid, uuid, public.payment_kind, text, date, text, uuid)',
       $a$  else
    if c.status <> 'receptionne' then$a$,
       $b$  elsif p_kind::text = 'retenue' then
    v_amount := app.retention_unpaid_cents(c.id);
  else
    if c.status <> 'receptionne' then$b$,
       1),
      -- Argent du chantier : la retenue à part ; situations encaissées nettes de leur retenue.
      ('app.chantier_money_summary_of(uuid)',
       $a$'quote_numero', q.numero,$a$,
       $b$'quote_numero', q.numero,
    'retention', app.chantier_retention_of(c.id),$b$,
       1),
      ('app.chantier_money_summary_of(uuid)',
       $a$select sum(i.total_ttc_cents) from public.invoices i$a$,
       $b$select sum(i.total_ttc_cents - i.retention_cents) from public.invoices i$b$,
       1),
      ('app.chantier_money_summary_of(uuid)',
       $a$'credited_invoice_id', i.credited_invoice_id,$a$,
       $b$'credited_invoice_id', i.credited_invoice_id,
        'retention_cents', i.retention_cents,$b$,
       1),
      -- Page de remerciement : la retenue pas encore due n'est pas « reste à payer ».
      ('public.client_link_receipt(text, uuid)',
       $a$- (s.summary ->> 'collected_cents')::bigint)$a$,
       $b$- (s.summary ->> 'collected_cents')::bigint
      - coalesce((s.summary #>> '{retention,held_cents}')::bigint, 0))$b$,
       1),
      -- Lien : la retenue (réserve possible, échéance).
      ('app.chantier_pay_view(uuid)',
       $a$    'card', a.stripe_account_id is not null$a$,
       $b$    'retention', app.chantier_retention_of(c.id),
    'card', a.stripe_account_id is not null$b$,
       1),
      -- E-mail de la situation : le net à payer.
      ('app.email_client_invoice()',
       $a$'montant', new.total_ttc_cents - app.invoice_credited_cents(new.id),$a$,
       $b$'montant', new.total_ttc_cents - new.retention_cents - app.invoice_credited_cents(new.id),$b$,
       1),
      ('public.my_money_overview(timestamp with time zone)',
       $a$    'virements_annonces', app.money_transfer_notices(a.id),$a$,
       $b$    'virements_annonces', app.money_transfer_notices(a.id),
    -- Lot 114 (ADR 0492) : retenues de garantie, à part de ce qui est à encaisser.
    'retenues', app.money_retentions(a.id),$b$,
       1),
      ('app.share_notification_with_team()',
       $a$'virement_annonce', 'situation_payee'$a$,
       $b$'virement_annonce', 'situation_payee', 'retenue_echeance', 'retenue_reserve'$b$,
       1),
      ('app.recap_pending(uuid, timestamp with time zone)',
       $a$    'a_encaisser', jsonb_array_length(o.items),$a$,
       $b$    'retenues', app.retentions_to_claim(p_artisan_id),
    'a_encaisser', jsonb_array_length(o.items),$b$,
       1),
      -- Document du devis : l'option, et la retenue prévue (sur le devis, hors avenants).
      ('app.quote_live_document(uuid)',
       $a$    -- Remise du devis (lot 111), seulement quand il y en a une.$a$,
       $b$    -- Retenue de garantie (lot 114), seulement quand l'option est prise.
    || case when q.retention_mode is not null then jsonb_build_object('retention', jsonb_strip_nulls(
         jsonb_build_object('mode', q.retention_mode, 'percent', q.retention_percent,
           'amount_cents', case when q.retention_mode = 'retenue'
             then round(q.total_ttc_cents::numeric * q.retention_percent / 100)::bigint end)))
       else '{}'::jsonb end
    -- Remise du devis (lot 111), seulement quand il y en a une.$b$,
       1),
      -- Nouvelle version du devis : l'option est reprise.
      ('app.request_quote_revision(uuid, text, text)',
       $a$discount_amount_cents = q.discount_amount_cents, note = q.note$a$,
       $b$discount_amount_cents = q.discount_amount_cents, note = q.note,
    retention_mode = q.retention_mode, retention_percent = q.retention_percent$b$,
       1),
      ('public.artisan_renew_quote(uuid)',
       $a$discount_amount_cents = q.discount_amount_cents, note = q.note$a$,
       $b$discount_amount_cents = q.discount_amount_cents, note = q.note,
    retention_mode = q.retention_mode, retention_percent = q.retention_percent$b$,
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
