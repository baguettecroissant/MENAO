-- SMS de la secrétaire décomptés des SMS inclus de la formule (F-277, ADR 0473, décision du
-- 11/12/2026) : plafond de 300 SMS de la secrétaire par mois et par artisan, et ces SMS puisent
-- dans les mêmes SMS inclus que les rappels aux clients (`plans.limites.agents.sms_mois`).
--
-- - `app.artisan_sms_used` compte aussi les SMS de la secrétaire (réservés ou envoyés, pas les
--   échecs) : « Rappels à vos clients » affiche le total, et un rappel ne part plus si la
--   secrétaire a déjà épuisé les SMS du mois.
-- - SMS au client (confirmation) : refusé quand les SMS inclus du mois sont épuisés.
-- - SMS d'urgence à l'artisan : toujours envoyé (il le prévient d'un client en détresse), mais
--   décompté comme les autres ; seul le plafond de 300 l'arrête.

create or replace function app.artisan_sms_used(p_artisan_id uuid, p_at timestamptz default now())
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (
    select count(*)::int from public.notifications n
    where n.channel = 'sms'
      and n.data ->> 'artisan_id' = p_artisan_id::text
      and n.status in ('a_envoyer', 'en_cours', 'envoyee')
      and n.created_at >= (app.paris_month(p_at)::timestamp at time zone 'Europe/Paris')
  ) + (
    select count(*)::int from public.secretary_sms m
    where m.artisan_id = p_artisan_id
      and m.status <> 'echec'
      and m.created_at >= (app.paris_month(p_at)::timestamp at time zone 'Europe/Paris')
  )
$$;
revoke execute on function app.artisan_sms_used(uuid, timestamptz) from public, anon, authenticated;

-- Réservation avant l'envoi : SMS au client seulement si l'artisan l'a laissé activé et s'il
-- reste des SMS inclus ce mois-ci ; au plus 300 SMS de la secrétaire par mois et par artisan.
-- Vrai : le SMS peut partir.
create or replace function public.voice_secretary_sms_claim(
  p_artisan_id uuid,
  p_call_id text,
  p_recipient text,
  p_kind text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if coalesce(p_recipient, '') not in ('appelant', 'artisan')
     or coalesce(p_kind, '') not in ('message', 'rendez_vous', 'urgence')
     or coalesce(p_call_id, '') = '' then
    raise exception 'SMS inconnu' using errcode = '22023';
  end if;
  if p_recipient = 'appelant' and not coalesce(
    (select s.sms_caller from public.secretary_settings s where s.artisan_id = p_artisan_id), true
  ) then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('secretaire-sms:' || p_artisan_id::text, 0));
  if (
    select count(*) from public.secretary_sms m
    where m.artisan_id = p_artisan_id and m.status <> 'echec'
      and m.created_at >= (app.paris_month(now())::timestamp at time zone 'Europe/Paris')
  ) >= 300 then
    return false;
  end if;
  if p_recipient = 'appelant' and app.artisan_sms_used(p_artisan_id) >= coalesce(
    (app.artisan_agents(p_artisan_id) -> 'agents' ->> 'sms_mois')::int, 0
  ) then
    return false;
  end if;
  insert into public.secretary_sms (artisan_id, call_id, recipient, kind)
  values (p_artisan_id, left(p_call_id, 100), p_recipient, p_kind)
  on conflict (call_id, recipient) do nothing
  returning id into v_id;
  return v_id is not null;
end;
$$;
revoke execute on function public.voice_secretary_sms_claim(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.voice_secretary_sms_claim(uuid, text, text, text) to service_role;
