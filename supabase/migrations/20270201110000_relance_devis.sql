-- F-454 (ADR 0616) : « Relancer » un devis envoyé, d'un toucher, depuis Argent et la fiche du
-- chantier. Même e-mail que la relance automatique (ADR 0183, 0480), avec le mot de l'artisan ;
-- au plus une relance tous les 3 jours, automatique ou à la main. Relancer à la main remplace la
-- relance « sans réponse » automatique : app.remind_quotes() ne l'enverra pas en double.

/** Dernière relance envoyée au client pour ce devis (automatique ou à la main). */
create function app.quote_last_reminder(p_quote_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select max(n.created_at) from public.notifications n
  where n.type in ('devis_relance', 'devis_client')
    and n.data ->> 'quote_id' = p_quote_id::text
    and n.data ->> 'moment' in ('sans_reponse', 'expire_bientot')
$$;
revoke execute on function app.quote_last_reminder(uuid) from public, anon, authenticated;

/** Devis envoyés qui attendent une réponse, avec leur dernière relance (nulle si aucune). */
create function public.artisan_quote_reminders()
returns table (quote_id uuid, reminded_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select q.id, app.quote_last_reminder(q.id)
  from public.quotes q
  join public.chantiers c on c.id = q.chantier_id
  where q.artisan_id = app.my_owned_artisan_id()
    and q.status = 'envoye' and c.status = 'devis_envoye'
    and q.valid_until >= (now() at time zone 'Europe/Paris')::date
$$;
revoke execute on function public.artisan_quote_reminders() from public, anon;
grant execute on function public.artisan_quote_reminders() to authenticated;

/** « Relancer » : écrit au client que son devis l'attend. */
create function public.artisan_remind_quote(p_quote_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.quotes;
  c public.chantiers;
  v_message text;
begin
  select * into q from public.quotes
  where id = p_quote_id and artisan_id = app.my_owned_artisan_id()
  for update;
  if not found then
    raise exception 'Devis introuvable' using errcode = '42501';
  end if;
  select * into c from public.chantiers where id = q.chantier_id;
  if q.status <> 'envoye' or c.status <> 'devis_envoye' then
    raise exception 'Ce devis n''attend plus de réponse' using errcode = '22023';
  end if;
  if q.valid_until < (now() at time zone 'Europe/Paris')::date then
    raise exception 'Ce devis n''est plus valable : renvoyez-le avant de relancer' using errcode = '22023';
  end if;
  -- L'e-mail dit « il y a quelques jours » : pas de relance le jour de l'envoi.
  if q.sent_at > now() - interval '1 day' then
    raise exception 'Devis envoyé il y a moins d''un jour : laissez au client le temps de le lire.'
      using errcode = '22023';
  end if;
  if app.quote_last_reminder(q.id) > now() - interval '3 days' then
    raise exception 'Ce client a déjà été relancé il y a moins de 3 jours.' using errcode = '22023';
  end if;
  select s.quote_reminder_message into v_message
  from public.artisan_pricing_settings s where s.artisan_id = q.artisan_id;
  if c.client_id is not null then
    if not app.enqueue_client_quote_email(q.id, 'sans_reponse', v_message) then
      raise exception 'Ajoutez l''adresse e-mail du client dans votre carnet' using errcode = '22023';
    end if;
  else
    perform app.notify(c.particulier_id, 'devis_relance', jsonb_build_object(
      'moment', 'sans_reponse', 'quote_id', q.id, 'chantier_id', c.id, 'titre', c.title,
      'artisan', app.artisan_display_name(c.artisan_id), 'date_fin', q.valid_until,
      'message', v_message
    ));
  end if;
  return now();
end;
$$;
revoke execute on function public.artisan_remind_quote(uuid) from public, anon;
grant execute on function public.artisan_remind_quote(uuid) to authenticated;
