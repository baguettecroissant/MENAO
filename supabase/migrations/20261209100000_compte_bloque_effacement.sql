-- F-261 (lot 7 du test de A à Z, ADR 0457) : compte bloqué et effacement des données.
-- 1. Un compte dont la connexion est bloquée ne lit ni n'écrit plus rien par l'API, même avec un
--    jeton encore valide (jusqu'à une heure après le blocage) : contrôle avant chaque requête.
-- 2. La réponse de l'équipe dans un ticket part avec son texte (le déclarant bloqué ne peut plus
--    ouvrir son espace).
-- 3. Effacement d'un compte particulier depuis le back-office, à sa demande (RGPD, art. 17) :
--    données personnelles effacées ou anonymisées, trace anonymisée de la demande conservée.

-- ---------------------------------------------------------------------------
-- 1. Contrôle avant chaque requête de l'API (PostgREST « db-pre-request »)
-- ---------------------------------------------------------------------------
create function app.check_request()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and exists (
    select 1 from auth.users u where u.id = auth.uid() and u.banned_until > now()
  ) then
    -- PT403 : réponse HTTP 403 de PostgREST.
    raise exception 'Accès bloqué' using errcode = 'PT403', hint = 'compte_bloque';
  end if;
end;
$$;
revoke execute on function app.check_request() from public;
grant execute on function app.check_request() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'app.check_request';
notify pgrst, 'reload config';

