-- Finitions de la retenue de garantie (F-308, ADR 0500, après le lot 114 F-299 / ADR 0492).
-- 1. Retenue par défaut dans « Mes réglages de devis » : reprise par chaque nouveau devis
--    (pas par une nouvelle version ni un renouvellement, qui gardent l'option du devis d'origine).
-- 2. « Payer la retenue » depuis l'espace du particulier : même règle que le lien (lot 113), la
--    retenue se paie une fois réclamée par l'artisan, sans réserve en cours, sur son compte Stripe.

-- ---------------------------------------------------------------------------------------------
-- 1. Retenue par défaut
-- ---------------------------------------------------------------------------------------------
alter table public.artisan_pricing_settings
  add column default_retention_mode text
    check (default_retention_mode in ('retenue', 'caution')),
  add column default_retention_percent smallint
    check (default_retention_percent between 1 and 5),
  add constraint artisan_pricing_settings_retenue_defaut check (
    (default_retention_mode = 'retenue') = (default_retention_percent is not null)
    or (default_retention_mode is null and default_retention_percent is null)
  );

comment on column public.artisan_pricing_settings.default_retention_mode is
  'Retenue de garantie proposée sur chaque nouveau devis : retenue (taux) ou caution ; null = aucune.';

-- Nouveau devis (sans devis remplacé) : l'option par défaut de l'entreprise, si elle en a une.
create function app.quote_default_retention()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.artisan_pricing_settings;
begin
  if new.supersedes_id is not null or new.retention_mode is not null then
    return new;
  end if;
  select * into s from public.artisan_pricing_settings where artisan_id = new.artisan_id;
  if found and s.default_retention_mode is not null then
    new.retention_mode := s.default_retention_mode;
    new.retention_percent := case when s.default_retention_mode = 'retenue'
      then s.default_retention_percent end;
  end if;
  return new;
end;
$$;
revoke execute on function app.quote_default_retention() from public, anon, authenticated;
create trigger quotes_default_retention
  before insert on public.quotes
  for each row execute function app.quote_default_retention();

-- ---------------------------------------------------------------------------------------------
-- 2. Payer la retenue depuis l'espace du particulier
-- ---------------------------------------------------------------------------------------------
create function public.particulier_start_retention(p_chantier_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
  q public.quotes;
  a public.artisans;
  p public.payments;
  v_retention jsonb;
  v_amount bigint;
  v_found boolean;
  v_previous text;
begin
  select * into c from public.chantiers
  where id = p_chantier_id and particulier_id = auth.uid()
  for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  select * into q from public.quotes
  where chantier_id = c.id and status = 'signe'
  order by version desc
  limit 1;
  if not found then
    raise exception 'Devis signé introuvable' using errcode = '22023';
  end if;
  v_retention := app.chantier_retention_of(c.id);
  if v_retention ->> 'state' = 'bloquee' then
    raise exception 'Une réserve est en cours : la retenue se paiera une fois la réserve levée'
      using errcode = '22023';
  elsif v_retention ->> 'state' is distinct from 'reclamee' then
    raise exception 'Aucune retenue de garantie n''est à payer pour ce chantier' using errcode = '22023';
  end if;
  v_amount := app.retention_unpaid_cents(c.id);
  if v_amount is null or v_amount <= 0 then
    raise exception 'Aucune retenue de garantie n''est à payer pour ce chantier' using errcode = '22023';
  end if;
  select * into a from public.artisans where id = c.artisan_id;
  if a.stripe_account_id is null or not a.connect_charges_enabled then
    raise exception 'L''artisan ne peut pas encore recevoir de paiement : réessayez plus tard'
      using errcode = '22023';
  end if;

  select * into p from public.payments
  where quote_id = q.id and kind = 'retenue' and status in ('en_attente', 'en_cours', 'paye')
  for update;
  v_found := found;
  v_previous := p.stripe_checkout_session_id;
  if v_found and p.status = 'paye' then
    raise exception 'La retenue de garantie est déjà payée' using errcode = '22023';
  elsif v_found and p.status = 'en_cours' then
    raise exception 'Un paiement de la retenue est déjà en cours (virement en attente)' using errcode = '22023';
  elsif v_found and (p.stripe_account_id is distinct from a.stripe_account_id or p.amount_cents <> v_amount) then
    update public.payments set status = 'annule' where id = p.id;
    v_found := false;
  end if;
  if not v_found then
    insert into public.payments (quote_id, chantier_id, artisan_id, kind, amount_cents, stripe_account_id)
    values (q.id, c.id, c.artisan_id, 'retenue', v_amount, a.stripe_account_id)
    returning * into p;
  end if;

  return jsonb_build_object(
    'payment_id', p.id,
    'quote_id', q.id,
    'amount_cents', p.amount_cents,
    'stripe_account_id', p.stripe_account_id,
    'previous_session_id', coalesce(p.stripe_checkout_session_id, v_previous),
    'numero', q.numero,
    'client_email', (select email from auth.users where id = auth.uid())
  );
end;
$$;
revoke execute on function public.particulier_start_retention(uuid) from public, anon;
grant execute on function public.particulier_start_retention(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Solde affiché au particulier (« Payer le solde ») : net de la retenue que prendra la facture de
-- solde, comme le montant débité par particulier_start_balance depuis le lot 114.
-- Fonction complétée en place (texte attendu vérifié, sinon la migration échoue).
-- ---------------------------------------------------------------------------------------------
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.particulier_chantiers(uuid)'::regprocedure);
  v_old text := 'app.quote_balance(q.id)';
begin
  if (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_old, '')))
      / pg_catalog.length(v_old) <> 1 then
    raise exception 'Fonction particulier_chantiers : texte attendu introuvable (%)', v_old;
  end if;
  execute pg_catalog.replace(v_def, v_old, 'app.balance_due_cents(q.id)');
end;
$do$;
