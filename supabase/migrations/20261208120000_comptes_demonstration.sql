-- Comptes de démonstration (F-260, ADR 0456) : pour les essais de bout en bout et les vidéos, une
-- fiche retirée du site public (masque_public, ADR 0387) reste proposée aux seuls comptes de
-- démonstration. Le drapeau `demo` vit dans app_metadata (posé par l'équipe, jamais par
-- l'utilisateur, CLAUDE.md règle 7). Le public, les pages pré-générées (clé anonyme) et les
-- comptes ordinaires ne voient rien de plus.

-- Session courante d'un compte de démonstration (jeton signé : app_metadata.demo = true).
create or replace function app.is_demo_session()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'demo') = 'true', false)
$$;

-- Compte de démonstration, lu sur le compte lui-même (et non sur la session).
create or replace function app.is_demo_account(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select (u.raw_app_meta_data ->> 'demo') = 'true' from auth.users u where u.id = p_user_id),
    false)
$$;
revoke all on function app.is_demo_account(uuid) from public, anon;
grant execute on function app.is_demo_account(uuid) to authenticated, service_role;

-- Visible des particuliers et destinataire des demandes : validé + abonnement actif + compte de
-- paiement capable d'encaisser + fiche non retirée du site public, ou retirée mais artisan de
-- démonstration vu depuis une session de démonstration.
create or replace function app.artisan_is_visible(p_artisan_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.artisans a
    where a.id = p_artisan_id and a.status = 'valide' and a.connect_charges_enabled
      and app.artisan_subscription_active(a.id)
      and (not a.masque_public or (app.is_demo_session() and app.is_demo_account(a.user_id)))
  )
$$;
