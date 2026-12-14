-- Lot 111 · C1 (F-286, ADR 0481) : règlements notés par l'entreprise (virement, chèque, espèces,
-- carte hors MENAO) et réception notée pour les chantiers du carnet.
--
-- Un règlement noté est un paiement comme un autre (table payments, état « payé ») : le solde,
-- l'encaissé du mois, les relances et les factures en tiennent compte sans autre changement. Il
-- porte son moyen et n'a pas de compte Stripe. MENAO ne touche aucun argent : l'entreprise déclare
-- ce qu'elle a reçu, la facture part comme après un paiement par carte (CLAUDE.md règle 12).
-- TODO(legal) : plafond des paiements en espèces entre un particulier et un professionnel
-- (prévenu sans bloquer) ; mention du moyen de paiement sur la facture.

alter table public.payments
  add column method text not null default 'stripe'
    check (method in ('stripe', 'virement', 'cheque', 'especes', 'carte_hors_menao')),
  add column reference text check (reference is null or char_length(reference) <= 140),
  add column recorded_by uuid references auth.users (id) on delete set null,
  alter column stripe_account_id drop not null,
  add constraint payments_moyen check (
    (method = 'stripe' and stripe_account_id is not null)
    or (method <> 'stripe' and stripe_account_id is null and stripe_checkout_session_id is null
        and stripe_payment_intent_id is null and status = 'paye')
  );

comment on column public.payments.method is
  'stripe : paiement en ligne ; sinon règlement noté par l''entreprise (toujours payé, sans Stripe).';

