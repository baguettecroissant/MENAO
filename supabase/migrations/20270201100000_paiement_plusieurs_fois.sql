-- F-447 (ADR 0609) : paiement d'un chantier en 2, 3 ou 4 fois, par Alma, sur la page de paiement
-- Stripe de l'artisan. L'artisan le choisit (éteint par défaut, il paie les frais) ; Premium et
-- Ultimate. L'accord d'Alma vient de Stripe (capacité « alma_payments » du compte de l'artisan).
-- MENAO ne touche pas l'argent (règle 12).
-- TODO(legal) : crédit à la consommation ; textes et statut de l'artisan et de MENAO à valider.

update public.plans
set limites = jsonb_set(coalesce(limites, '{}'::jsonb), '{agents,paiement_fois}',
  to_jsonb(code in ('premium', 'entreprise')), true);

alter table public.artisans
  add column connect_alma_status text
    check (connect_alma_status in ('active', 'pending', 'inactive'));

alter table public.artisan_pricing_settings
  add column installments_enabled boolean not null default false;

/**
 * Paiement en plusieurs fois ouvert aux clients de cet artisan : choisi par lui, compris dans sa
 * formule, compte Stripe prêt et accord d'Alma. Seule règle, relue à chaque paiement.
 */
create function app.installments_open(p_artisan_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select s.installments_enabled
      and a.stripe_account_id is not null
      and coalesce(a.connect_charges_enabled, false)
      and coalesce(a.connect_alma_status = 'active', false)
      and coalesce((app.plan_limits(a.id) #>> '{agents,paiement_fois}')::boolean, false)
    from public.artisans a
    join public.artisan_pricing_settings s on s.artisan_id = a.id
    where a.id = p_artisan_id), false)
$$;
revoke execute on function app.installments_open(uuid) from public, anon, authenticated;

/** Où en est l'entreprise connectée (patron et responsable) ; null pour les autres. */
create function public.artisan_installments()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'formule', coalesce((app.plan_limits(a.id) #>> '{agents,paiement_fois}')::boolean, false),
    -- Entrepreneur individuel (catégorie juridique 1000) : pas accepté par Alma.
    'individuel', coalesce(a.forme_juridique_code = '1000', false),
    'compte', a.stripe_account_id is not null and coalesce(a.connect_charges_enabled, false),
    'alma', a.connect_alma_status,
    'actif', coalesce(s.installments_enabled, false))
  from public.artisans a
  left join public.artisan_pricing_settings s on s.artisan_id = a.id
  where a.id = app.my_manager_artisan_id()
$$;
revoke execute on function public.artisan_installments() from public, anon;
grant execute on function public.artisan_installments() to authenticated;

/** « Accepter le paiement en plusieurs fois » : l'éteindre est toujours possible. */
create function public.artisan_set_installments(p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
begin
  if v_artisan is null then
    raise exception 'Réservé à l''entreprise' using errcode = '42501';
  end if;
  if p_on is null then
    raise exception 'Réglage invalide.' using errcode = '22023';
  end if;
  if p_on then
    if not coalesce((app.plan_limits(v_artisan) #>> '{agents,paiement_fois}')::boolean, false) then
      raise exception 'Le paiement en plusieurs fois est compris dans les formules Premium et Ultimate.'
        using errcode = '22023';
    end if;
    if not exists (select 1 from public.artisans a
                   where a.id = v_artisan and a.connect_charges_enabled
                     and a.connect_alma_status = 'active') then
      raise exception 'Alma n''a pas encore accepté votre entreprise.' using errcode = '22023';
    end if;
  end if;
  insert into public.artisan_pricing_settings (artisan_id, installments_enabled)
  values (v_artisan, p_on)
  on conflict (artisan_id) do update set installments_enabled = excluded.installments_enabled;
  return public.artisan_installments();
end;
$$;
revoke execute on function public.artisan_set_installments(boolean) from public, anon;
grant execute on function public.artisan_set_installments(boolean) to authenticated;

/**
 * Paiement en plusieurs fois possible pour ce chantier : ouvert par l'artisan, et client
 * particulier (Alma ne finance pas les professionnels : SCI, syndic, entreprise du carnet).
 */
create function app.chantier_installments_open(p_chantier_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select k.kind is distinct from 'pro' and app.installments_open(c.artisan_id)
    from public.chantiers c
    left join public.clients k on k.id = c.client_id
    where c.id = p_chantier_id), false)
$$;
revoke execute on function app.chantier_installments_open(uuid) from public, anon, authenticated;

/** Dernier contrôle au moment de payer (deposit-checkout, link-checkout) : rôle service seul. */
create function public.installments_open_for_quote(p_quote_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select app.chantier_installments_open(q.chantier_id) from public.quotes q
                   where q.id = p_quote_id), false)
$$;
revoke execute on function public.installments_open_for_quote(uuid) from public, anon, authenticated;
grant execute on function public.installments_open_for_quote(uuid) to service_role;

-- Ce que le client voit pour payer (lien ou espace) : « installments » en plus.
create or replace function app.chantier_pay_view(p_chantier_id uuid)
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
    'retention', app.chantier_retention_of(c.id),
    'card', a.stripe_account_id is not null and coalesce(a.connect_charges_enabled, false),
    'installments', app.chantier_installments_open(c.id)
  )
  from public.chantiers c
  join public.artisans a on a.id = c.artisan_id
  left join public.artisan_bank_details b on b.artisan_id = a.id
  cross join lateral (select app.chantier_due_items(c.id) -> 0 as item) d
  where c.id = p_chantier_id
$$;
