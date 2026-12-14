-- F-288, lot 111 C2b (ADR 0483) : factures de situation. Sur un chantier en cours, l'entreprise
-- déclare l'avancement cumulé de chaque partie du devis signé ; la situation facture la
-- différence avec les précédentes, acomptes repris au prorata. À régler à échéance (30 jours par
-- défaut), réglée par un règlement noté ; le solde, à la réception, déduit les situations.
-- Premium et Entreprise (décision du 14/12/2026). Calcul identique à @menao/core (situation.ts).
-- TODO(legal) : mentions d'une facture de situation, résorption des acomptes, retenue de garantie
-- (non gérée ici) à faire valider (expert-comptable, avocate).

-- ---------------------------------------------------------------------------------------------
-- Droit des formules
-- ---------------------------------------------------------------------------------------------
update public.plans
set limites = jsonb_set(coalesce(limites, '{}'::jsonb), '{agents,situations}',
  to_jsonb(code in ('premium', 'entreprise')), true);

-- ---------------------------------------------------------------------------------------------
-- Forme d'une situation : rattachée au devis et au chantier, sans paiement ; échéance et
-- règlement noté comme une facture libre.
-- ---------------------------------------------------------------------------------------------
alter table public.invoices drop constraint invoices_forme, drop constraint invoices_reglement;
alter table public.invoices
  add constraint invoices_forme check (
    case kind
      when 'libre' then payment_id is null and quote_id is null and chantier_id is null
        and client_id is not null and credited_invoice_id is null
      when 'avoir' then payment_id is null and credited_invoice_id is not null and reason is not null
      when 'situation' then payment_id is null and quote_id is not null and chantier_id is not null
        and credited_invoice_id is null
      else payment_id is not null and quote_id is not null and chantier_id is not null
        and credited_invoice_id is null
    end
  ),
  add constraint invoices_reglement check (
    (paid_on is null) = (payment_method is null)
    and (payment_reference is null or paid_on is not null)
    and (paid_on is null or kind in ('libre', 'situation'))
    and (due_on is null or kind in ('libre', 'situation'))
  );

create index invoices_situations_idx on public.invoices (quote_id, issued_on) where kind = 'situation';

-- ---------------------------------------------------------------------------------------------
-- Reste à facturer au solde : total − paiements − situations − avoirs (sauf ceux qui annulent une
-- situation : ils réduisent la situation, pas le solde).
-- ---------------------------------------------------------------------------------------------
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
      -- Facture de solde : les situations sont déduites, les avoirs sur situation ne le sont pas.
      ('app.create_payment_invoice(uuid)',
       $a$i.kind in ('acompte', 'demarrage', 'avoir')$a$,
       $b$(i.kind in ('acompte', 'demarrage', 'situation') or (i.kind = 'avoir' and not exists (
        select 1 from public.invoices o where o.id = i.credited_invoice_id and o.kind = 'situation')))$b$,
       2),
      -- Règlement noté : facture libre ou situation.
      ('public.artisan_settle_invoice(uuid, text, date, text)',
       $a$if i.kind <> 'libre' then$a$,
       $b$if i.kind not in ('libre', 'situation') then$b$,
       1),
      -- Avoir sur une situation : il réduit la situation, pas le solde du chantier.
      ('public.artisan_issue_credit_note(uuid, uuid, bigint, text)',
       $a$if o.quote_id is not null then$a$,
       $b$if o.quote_id is not null and o.kind <> 'situation' then$b$,
       1),
      -- Encaissé du mois : situations réglées aussi.
      ('app.money_month(uuid, date)',
       $a$i.kind = 'libre' and i.paid_on$a$,
       $b$i.kind in ('libre', 'situation') and i.paid_on$b$,
       1),
      -- « À encaisser » : pas de relance sur une situation (comme une facture libre).
      ('app.money_open_items(uuid)',
       $a$case when x.item ->> 'tranche' = 'libre' then$a$,
       $b$case when x.item ->> 'tranche' in ('libre', 'situation') then$b$,
       1),
      -- « À encaisser » : situations à régler (reste après avoirs), sans clé chantier_id pour rester
      -- hors des relances ; le chantier est donné à part.
      ('app.money_open_items(uuid)',
       $a$      and i.total_ttc_cents - app.invoice_credited_cents(i.id) > 0
  ) x$a$,
       $b$      and i.total_ttc_cents - app.invoice_credited_cents(i.id) > 0
    union all
    select jsonb_build_object(
      'invoice_id', i.id,
      'numero', i.numero,
      'chantier', c.title,
      'situation_chantier_id', c.id,
      'situation', (i.document #>> '{situation,number}')::integer,
      'client', coalesce(nullif(i.document #>> '{client,company}', ''), nullif(btrim(concat_ws(' ',
        i.document #>> '{client,first_name}', i.document #>> '{client,last_name}')), '')),
      'tranche', 'situation',
      'montant_cents', i.total_ttc_cents - app.invoice_credited_cents(i.id),
      'depuis', i.created_at,
      'echeance', i.due_on,
      'echec', false
    )
    from public.invoices i
    join public.chantiers c on c.id = i.chantier_id
    where i.artisan_id = p_artisan_id
      and i.kind = 'situation'
      and i.paid_on is null
      and i.total_ttc_cents - app.invoice_credited_cents(i.id) > 0
  ) x$b$,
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
-- Émettre une situation
-- ---------------------------------------------------------------------------------------------
-- p_progress : avancement cumulé par partie, {"<nom de la partie>": 40, "": 100} (« » = lignes
-- sans partie) ; partie absente = avancement précédent. p_due_on : échéance (30 jours par défaut).
create function public.artisan_issue_situation(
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
  select coalesce(document #> '{situation,progress}', '{}'::jsonb) into v_prev
  from public.invoices where quote_id = q.id and kind = 'situation'
  order by (document #>> '{situation,number}')::integer desc limit 1;
  v_prev := coalesce(v_prev, '{}'::jsonb);

  -- Parties du devis (options exclues) et avancement de chacune : jamais en baisse, 0 à 100 %.
  for v_key in
    select coalesce(btrim(l.section), '') from public.quote_lines l
    where l.quote_id = q.id and not l.is_option
    group by 1 having sum(l.total_ht_cents) > 0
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
  cumul as (
    select (v ->> 'rateBp')::integer as rate,
      case when coalesce(r.lines_ht, 0) > 0 and q.total_ttc_cents > 0
        then round(r.done * (v ->> 'baseHtCents')::numeric * (q.total_ttc_cents - v_deposits)
          / (100 * r.lines_ht * q.total_ttc_cents))::bigint
        else 0 end as base
    from jsonb_array_elements(q.vat_breakdown) v
    left join per_rate r on r.rate = (v ->> 'rateBp')::integer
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
        'work_ht_cents', round(v_work / 100.0)::bigint,
        'work_percent', case when v_gross > 0 then floor(v_work::numeric / v_gross)::integer else 0 end,
        'deposits_ttc_cents', v_deposits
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
revoke execute on function public.artisan_issue_situation(uuid, uuid, jsonb, date) from public, anon;
grant execute on function public.artisan_issue_situation(uuid, uuid, jsonb, date) to authenticated;