-- ---------------------------------------------------------------------------------------------
-- « J'ai reçu un règlement » : même effet qu'un paiement par carte (facture, étape du chantier).
-- Identifiant donné par l'écran : un second envoi (réseau coupé, double toucher) ne crée rien.
-- ---------------------------------------------------------------------------------------------
create function public.artisan_record_settlement(
  p_id uuid,
  p_chantier_id uuid,
  p_kind public.payment_kind,
  p_method text,
  p_received_on date,
  p_reference text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  c public.chantiers;
  q public.quotes;
  p public.payments;
  v_amount bigint;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_reference text := nullif(btrim(coalesce(p_reference, '')), '');
  v_invoice uuid;
begin
  if v_artisan is null then
    raise exception 'Réservé à l''entreprise' using errcode = '42501';
  end if;
  select * into p from public.payments where id = p_id;
  if found then
    if p.artisan_id <> v_artisan then
      raise exception 'Règlement introuvable' using errcode = '42501';
    end if;
    return jsonb_build_object('payment_id', p.id, 'amount_cents', p.amount_cents,
      'invoice_id', (select i.id from public.invoices i where i.payment_id = p.id),
      'numero', (select i.numero from public.invoices i where i.payment_id = p.id));
  end if;
  if p_method is null or p_method not in ('virement', 'cheque', 'especes', 'carte_hors_menao') then
    raise exception 'Moyen de règlement inconnu' using errcode = '22023';
  end if;
  if p_received_on is null or p_received_on > v_today or p_received_on < v_today - 366 then
    raise exception 'Date de réception invalide (pas dans le futur, moins d''un an)' using errcode = '22023';
  end if;
  if char_length(coalesce(v_reference, '')) > 140 then
    raise exception 'Référence trop longue (140 caractères au plus)' using errcode = '22023';
  end if;

  select * into c from public.chantiers
  where id = p_chantier_id and artisan_id = v_artisan
  for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  select * into q from public.quotes
  where chantier_id = c.id and status = 'signe'
  order by version desc limit 1;
  if not found then
    raise exception 'Devis signé introuvable' using errcode = '22023';
  end if;

  if p_kind = 'acompte' then
    if c.status <> 'devis_signe' then
      raise exception 'L''acompte se note juste après la signature du devis' using errcode = '22023';
    end if;
    select coalesce(sum((s ->> 'amount_cents')::bigint), 0) into v_amount
    from jsonb_array_elements(q.payment_schedule) s where s ->> 'trigger' = 'signature';
  elsif p_kind = 'demarrage' then
    if c.status not in ('en_cours', 'travaux_termines', 'reserves_a_lever') then
      raise exception 'Le paiement au démarrage se note une fois les travaux commencés, avant la réception'
        using errcode = '22023';
    end if;
    select coalesce(sum((s ->> 'amount_cents')::bigint), 0) into v_amount
    from jsonb_array_elements(q.payment_schedule) s where s ->> 'trigger' = 'demarrage';
  else
    if c.status <> 'receptionne' then
      raise exception 'Le solde se note une fois la réception des travaux faite' using errcode = '22023';
    end if;
    -- Le paiement au démarrage non réglé est compris dans le solde (comme pour la carte).
    if exists (select 1 from public.payments where quote_id = q.id and kind = 'demarrage' and status = 'en_cours') then
      raise exception 'Le paiement au démarrage est en cours par carte : le solde se note ensuite' using errcode = '22023';
    end if;
    update public.payments set status = 'annule'
    where quote_id = q.id and kind = 'demarrage' and status = 'en_attente';
    v_amount := app.quote_balance(q.id);
  end if;
  if coalesce(v_amount, 0) <= 0 then
    raise exception 'Rien n''est à régler pour cette étape' using errcode = '22023';
  end if;

  -- Un paiement par carte de la même étape : payé ou en cours, rien à noter ; ouvert par le client
  -- depuis moins de 24 h (durée de vie d'une session Stripe), on attend pour éviter un double paiement.
  select * into p from public.payments
  where quote_id = q.id and kind = p_kind and status in ('en_attente', 'en_cours', 'paye')
  for update;
  if found then
    if p.status = 'paye' then
      raise exception 'Cette étape est déjà réglée' using errcode = '22023';
    elsif p.status = 'en_cours' then
      raise exception 'Le client est en train de payer par carte : attendez le résultat' using errcode = '22023';
    elsif p.stripe_checkout_session_id is not null and p.updated_at > now() - interval '24 hours' then
      raise exception 'Le client a ouvert le paiement par carte il y a moins de 24 h : réessayez plus tard'
        using errcode = '22023';
    end if;
    update public.payments set status = 'annule' where id = p.id;
  end if;

  insert into public.payments (id, quote_id, chantier_id, artisan_id, kind, amount_cents, status, paid_at,
    method, reference, recorded_by)
  values (p_id, q.id, c.id, v_artisan, p_kind, v_amount, 'paye',
    case when p_received_on = v_today then now()
         else (p_received_on + time '12:00') at time zone 'Europe/Paris' end,
    p_method, v_reference, auth.uid())
  returning * into p;

  v_invoice := app.create_payment_invoice(p.id);
  update public.invoices
  set document = jsonb_set(document, '{invoice,payment}', jsonb_strip_nulls(jsonb_build_object(
    'method', p.method, 'reference', p.reference)))
  where id = v_invoice;

  if p_kind = 'acompte' then
    perform public.transition_chantier(c.id, 'acompte_paye', jsonb_build_object(
      'payment_id', p.id, 'montant', p.amount_cents, 'moyen', p.method));
  elsif p_kind = 'solde' then
    perform public.transition_chantier(c.id, 'solde_paye', jsonb_build_object(
      'payment_id', p.id, 'montant', p.amount_cents, 'moyen', p.method));
  elsif exists (select 1 from public.chantier_transitions t
                where t.from_status = c.status and t.event = 'demarrage_paye') then
    perform public.transition_chantier(c.id, 'demarrage_paye', jsonb_build_object(
      'payment_id', p.id, 'montant', p.amount_cents, 'moyen', p.method));
  end if;

  return jsonb_build_object('payment_id', p.id, 'amount_cents', p.amount_cents, 'invoice_id', v_invoice,
    'numero', (select i.numero from public.invoices i where i.id = v_invoice));
end;
$$;
revoke execute on function public.artisan_record_settlement(uuid, uuid, public.payment_kind, text, date, text)
  from public, anon;
grant execute on function public.artisan_record_settlement(uuid, uuid, public.payment_kind, text, date, text)
  to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Réception notée par l'entreprise : chantiers du carnet seulement (le client n'a pas de compte
-- pour signer le PV dans MENAO ; procès-verbal papier ou signé ailleurs). Mêmes transitions.
-- TODO(legal) : réception contradictoire (art. 1792-6 du code civil), PV gardé par l'entreprise.
-- ---------------------------------------------------------------------------------------------
create function public.artisan_record_reception(
  p_chantier_id uuid,
  p_received_on date,
  p_reserves text default null
)
returns public.chantier_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
  v_reserves text := nullif(btrim(coalesce(p_reserves, '')), '');
  v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  select * into c from public.chantiers
  where id = p_chantier_id and artisan_id = app.my_artisan_id()
  for update;
  if not found or c.origin <> 'client' then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if p_received_on is null or p_received_on > v_today or p_received_on < v_today - 366 then
    raise exception 'Date de réception invalide (pas dans le futur, moins d''un an)' using errcode = '22023';
  end if;
  if char_length(coalesce(v_reserves, '')) > 1000 then
    raise exception 'Réserves trop longues (1 000 caractères au plus)' using errcode = '22023';
  end if;
  if c.status = 'travaux_termines' then
    return public.transition_chantier(c.id,
      case when v_reserves is null then 'pv_sans_reserves'::public.chantier_event
           else 'pv_avec_reserves'::public.chantier_event end,
      jsonb_strip_nulls(jsonb_build_object('notee_par_entreprise', true, 'le', p_received_on,
        'reserves', v_reserves)));
  elsif c.status = 'reserves_a_lever' and v_reserves is null then
    return public.transition_chantier(c.id, 'reserves_levees',
      jsonb_build_object('notee_par_entreprise', true, 'le', p_received_on));
  end if;
  raise exception 'La réception se note une fois les travaux déclarés terminés' using errcode = '22023';
end;
$$;
revoke execute on function public.artisan_record_reception(uuid, date, text) from public, anon;
grant execute on function public.artisan_record_reception(uuid, date, text) to authenticated;
