-- Parrainage : 10 mois offerts par année civile au plus, au lieu de 12 (F-382, ADR 0552).
-- L'article 3.7 du contrat signé par l'artisan fixe cette limite. Seule la valeur change : la
-- fonction reste celle de 20261022094720_parrainage_v2.sql. Aucun artisan n'a de mois offert à ce
-- jour, rien n'est repris à personne.
create or replace function public.record_subscription_payment(p_stripe_subscription_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid;
  v_referral uuid;
  v_referrer uuid;
  v_same_company boolean;
begin
  update public.subscriptions set first_paid_at = now()
  where stripe_subscription_id = p_stripe_subscription_id and first_paid_at is null
  returning artisan_id into v_artisan;
  if v_artisan is null then
    return false;
  end if;
  perform app.create_partner_commission('abonne_payant', null, v_artisan);

  select r.id, r.referrer_artisan_id, coalesce(f.siren = p.siren, false)
  into v_referral, v_referrer, v_same_company
  from public.artisan_referrals r
  join public.artisans f on f.id = r.referred_artisan_id
  join public.artisans p on p.id = r.referrer_artisan_id
  where r.referred_artisan_id = v_artisan and r.status = 'en_attente';
  if v_referral is null then
    return true;
  end if;
  if v_same_company then
    perform app.cancel_same_company_referral(v_referral);
    return true;
  end if;
  -- Plafond annuel : deux filleuls qui paient au même instant sont comptés l'un après l'autre.
  perform pg_advisory_xact_lock(hashtextextended('menao.parrainage.' || v_referrer::text, 0));
  update public.artisan_referrals set status = 'recompense', rewarded_at = now() where id = v_referral;
  -- 10 : REFERRAL_MONTHS_PER_YEAR (@menao/core).
  if app.referrer_months_this_year(v_referrer) < 10 then
    insert into public.artisan_free_months (artisan_id, referral_id) values (v_referrer, v_referral);
  end if;
  return true;
end;
$$;
