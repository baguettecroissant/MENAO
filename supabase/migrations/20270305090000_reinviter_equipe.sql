-- Réinviter un membre de l'équipe (F-512, ADR 0671).
-- L'Edge Function staff-invite refusait toute adresse déjà connue : un membre retiré
-- (admin_remove_staff bloque son compte sans libérer l'adresse) ou dont le lien a expiré ne pouvait
-- plus être invité. Cette fonction dit ce qu'est l'adresse ; la règle d'origine reste (ADR 0210) :
-- le compte d'un client, d'un artisan ou d'un commercial ne reçoit jamais un accès d'équipe.
--   libre      : aucun compte ;
--   en_attente : membre invité qui n'a jamais ouvert son lien ;
--   retire     : ancien membre, bloqué par « Retirer l'accès », et rien d'autre depuis ;
--   pris       : tout autre compte.
create function public.staff_invite_state(p_email text)
returns table (etat text, user_id uuid, confirme boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with compte as (
    select u.id, u.email_confirmed_at, u.last_sign_in_at,
      u.raw_app_meta_data ->> 'role' as role,
      coalesce(u.banned_until > now(), false) as bloque,
      (select a.action from public.audit_logs a
       where a.target_id = u.id
         and a.action in ('equipe.invitation', 'equipe.acces', 'equipe.retrait')
       order by a.created_at desc, (a.action = 'equipe.retrait') desc
       limit 1) as derniere_action
    from auth.users u
    where lower(u.email) = lower(btrim(p_email))
    limit 1
  )
  select
    case
      when c.id is null then 'libre'
      when c.bloque and c.role = 'particulier' and c.derniere_action = 'equipe.retrait' then 'retire'
      when not c.bloque and c.role = any (app.team_roles()::text[])
        and c.email_confirmed_at is null and c.last_sign_in_at is null then 'en_attente'
      else 'pris'
    end,
    c.id,
    c.email_confirmed_at is not null
  from (select 1) un
  left join compte c on true
$$;
revoke all on function public.staff_invite_state(text) from public, anon, authenticated;
grant execute on function public.staff_invite_state(text) to service_role;
