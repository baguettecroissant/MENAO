-- =============================================================================================
-- F-306 (ADR 0498) : ouverture des devis des demandes MENAO, réglage des relances dans l'appli.
--
-- Le suivi d'ouverture n'existait que pour les devis envoyés par lien à un client du carnet
-- (quote_links, F-285, ADR 0480). Il compte désormais aussi l'ouverture du devis par le
-- particulier connecté, dans son espace (site et appli) : première et dernière ouverture, nombre.
-- Ni l'artisan, ni son équipe, ni le support ou l'admin ne comptent ; un brouillon non plus.
-- Une seule source pour l'artisan : app.quote_opening() additionne le lien et l'espace.
--
-- TODO(legal) : le suivi d'ouverture d'un devis par le particulier peut demander une mention dans
-- la politique de confidentialité (finalité, destinataire : l'artisan). Textes juridiques inchangés.
-- =============================================================================================

-- Ouvertures dans l'espace du particulier : une ligne par devis, rien d'autre (ni appareil ni
-- adresse IP). Lue par l'entreprise du devis (et l'équipe MENAO), jamais par le particulier.
create table public.quote_space_opens (
  quote_id uuid primary key references public.quotes (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  opened_at timestamptz not null default now(),
  last_opened_at timestamptz not null default now(),
  open_count integer not null default 1 check (open_count >= 1)
);
create index quote_space_opens_artisan_idx on public.quote_space_opens (artisan_id);
alter table public.quote_space_opens enable row level security;
create policy "quote_space_opens : lecture par l'entreprise" on public.quote_space_opens for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()) or (select app.is_staff()));
revoke insert, update, delete on public.quote_space_opens from anon, authenticated;

