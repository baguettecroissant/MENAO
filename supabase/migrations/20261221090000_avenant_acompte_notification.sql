-- F-297, finitions du lot 112 F2 (ADR 0490) :
-- 1. l'artisan (et son chef d'équipe) est prévenu quand l'acompte d'un avenant est payé, par carte
--    (record_payment) ou noté (artisan_record_settlement) : « Acompte de l'avenant n° X reçu ».
--    Sans montant, comme les autres notifications de l'avenant copiées au chef d'équipe (ADR 0488).
-- 2. la relance d'un acompte d'avenant (app.remind_payment) porte le numéro de l'avenant.
-- 3. l'argent du chantier (avenants, situations, avoirs, vrai solde) : une seule source pour les
--    écrans, public.chantier_money_summary (et sa version par lien sécurisé).
-- 4. un avoir (de trop-perçu ou saisi par l'artisan) reprend l'émetteur de la facture qu'il
--    crédite : mêmes coordonnées de l'entreprise que les autres factures du chantier.

-- ---------------------------------------------------------------------------------------------
-- 1. Notification de l'acompte d'avenant payé
-- ---------------------------------------------------------------------------------------------
create function app.notify_amendment_deposit_paid(p_payment_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select app.notify(ar.user_id, 'acompte_avenant_paye'::public.notification_type, jsonb_build_object(
    'destinataire', 'artisan',
    'chantier_id', c.id,
    'titre', c.title,
    'client', coalesce(cp.first_name, app.client_display_name(c.client_id)),
    'amendment_id', a.id,
    'avenant', a.number,
    'numero', q.numero,
    'facture', (select i.numero from public.invoices i where i.payment_id = p.id),
    -- Règlement noté (virement, chèque…) ; rien pour un paiement par carte sur MENAO.
    'moyen', case when p.method <> 'stripe' then p.method end
  ))
  from public.payments p
  join public.quote_amendments a on a.id = p.amendment_id
  join public.quotes q on q.id = p.quote_id
  join public.chantiers c on c.id = p.chantier_id
  join public.artisans ar on ar.id = c.artisan_id
  left join public.profiles cp on cp.user_id = c.particulier_id
  where p.id = p_payment_id and p.kind = 'acompte_avenant' and p.status = 'paye'
$$;
revoke execute on function app.notify_amendment_deposit_paid(uuid) from public, anon, authenticated;

-- Fonctions existantes complétées en place (texte attendu vérifié, sinon la migration échoue).
do $do$
declare
  v_patch record;
  v_def text;
begin
  for v_patch in
    select * from (values
      -- Paiement par carte (webhook Stripe).
      ('public.record_payment(uuid, public.payment_kind, text, text, text, bigint, public.payment_status, uuid)',
       $a$      -- Acompte d'un avenant (lot 112 F2) : facture émise, le chantier ne change pas d'état.
      null;$a$,
       $b$      -- Acompte d'un avenant (lot 112 F2) : facture émise, le chantier ne change pas d'état ;
      -- l'artisan est prévenu (F-297).
      perform app.notify_amendment_deposit_paid(p.id);$b$,
       1),
      -- Règlement noté par l'artisan.
      ('public.artisan_record_settlement(uuid, uuid, public.payment_kind, text, date, text, uuid)',
       $a$  elsif p_kind = 'demarrage' and exists (select 1 from public.chantier_transitions t$a$,
       $b$  elsif p_kind = 'acompte_avenant' then
    -- Acompte d'un avenant (F-297) : notification, sans changer l'état du chantier.
    perform app.notify_amendment_deposit_paid(p.id);
  elsif p_kind = 'demarrage' and exists (select 1 from public.chantier_transitions t$b$,
       1),
      -- Chef d'équipe : copie de la notification, comme l'avenant signé.
      ('app.share_notification_with_team()',
       $a$'avenant_signe', 'avenant_refuse'$a$,
       $b$'avenant_signe', 'avenant_refuse', 'acompte_avenant_paye'$b$,
       1),
      -- Avoir de trop-perçu : même émetteur (coordonnées de l'entreprise) que la facture créditée,
      -- figé à l'envoi du devis, et non le compte de l'artisan au jour de l'avoir.
      ('app.issue_overpayment_credit_notes(uuid)',
       $a$'issuer', app.issuer_snapshot(a.artisan_id),$a$,
       $b$'issuer', coalesce(o.document -> 'issuer', app.issuer_snapshot(a.artisan_id)),$b$,
       1),
      -- Avoir saisi par l'artisan (lot 111 C2a) : même correction.
      ('public.artisan_issue_credit_note(uuid, uuid, bigint, text)',
       $a$app.issuer_snapshot(v_artisan)$a$,
       $b$coalesce(o.document -> 'issuer', app.issuer_snapshot(v_artisan))$b$,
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
-- 2. Relance : numéro de l'avenant pour l'acompte d'un avenant (le plus ancien encore dû, les
--    relances étant comptées par tranche).
-- ---------------------------------------------------------------------------------------------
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
  select c.particulier_id, c.title into v_client, v_title from public.chantiers c where c.id = p_chantier_id;
  select coalesce(a.nom_commercial, a.raison_sociale, app.artisan_display_name(a.id)) into v_company
  from public.artisans a where a.id = p_artisan_id;
  perform app.notify(v_client, 'paiement_relance', jsonb_build_object(
    'chantier_id', p_chantier_id,
    'titre', v_title,
    'artisan', v_company,
    'tranche', p_kind,
    'montant', (v_item ->> 'montant_cents')::bigint,
    -- Acompte d'un avenant (F-297) : « l'acompte de l'avenant n° X » (clé absente sinon).
    'avenant', (v_item ->> 'avenant')::integer
  ));
  insert into public.payment_reminders (artisan_id, chantier_id, kind, mode, step, sent_at)
  values (p_artisan_id, p_chantier_id, p_kind, p_mode, p_step, p_now);
  return true;
end;
$$;
revoke execute on function app.remind_payment(uuid, uuid, public.payment_kind, text, smallint, timestamptz)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Argent du chantier : une seule source pour les écrans (pro, particulier, lien client).
--    Devis signé, avenants signés, total du chantier, encaissé, reste à facturer au solde
--    (app.quote_balance) et les pièces (échéancier, avenants signés et leur acompte, paiements,
--    factures et avoirs du devis) dont @menao/core (chantierPayments) tire les lignes.
-- ---------------------------------------------------------------------------------------------
create function app.chantier_money_summary_of(p_chantier_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'chantier_id', c.id,
    'status', c.status,
    'quote_id', q.id,
    'quote_numero', q.numero,
    'quote_signed_at', q.signed_at,
    'quote_total_cents', q.total_ttc_cents,
    'amendments_total_cents', am.total_cents,
    'total_cents', q.total_ttc_cents + am.total_cents,
    'amendment_count', am.count,
    'collected_cents', coalesce((
      select sum(p.amount_cents) from public.payments p where p.quote_id = q.id and p.status = 'paye'
    ), 0) + coalesce((
      select sum(i.total_ttc_cents) from public.invoices i
      where i.quote_id = q.id and i.kind = 'situation' and i.paid_on is not null
    ), 0),
    'balance_cents', greatest(0, app.quote_balance(q.id)),
    'started_at', (select max(e.created_at) from public.chantier_events e
      where e.chantier_id = c.id and e.to_status = 'en_cours'),
    'received_at', (select max(e.created_at) from public.chantier_events e
      where e.chantier_id = c.id and e.to_status = 'receptionne'),
    'schedule', coalesce(q.payment_schedule, '[]'::jsonb),
    'amendments', am.items,
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'kind', p.kind,
        'status', p.status,
        'amount_cents', p.amount_cents,
        'paid_at', p.paid_at,
        'amendment_id', p.amendment_id
      ) order by p.created_at)
      from public.payments p where p.quote_id = q.id
    ), '[]'::jsonb),
    'invoices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id,
        'kind', i.kind,
        'numero', i.numero,
        'issued_on', i.issued_on,
        'total_ttc_cents', i.total_ttc_cents,
        'paid_on', i.paid_on,
        'payment_id', i.payment_id,
        'amendment_id', i.amendment_id,
        'credited_invoice_id', i.credited_invoice_id,
        'situation_number', (i.document #>> '{situation,number}')::integer
      ) order by i.issued_on, i.numero)
      from public.invoices i where i.quote_id = q.id
    ), '[]'::jsonb)
  )
  from public.chantiers c
  join lateral (
    select q2.* from public.quotes q2
    where q2.chantier_id = c.id and q2.status = 'signe'
    order by q2.version desc
    limit 1
  ) q on true
  cross join lateral (
    select coalesce(sum(a.total_ttc_cents), 0)::bigint as total_cents,
      count(*)::integer as count,
      coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id,
        'number', a.number,
        'total_ttc_cents', a.total_ttc_cents,
        'deposit_cents', app.amendment_deposit_cents(a.total_ttc_cents, a.payment_mode, a.deposit_percent),
        'signed_at', a.signed_at
      ) order by a.number), '[]'::jsonb) as items
    from public.quote_amendments a
    where a.quote_id = q.id and a.status = 'signe'
  ) am
  where c.id = p_chantier_id
$$;
revoke execute on function app.chantier_money_summary_of(uuid) from public, anon, authenticated;

/**
 * Argent d'un chantier (F-297) pour l'entreprise (patron ou chef d'équipe : droit « argent »), le
 * particulier du chantier ou l'équipe MENAO ; null sans devis signé.
 */
create function public.chantier_money_summary(p_chantier_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.chantiers c
    where c.id = p_chantier_id
      and (c.artisan_id = app.my_manager_artisan_id()
        or c.particulier_id = (select auth.uid())
        or app.is_staff())
  ) then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  return app.chantier_money_summary_of(p_chantier_id);
end;
$$;
revoke execute on function public.chantier_money_summary(uuid) from public, anon;
grant execute on function public.chantier_money_summary(uuid) to authenticated;

/** Même chose pour le client du carnet, par le lien sécurisé de son devis ; null si le lien ne vaut rien. */
create function public.client_chantier_money_summary(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select app.chantier_money_summary_of(q.chantier_id)
  from public.quotes q
  where q.id = (app.quote_link_of(p_token)).quote_id
$$;
revoke execute on function public.client_chantier_money_summary(text) from public;
grant execute on function public.client_chantier_money_summary(text) to anon, authenticated;
