-- Lot 6 du test de A à Z (F-267, ADR 0463) : équipe, comptable et back-office.
--   1. Attribution des chantiers depuis le menu « … » d'un membre (P2-63).
--   2. Message de la page Contact classé « indésirable » (P2-74).
--   3. Prise en charge, retour et réponse d'un litige journalisés (n° 150).
--   4. Journal d'audit : « Concerne » rempli pour un chantier, un partenaire ou un conseiller
--      (n° 149, P2-73) ; consultations de conversation rangées dans « Litiges ».

-- ---------------------------------------------------------------------------
-- 1. Chantiers d'un membre : la liste vue depuis sa ligne de « Mon équipe »
-- ---------------------------------------------------------------------------
-- Patron ou chef d'équipe (comme chantier_team) : chantiers en cours de l'entreprise, avec ceux
-- déjà attribués au membre.
create function public.team_member_chantiers(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
begin
  if v_artisan is null or not exists (
    select 1 from public.artisan_members m where m.user_id = p_user_id and m.artisan_id = v_artisan
  ) then
    raise exception 'Membre de l''équipe introuvable.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'chantier_id', c.id,
      'titre', c.title,
      'ville', c.ville_nom,
      'statut', c.status,
      'affecte', ca.user_id is not null
    ) order by c.start_at nulls last, c.created_at desc)
    from public.chantiers c
    left join public.chantier_assignments ca on ca.chantier_id = c.id and ca.user_id = p_user_id
    where c.artisan_id = v_artisan
      and (c.status not in ('cloture', 'annule', 'devis_refuse') or ca.user_id is not null)
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.team_member_chantiers(uuid) from public, anon;
grant execute on function public.team_member_chantiers(uuid) to authenticated;

