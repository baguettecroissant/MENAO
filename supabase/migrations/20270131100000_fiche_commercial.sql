-- Page profil d'un commercial (F-445, ADR 0608) : ouverte par le QR code de sa carte de visite
-- (/p/<code>/pro). Lue sans compte : seulement ce qui est imprimé sur la carte (nom, téléphone,
-- adresse e-mail), jamais pour un commercial suspendu. Le téléphone est saisi par un admin.

create function public.commercial_card(p_code text)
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
    'email', u.email
  )
  from public.commercials c
  join auth.users u on u.id = c.user_id
  left join public.profiles p on p.user_id = c.user_id
  where c.code = lower(btrim(p_code)) and c.status = 'actif'
$$;
revoke execute on function public.commercial_card(text) from public;
grant execute on function public.commercial_card(text) to anon, authenticated;

-- Téléphone d'un commercial, celui de sa carte et de sa page ; vide : aucun téléphone affiché.
create function public.admin_set_commercial_phone(p_id uuid, p_phone text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_user uuid;
begin
  perform app.require_admin();
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Numéro de téléphone invalide.' using errcode = '22023';
  end if;
  select c.user_id into v_user from public.commercials c where c.id = p_id;
  if v_user is null then
    raise exception 'Commercial introuvable.' using errcode = '22023';
  end if;
  update public.profiles set phone = v_phone where user_id = v_user;
  -- Le numéro n'est pas recopié dans le journal (règle 11).
  perform app.audit('commercial.telephone', 'commercial', p_id,
    jsonb_build_object('renseigne', v_phone is not null));
end;
$$;
revoke execute on function public.admin_set_commercial_phone(uuid, text) from public, anon;
grant execute on function public.admin_set_commercial_phone(uuid, text) to authenticated;