-- Début du suivi dans l'espace : un devis MENAO envoyé avant n'a pas de suivi (on n'affiche pas
-- « Pas encore ouvert » pour un devis peut-être déjà lu). Date figée au passage de la migration.
do $$
begin
  execute format(
    'create function app.quote_space_opens_since() returns timestamptz language sql immutable '
    'set search_path = '''' as %L', format('select %L::timestamptz', now()));
end;
$$;
revoke execute on function app.quote_space_opens_since() from public, anon, authenticated;

/**
 * Le particulier ouvre le devis dans son espace : appelée une fois par chargement de l'écran du
 * devis. Ne compte que le particulier du chantier, pour un devis envoyé (pas un brouillon) ; ni
 * l'entreprise du devis, ni l'équipe MENAO. Deux appels à moins de 30 secondes n'en font qu'un
 * (écran rechargé deux fois de suite).
 */
create function public.particulier_quote_opened(p_quote_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quote_id uuid;
  v_artisan_id uuid;
begin
  select q.id, q.artisan_id into v_quote_id, v_artisan_id
  from public.quotes q
  join public.chantiers c on c.id = q.chantier_id
  where q.id = p_quote_id
    and q.status <> 'brouillon'
    and c.particulier_id = (select auth.uid());
  if v_quote_id is null or app.is_staff() or app.my_artisan_id() is not distinct from v_artisan_id then
    return;
  end if;
  insert into public.quote_space_opens as o (quote_id, artisan_id)
  values (v_quote_id, v_artisan_id)
  on conflict (quote_id) do update set last_opened_at = now(), open_count = o.open_count + 1
  where o.last_opened_at < now() - interval '30 seconds';
end;
$$;
revoke execute on function public.particulier_quote_opened(uuid) from public, anon;
grant execute on function public.particulier_quote_opened(uuid) to authenticated;

/**
 * Ouverture d'un devis envoyé, par le lien (client du carnet) et dans l'espace (particulier) :
 * première ouverture, dernière, nombre. Aucune ligne pour un brouillon, ni pour un devis MENAO
 * envoyé avant le début du suivi dans l'espace.
 */
create function app.quote_opening(p_quote_id uuid)
returns table (opened_at timestamptz, last_opened_at timestamptz, open_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select least(l.opened_at, s.opened_at), greatest(l.last_opened_at, s.last_opened_at),
    (coalesce(l.open_count, 0) + coalesce(s.open_count, 0))::integer
  from public.quotes q
  join public.chantiers c on c.id = q.chantier_id
  left join lateral (
    select min(x.opened_at) as opened_at, max(x.last_opened_at) as last_opened_at, sum(x.open_count) as open_count
    from public.quote_links x where x.quote_id = q.id
  ) l on true
  left join public.quote_space_opens s on s.quote_id = q.id
  where q.id = p_quote_id
    and q.status <> 'brouillon'
    and (c.origin = 'client' or s.quote_id is not null or q.sent_at >= app.quote_space_opens_since())
$$;
revoke execute on function app.quote_opening(uuid) from public, anon, authenticated;

-- Fiche d'un chantier « client » : le suivi d'ouverture vient désormais de artisan_chantier_detail
-- (clé « liens », mêmes champs), pour les deux origines.
create or replace function app.client_chantier_request(p_chantier_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'status', 'acceptee', 'created_at', c.created_at, 'expires_at', c.created_at,
    'refusal_reason', null, 'callback_mode', 'des_que_possible', 'callback_from', null,
    'callback_to', null, 'message', null, 'description', '', 'summary', null, 'artisan_brief', null,
    'budget', null, 'hors_zone', false, 'autres_metiers', '[]'::jsonb, 'trade', null,
    'lieu_type', null, 'surface', null, 'rooms', '[]'::jsonb, 'work_types', '[]'::jsonb,
    'urgence', false, 'logement', null, 'date_mode', 'inconnue', 'date_souhaitee', null,
    'ville_nom', c.ville_nom, 'code_postal', c.code_postal, 'adresse', c.adresse,
    'lat', null, 'lon', null, 'photos', '[]'::jsonb,
    'client', jsonb_build_object(
      'first_name', coalesce(cl.first_name, cl.company_name),
      'last_name', case when cl.first_name is null and cl.last_name is null then null else cl.last_name end,
      'phone', cl.phone, 'email', cl.email, 'avatar_path', null),
    'chantier_id', c.id,
    'carnet', jsonb_build_object(
      'client_id', cl.id, 'kind', cl.kind, 'display_name', app.client_display_name(cl.id),
      'company_name', cl.company_name, 'siren', cl.siren)
  )
  from public.chantiers c
  join public.clients cl on cl.id = c.client_id
  where c.id = p_chantier_id
$$;

create or replace function public.artisan_chantier_detail(p_chantier_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(public.artisan_request_detail(c.request_id), app.client_chantier_request(c.id)) || jsonb_build_object(
    'origin', c.origin,
    'chantier', jsonb_build_object(
      'id', c.id,
      'status', c.status,
      'title', c.title,
      'created_at', c.created_at,
      'start_at', c.start_at,
      'cancelled_at', (select e.created_at from public.chantier_events e
                       where e.chantier_id = c.id and e.event = 'annulation'
                       order by e.created_at desc limit 1)
    ),
    'appointment', (select jsonb_build_object('starts_at', a.starts_at, 'status', a.status, 'notes', a.artisan_notes)
                    from public.appointments a where a.chantier_id = c.id
                    order by a.created_at desc limit 1),
    -- Suivi d'ouverture du dernier devis envoyé (lien et espace du particulier, F-306).
    'liens', (select jsonb_build_object('quote_id', lq.id, 'opened_at', o.opened_at,
                'last_opened_at', o.last_opened_at, 'open_count', o.open_count)
              from (select q.id from public.quotes q
                    where q.chantier_id = c.id and q.status <> 'brouillon'
                    order by q.version desc limit 1) lq
              join lateral app.quote_opening(lq.id) o on true)
  )
  from public.chantiers c
  where c.id = p_chantier_id and (c.artisan_id = app.my_artisan_id() and app.can_see_chantier(c.id, c.artisan_id))
$function$;

-- Liste des devis : suivi d'ouverture de chaque devis envoyé (nul sans suivi).
drop function public.artisan_quotes();
create function public.artisan_quotes()
 RETURNS TABLE(quote_id uuid, chantier_id uuid, status quote_status, version smallint, numero text, total_ttc_cents bigint, line_count integer, updated_at timestamp with time zone, sent_at timestamp with time zone, title text, client_name text, appointment_at timestamp with time zone, last_opened_at timestamp with time zone, open_count integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select q.id, q.chantier_id, q.status, q.version, q.numero, q.total_ttc_cents,
    (select count(*)::int from public.quote_lines l where l.quote_id = q.id),
    q.updated_at, q.sent_at, c.title, coalesce(nullif(concat_ws(' ', cp.first_name, cp.last_name), ''), app.client_display_name(c.client_id)),
    (select a.starts_at from public.appointments a where a.chantier_id = c.id
     order by a.created_at desc limit 1),
    o.last_opened_at, o.open_count
  from public.quotes q
  join public.chantiers c on c.id = q.chantier_id
  left join public.profiles cp on cp.user_id = c.particulier_id
  left join lateral app.quote_opening(q.id) o on true
  where q.artisan_id = app.my_owned_artisan_id()
  order by coalesce(q.sent_at, q.updated_at) desc
$function$;
revoke execute on function public.artisan_quotes() from public, anon;
grant execute on function public.artisan_quotes() to authenticated;
