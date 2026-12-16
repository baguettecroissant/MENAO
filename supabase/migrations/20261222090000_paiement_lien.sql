-- F-298, lot 113 « Payer depuis le lien, sans compte » (ADR 0491) :
-- 1. IBAN facultatif de l'artisan (table à part, lue par le seul patron), affiché sur le lien du
--    client et imprimé sur ses factures à régler (situation, facture libre) avec la référence.
-- 2. La somme due maintenant d'un chantier (app.chantier_due_items) : les lignes « à encaisser »
--    de l'artisan (app.money_open_items) pour ce chantier, la plus ancienne d'abord. Seule source
--    du montant payé par le lien : jamais fourni par la page.
-- 3. Paiement par carte depuis le lien (fonction link-checkout) : public.client_start_link_payment,
--    réservée au serveur ; acompte, démarrage, acompte d'avenant et solde dans public.payments
--    (même webhook, même record_payment) ; situation dans public.invoice_payments, enregistrée par
--    public.record_invoice_payment (webhook), qui marque la facture payée.
-- 4. « J'ai fait le virement » : public.transfer_notices, une annonce par somme due (idempotent),
--    notification à l'artisan (copie au chef d'équipe), jamais un paiement. « Je l'ai reçu » note
--    le règlement (virement) ; « Pas encore » annule l'annonce. Relance suspendue pendant l'annonce.
-- 5. Clients du carnet : relances par e-mail avec le lien (bouton « Payer »), e-mail de la facture
--    de situation, reçu après un paiement par carte (lien vers la facture acquittée).

-- ---------------------------------------------------------------------------------------------
-- 1. IBAN de l'artisan
-- ---------------------------------------------------------------------------------------------
/** Format (pays, clé, 11 à 30 caractères) et clé de contrôle modulo 97 (ISO 13616). */
create function app.iban_valid(p_iban text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_moved text;
  v_char text;
  v_rest integer := 0;
begin
  if p_iban is null or p_iban !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$' then
    return false;
  end if;
  v_moved := substr(p_iban, 5) || substr(p_iban, 1, 4);
  for i in 1 .. char_length(v_moved) loop
    v_char := substr(v_moved, i, 1);
    if v_char ~ '[A-Z]' then
      v_rest := (v_rest * 100 + ascii(v_char) - 55) % 97;
    else
      v_rest := (v_rest * 10 + ascii(v_char) - 48) % 97;
    end if;
  end loop;
  return v_rest = 1;
end;
$$;

-- Lue par le patron seulement (ni chef d'équipe ni ouvrier) ; écrite par artisan_set_iban.
create table public.artisan_bank_details (
  artisan_id uuid primary key references public.artisans (id) on delete cascade,
  iban text not null check (app.iban_valid(iban)),
  updated_at timestamptz not null default now()
);
alter table public.artisan_bank_details enable row level security;
create policy "artisan_bank_details : lecture par le patron ou l'équipe MENAO"
  on public.artisan_bank_details for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()) or (select app.is_staff()));
revoke all on public.artisan_bank_details from anon, authenticated;
grant select on public.artisan_bank_details to authenticated;

