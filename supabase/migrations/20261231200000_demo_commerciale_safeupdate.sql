-- Lien de démo de l'espace commercial (F-65, ADR 0344) : « Activer », « Désactiver » et
-- « Changer le lien » échouaient depuis le back-office. Les requêtes du site passent par le rôle
-- authenticator, qui charge safeupdate : un UPDATE sans WHERE y est refusé, même dans une fonction
-- security definer. La table n'a qu'une ligne ; la condition la désigne explicitement.

create or replace function public.admin_rotate_commercial_demo()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := replace(gen_random_uuid()::text, '-', '');
begin
  perform app.require_admin();
  update public.commercial_demo set key = v_key, enabled = true, rotated_at = now()
  where id is not null;
  perform app.audit('demo_commerciale.lien_change', 'demo_commerciale', null);
  return v_key;
end;
$$;

create or replace function public.admin_set_commercial_demo(p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.require_admin();
  if p_enabled is null then
    raise exception 'Choix invalide.' using errcode = '22023';
  end if;
  update public.commercial_demo set enabled = p_enabled where id is not null;
  perform app.audit(
    case when p_enabled then 'demo_commerciale.activee' else 'demo_commerciale.desactivee' end,
    'demo_commerciale', null);
end;
$$;
