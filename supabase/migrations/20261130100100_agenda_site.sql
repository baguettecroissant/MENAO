-- Agenda idéal, lot 89b (F-201, ADR 0401) : prévenir le client des jours de travaux.
-- Après un ajout, un déplacement ou une suppression dans l'agenda, l'artisan (patron ou chef) peut
-- prévenir le client : une notification « travaux_modifies » (e-mail et notification) avec les
-- jours à venir. Plusieurs changements rapprochés ne font qu'un message : tant que le précédent
-- n'est pas parti, il est mis à jour au lieu d'en créer un autre.
create function public.artisan_notify_work_days(p_chantier_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.chantiers;
  v_data jsonb;
begin
  select * into v from public.chantiers
  where id = p_chantier_id and artisan_id = app.my_manager_artisan_id();
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if v.status in ('annule', 'cloture', 'devis_refuse') then
    raise exception 'Ce chantier ne se planifie plus' using errcode = '22023';
  end if;
  v_data := jsonb_build_object(
    'chantier_id', v.id,
    'titre', v.title,
    'artisan', app.artisan_display_name(v.artisan_id),
    'jours', coalesce((
      select jsonb_agg(jsonb_build_object('debut', w.starts_at, 'fin', w.ends_at) order by w.starts_at)
      from (
        select starts_at, ends_at from public.chantier_work_slots
        where chantier_id = v.id and ends_at > now()
        order by starts_at limit 20
      ) w
    ), '[]'::jsonb)
  );
  update public.notifications n set data = v_data
  where n.user_id = v.particulier_id and n.type = 'travaux_modifies' and n.status = 'a_envoyer'
    and n.data ->> 'chantier_id' = v.id::text;
  if not found then
    perform app.notify(v.particulier_id, 'travaux_modifies', v_data);
  end if;
end;
$$;
revoke execute on function public.artisan_notify_work_days(uuid) from public, anon;
grant execute on function public.artisan_notify_work_days(uuid) to authenticated;
