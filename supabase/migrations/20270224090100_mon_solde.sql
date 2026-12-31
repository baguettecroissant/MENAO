-- « Mon solde » (F-498, ADR 0658) : l'argent de l'artisan chez Stripe, vu et géré dans MENAO. Rien
-- n'est copié : le solde et les virements sont lus chez Stripe par connect-balance. La base apporte
-- le client et le chantier de chaque paiement, le réglage « Me prévenir » et les alertes.

-- ------------------------------------------------------------------ client et chantier d'un paiement
-- Service seulement. p_intents null : les derniers paiements reçus (comptes de démonstration).
create function public.connect_known_payments(p_artisan_id uuid, p_intents text[] default null)
returns table (
  payment_intent text,
  client text,
  titre text,
  tranche text,
  chantier_id uuid,
  montant bigint,
  paye_le date
)
language sql
stable
security definer
set search_path = ''
as $$
  with recus as (
    select p.stripe_payment_intent_id as intent, p.kind::text as tranche, p.chantier_id,
      p.amount_cents::bigint as montant, p.paid_at, p.id
    from public.payments p
    where p.artisan_id = p_artisan_id and p.method = 'stripe'
      and case when p_intents is null then p.status = 'paye'
        else p.stripe_payment_intent_id = any (p_intents) end
    union all
    select ip.stripe_payment_intent_id, 'situation', ip.chantier_id, ip.amount_cents, ip.paid_at, ip.id
    from public.invoice_payments ip
    where ip.artisan_id = p_artisan_id
      and case when p_intents is null then ip.status = 'paye'
        else ip.stripe_payment_intent_id = any (p_intents) end
  )
  select coalesce(r.intent, r.id::text),
    coalesce(app.client_display_name(c.client_id), nullif(btrim(pr.first_name), '')),
    c.title, r.tranche, r.chantier_id, r.montant,
    (r.paid_at at time zone 'Europe/Paris')::date
  from recus r
  join public.chantiers c on c.id = r.chantier_id
  left join public.profiles pr on pr.user_id = c.particulier_id
  order by r.paid_at desc nulls last
  limit case when p_intents is null then 60 end
$$;
revoke all on function public.connect_known_payments(uuid, text[]) from public, anon, authenticated;
grant execute on function public.connect_known_payments(uuid, text[]) to service_role;

-- ------------------------------------------------------------------ « Me prévenir »
-- Coupé : seul un virement refusé est encore signalé. Allumé par défaut.
create function app.payout_alerts_wanted(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select (p.notification_preferences ->> 'virements')::boolean
    from public.profiles p where p.user_id = p_user_id
  ), true)
$$;
revoke all on function app.payout_alerts_wanted(uuid) from public, anon, authenticated;

create function public.my_payout_alerts()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when app.my_team_role() = 'patron'
    then app.payout_alerts_wanted((select auth.uid())) end
$$;
revoke all on function public.my_payout_alerts() from public, anon;
grant execute on function public.my_payout_alerts() to authenticated;

create function public.set_payout_alerts(p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if app.my_team_role() is distinct from 'patron' then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  if p_enabled is null then
    raise exception 'Réglage incomplet' using errcode = '22023';
  end if;
  update public.profiles
  set notification_preferences = coalesce(notification_preferences, '{}'::jsonb)
    || jsonb_build_object('virements', p_enabled)
  where user_id = (select auth.uid());
  if not found then
    raise exception 'Profil introuvable' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.set_payout_alerts(boolean) from public, anon;
grant execute on function public.set_payout_alerts(boolean) to authenticated;

-- ------------------------------------------------------------------ alertes
-- Virement parti, arrivé ou refusé, au patron. Appelée par payout-webhook seulement. Une seule
-- alerte par virement et par étape, même si Stripe répète son événement.
create function public.record_payout_alert(
  p_stripe_account_id text,
  p_moment text,
  p_payout_id text,
  p_amount_cents bigint,
  p_arrival date,
  p_last4 text default null,
  p_refusal text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_type public.notification_type;
begin
  v_type := case p_moment
    when 'parti' then 'virement_parti'::public.notification_type
    when 'arrive' then 'virement_arrive'::public.notification_type
    when 'refuse' then 'virement_refuse'::public.notification_type
  end;
  if v_type is null or coalesce(p_payout_id, '') = '' or p_amount_cents is null or p_arrival is null then
    raise exception 'Alerte de virement incomplète' using errcode = '22023';
  end if;
  select a.user_id into v_user from public.artisans a where a.stripe_account_id = p_stripe_account_id;
  if v_user is null then
    return 'inconnu';
  end if;
  if p_moment <> 'refuse' and not app.payout_alerts_wanted(v_user) then
    return 'coupee';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('virement:' || p_payout_id, 0));
  if exists (
    select 1 from public.notifications n
    where n.user_id = v_user and n.type = v_type and n.data ->> 'virement' = p_payout_id
  ) then
    return 'deja';
  end if;
  perform app.notify(v_user, v_type, jsonb_build_object(
    'virement', p_payout_id,
    'montant', p_amount_cents,
    'arrivee', p_arrival,
    'compte', p_last4,
    'motif', p_refusal
  ));
  return 'notifie';
end;
$$;
revoke all on function public.record_payout_alert(text, text, text, bigint, date, text, text)
  from public, anon, authenticated;
grant execute on function public.record_payout_alert(text, text, text, bigint, date, text, text)
  to service_role;

-- Parti et arrivé : application et push, jamais d'e-mail. Refusé : par e-mail aussi, toujours.
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('app.email_wanted(uuid, public.notification_type)'::regprocedure);
begin
  if pg_catalog.strpos(v_def, $a$'factures_electroniques_recues')$a$) = 0 then
    raise exception 'app.email_wanted : texte attendu introuvable';
  end if;
  execute pg_catalog.replace(v_def, $a$'factures_electroniques_recues')$a$,
    $a$'factures_electroniques_recues', 'virement_parti', 'virement_arrive')$a$);
end;
$do$;
