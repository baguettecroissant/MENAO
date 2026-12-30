-- Manon tient l'entreprise (F-486, ADR 0647) : trésorerie sur 90 jours, marge qui fond, bilan de fin
-- de chantier, conseil du mois, trous du planning, prix comparés des fournisseurs. La base ne donne
-- que des faits ; les calculs et les mots sont dans packages/core. Le patron seul les voit.

-- ---------------------------------------------------------------------------
-- 1. Solde et charges, donnés par l'artisan
-- ---------------------------------------------------------------------------
create table public.artisan_cash (
  artisan_id uuid primary key references public.artisans (id) on delete cascade,
  -- Peut être négatif : un découvert.
  balance_cents bigint not null check (balance_cents between -1000000000 and 1000000000),
  balance_on date not null default ((now() at time zone 'Europe/Paris')::date),
  updated_at timestamptz not null default now()
);
create table public.artisan_cash_costs (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  position smallint not null check (position between 1 and 30),
  label text not null check (char_length(btrim(label)) between 1 and 60),
  amount_cents bigint not null check (amount_cents between 1 and 1000000000),
  rhythm text not null check (rhythm in ('mois', 'trimestre', 'an', 'une_fois')),
  -- Prochaine échéance.
  due_on date not null,
  unique (artisan_id, position)
);

alter table public.artisan_cash enable row level security;
alter table public.artisan_cash_costs enable row level security;
create policy artisan_cash_select on public.artisan_cash for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()));
create policy artisan_cash_costs_select on public.artisan_cash_costs for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()));
revoke all on public.artisan_cash, public.artisan_cash_costs from anon, authenticated;
grant select on public.artisan_cash, public.artisan_cash_costs to authenticated;

