-- F-336 (ADR 0519) : les 2 mois gratuits ne commencent jamais avant l'ouverture de MENAO aux
-- particuliers (réglage « ouverture_demandes », ADR 0501). Un artisan dont la fiche est en ligne
-- avant l'ouverture garde ses 2 mois entiers, à partir du jour de l'ouverture. Sans date
-- enregistrée, MENAO est considéré comme ouvert (app.requests_open).
create or replace function public.subscription_trial_start_candidates(p_limit int default 50)
returns table (artisan_id uuid, stripe_subscription_id text, subscription_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select s.artisan_id, s.stripe_subscription_id, s.id
  from public.subscriptions s
  where app.requests_open()
    and s.status = 'trialing'
    and s.engagement_version is not null
    and s.essai_demarre_le is null
    and s.arret_demande_le is null
    and app.artisan_is_visible(s.artisan_id)
  order by s.created_at
  limit greatest(1, least(coalesce(p_limit, 50), 200))
$$;
revoke execute on function public.subscription_trial_start_candidates(int) from public, anon, authenticated;
grant execute on function public.subscription_trial_start_candidates(int) to service_role;
