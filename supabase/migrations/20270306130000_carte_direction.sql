-- Carte de visite d'un membre de la direction (F-516, ADR 0675) : son titre est « Direction ».
create or replace function public.commercial_card(p_code text)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_build_object(
    'code', c.code,
    'nom', c.nom,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'phone', p.phone,
    'email', u.email,
    'emploi', c.emploi,
    'direction', coalesce(u.raw_app_meta_data ->> 'role' = 'admin', false)
  )
  from public.commercials c
  join auth.users u on u.id = c.user_id
  left join public.profiles p on p.user_id = c.user_id
  where c.code = lower(btrim(p_code)) and c.status = 'actif'
$$;