-- Solde seul (`p_costs` null : charges gardées), ou tout d'un coup.
create function public.save_my_cash(p_balance_cents bigint, p_costs jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_owner();
begin
  insert into public.artisan_cash (artisan_id, balance_cents) values (v_artisan, p_balance_cents)
  on conflict (artisan_id) do update set balance_cents = excluded.balance_cents,
    balance_on = (now() at time zone 'Europe/Paris')::date, updated_at = now();
  if p_costs is null then
    return;
  end if;
  if jsonb_typeof(p_costs) <> 'array' or jsonb_array_length(p_costs) > 30 then
    raise exception 'Trente charges au plus' using errcode = '22023';
  end if;
  delete from public.artisan_cash_costs where artisan_id = v_artisan;
  insert into public.artisan_cash_costs (artisan_id, position, label, amount_cents, rhythm, due_on)
  select v_artisan, x.n, btrim(x.c ->> 'libelle'), (x.c ->> 'montant_cents')::bigint, x.c ->> 'rythme', (x.c ->> 'le')::date
  from jsonb_array_elements(p_costs) with ordinality as x (c, n);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Les faits
-- ---------------------------------------------------------------------------
create function app.artisan_sees_margins(p_artisan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((app.artisan_agents(p_artisan) -> 'agents' ->> 'comptable_avance')::boolean, false)
$$;

-- Dernier devis signé d'un chantier.
create function app.signed_quote_id(p_chantier uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select q.id from public.quotes q where q.chantier_id = p_chantier and q.status = 'signe' order by q.version desc limit 1
$$;

-- A bougé depuis que le solde a été donné : les jours d'après, et le jour même ce qui a été noté après.
create function app.cash_moved(p_on date, p_noted timestamptz, p_cash public.artisan_cash) returns boolean
language sql immutable set search_path = '' as $$
  select p_on > p_cash.balance_on or (p_on = p_cash.balance_on and p_noted > p_cash.updated_at)
$$;

create function app.cash_facts(p_artisan uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with cash as (select * from public.artisan_cash x where x.artisan_id = p_artisan),
  -- Signés, pas encore réceptionnés : après la réception, le solde est déjà « à encaisser ».
  signes as (
    select c.id, c.title, c.status, c.start_at, q.id as quote_id, q.duration_days, q.payment_schedule,
      app.assistant_client_name(c) as client
    from public.chantiers c
    join public.quotes q on q.id = app.signed_quote_id(c.id)
    where c.artisan_id = p_artisan
      and c.status in ('devis_signe', 'acompte_paye', 'planifie', 'en_cours', 'travaux_termines', 'reserves_a_lever')
  ),
  tranches as (
    select s.*,
      (select coalesce(sum((t ->> 'amount_cents')::bigint), 0) from jsonb_array_elements(s.payment_schedule) t
        where t ->> 'trigger' = 'signature' and not exists (select 1 from public.payments p
          where p.quote_id = s.quote_id and p.kind = 'acompte' and p.status = 'paye')) as acompte,
      (select coalesce(sum((t ->> 'amount_cents')::bigint), 0) from jsonb_array_elements(s.payment_schedule) t
        where t ->> 'trigger' = 'demarrage' and not exists (select 1 from public.payments p
          where p.quote_id = s.quote_id and p.kind = 'demarrage' and p.status = 'paye')) as demarrage,
      (select coalesce(sum(app.amendment_deposit_cents(a.total_ttc_cents, a.payment_mode, a.deposit_percent)), 0)
        from public.quote_amendments a where a.quote_id = s.quote_id and a.status = 'signe'
          and not exists (select 1 from public.payments p where p.amendment_id = a.id and p.status = 'paye')) as avenants,
      (select min(w.starts_at) from public.chantier_work_slots w where w.chantier_id = s.id) as premier,
      (select max(w.ends_at) from public.chantier_work_slots w where w.chantier_id = s.id) as dernier,
      (select max(e.created_at) from public.chantier_events e where e.chantier_id = s.id and e.to_status = 'en_cours') as commence
    from signes s
  )
  select jsonb_build_object(
    'inclus', app.artisan_sees_margins(p_artisan),
    'solde_cents', (select balance_cents from cash),
    'solde_le', (select balance_on from cash),
    'charges', coalesce((select jsonb_agg(jsonb_build_object('libelle', k.label, 'montant_cents', k.amount_cents,
        'rythme', k.rhythm, 'le', k.due_on) order by k.position)
      from public.artisan_cash_costs k where k.artisan_id = p_artisan), '[]'::jsonb),
    -- Bougé depuis le jour du solde : reçu, factures réglées à part, dépenses payées.
    'recu_cents', coalesce((select sum(p.amount_cents) from public.payments p, cash
        where p.artisan_id = p_artisan and p.status = 'paye'
          and app.cash_moved((p.paid_at at time zone 'Europe/Paris')::date, greatest(p.paid_at, p.created_at), cash)), 0)
      + coalesce((select sum(greatest(i.total_ttc_cents - i.retention_cents - app.invoice_credited_cents(i.id), 0)) from public.invoices i, cash
        where i.artisan_id = p_artisan and i.kind in ('libre', 'situation') and i.payment_id is null
          and app.cash_moved(i.paid_on, i.updated_at, cash)), 0),
    'paye_cents', coalesce((select sum(e.total_ttc_cents) from public.expenses e, cash
      where e.artisan_id = p_artisan
        -- Un ticket est payé quand on le reçoit, coché ou non.
        and app.cash_moved(coalesce(e.paid_on, case when e.kind = 'ticket' then e.issued_on end), e.updated_at, cash)), 0),
    'a_encaisser', coalesce((select jsonb_agg(o.x || case when o.x ? 'client' or not o.x ? 'chantier_id' then '{}'::jsonb
        else jsonb_build_object('client', (select app.assistant_client_name(c) from public.chantiers c
          where c.id = (o.x ->> 'chantier_id')::uuid)) end)
      from jsonb_array_elements(app.money_open_items(p_artisan)) as o (x)), '[]'::jsonb),
    'signes', coalesce((select jsonb_agg(jsonb_build_object('chantier_id', t.id, 'chantier', t.title, 'client', t.client,
        'debut', (coalesce(least(t.start_at, t.premier), t.commence) at time zone 'Europe/Paris')::date,
        'fin', coalesce((t.dernier at time zone 'Europe/Paris')::date,
          -- Durée du devis en jours ouvrés.
          (coalesce(t.start_at, t.commence) at time zone 'Europe/Paris')::date + ((coalesce(t.duration_days, 1) - 1) * 7 / 5)),
        -- Commencé : le paiement au démarrage est déjà « à encaisser ».
        'demarrage_cents', case when t.status in ('devis_signe', 'acompte_paye', 'planifie') then t.demarrage else 0 end,
        'solde_cents', greatest(app.balance_due_cents(t.quote_id) - t.acompte - t.demarrage - t.avenants, 0),
        'termine', t.status in ('travaux_termines', 'reserves_a_lever')))
      from tranches t), '[]'::jsonb),
    'fournisseurs', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'fournisseur', coalesce(e.supplier_name, e.title),
        'montant_cents', e.total_ttc_cents, 'echeance', e.due_on, 'le', e.issued_on) order by e.due_on nulls last)
      from public.expenses e where e.artisan_id = p_artisan and e.paid_on is null and e.kind <> 'ticket'), '[]'::jsonb),
    'devis', coalesce((select jsonb_agg(jsonb_build_object('chantier_id', c.id, 'chantier', c.title,
        'client', app.assistant_client_name(c), 'montant_cents', q.total_ttc_cents))
      from public.quotes q join public.chantiers c on c.id = q.chantier_id
      where q.artisan_id = p_artisan and q.status = 'envoye' and c.status = 'devis_envoye'
        and q.valid_until >= (now() at time zone 'Europe/Paris')::date), '[]'::jsonb))
