-- Message à l'assureur (F-463, ADR 0626) : l'artisan inscrit avec un conseiller le met en copie. La
-- réponse arrive aussi au conseiller, qui aide à finir le dossier au lieu de perdre l'artisan.

/**
 * Le conseiller qui a inscrit l'artisan connecté : nom et adresse professionnelle. Rien sans
 * conseiller, ou s'il n'est plus actif. Dans l'inscription de démonstration, le conseiller connecté
 * se voit lui-même.
 */
create function public.my_signup_advisor()
returns table (nom text, email text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.nom, u.email::text
  from public.commercials c
  join auth.users u on u.id = c.user_id
  where c.status = 'actif' and u.email is not null
    and (
      c.id = (
        select ca.commercial_id from public.commercial_attributions ca
        where ca.artisan_id = app.my_manager_artisan_id()
      )
      or c.id = app.my_commercial_id()
    )
  limit 1
$$;
revoke execute on function public.my_signup_advisor() from public, anon;
grant execute on function public.my_signup_advisor() to authenticated;
