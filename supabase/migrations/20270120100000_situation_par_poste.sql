-- F-416 (ADR 0585) : facture de situation poste par poste. L'avancement d'un poste a la clé
-- « ligne:<rang dans le devis> » ; sans elle, rien ne change : l'avancement reste celui de la partie.

/** Avancement cumulé d'un poste : le sien, sinon celui de sa partie (@menao/core situationLinePercent). */
create function app.situation_line_percent(p_progress jsonb, p_position integer, p_section text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce((p_progress ->> ('ligne:' || p_position))::integer,
    (p_progress ->> coalesce(btrim(p_section), ''))::integer, 0)
$$;
revoke execute on function app.situation_line_percent(jsonb, integer, text) from public, anon, authenticated;

/** Fait d'une ligne, en centièmes de centime ; poste par poste, d'abord arrondi au centime. */
create function app.situation_done(p_ht_cents bigint, p_percent integer, p_by_line boolean)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when p_by_line then round(p_ht_cents::numeric * p_percent / 100) * 100
    else p_ht_cents::numeric * p_percent end
$$;
revoke execute on function app.situation_done(bigint, integer, boolean) from public, anon, authenticated;

/** Dit au site que la base accepte un avancement poste par poste. */
create function public.situation_by_line()
returns boolean
language sql
immutable
set search_path = ''
as $$ select true $$;
revoke execute on function public.situation_by_line() from public, anon;
grant execute on function public.situation_by_line() to authenticated;

-- Retenue de garantie : même base que la facture (reprise de 20261223090000).
create or replace function app.situation_work_ttc_cents(p_quote_id uuid, p_progress jsonb)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  with lines as (
    select l.vat_rate_bp as rate, l.total_ht_cents::numeric as ht,
      app.situation_done(l.total_ht_cents, app.situation_line_percent(p_progress, l.position, l.section),
        exists (select 1 from jsonb_object_keys(p_progress) k where k like 'ligne:%')) as done
    from public.quote_lines l
    where l.quote_id = p_quote_id and not l.is_option
  ),
  per_rate as (
    select rate, sum(ht) as lines_ht, sum(done) as done from lines group by rate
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

-- Émission d'une situation (reprise de 20261220090000).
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
  v_by_line boolean;
  v_key text;
  v_amendment boolean;
  v_line record;
  v_line_key text;
  v_line_before integer;
  v_line_pct integer;
  v_line_ht numeric;
  v_line_done numeric;
  v_lines jsonb := '[]'::jsonb;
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
  -- Poste par poste (F-416) : dès qu'un poste a son propre avancement (clé « ligne:<rang> »), et
  -- pour toutes les situations suivantes du devis.
  v_by_line := exists (select 1 from jsonb_object_keys(v_prev || p_progress) k where k like 'ligne:%');

  -- Parties du devis (options exclues), puis une par avenant signé avec des plus-values (clé
  -- « avenant:<id> », lot 112 F2) ; avancement de chacune : jamais en baisse, 0 à 100 %.
  for v_key, v_amendment in
    select k, g = 1 from (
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
    if v_by_line and not v_amendment then
      v_line_ht := 0;
      v_line_done := 0;
      for v_line in
        select l.position, l.total_ht_cents as ht from public.quote_lines l
        where l.quote_id = q.id and not l.is_option and l.total_ht_cents > 0
          and coalesce(btrim(l.section), '') = v_key
        order by l.position
      loop
        v_line_key := 'ligne:' || v_line.position;
        v_line_before := coalesce((v_prev ->> v_line_key)::integer, v_before);
        v_value := p_progress -> v_line_key;
        if v_value is null then
          -- Partie avancée d'un bloc (application) : ses postes en retard la rattrapent.
          v_line_pct := case when v_pct > v_before then greatest(v_line_before, v_pct) else v_line_before end;
        elsif jsonb_typeof(v_value) <> 'number' or (v_value #>> '{}')::numeric <> trunc((v_value #>> '{}')::numeric)
            or (v_value #>> '{}')::numeric not between 0 and 100 then
          raise exception 'Avancement invalide : un pourcentage entier de 0 à 100' using errcode = '22023';
        else
          v_line_pct := (v_value #>> '{}')::integer;
        end if;
        if v_line_pct < v_line_before then
          raise exception 'L''avancement ne peut pas baisser (faites un avoir)' using errcode = '22023';
        end if;
        if v_line_pct > v_line_before then
          v_raised := true;
        end if;
        v_progress := v_progress || jsonb_build_object(v_line_key, v_line_pct);
        v_line_ht := v_line_ht + v_line.ht;
        v_line_done := v_line_done + v_line.ht::numeric * v_line_pct;
      end loop;
      -- Avancement de la partie : moyenne de ses postes, à l'entier inférieur.
      v_pct := div(v_line_done, v_line_ht)::integer;
    elsif v_pct > v_before then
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
      app.situation_done(l.total_ht_cents,
        app.situation_line_percent(v_progress, l.position, l.section), v_by_line) as done
    from public.quote_lines l
    where l.quote_id = q.id and not l.is_option
  ),
  per_rate as (
    select rate, sum(ht) as lines_ht, sum(done) as done from lines group by rate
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
      'period_ht_cents', round((g.done - g.before) / 100.0)::bigint
    ) order by g.first), '[]'::jsonb),
    coalesce(sum(g.done), 0), coalesce(sum(g.ht), 0)
  into v_rows, v_work, v_gross
  from (
    select coalesce(btrim(l.section), '') as key, sum(l.total_ht_cents) as ht, min(l.position) as first,
      sum(app.situation_done(l.total_ht_cents,
        app.situation_line_percent(v_progress, l.position, l.section), v_by_line)) as done,
      sum(app.situation_done(l.total_ht_cents,
        app.situation_line_percent(v_prev, l.position, l.section), v_by_line)) as before
    from public.quote_lines l
    where l.quote_id = q.id and not l.is_option
    group by 1 having sum(l.total_ht_cents) > 0
  ) g;

  -- Poste par poste : le tableau joint à la facture, dans l'ordre du devis.
  if v_by_line then
    select coalesce(jsonb_agg(jsonb_build_object(
        'section', nullif(coalesce(btrim(l.section), ''), ''),
        'designation', l.designation,
        'quantity_milli', l.quantity_milli,
        'unit', l.unit,
        'unit_label', l.unit_label,
        'unit_price_ht_cents', l.unit_price_ht_cents,
        'ht_cents', l.total_ht_cents,
        'percent', app.situation_line_percent(v_progress, l.position, l.section),
        'work_ht_cents', (app.situation_done(l.total_ht_cents,
          app.situation_line_percent(v_progress, l.position, l.section), true) / 100)::bigint,
        'previous_ht_cents', (app.situation_done(l.total_ht_cents,
          app.situation_line_percent(v_prev, l.position, l.section), true) / 100)::bigint
      ) order by l.position), '[]'::jsonb)
    into v_lines
    from public.quote_lines l
    where l.quote_id = q.id and not l.is_option and l.total_ht_cents > 0;
  end if;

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
      ) || case when v_by_line then jsonb_build_object('lines', v_lines) else '{}'::jsonb end,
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
