-- Lot 1 de la refonte de l'espace artisan (F-322, ADR 0508) : « Appareils connectés » dans Mon
-- compte. L'utilisateur voit les sessions ouvertes sur son compte (lues dans auth.sessions, rien
-- de neuf n'est stocké) et peut en fermer une. Ni l'adresse IP ni le lieu ne sont rendus : le
-- navigateur et le système (user agent) et la dernière activité suffisent à reconnaître un appareil.

/** Sessions ouvertes du compte connecté, la plus récente d'abord ; `current` : celle de cette page. */
create function public.my_sessions()
returns table (
  id uuid,
  user_agent text,
  created_at timestamptz,
  last_active_at timestamptz,
  current boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.user_agent, s.created_at,
    greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC'),
    s.id::text = coalesce((select auth.jwt()) ->> 'session_id', '')
  from auth.sessions s
  where s.user_id = (select auth.uid())
  order by 4 desc, s.id
$$;
revoke execute on function public.my_sessions() from public, anon;
grant execute on function public.my_sessions() to authenticated;

/**
 * Ferme une session du compte connecté (ses jetons de renouvellement partent avec elle ; l'accès
 * en cours expire au plus tard une heure après). La session de cette page se ferme par
 * « Me déconnecter ».
 */
create function public.revoke_my_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_session_id::text = coalesce((select auth.jwt()) ->> 'session_id', '') then
    raise exception 'Cet appareil se déconnecte avec « Me déconnecter »' using errcode = '22023';
  end if;
  delete from auth.sessions where id = p_session_id and user_id = (select auth.uid());
  if not found then
    raise exception 'Appareil introuvable' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.revoke_my_session(uuid) from public, anon;
grant execute on function public.revoke_my_session(uuid) to authenticated;