-- Le patron ou le chef coche les chantiers d'un membre : attribution et retrait sur les chantiers
-- encore ouverts ; le membre est prévenu de chaque nouveau chantier (comme set_chantier_team).
create function public.set_team_member_chantiers(p_user_id uuid, p_chantier_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
  v_ids uuid[] := array(
    select distinct u from unnest(coalesce(p_chantier_ids, '{}'::uuid[])) u where u is not null
  );
  v_new uuid[];
begin
  if v_artisan is null or not exists (
    select 1 from public.artisan_members m
    where m.user_id = p_user_id and m.artisan_id = v_artisan and m.suspended_at is null
  ) then
    raise exception 'Membre de l''équipe introuvable.' using errcode = '42501';
  end if;
  if exists (
    select 1 from unnest(v_ids) u
    where not exists (select 1 from public.chantiers c
                      where c.id = u and c.artisan_id = v_artisan
                        and c.status not in ('cloture', 'annule', 'devis_refuse'))
  ) then
    raise exception 'Chantier introuvable' using errcode = '22023';
  end if;
  v_new := array(
    select u from unnest(v_ids) u
    where not exists (select 1 from public.chantier_assignments ca
                      where ca.chantier_id = u and ca.user_id = p_user_id)
  );
  -- Retrait : seulement sur les chantiers ouverts (les chantiers clos gardent leur équipe).
  delete from public.chantier_assignments ca
  using public.chantiers c
  where ca.user_id = p_user_id and c.id = ca.chantier_id and c.artisan_id = v_artisan
    and c.status not in ('cloture', 'annule', 'devis_refuse')
    and ca.chantier_id <> all (v_ids);
  insert into public.chantier_assignments (chantier_id, user_id, assigned_by)
  select u, p_user_id, (select auth.uid()) from unnest(v_ids) u
  on conflict do nothing;
  if p_user_id is distinct from (select auth.uid()) then
    perform app.notify(p_user_id, 'chantier_attribue', jsonb_build_object(
      'chantier_id', c.id,
      'titre', c.title,
      'entreprise', app.artisan_company_name(v_artisan)
    ))
    from public.chantiers c
    where c.id = any (v_new);
  end if;
  perform app.audit('equipe_artisan.chantiers', 'compte', p_user_id,
    jsonb_build_object('chantiers', to_jsonb(v_ids)));
end;
$$;
revoke execute on function public.set_team_member_chantiers(uuid, uuid[]) from public, anon;
grant execute on function public.set_team_member_chantiers(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Message de la page Contact classé « indésirable » (démarchage)
-- ---------------------------------------------------------------------------
alter table public.tickets add column junk_at timestamptz;

-- Classer : le message est clos et marqué ; rétablir : il revient dans la boîte, ouvert.
create function public.staff_mark_ticket_junk(p_ticket_id uuid, p_junk boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.is_staff() then
    raise exception 'Réservé à l''équipe MENAO' using errcode = '42501';
  end if;
  update public.tickets set
    junk_at = case when p_junk then now() end,
    status = case when p_junk then 'resolu'::public.ticket_status else 'ouvert'::public.ticket_status end,
    resolved_at = case when p_junk then now() end,
    handled_by = (select auth.uid())
  where id = p_ticket_id and type = 'contact'
    and (case when p_junk then junk_at is null else junk_at is not null end);
  if not found then
    raise exception 'Message introuvable.' using errcode = '22023';
  end if;
  perform app.audit(case when p_junk then 'ticket.indesirable' else 'ticket.retabli' end,
    'ticket', p_ticket_id, '{}');
end;
$$;
revoke execute on function public.staff_mark_ticket_junk(uuid, boolean) from public, anon;
grant execute on function public.staff_mark_ticket_junk(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Litiges : prise en charge, retour et réponses de l'équipe au journal
-- ---------------------------------------------------------------------------
-- Prise en charge (« Je m'en occupe ») ou main rendue ; la clôture garde son entrée (litige.clos).
create function app.audit_dispute_handling()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'resolu' then
    perform app.audit(
      case when new.handled_by is null then 'litige.rendu' else 'litige.pris_en_charge' end,
      'ticket', new.id, '{}');
  end if;
  return null;
end;
$$;
revoke execute on function app.audit_dispute_handling() from public, anon, authenticated;

create trigger tickets_audit_dispute_handling after update of handled_by on public.tickets
  for each row
  when (new.type = 'litige' and new.handled_by is distinct from old.handled_by)
  execute function app.audit_dispute_handling();

-- Réponse de l'équipe dans le fil d'un litige (sans le texte : le journal ne garde que le fait).
create function app.audit_dispute_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.tickets t where t.id = new.ticket_id and t.type = 'litige') then
    perform app.audit('litige.reponse', 'ticket', new.ticket_id,
      jsonb_build_object('photo', new.storage_path is not null));
  end if;
  return null;
end;
$$;
revoke execute on function app.audit_dispute_reply() from public, anon, authenticated;

create trigger ticket_messages_audit_dispute_reply after insert on public.ticket_messages
  for each row
  when (new.from_staff)
  execute function app.audit_dispute_reply();

-- ---------------------------------------------------------------------------
-- 4. Journal d'audit : ce que « Concerne » nomme, et où l'entrée est rangée
-- ---------------------------------------------------------------------------
create or replace function app.admin_audit_rows()
returns table (
  log_id uuid, created_at timestamptz, action text, categorie text, actor_id uuid, acteur text,
  target_type text, cible text, lien_type text, lien_id uuid, data jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.created_at, l.action,
    case
      when l.action like 'referentiel.%' then 'listes'
      when l.action like 'compte.%' then 'comptes'
      when l.action like 'avis.%' or l.action like 'message.%' or l.action like 'ticket.%'
        then 'moderation'
      -- Conversation d'un chantier lue depuis un litige ou un signalement (ADR 0277).
      when l.action like 'litige.%' or l.action like 'conversation.%' then 'litiges'
      else 'artisans'
    end,
    l.actor_id, nullif(btrim(concat_ws(' ', pa.first_name, pa.last_name)), ''),
    l.target_type,
    case
      when a.id is not null then coalesce(a.nom_commercial, a.raison_sociale)
      when t.id is not null then coalesce(t.subject, ch_t.title)
      when ch.id is not null then ch.title
      when chd.id is not null then chd.title
      when pt.id is not null then pt.nom
      when co.id is not null then co.nom
      when l.target_type = 'compte' then
        coalesce(nullif(btrim(concat_ws(' ', pc.first_name, pc.last_name)), ''), uc.email::text)
      when l.target_type in ('metier', 'travail', 'piece') then l.data ->> 'libelle'
      else coalesce(l.data ->> 'libelle', l.data ->> 'nom', l.data ->> 'code')
    end,
    case
      when a.id is not null then 'artisan'
      when t.id is not null then 'ticket'
      when ch.id is not null then 'chantier'
      when chd.id is not null then 'chantier'
      when pt.id is not null then 'partenaire'
      when co.id is not null then 'commercial'
      when l.target_type = 'compte' and uc.id is not null then 'personne'
      when l.target_type in ('metier', 'travail', 'piece') then 'listes'
    end,
    coalesce(a.id, t.id, ch.id, chd.id, pt.id, co.id, uc.id),
    l.data
  from public.audit_logs l
  left join public.profiles pa on pa.user_id = l.actor_id
  -- Fiche artisan visée : directement, ou par son document, sa certification ou un avis reçu.
  left join public.artisans a on a.id = case l.target_type
      when 'artisan' then l.target_id
      when 'artisan_document' then coalesce(
        (select d.artisan_id from public.artisan_documents d where d.id = l.target_id),
        case when l.data ->> 'artisan_id' ~ '^[0-9a-f-]{36}$' then (l.data ->> 'artisan_id')::uuid end)
      when 'certification' then (select c.artisan_id from public.certifications c where c.id = l.target_id)
      when 'review' then (select r.artisan_id from public.reviews r where r.id = l.target_id)
    end
  left join public.tickets t on l.target_type = 'ticket' and t.id = l.target_id
  left join public.chantiers ch_t on ch_t.id = t.chantier_id
  left join public.messages m on l.target_type = 'message' and m.id = l.target_id
  left join public.chantiers ch on ch.id = m.chantier_id
  -- Chantier visé directement : conversation consultée, équipe d'un chantier (F-267).
  left join public.chantiers chd on l.target_type = 'chantier' and chd.id = l.target_id
  left join public.partners pt on l.target_type = 'partenaire' and pt.id = l.target_id
  left join public.commercials co on l.target_type = 'commercial' and co.id = l.target_id
  left join public.profiles pc on l.target_type = 'compte' and pc.user_id = l.target_id
  left join auth.users uc on l.target_type = 'compte' and uc.id = l.target_id
$$;
revoke execute on function app.admin_audit_rows() from public, anon, authenticated;