$$;

-- Chantiers signés, un an en arrière, avec ce qu'ils ont coûté et duré.
create function app.review_facts(p_artisan uuid, p_chantier uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'inclus', app.artisan_sees_margins(p_artisan),
    'chantiers', coalesce((select jsonb_agg(x.j order by x.le desc nulls last) from (
      select q.signed_at as le, jsonb_build_object(
        'chantier_id', c.id, 'titre', c.title, 'client', app.assistant_client_name(c), 'statut', c.status,
        'metier', (select pr.trade_code from public.projects pr where pr.id = c.project_id),
        'signe_le', q.signed_at, 'fini_le', f.fini,
        'signe_ht_cents', q.total_ht_cents + coalesce((select sum(a.total_ht_cents) from public.quote_amendments a
          where a.quote_id = q.id and a.status = 'signe'), 0),
        'depenses_ht_cents', coalesce(e.total, 0), 'depenses', coalesce(e.pieces, 0),
        'achats_prevus_cents', (select sum(round(k.unit_cost_cents::numeric * l.quantity_milli / 1000))::bigint
          from public.quote_line_costs k join public.quote_lines l on l.quote_id = k.quote_id and l.position = k.position
          where k.quote_id = q.id and k.unit_cost_cents is not null and l.type <> 'main_oeuvre' and not l.is_option),
        'jours_prevus', q.duration_days,
        -- Jours de l'agenda déjà passés.
        'jours_travailles', (select count(distinct (w.starts_at at time zone 'Europe/Paris')::date)
          from public.chantier_work_slots w where w.chantier_id = c.id and w.starts_at < now())) as j
      from public.chantiers c
      join public.quotes q on q.id = app.signed_quote_id(c.id)
      left join lateral (select sum(d.total_ht_cents) as total, count(*) as pieces from public.expenses d
        where d.chantier_id = c.id and d.artisan_id = c.artisan_id) e on true
      left join lateral (select max(v.created_at) as fini from public.chantier_events v
        where v.chantier_id = c.id and v.to_status in ('travaux_termines', 'receptionne')) f on true
      where c.artisan_id = p_artisan and c.status <> 'annule'
        and (case when p_chantier is null then f.fini > now() - interval '365 days'
              and c.status in ('travaux_termines', 'receptionne', 'cloture') else c.id = p_chantier end)
      order by q.signed_at desc nulls last limit 100) x), '[]'::jsonb),
    'devis', (select jsonb_build_object('repondus', count(*), 'signes', count(*) filter (where d.signe))
      from (select bool_or(q.status = 'signe') as signe from public.quotes q
        where q.artisan_id = p_artisan and q.sent_at > now() - interval '365 days'
        group by q.chantier_id
        having bool_or(q.status in ('signe', 'refuse')) or max(q.valid_until) < current_date) d))
$$;