-- ---------------------------------------------------------------------------
-- 2. Réponse de l'équipe : le texte part dans l'e-mail (reponse_support)
-- ---------------------------------------------------------------------------
create or replace function public.add_ticket_message(p_ticket_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tickets;
  v_staff boolean := app.is_staff();
  v_body text := btrim(p_body);
  v_id uuid;
begin
  select * into t from public.tickets where id = p_ticket_id for update;
  if not found or (t.user_id is distinct from auth.uid() and not v_staff) then
    raise exception 'Signalement introuvable' using errcode = '42501';
  end if;
  if t.status = 'resolu' then
    raise exception 'Ce signalement est clos' using errcode = '22023';
  end if;
  if coalesce(char_length(v_body) not between 1 and 2000, true) then
    raise exception 'Votre message doit compter entre 1 et 2 000 caractères' using errcode = '22023';
  end if;
  if not v_staff and not public.consume_rate_limit('ticket:' || auth.uid()::text, 20, 3600) then
    raise exception 'Trop de messages envoyés : réessayez plus tard' using errcode = '22023';
  end if;
  insert into public.ticket_messages (ticket_id, author_id, from_staff, body)
  values (t.id, auth.uid(), v_staff, v_body)
  returning id into v_id;
  if v_staff then
    update public.tickets set status = 'en_cours', handled_by = auth.uid()
    where id = t.id and status = 'ouvert';
    if t.user_id is not null then
      -- Le texte de la réponse part avec l'e-mail (F-261) : un compte bloqué ne peut plus ouvrir
      -- son espace pour la lire.
      perform app.notify(t.user_id, 'reponse_support', jsonb_build_object(
        'ticket_id', t.id,
        'type', t.type,
        'titre', coalesce(
          t.subject,
          case when t.type = 'litige' then 'votre signalement' else 'votre message' end
        ),
        'message', v_body
      ));
    elsif t.contact_email is not null then
      -- Déclarant sans compte (page Contact, candidature partenaire) : la réponse part par e-mail,
      -- avec son texte, à l'adresse du ticket (ADR 0140).
      insert into public.notifications (ticket_id, type, channel, data)
      values (t.id, 'reponse_contact', 'email', jsonb_build_object(
        'titre', coalesce(t.subject, 'votre message'),
        'message', v_body
      ));
    end if;
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Effacement d'un compte particulier
-- ---------------------------------------------------------------------------
-- Trace anonymisée de chaque effacement : preuve que la demande a été reçue et traitée dans le
-- délai d'un mois (RGPD, art. 12), sans aucune donnée personnelle ni identifiant du compte.
create table public.account_erasures (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid references public.tickets (id) on delete set null,
  requested_at timestamptz not null,
  due_at timestamptz,
  erased_at timestamptz not null default now(),
  chantiers_kept integer not null default 0 check (chantiers_kept >= 0),
  erased_by uuid references auth.users (id) on delete set null
);
alter table public.account_erasures enable row level security;
create policy "account_erasures : lecture par l'équipe"
  on public.account_erasures for select to authenticated
  using ((select app.is_staff()));
revoke all on public.account_erasures from anon;
-- Aucune écriture directe : seule admin_erase_account() ajoute une ligne.
revoke insert, update, delete on public.account_erasures from authenticated;

/**
 * Efface un compte particulier qui l'a demandé (admin en session aal2). Les chantiers restent :
 * devis, factures, PV et échanges sont des pièces de l'artisan (obligations comptables) ; le
 * compte devient une coquille anonyme (connexion impossible, adresse remplacée, nom « Compte
 * effacé »). Le reste est supprimé : projets sans chantier (et leurs demandes), logements,
 * notifications, appareils, invitations d'artisans, notes de l'artisan sur le client.
 * Renvoie les fichiers à retirer du stockage (fonction account-erase, clé serveur).
 * TODO(legal) : durées de conservation (chantiers, avis publiés, preuves d'acceptation des CGU
 * avec l'adresse IP, signalements) à faire valider par l'avocat.
 */
create function public.admin_erase_account(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.app_role;
  v_ticket public.tickets;
  v_anon text := 'efface-' || p_user_id::text || '@menao.invalid';
  v_projects uuid[];
  v_chantiers integer;
  v_files jsonb;
begin
  if not app.is_admin() then
    raise exception 'Réservé à l''équipe MENAO' using errcode = '42501';
  end if;
  v_role := app.admin_account_target(p_user_id);
  if v_role <> 'particulier' then
    raise exception 'L''effacement depuis le back-office concerne les comptes particuliers. Un compte pro se traite avec l''équipe technique.'
      using errcode = '22023';
  end if;
  if exists (select 1 from auth.users where id = p_user_id and raw_app_meta_data ? 'erased_at') then
    raise exception 'Ce compte est déjà effacé.' using errcode = '22023';
  end if;
  select * into v_ticket from public.tickets
  where user_id = p_user_id and type = 'suppression_compte'
  order by created_at desc limit 1;
  if not found then
    raise exception 'Aucune demande de suppression pour ce compte.' using errcode = '22023';
  end if;
  -- La réponse à la personne doit être partie avant : l'adresse est remplacée ensuite.
  if exists (
    select 1 from public.notifications
    where user_id = p_user_id and channel = 'email' and status in ('a_envoyer', 'en_cours')
      and type in ('reponse_support', 'acces_suspendu')
  ) then
    raise exception 'Un e-mail part encore à cette personne : réessayez dans une minute.'
      using errcode = '22023';
  end if;

  select count(*) into v_chantiers from public.chantiers where particulier_id = p_user_id;

  -- Projets sans chantier (le leur, ni celui d'un lot ou du projet parent).
  select coalesce(array_agg(p.id), '{}') into v_projects
  from public.projects p
  where p.user_id = p_user_id
    and not exists (
      select 1 from public.chantiers c
      join public.projects q on q.id = c.project_id
      where q.id = p.id or q.parent_project_id = p.id or q.id = p.parent_project_id
    );

  -- Fichiers à retirer : photo de profil, dépôts personnels, photos des projets supprimés.
  select coalesce(jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'name', o.name)), '[]')
  into v_files
  from storage.objects o
  where (o.bucket_id in ('avatars', 'uploads') and (storage.foldername(o.name))[1] = p_user_id::text)
     or (o.bucket_id = 'project-photos'
         and (storage.foldername(o.name))[1] = any (select unnest(v_projects)::text));

  insert into public.account_erasures (ticket_id, requested_at, due_at, chantiers_kept, erased_by)
  values (v_ticket.id, v_ticket.created_at, v_ticket.due_at, v_chantiers, auth.uid());

  -- Tickets : coordonnées remplacées ; la demande de suppression perd son texte libre et est close
  -- (avant la suppression des notifications : rien ne part à l'adresse remplacée).
  update public.tickets set contact_email = v_anon, contact_phone = null
  where user_id = p_user_id;
  update public.tickets set message = null where id = v_ticket.id;
  update public.ticket_messages set body = 'Message effacé (RGPD).', storage_path = null
  where ticket_id = v_ticket.id and not from_staff;
  update public.tickets set status = 'resolu', resolved_at = now()
  where id = v_ticket.id and status <> 'resolu';

  delete from public.projects where id = any (v_projects);
  delete from public.client_logements where user_id = p_user_id;
  delete from public.notifications where user_id = p_user_id;
  delete from public.push_tokens where user_id = p_user_id;
  delete from public.web_push_subscriptions where user_id = p_user_id;
  delete from public.message_pushes where user_id = p_user_id;
  delete from public.artisan_invitations where particulier_id = p_user_id;
  delete from public.client_ratings where particulier_id = p_user_id;

  -- Avis publiés : gardés (réputation de l'artisan), sans le nom de l'auteur.
  update public.reviews set author_name = 'Client MENAO' where particulier_id = p_user_id;

  update public.profiles
  set first_name = 'Compte', last_name = 'effacé', phone = null, avatar_path = null,
      marketing_opt_in = false
  where user_id = p_user_id;

  delete from auth.identities where user_id = p_user_id;
  delete from auth.mfa_factors where user_id = p_user_id;
  delete from auth.sessions where user_id = p_user_id;
  delete from auth.one_time_tokens where user_id = p_user_id;
  update auth.users
  set email = v_anon, phone = null, email_change = '', phone_change = '',
      raw_user_meta_data = '{}'::jsonb,
      raw_app_meta_data = raw_app_meta_data || jsonb_build_object('erased_at', now()),
      banned_until = now() + interval '100 years', updated_at = now()
  where id = p_user_id;

  perform app.audit('compte.efface', 'compte', p_user_id,
    jsonb_build_object('chantiers_conserves', v_chantiers));
  return jsonb_build_object('chantiers', v_chantiers, 'files', v_files);
end;
$$;
revoke execute on function public.admin_erase_account(uuid) from public, anon;
grant execute on function public.admin_erase_account(uuid) to authenticated;

-- Fiche d'une personne : date de l'effacement (compte devenu une coquille anonyme). Lecture
-- ouverte au support (ADR 0286).
create or replace function public.admin_user_account(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app.is_staff() then
    raise exception 'Réservé à l''équipe MENAO' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'email', u.email,
      'created_at', u.created_at,
      'last_sign_in_at', u.last_sign_in_at,
      'email_confirmed_at', u.email_confirmed_at,
      'banned_until', u.banned_until,
      'erased_at', u.raw_app_meta_data ->> 'erased_at'
    )
    from auth.users u
    where u.id = p_user_id and not coalesce(u.is_anonymous, false)
  );
end;
$$;
