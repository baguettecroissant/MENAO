-- Centre de notifications par pages (F-242, ADR 0441) : `my_notifications` reçoit un curseur
-- (date et identifiant de la dernière notification affichée) pour lire les plus anciennes.
-- Sans curseur, même résultat qu'avant (les plus récentes).

drop function public.my_notifications(int);

create function public.my_notifications(
  p_limit int default 50,
  p_before timestamptz default null,
  p_before_id uuid default null
)
returns table (
  notification_id uuid,
  type public.notification_type,
  data jsonb,
  created_at timestamptz,
  read_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.type, n.data, n.created_at, n.read_at
  from public.notifications n
  where n.user_id = auth.uid() and n.channel <> 'sms'
    and (
      p_before is null
      or (n.created_at, n.id) < (p_before, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
    )
  order by n.created_at desc, n.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
$$;

revoke execute on function public.my_notifications(int, timestamptz, uuid) from public, anon;
grant execute on function public.my_notifications(int, timestamptz, uuid) to authenticated;