-- Lignes lues sur les factures des fournisseurs, un an en arrière.
create function app.supplier_lines(p_artisan uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j), '[]'::jsonb) from (
    select jsonb_build_object('designation', l.designation, 'reference', l.reference, 'unite', l.unit,
      'quantite_milli', l.quantity_milli, 'prix_cents', l.unit_price_ht_cents, 'fournisseur', e.supplier_name,
      'le', e.issued_on) as j
    from public.expense_lines l join public.expenses e on e.id = l.expense_id
    where e.artisan_id = p_artisan and e.issued_on > current_date - 365
      and l.unit_price_ht_cents > 0 and e.supplier_name is not null
    order by e.issued_on desc limit 3000) x
$$;

-- De quoi remplir les trous du planning : signés sans date, puis devis en attente.
create function app.fill_facts(p_artisan uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'agenda', app.assistant_agenda_rows(p_artisan),
    'a_planifier', coalesce((select jsonb_agg(jsonb_build_object('chantier_id', c.id, 'titre', c.title,
        'client', app.assistant_client_name(c), 'ville', c.ville_nom, 'code_postal', c.code_postal,
        'jours', q.duration_days, 'total_ttc_cents', q.total_ttc_cents, 'attend_acompte', c.status = 'devis_signe'
          and exists (select 1 from jsonb_array_elements(q.payment_schedule) t
            where t ->> 'trigger' = 'signature' and (t ->> 'amount_cents')::bigint > 0)))
      from public.chantiers c join public.quotes q on q.id = app.signed_quote_id(c.id)
      where c.artisan_id = p_artisan and c.status in ('devis_signe', 'acompte_paye', 'planifie') and c.start_at is null
        and not exists (select 1 from public.chantier_work_slots w where w.chantier_id = c.id)), '[]'::jsonb),
    'devis', coalesce((select jsonb_agg(jsonb_build_object('chantier_id', c.id, 'titre', c.title,
        'client', app.assistant_client_name(c), 'ville', c.ville_nom, 'code_postal', c.code_postal,
        'jours', q.duration_days, 'total_ttc_cents', q.total_ttc_cents))
      from public.quotes q join public.chantiers c on c.id = q.chantier_id
      where q.artisan_id = p_artisan and q.status = 'envoye' and c.status = 'devis_envoye'
        and q.valid_until >= current_date), '[]'::jsonb))
$$;