/** Enregistre (ou retire, avec null ou vide) l'IBAN de l'entreprise ; patron seulement. */
create function public.artisan_set_iban(p_iban text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_iban text := upper(regexp_replace(coalesce(p_iban, ''), '[\s-]', '', 'g'));
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  if v_iban = '' then
    delete from public.artisan_bank_details where artisan_id = v_artisan;
    return null;
  end if;
  if not app.iban_valid(v_iban) then
    raise exception 'IBAN invalide : vérifiez les caractères et la clé' using errcode = '22023';
  end if;
  insert into public.artisan_bank_details (artisan_id, iban) values (v_artisan, v_iban)
  on conflict (artisan_id) do update set iban = excluded.iban, updated_at = now();
  return v_iban;
end;
$$;
revoke execute on function public.artisan_set_iban(text) from public, anon;
grant execute on function public.artisan_set_iban(text) to authenticated;

-- Factures à régler (situation, facture libre) : l'IBAN du jour de l'émission est figé dans le
-- document, imprimé avec la référence à indiquer (le numéro de la facture).
create function app.invoice_transfer_iban()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_iban text;
begin
  if new.kind in ('situation', 'libre') and new.paid_on is null then
    select b.iban into v_iban from public.artisan_bank_details b where b.artisan_id = new.artisan_id;
    if v_iban is not null then
      new.document := new.document || jsonb_build_object('invoice',
        coalesce(new.document -> 'invoice', '{}'::jsonb) || jsonb_build_object('iban', v_iban));
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function app.invoice_transfer_iban() from public, anon, authenticated;
create trigger invoices_transfer_iban
  before insert on public.invoices
  for each row execute function app.invoice_transfer_iban();

-- Situation payée par carte sur MENAO (lot 113) : moyen « stripe », comme les paiements.
alter table public.invoices drop constraint invoices_payment_method_check;
alter table public.invoices add constraint invoices_payment_method_check check (
  payment_method is null
  or payment_method in ('virement', 'cheque', 'especes', 'carte_hors_menao', 'stripe')
);

-- Annonces « J'ai fait le virement » (partie 4), créées ici car lues par la vue de paiement.
create table public.transfer_notices (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  chantier_id uuid not null references public.chantiers (id) on delete cascade,
  -- Somme due annoncée (même clé que app.chantier_due_items).
  due_key text not null check (
    due_key ~ '^(acompte|demarrage|solde|(avenant|situation):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'),
  kind text not null check (kind in ('acompte', 'demarrage', 'solde', 'acompte_avenant', 'situation')),
  amendment_id uuid references public.quote_amendments (id) on delete cascade,
  invoice_id uuid references public.invoices (id) on delete cascade,
  amount_cents bigint not null check (amount_cents > 0),
  -- Annoncée depuis le lien (client du carnet) ou l'espace du particulier.
  source text not null check (source in ('lien', 'espace')),
  -- « recu » : règlement noté (ou somme payée autrement) ; « pas_encore » : annulée par l'artisan.
  status text not null default 'annonce' check (status in ('annonce', 'recu', 'pas_encore')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint transfer_notices_resolution check ((status = 'annonce') = (resolved_at is null)),
  constraint transfer_notices_somme check (
    (kind = 'acompte_avenant') = (amendment_id is not null)
    and (kind = 'situation') = (invoice_id is not null))
);
-- Une seule annonce en cours par somme due.
create unique index transfer_notices_une_en_cours on public.transfer_notices (chantier_id, due_key)
  where status = 'annonce';
create index transfer_notices_artisan_idx on public.transfer_notices (artisan_id, created_at);
alter table public.transfer_notices enable row level security;
create policy "transfer_notices : lecture par l'entreprise, le particulier ou l'équipe MENAO"
  on public.transfer_notices for select to authenticated
  using (
    artisan_id = (select app.my_manager_artisan_id())
    or exists (select 1 from public.chantiers c
               where c.id = chantier_id and c.particulier_id = (select auth.uid()))
    or (select app.is_staff())
  );
revoke all on public.transfer_notices from anon, authenticated;
grant select on public.transfer_notices to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. La somme due maintenant d'un chantier
-- ---------------------------------------------------------------------------------------------
/**
 * Sommes dues d'un chantier, la plus ancienne d'abord (ordre de app.money_open_items), chacune
 * avec sa clé : « acompte », « demarrage », « solde », « avenant:<id> » ou « situation:<id> ».
 */
create function app.chantier_due_items(p_chantier_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.item || jsonb_build_object('due_key', case x.item ->> 'tranche'
      when 'acompte_avenant' then 'avenant:' || (x.item ->> 'amendment_id')
      when 'situation' then 'situation:' || (x.item ->> 'invoice_id')
      else x.item ->> 'tranche' end) order by x.n), '[]'::jsonb)
  from public.chantiers c
  cross join lateral jsonb_array_elements(app.money_open_items(c.artisan_id)) with ordinality as x(item, n)
  where c.id = p_chantier_id
    and coalesce(x.item ->> 'chantier_id', x.item ->> 'situation_chantier_id') = p_chantier_id::text
$$;
revoke execute on function app.chantier_due_items(uuid) from public, anon, authenticated;

/**
 * Ce que le client voit pour payer (lien ou espace) : la somme due maintenant, l'entreprise, son
 * IBAN et la référence à indiquer (numéro de la facture de situation, sinon celui du devis),
 * l'annonce de virement déjà faite et si la carte est possible. Aucune autre donnée personnelle.
 */
create function app.chantier_pay_view(p_chantier_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    -- Somme due : seulement ce qu'il faut pour la payer (ni relances ni nom du client).
    'due', case when d.item is not null then jsonb_strip_nulls(jsonb_build_object(
      'due_key', d.item ->> 'due_key',
      'tranche', d.item ->> 'tranche',
      'montant_cents', (d.item ->> 'montant_cents')::bigint,
      'depuis', d.item ->> 'depuis',
      'echeance', d.item ->> 'echeance',
      'numero', d.item ->> 'numero',
      'situation', (d.item ->> 'situation')::integer,
      'avenant', (d.item ->> 'avenant')::integer
    )) end,
    'company', coalesce(nullif(a.nom_commercial, ''), nullif(a.raison_sociale, ''), app.artisan_display_name(a.id)),
    'iban', b.iban,
    'reference', case when d.item is null then null
      when d.item ->> 'tranche' = 'situation' then d.item ->> 'numero'
      else (select q.numero from public.quotes q where q.chantier_id = c.id and q.status = 'signe'
            order by q.version desc limit 1) end,
    'announced_at', (select n.created_at from public.transfer_notices n
      where n.chantier_id = c.id and n.status = 'annonce' and n.due_key = d.item ->> 'due_key'),
    'card', a.stripe_account_id is not null and coalesce(a.connect_charges_enabled, false)
  )
  from public.chantiers c
  join public.artisans a on a.id = c.artisan_id
  left join public.artisan_bank_details b on b.artisan_id = a.id
  cross join lateral (select app.chantier_due_items(c.id) -> 0 as item) d
  where c.id = p_chantier_id
$$;
revoke execute on function app.chantier_pay_view(uuid) from public, anon, authenticated;

/** Chantier du lien sécurisé (client du carnet) ; null si le lien ne vaut rien. */
create function app.link_chantier_id(p_token text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select q.chantier_id from public.quotes q where q.id = (app.quote_link_of(p_token)).quote_id
$$;
revoke execute on function app.link_chantier_id(text) from public, anon, authenticated;

/** Page de paiement du lien (client du carnet, sans compte) ; null si le lien ne vaut rien. */
create function public.client_link_payment(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select app.chantier_pay_view(app.link_chantier_id(p_token))
  where app.link_chantier_id(p_token) is not null
$$;
revoke execute on function public.client_link_payment(text) from public;
grant execute on function public.client_link_payment(text) to anon, authenticated;

/** Même chose pour le particulier avec un compte, sur son chantier. */
create function public.particulier_pay_view(p_chantier_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.chantiers c
                 where c.id = p_chantier_id and c.particulier_id = (select auth.uid())) then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  return app.chantier_pay_view(p_chantier_id);
end;
$$;
revoke execute on function public.particulier_pay_view(uuid) from public, anon;
grant execute on function public.particulier_pay_view(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Paiement par carte depuis le lien
-- ---------------------------------------------------------------------------------------------
-- Situation payée par carte sur MENAO (la facture existe déjà : pas de public.payments, qui
-- créerait une seconde facture). Écrite par les seules fonctions ci-dessous.
create table public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  chantier_id uuid not null references public.chantiers (id) on delete cascade,
  amount_cents bigint not null check (amount_cents > 0),
  status public.payment_status not null default 'en_attente',
  stripe_account_id text not null,
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invoice_payments_paye check ((status = 'paye') = (paid_at is not null))
);
create unique index invoice_payments_un_actif on public.invoice_payments (invoice_id)
  where status in ('en_attente', 'en_cours', 'paye');
create index invoice_payments_chantier_idx on public.invoice_payments (chantier_id);
create index invoice_payments_artisan_idx on public.invoice_payments (artisan_id);
create trigger invoice_payments_set_updated_at
  before update on public.invoice_payments
  for each row execute function app.set_updated_at();
alter table public.invoice_payments enable row level security;
create policy "invoice_payments : lecture par l'entreprise, le particulier ou l'équipe MENAO"
  on public.invoice_payments for select to authenticated
  using (
    artisan_id = (select app.my_manager_artisan_id())
    or exists (select 1 from public.chantiers c
               where c.id = chantier_id and c.particulier_id = (select auth.uid()))
    or (select app.is_staff())
  );
revoke all on public.invoice_payments from anon, authenticated;
grant select on public.invoice_payments to authenticated;

/**
 * Prépare le paiement par carte de la somme due maintenant (fonction link-checkout, clé serveur) :
 * montant recalculé ici, jamais fourni par la page. Une seule session payable par somme due :
 * l'ancienne session est rendue pour être expirée. Erreurs 22023 : rien à payer, déjà payé, en
 * cours, artisan sans compte Stripe prêt.
 */
create function public.client_start_link_payment(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_chantier uuid := app.link_chantier_id(p_token);
  c public.chantiers;
  q public.quotes;
  a public.artisans;
  v_due jsonb;
  v_kind text;
  v_amount bigint;
  v_amendment uuid;
  v_invoice uuid;
  p public.payments;
  ip public.invoice_payments;
  v_found boolean;
  v_previous text;
begin
  if v_chantier is null then
    raise exception 'Lien introuvable' using errcode = '42501';
  end if;
  select * into c from public.chantiers where id = v_chantier for update;
  select * into q from public.quotes where chantier_id = c.id and status = 'signe'
  order by version desc limit 1;
  if not found then
    raise exception 'Aucun devis signé pour ce chantier' using errcode = '22023';
  end if;
  v_due := app.chantier_due_items(c.id) -> 0;
  if v_due is null then
    raise exception 'Rien n''est à payer pour ce chantier' using errcode = '22023';
  end if;
  select * into a from public.artisans where id = c.artisan_id;
  if a.stripe_account_id is null or not a.connect_charges_enabled then
    raise exception 'L''artisan ne peut pas encore recevoir de paiement par carte' using errcode = '22023';
  end if;
  v_kind := v_due ->> 'tranche';
  v_amount := (v_due ->> 'montant_cents')::bigint;
  if v_amount is null or v_amount <= 0 then
    raise exception 'Rien n''est à payer pour ce chantier' using errcode = '22023';
  end if;

  if v_kind = 'situation' then
    v_invoice := (v_due ->> 'invoice_id')::uuid;
    select * into ip from public.invoice_payments
    where invoice_id = v_invoice and status in ('en_attente', 'en_cours', 'paye')
    for update;
    v_found := found;
    v_previous := ip.stripe_checkout_session_id;
    if v_found and ip.status = 'paye' then
      raise exception 'Cette facture est déjà payée' using errcode = '22023';
    elsif v_found and ip.status = 'en_cours' then
      raise exception 'Un paiement de cette facture est déjà en cours' using errcode = '22023';
    elsif v_found and (ip.stripe_account_id is distinct from a.stripe_account_id or ip.amount_cents <> v_amount) then
      update public.invoice_payments set status = 'annule' where id = ip.id;
      v_found := false;
    end if;
    if not v_found then
      insert into public.invoice_payments (invoice_id, artisan_id, chantier_id, amount_cents, stripe_account_id)
      values (v_invoice, c.artisan_id, c.id, v_amount, a.stripe_account_id)
      returning * into ip;
    end if;
    return jsonb_build_object(
      'ref', ip.id,
      'kind', 'situation',
      'quote_id', q.id,
      'invoice_id', v_invoice,
      'invoice_numero', v_due ->> 'numero',
      'situation', (v_due ->> 'situation')::integer,
      'amount_cents', ip.amount_cents,
      'stripe_account_id', ip.stripe_account_id,
      'previous_session_id', coalesce(ip.stripe_checkout_session_id, v_previous),
      'numero', q.numero,
      'client_email', (select cl.email from public.clients cl where cl.id = c.client_id),
      'artisan_user_id', a.user_id
    );
  end if;

  v_amendment := case when v_kind = 'acompte_avenant' then (v_due ->> 'amendment_id')::uuid end;
  if v_kind = 'solde' then
    -- Comme particulier_start_balance : démarrage et acomptes d'avenant non réglés sont compris
    -- dans le solde ; leur session ouverte ne vaut plus.
    if exists (select 1 from public.payments
               where quote_id = q.id and kind in ('demarrage', 'acompte_avenant') and status = 'en_cours') then
      raise exception 'Un paiement est déjà en cours : le solde sera payable ensuite' using errcode = '22023';
    end if;
    update public.payments set status = 'annule'
    where quote_id = q.id and kind in ('demarrage', 'acompte_avenant') and status = 'en_attente';
  end if;
  select * into p from public.payments
  where quote_id = q.id and kind = v_kind::public.payment_kind
    and amendment_id is not distinct from v_amendment
    and status in ('en_attente', 'en_cours', 'paye')
  for update;
  v_found := found;
  v_previous := p.stripe_checkout_session_id;
  if v_found and p.status = 'paye' then
    raise exception 'Cette somme est déjà payée' using errcode = '22023';
  elsif v_found and p.status = 'en_cours' then
    raise exception 'Un paiement de cette somme est déjà en cours' using errcode = '22023';
  elsif v_found and (p.stripe_account_id is distinct from a.stripe_account_id or p.amount_cents <> v_amount) then
    update public.payments set status = 'annule' where id = p.id;
    v_found := false;
  end if;
  if not v_found then
    insert into public.payments (quote_id, chantier_id, artisan_id, kind, amendment_id, amount_cents,
      stripe_account_id)
    values (q.id, c.id, c.artisan_id, v_kind::public.payment_kind, v_amendment, v_amount, a.stripe_account_id)
    returning * into p;
  end if;
  return jsonb_build_object(
    'ref', p.id,
    'kind', v_kind,
    'quote_id', q.id,
    'amendment_id', v_amendment,
    'avenant', (v_due ->> 'avenant')::integer,
    'amount_cents', p.amount_cents,
    'stripe_account_id', p.stripe_account_id,
    'previous_session_id', coalesce(p.stripe_checkout_session_id, v_previous),
    'numero', q.numero,
    'client_email', (select cl.email from public.clients cl where cl.id = c.client_id),
    'artisan_user_id', a.user_id
  );
end;
$$;
revoke execute on function public.client_start_link_payment(text) from public, anon, authenticated;
grant execute on function public.client_start_link_payment(text) to service_role;

/** Situation payée par carte : notification à l'artisan (copie au chef d'équipe, sans montant). */
create function app.notify_situation_paid(p_invoice_payment_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select app.notify(ar.user_id, 'situation_payee'::public.notification_type, jsonb_build_object(
    'destinataire', 'artisan',
    'chantier_id', c.id,
    'titre', c.title,
    'client', coalesce(cp.first_name, app.client_display_name(c.client_id)),
    'montant', ip.amount_cents,
    'situation', (i.document #>> '{situation,number}')::integer,
    'facture', i.numero
  ))
  from public.invoice_payments ip
  join public.invoices i on i.id = ip.invoice_id
  join public.chantiers c on c.id = ip.chantier_id
  join public.artisans ar on ar.id = c.artisan_id
  left join public.profiles cp on cp.user_id = c.particulier_id
  where ip.id = p_invoice_payment_id and ip.status = 'paye'
$$;
revoke execute on function app.notify_situation_paid(uuid) from public, anon, authenticated;

/**
 * E-mail au client du carnet (sans compte) au sujet de l'argent du chantier, avec un nouveau lien
 * sécurisé vers le devis signé : « facture » (situation émise), « relance_paiement », « recu »
 * (paiement par carte reçu). Faux si le client n'a pas d'e-mail ou si le chantier n'est pas du carnet.
 */
create function app.enqueue_client_money_email(p_chantier_id uuid, p_moment text, p_data jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
  cl public.clients;
  q public.quotes;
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
  insert into public.notifications (client_id, type, channel, data)
  values (cl.id, 'devis_client', 'email', jsonb_strip_nulls(jsonb_build_object(
    'moment', p_moment,
    'lien', app.new_quote_link(q.id, 'email'),
    'quote_id', q.id,
    'chantier_id', c.id,
    'titre', c.title,
    'artisan', app.artisan_display_name(c.artisan_id),
    'numero', q.numero
  ) || coalesce(p_data, '{}'::jsonb)));
  return true;
end;
$$;
revoke execute on function app.enqueue_client_money_email(uuid, text, jsonb) from public, anon, authenticated;

/** Paiement par carte d'une situation (webhook Stripe, clé serveur) ; rejoué, il ne change rien. */
create function public.record_invoice_payment(
  p_invoice_id uuid,
  p_stripe_account_id text,
  p_session_id text,
  p_payment_intent_id text,
  p_amount_cents bigint,
  p_status public.payment_status
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  ip public.invoice_payments;
  i public.invoices;
  v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  select * into ip from public.invoice_payments
  where invoice_id = p_invoice_id and status in ('en_attente', 'en_cours', 'paye')
  for update;
  if not found then
    return 'inconnu';
  end if;
  if ip.stripe_account_id <> p_stripe_account_id or ip.amount_cents <> p_amount_cents then
    return 'incoherent';
  end if;
  if ip.status = 'paye' then
    return 'deja_paye';
  end if;
  if p_status = 'paye' then
    update public.invoice_payments set status = 'paye', paid_at = now(),
      stripe_checkout_session_id = coalesce(p_session_id, stripe_checkout_session_id),
      stripe_payment_intent_id = coalesce(p_payment_intent_id, stripe_payment_intent_id)
    where id = ip.id;
    select * into i from public.invoices where id = ip.invoice_id for update;
    if i.paid_on is not null then
      -- Réglée entre-temps par un règlement noté : l'artisan rembourse le doublon.
      return 'double';
    end if;
    update public.invoices set
      paid_on = v_today,
      payment_method = 'stripe',
      payment_reference = null,
      document = jsonb_set(jsonb_set(document, '{invoice,paid_on}', to_jsonb(v_today)),
        '{invoice,payment}', '{"method": "stripe"}'::jsonb),
      -- Le PDF « à régler » reste conservé ; la facture acquittée est produite à part.
      pdf_path = null
    where id = i.id;
    perform app.notify_situation_paid(ip.id);
    perform app.enqueue_client_money_email(ip.chantier_id, 'recu', jsonb_build_object(
      'tranche', 'situation',
      'montant', ip.amount_cents,
      'situation', (i.document #>> '{situation,number}')::integer,
      'facture', i.numero,
      'invoice_id', i.id
    ));
    return 'paye';
  elsif p_status = 'en_cours' then
    update public.invoice_payments set status = 'en_cours',
      stripe_checkout_session_id = coalesce(p_session_id, stripe_checkout_session_id),
      stripe_payment_intent_id = coalesce(p_payment_intent_id, stripe_payment_intent_id)
    where id = ip.id;
    return 'en_cours';
  elsif p_status in ('echoue', 'annule') then
    if ip.stripe_checkout_session_id is distinct from p_session_id then
      return 'ignore';
    end if;
    update public.invoice_payments set status = p_status where id = ip.id;
    return p_status::text;
  end if;
  return 'ignore';
end;
$$;
revoke execute on function public.record_invoice_payment(uuid, text, text, text, bigint, public.payment_status)
  from public, anon, authenticated;
grant execute on function public.record_invoice_payment(uuid, text, text, text, bigint, public.payment_status)
  to service_role;

/**
 * Page de remerciement après un paiement par carte depuis le lien : la somme payée (paiement ou
 * situation du chantier du lien), sa facture si elle est émise, le reste à payer, le prénom du
 * client et son e-mail masqué. Null si la référence n'est pas celle d'un paiement de ce chantier.
 */
create function public.client_link_receipt(p_token text, p_ref uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with ch as (select app.link_chantier_id(p_token) as id),
  pay as (
    select p.kind::text as kind, p.amount_cents, p.status, p.paid_at, i.id as invoice_id,
      i.numero as invoice_numero, a.number as avenant, null::integer as situation
    from public.payments p
    join ch on ch.id = p.chantier_id
    left join public.invoices i on i.payment_id = p.id
    left join public.quote_amendments a on a.id = p.amendment_id
    where p.id = p_ref
    union all
    select 'situation', ip.amount_cents, ip.status, ip.paid_at, i.id, i.numero, null,
      (i.document #>> '{situation,number}')::integer
    from public.invoice_payments ip
    join ch on ch.id = ip.chantier_id
    join public.invoices i on i.id = ip.invoice_id
    where ip.id = p_ref
  )
  select jsonb_build_object(
    'kind', pay.kind,
    'amount_cents', pay.amount_cents,
    'paid', pay.status = 'paye',
    'paid_at', pay.paid_at,
    'invoice_id', pay.invoice_id,
    'invoice_numero', pay.invoice_numero,
    'avenant', pay.avenant,
    'situation', pay.situation,
    'remaining_cents', greatest(0, (s.summary ->> 'total_cents')::bigint - (s.summary ->> 'collected_cents')::bigint),
    'company', coalesce(nullif(ar.nom_commercial, ''), nullif(ar.raison_sociale, ''), app.artisan_display_name(ar.id)),
    'first_name', cl.first_name,
    'email_hint', case when cl.email is not null
      then left(cl.email, 1) || '•••@' || split_part(cl.email, '@', 2) end
  )
  from pay
  cross join ch
  join public.chantiers c on c.id = ch.id
  join public.artisans ar on ar.id = c.artisan_id
  left join public.clients cl on cl.id = c.client_id
  cross join lateral (select app.chantier_money_summary_of(c.id) as summary) s
$$;
revoke execute on function public.client_link_receipt(text, uuid) from public;
grant execute on function public.client_link_receipt(text, uuid) to anon, authenticated;

/** Facture du chantier du lien (facture acquittée, situation à régler) ; null sinon. */
create function public.client_invoice_document(p_token text, p_invoice_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select i.document || jsonb_build_object('pdf_path', i.pdf_path)
  from public.invoices i
  where i.id = p_invoice_id and i.chantier_id = app.link_chantier_id(p_token)
$$;
revoke execute on function public.client_invoice_document(text, uuid) from public;
grant execute on function public.client_invoice_document(text, uuid) to anon, authenticated;

-- Règlement noté d'une situation pendant un paiement par carte depuis le lien : on attend
-- (comme artisan_record_settlement pour les paiements), puis la session ouverte ne vaut plus.
do $do$
declare
  v_patch record;
  v_def text;
begin
  for v_patch in
    select * from (values
      ('public.artisan_settle_invoice(uuid, text, date, text)',
       $a$  if app.invoice_credited_cents(i.id) >= i.total_ttc_cents then$a$,
       $b$  -- Paiement par carte depuis le lien (F-298) en cours, ou ouvert il y a moins de 24 h.
  if exists (select 1 from public.invoice_payments ip
             where ip.invoice_id = i.id
               and (ip.status in ('en_cours', 'paye')
                 or (ip.status = 'en_attente' and ip.stripe_checkout_session_id is not null
                     and ip.updated_at > now() - interval '24 hours'))) then
    raise exception 'Le client a ouvert le paiement par carte il y a moins de 24 h : réessayez plus tard'
      using errcode = '22023';
  end if;
  update public.invoice_payments set status = 'annule' where invoice_id = i.id and status = 'en_attente';
  if app.invoice_credited_cents(i.id) >= i.total_ttc_cents then$b$,
       1),
      -- Chef d'équipe : copie des deux nouvelles notifications d'argent (sans montant).
      ('app.share_notification_with_team()',
       $a$'avenant_signe', 'avenant_refuse', 'acompte_avenant_paye'$a$,
       $b$'avenant_signe', 'avenant_refuse', 'acompte_avenant_paye', 'virement_annonce', 'situation_payee'$b$,
       1),
      -- Relance à la main pendant un virement annoncé : refusée avec la raison.
      ('public.artisan_send_payment_reminder(uuid, public.payment_kind)',
       $a$  if not app.remind_payment(v_artisan, p_chantier_id, p_kind, 'manuel', null, now()) then$a$,
       $b$  if exists (select 1 from public.transfer_notices n
             where n.chantier_id = p_chantier_id and n.artisan_id = v_artisan
               and n.kind = p_kind::text and n.status = 'annonce') then
    raise exception 'Le client a annoncé un virement : vérifiez votre compte avant de le relancer.'
      using errcode = '22023';
  end if;
  if not app.remind_payment(v_artisan, p_chantier_id, p_kind, 'manuel', null, now()) then$b$,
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
-- 4. « J'ai fait le virement »
-- ---------------------------------------------------------------------------------------------

/**
 * Annonce d'un virement pour la somme due maintenant : une seule par somme (rejouée, elle renvoie
 * la même date), l'artisan est prévenu. Rien n'est marqué payé.
 */
create function app.announce_transfer(p_chantier_id uuid, p_source text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
  v_due jsonb;
  v_id uuid;
  v_at timestamptz;
begin
  select * into c from public.chantiers where id = p_chantier_id for update;
  v_due := app.chantier_due_items(c.id) -> 0;
  if v_due is null then
    raise exception 'Rien n''est à payer pour ce chantier' using errcode = '22023';
  end if;
  insert into public.transfer_notices (artisan_id, chantier_id, due_key, kind, amendment_id, invoice_id,
    amount_cents, source)
  values (c.artisan_id, c.id, v_due ->> 'due_key', v_due ->> 'tranche',
    (v_due ->> 'amendment_id')::uuid, (v_due ->> 'invoice_id')::uuid,
    (v_due ->> 'montant_cents')::bigint, p_source)
  on conflict (chantier_id, due_key) where status = 'annonce' do nothing
  returning id, created_at into v_id, v_at;
  if v_id is null then
    select n.created_at into v_at from public.transfer_notices n
    where n.chantier_id = c.id and n.due_key = v_due ->> 'due_key' and n.status = 'annonce';
    return v_at;
  end if;
  perform app.notify(a.user_id, 'virement_annonce'::public.notification_type, jsonb_build_object(
    'destinataire', 'artisan',
    'chantier_id', c.id,
    'titre', c.title,
    'client', coalesce(cp.first_name, app.client_display_name(c.client_id)),
    'tranche', v_due ->> 'tranche',
    'montant', (v_due ->> 'montant_cents')::bigint,
    'avenant', (v_due ->> 'avenant')::integer,
    'situation', (v_due ->> 'situation')::integer
  ))
  from public.artisans a
  left join public.profiles cp on cp.user_id = c.particulier_id
  where a.id = c.artisan_id;
  return v_at;
end;
$$;
revoke execute on function app.announce_transfer(uuid, text) from public, anon, authenticated;

/** « J'ai fait le virement » depuis le lien (client du carnet, sans compte). */
create function public.client_announce_transfer(p_token text)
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
  return app.announce_transfer(v_chantier, 'lien');
end;
$$;
revoke execute on function public.client_announce_transfer(text) from public;
grant execute on function public.client_announce_transfer(text) to anon, authenticated;

/** « J'ai fait le virement » depuis l'espace du particulier, sur son chantier. */
create function public.particulier_announce_transfer(p_chantier_id uuid)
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
  return app.announce_transfer(p_chantier_id, 'espace');
end;
$$;
revoke execute on function public.particulier_announce_transfer(uuid) from public, anon;
grant execute on function public.particulier_announce_transfer(uuid) to authenticated;

/**
 * « Je l'ai reçu » : règlement noté par virement, reçu aujourd'hui, comme le tiroir « Noter un
 * règlement » (montant recalculé par la base, facture émise) ; patron seulement.
 */
create function public.artisan_confirm_transfer(p_notice_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  n public.transfer_notices;
  v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  select * into n from public.transfer_notices
  where id = p_notice_id and artisan_id = v_artisan
  for update;
  if v_artisan is null or not found then
    raise exception 'Annonce introuvable' using errcode = '42501';
  end if;
  if n.status <> 'annonce' then
    return n.status;
  end if;
  if n.kind = 'situation' then
    perform public.artisan_settle_invoice(n.invoice_id, 'virement', v_today, null);
  else
    perform public.artisan_record_settlement(gen_random_uuid(), n.chantier_id, n.kind::public.payment_kind,
      'virement', v_today, null, n.amendment_id);
  end if;
  update public.transfer_notices set status = 'recu', resolved_at = now()
  where id = n.id and status = 'annonce';
  return 'recu';
end;
$$;
revoke execute on function public.artisan_confirm_transfer(uuid) from public, anon;
grant execute on function public.artisan_confirm_transfer(uuid) to authenticated;

/** « Pas encore » : l'annonce est annulée, la relance reprend ; patron seulement. */
create function public.artisan_dismiss_transfer(p_notice_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  n public.transfer_notices;
begin
  select * into n from public.transfer_notices
  where id = p_notice_id and artisan_id = v_artisan
  for update;
  if v_artisan is null or not found then
    raise exception 'Annonce introuvable' using errcode = '42501';
  end if;
  if n.status = 'annonce' then
    update public.transfer_notices set status = 'pas_encore', resolved_at = now() where id = n.id;
    return 'pas_encore';
  end if;
  return n.status;
end;
$$;
revoke execute on function public.artisan_dismiss_transfer(uuid) from public, anon;
grant execute on function public.artisan_dismiss_transfer(uuid) to authenticated;

-- Somme payée autrement (carte, règlement noté) : son annonce n'est plus à vérifier.
create function app.close_transfer_notices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'payments' then
    update public.transfer_notices set status = 'recu', resolved_at = now()
    where chantier_id = new.chantier_id and status = 'annonce'
      and (
        (kind = new.kind::text and amendment_id is not distinct from new.amendment_id)
        -- Solde payé : démarrage et acomptes d'avenant y sont compris.
        or (new.kind = 'solde' and kind in ('demarrage', 'acompte_avenant'))
      );
  else
    update public.transfer_notices set status = 'recu', resolved_at = now()
    where invoice_id = new.id and status = 'annonce';
  end if;
  return null;
end;
$$;
revoke execute on function app.close_transfer_notices() from public, anon, authenticated;
create trigger payments_close_transfer_notices
  after insert or update of status on public.payments
  for each row when (new.status = 'paye')
  execute function app.close_transfer_notices();
create trigger invoices_close_transfer_notices
  after update of paid_on on public.invoices
  for each row when (old.paid_on is null and new.paid_on is not null)
  execute function app.close_transfer_notices();

/** Virements annoncés encore à vérifier, pour « À encaisser » dans Argent. */
create function app.money_transfer_notices(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'chantier_id', c.id,
    'chantier', c.title,
    'client', coalesce(app.client_display_name(c.client_id),
      nullif(btrim(concat_ws(' ', cp.first_name, cp.last_name)), '')),
    'tranche', n.kind,
    'due_key', n.due_key,
    'avenant', a.number,
    'situation', (i.document #>> '{situation,number}')::integer,
    'numero', i.numero,
    'montant_cents', n.amount_cents,
    'le', n.created_at
  ) order by n.created_at), '[]'::jsonb)
  from public.transfer_notices n
  join public.chantiers c on c.id = n.chantier_id
  left join public.profiles cp on cp.user_id = c.particulier_id
  left join public.quote_amendments a on a.id = n.amendment_id
  left join public.invoices i on i.id = n.invoice_id
  where n.artisan_id = p_artisan_id and n.status = 'annonce'
$$;
revoke execute on function app.money_transfer_notices(uuid) from public, anon, authenticated;

create or replace function public.my_money_overview(p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with a as (select app.my_owned_artisan_id() as id),
  m as (select date_trunc('month', p_now at time zone 'Europe/Paris')::date as cur)
  select jsonb_build_object(
    'inclus', coalesce((app.artisan_agents(a.id, p_now) -> 'agents' ->> 'comptable_avance')::boolean, false),
    'relances_auto', coalesce((select s.auto from public.payment_reminder_settings s where s.artisan_id = a.id), false),
    'mois', app.money_month(a.id, m.cur),
    'mois_precedent', app.money_month(a.id, (m.cur - interval '1 month')::date),
    'a_encaisser', app.money_open_items(a.id),
    'a_rembourser', app.money_refund_items(a.id),
    -- Lot 113 (ADR 0491) : virements annoncés par les clients, à vérifier.
    'virements_annonces', app.money_transfer_notices(a.id),
    'sans_facture', app.money_paid_without_invoice(a.id, p_now)
  )
  from a, m
  where a.id is not null
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. Relances et e-mails des clients du carnet
-- ---------------------------------------------------------------------------------------------
-- Relance : suspendue pendant un virement annoncé ; au client du carnet, par e-mail avec le lien
-- (bouton « Payer »), au particulier comme avant.
create or replace function app.remind_payment(
  p_artisan_id uuid,
  p_chantier_id uuid,
  p_kind public.payment_kind,
  p_mode text,
  p_step smallint,
  p_now timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_client uuid;
  v_carnet uuid;
  v_title text;
  v_company text;
begin
  select x into v_item
  from jsonb_array_elements(app.money_open_items(p_artisan_id)) with ordinality as e(x, n)
  where x ->> 'chantier_id' = p_chantier_id::text and x ->> 'tranche' = p_kind::text
  order by e.n
  limit 1;
  if v_item is null then
    return false;
  end if;
  -- Virement annoncé par le client (F-298) : pas de relance tant que l'artisan n'a pas vérifié.
  if exists (
    select 1 from public.transfer_notices n
    where n.chantier_id = p_chantier_id and n.status = 'annonce' and n.kind = p_kind::text
      and n.amendment_id is not distinct from (v_item ->> 'amendment_id')::uuid
  ) then
    return false;
  end if;
  select c.particulier_id, c.client_id, c.title into v_client, v_carnet, v_title
  from public.chantiers c where c.id = p_chantier_id;
  select coalesce(a.nom_commercial, a.raison_sociale, app.artisan_display_name(a.id)) into v_company
  from public.artisans a where a.id = p_artisan_id;
  if v_client is not null then
    perform app.notify(v_client, 'paiement_relance', jsonb_build_object(
      'chantier_id', p_chantier_id,
      'titre', v_title,
      'artisan', v_company,
      'tranche', p_kind,
      'montant', (v_item ->> 'montant_cents')::bigint,
      -- Acompte d'un avenant (F-297) : « l'acompte de l'avenant n° X » (clé absente sinon).
      'avenant', (v_item ->> 'avenant')::integer
    ));
  elsif v_carnet is not null then
    -- Client du carnet (F-298) : e-mail avec le lien du devis, payable sans compte.
    perform app.enqueue_client_money_email(p_chantier_id, 'relance_paiement', jsonb_build_object(
      'artisan', v_company,
      'tranche', p_kind,
      'montant', (v_item ->> 'montant_cents')::bigint,
      'avenant', (v_item ->> 'avenant')::integer
    ));
  end if;
  insert into public.payment_reminders (artisan_id, chantier_id, kind, mode, step, sent_at)
  values (p_artisan_id, p_chantier_id, p_kind, p_mode, p_step, p_now);
  return true;
end;
$$;
revoke execute on function app.remind_payment(uuid, uuid, public.payment_kind, text, smallint, timestamptz)
  from public, anon, authenticated;

-- Facture de situation émise pour un client du carnet : e-mail avec le lien pour la payer ;
-- paiement par carte reçu (facture d'acompte, de démarrage, d'acompte d'avenant ou de solde) :
-- reçu par e-mail, avec le lien vers la facture acquittée.
create function app.email_client_invoice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payments;
begin
  if new.chantier_id is null then
    return null;
  end if;
  if new.kind = 'situation' then
    perform app.enqueue_client_money_email(new.chantier_id, 'facture', jsonb_build_object(
      'tranche', 'situation',
      'montant', new.total_ttc_cents - app.invoice_credited_cents(new.id),
      'situation', (new.document #>> '{situation,number}')::integer,
      'facture', new.numero,
      'invoice_id', new.id,
      'echeance', new.due_on
    ));
  elsif new.payment_id is not null then
    select * into p from public.payments where id = new.payment_id;
    if p.method = 'stripe' then
      perform app.enqueue_client_money_email(new.chantier_id, 'recu', jsonb_build_object(
        'tranche', p.kind,
        'montant', p.amount_cents,
        'avenant', (select a.number from public.quote_amendments a where a.id = p.amendment_id),
        'facture', new.numero,
        'invoice_id', new.id
      ));
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function app.email_client_invoice() from public, anon, authenticated;
create trigger invoices_email_client
  after insert on public.invoices
  for each row execute function app.email_client_invoice();