-- Lectures du patron ; `null` pour les autres.
create function public.my_cash_facts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.cash_facts(x.id) from (select app.my_owned_artisan_id() as id) x where x.id is not null
$$;
create function public.my_review_facts(p_chantier_id uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.review_facts(x.id, p_chantier_id) from (select app.my_owned_artisan_id() as id) x where x.id is not null
$$;
create function public.my_supplier_lines() returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.supplier_lines(x.id) from (select app.my_owned_artisan_id() as id) x where x.id is not null
$$;
create function public.my_fill_facts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.fill_facts(x.id) from (select app.my_owned_artisan_id() as id) x where x.id is not null
$$;

-- ---------------------------------------------------------------------------
-- 3. Ce qu'elle surveille, dans la même pile que le reste
-- ---------------------------------------------------------------------------
alter table public.assistant_preparations drop constraint assistant_preparations_geste_check;
alter table public.assistant_preparations add constraint assistant_preparations_geste_check
  check (geste in ('creneaux', 'reponse', 'relance', 'rappel', 'nouvelles', 'devis',
    'tresorerie', 'marge', 'bilan', 'conseil', 'trous'));
-- Un conseil se lit : rien ne part.
alter table public.assistant_preparations add constraint assistant_preparations_watch_check
  check (geste not in ('tresorerie', 'marge', 'bilan', 'conseil', 'trous')
    or (statut not in ('programmee', 'partie') and not autonome));

create function app.assistant_watches(p_geste text) returns boolean
language sql immutable set search_path = '' as $$
  select p_geste in ('tresorerie', 'marge', 'bilan', 'conseil', 'trous')
$$;

-- Encore utile ? Un conseil d'il y a deux semaines ne l'est plus.
create function app.assistant_watch_good(p public.assistant_preparations, p_now timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p.geste
    when 'marge' then exists (select 1 from public.chantiers c where c.id = p.chantier_id and c.artisan_id = p.artisan_id
      and c.status in ('devis_signe', 'acompte_paye', 'planifie', 'en_cours', 'travaux_termines', 'reserves_a_lever'))
    when 'bilan' then p.created_at > p_now - interval '30 days'
    when 'conseil' then p.created_at > p_now - interval '20 days'
    else p.created_at > p_now - interval '6 days'
  end
$$;

do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('app.assistant_still_good(public.assistant_preparations, timestamptz)'::regprocedure);
  v_new text;
begin
  v_new := pg_catalog.replace(v_def, 'select case p.geste',
    'select case when app.assistant_watches(p.geste) then app.assistant_watch_good(p, p_now) else case p.geste');
  v_new := pg_catalog.regexp_replace(v_new, '\n  end\n', E'\n  end end\n');
  if v_new = v_def or v_new !~ 'end end' then
    raise exception 'assistant_still_good : ligne de repère introuvable';
  end if;
  execute v_new;
  -- L'argent passe avant les relances ; le reste se lit à la fin.
  v_def := pg_catalog.pg_get_functiondef('public.my_assistant_board()'::regprocedure);
  v_new := pg_catalog.replace(v_def, $a$array['reponse', 'creneaux', 'rappel', 'nouvelles', 'relance', 'devis']$a$,
    $a$array['reponse', 'creneaux', 'rappel', 'nouvelles', 'marge', 'tresorerie', 'relance', 'devis', 'trous', 'bilan', 'conseil']$a$);
  if v_new = v_def then
    raise exception 'my_assistant_board : ligne de repère introuvable';
  end if;
  execute v_new;
end;
$do$;

create function app.assistant_watch_context(p public.assistant_preparations) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('geste', p.geste, 'chantier_id', p.chantier_id, 'bonne', app.assistant_still_good(p, now()))
    || case p.geste
      when 'tresorerie' then jsonb_build_object('faits', app.cash_facts(p.artisan_id))
      when 'trous' then jsonb_build_object('faits', app.fill_facts(p.artisan_id))
      when 'conseil' then jsonb_build_object('faits', app.review_facts(p.artisan_id),
        'lignes', app.supplier_lines(p.artisan_id))
      else jsonb_build_object('faits', app.review_facts(p.artisan_id, p.chantier_id))
    end
$$;
create or replace function public.assistant_prepare_context(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when app.assistant_watches(p.geste) then app.assistant_watch_context(p) else app.assistant_context(p) end
  from public.assistant_preparations p where p.id = p_id
$$;

-- Déjà dit : pas deux fois pour la même chose dans la période.
create function app.assistant_said(p_artisan uuid, p_source text, p_since timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assistant_preparations p
    where p.artisan_id = p_artisan and p.source = p_source and p.created_at > p_since
      and (p.statut <> 'perimee' or p.view ? 'titre'))
$$;

-- Une dépense arrive sur un chantier : elle regarde si la marge tient. Jamais au prix de la dépense.
create function app.assistant_watch_expense() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.chantier_id is null or (tg_op = 'UPDATE' and new.chantier_id is not distinct from old.chantier_id
    and new.total_ht_cents = old.total_ht_cents) then
    return new;
  end if;
  begin
    if app.artisan_sees_margins(new.artisan_id)
      and not app.assistant_said(new.artisan_id, 'marge:' || new.chantier_id, now() - interval '14 days')
      and exists (select 1 from public.chantiers c where c.id = new.chantier_id and c.artisan_id = new.artisan_id
        and c.status in ('devis_signe', 'acompte_paye', 'planifie', 'en_cours', 'travaux_termines', 'reserves_a_lever')) then
      -- Quelques minutes : plusieurs tickets arrivent souvent ensemble.
      perform app.assistant_prepare(new.artisan_id, 'marge', 'marge:' || new.chantier_id, now() + interval '5 minutes',
        null, new.chantier_id);
    end if;
  exception when others then
    raise warning 'assistant_watch_expense : %', sqlstate;
  end;
  return new;
end;
$$;
create trigger expenses_assistant_watch after insert or update of chantier_id, total_ht_cents on public.expenses
  for each row execute function app.assistant_watch_expense();

-- Le matin des jours ouvrés : bilans, trésorerie et trous du lundi, conseil du début de mois.
create function app.assistant_watch_sweep(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_local timestamp := p_now at time zone 'Europe/Paris';
  v_today date := v_local::date;
  v_monday boolean := extract(isodow from v_local) = 1;
  v_count integer := 0;
  r record;
begin
  if extract(isodow from v_local) > 5 or v_local::time not between time '07:00' and time '12:00' then
    return 0;
  end if;
  for r in
    select a.id, app.artisan_sees_margins(a.id) as marges from public.artisans a
    where a.status = 'valide' and app.assistant_prepares(a.id)
  loop
    if r.marges then
      -- Trois jours après la réception : les dernières factures sont là.
      insert into public.assistant_preparations (artisan_id, user_id, geste, source, chantier_id)
      select c.artisan_id, a.user_id, 'bilan', 'bilan:' || c.id, c.id
      from public.chantiers c join public.artisans a on a.id = c.artisan_id
      where c.artisan_id = r.id and c.status in ('receptionne', 'cloture') and app.signed_quote_id(c.id) is not null
        and exists (select 1 from public.chantier_events e where e.chantier_id = c.id and e.to_status = 'receptionne'
          and e.created_at between p_now - interval '21 days' and p_now - interval '3 days')
        -- Sans achat rattaché, elle s'est tue : elle regarde de nouveau le lendemain, les factures arrivent.
        and not exists (select 1 from public.assistant_preparations p where p.source = 'bilan:' || c.id and p.artisan_id = c.artisan_id
          and (p.statut <> 'perimee' or coalesce(p.view ? 'titre', false) or p.created_at > p_now - interval '20 hours'))
      order by c.updated_at desc limit 3
      on conflict do nothing;
      -- Regardée chaque matin, dite une fois par semaine au plus.
      if exists (select 1 from public.artisan_cash k where k.artisan_id = r.id)
        and not exists (select 1 from public.assistant_preparations p where p.artisan_id = r.id
          and p.source = 'tresorerie' and p.created_at > p_now - interval '20 hours')
        and not app.assistant_said(r.id, 'tresorerie', p_now - interval '7 days') then
        perform app.assistant_prepare(r.id, 'tresorerie', 'tresorerie', p_now);
        v_count := v_count + 1;
      end if;
      if extract(day from v_today) <= 7
        and not exists (select 1 from public.assistant_preparations p where p.artisan_id = r.id
          and p.source = 'conseil:' || to_char(v_today, 'YYYY-MM')) then
        perform app.assistant_prepare(r.id, 'conseil', 'conseil:' || to_char(v_today, 'YYYY-MM'), p_now);
        v_count := v_count + 1;
      end if;
    end if;
    if v_monday and not exists (select 1 from public.assistant_preparations p where p.artisan_id = r.id
      and p.source = 'trous:' || v_today) then
      perform app.assistant_prepare(r.id, 'trous', 'trous:' || v_today, p_now);
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;
select cron.schedule('menao-manon-veille', '22 * * * *', 'select app.assistant_watch_sweep()');

-- ---------------------------------------------------------------------------
-- 4. Droits
-- ---------------------------------------------------------------------------
revoke all on function app.artisan_sees_margins(uuid), app.signed_quote_id(uuid), app.cash_moved(date, timestamptz, public.artisan_cash), app.cash_facts(uuid),
  app.review_facts(uuid, uuid), app.supplier_lines(uuid), app.fill_facts(uuid), app.assistant_watches(text),
  app.assistant_watch_good(public.assistant_preparations, timestamptz),
  app.assistant_watch_context(public.assistant_preparations), app.assistant_said(uuid, text, timestamptz),
  app.assistant_watch_expense(), app.assistant_watch_sweep(timestamptz) from public, anon, authenticated;
revoke all on function public.save_my_cash(bigint, jsonb), public.my_cash_facts(), public.my_review_facts(uuid),
  public.my_supplier_lines(), public.my_fill_facts() from public, anon;
grant execute on function public.save_my_cash(bigint, jsonb), public.my_cash_facts(), public.my_review_facts(uuid),
  public.my_supplier_lines(), public.my_fill_facts() to authenticated;
