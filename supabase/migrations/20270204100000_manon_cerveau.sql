-- Manon, cerveau de l'artisan (F-472, ADR 0635) :
-- 1. mémoire : habitudes, prix, fournisseurs, façon d'écrire, et une fiche par client et par chantier.
--    Elle retient seule ce que l'artisan dit et corrige. Tout se voit, se corrige et s'efface, et
--    l'apprentissage se coupe. Privé, comme la conversation : l'équipe MENAO ne le lit pas ;
-- 2. longues missions : l'étape en cours et la liste des étapes restent dans le fil ;
-- 3. gestes qui manquaient : réception, réserves, décalage de travaux, suivi du client, virement
--    annoncé, dépenses, appels, prix d'un appel d'offres, présentation de la fiche ;
-- 4. points du matin et du soir, écrits par la base, sans IA ; les relances y sont prêtes à confirmer.
-- Rien ne part chez un client sans la confirmation de la personne.

-- ---------------------------------------------------------------------------
-- 1. Mémoire
-- ---------------------------------------------------------------------------
alter table public.assistant_notes
  add column sujet text not null default 'habitude' check (sujet in
    ('habitude', 'prix', 'horaires', 'fournisseur', 'ecriture', 'client', 'chantier')),
  add column client_id uuid references public.clients (id) on delete cascade,
  add column chantier_id uuid references public.chantiers (id) on delete cascade,
  -- « dit » : demandé par la personne ; « appris » : compris par l'assistante ; « ecrit » : à la main.
  add column origine text not null default 'dit' check (origine in ('dit', 'appris', 'ecrit')),
  add column updated_at timestamptz not null default now(),
  add constraint assistant_notes_sujet_lie check (
    case when sujet in ('client', 'chantier') then client_id is not null or chantier_id is not null
      else client_id is null and chantier_id is null end);
create index assistant_notes_client_idx on public.assistant_notes (client_id) where client_id is not null;
create index assistant_notes_chantier_idx on public.assistant_notes (chantier_id) where chantier_id is not null;

-- Réglages de la personne ; sans ligne, tout est allumé.
create table public.assistant_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  apprendre boolean not null default true,
  matin boolean not null default true,
  soir boolean not null default true,
  heure smallint not null default 7 check (heure between 6 and 10),
  updated_at timestamptz not null default now()
);
create index assistant_settings_artisan_idx on public.assistant_settings (artisan_id);
alter table public.assistant_settings enable row level security;
revoke all on public.assistant_settings from anon, authenticated;
grant select on public.assistant_settings to authenticated;
create policy "assistant_settings : lecture par la personne" on public.assistant_settings
  for select to authenticated
  using (user_id = (select auth.uid()) and artisan_id = (select app.my_artisan_id()));

create function app.assistant_settings_of(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object('apprendre', s.apprendre, 'matin', s.matin, 'soir', s.soir, 'heure', s.heure)
    from public.assistant_settings s where s.user_id = p_user
  ), '{"apprendre": true, "matin": true, "soir": true, "heure": 7}'::jsonb)
$$;

create function public.set_assistant_settings(p_apprendre boolean, p_matin boolean, p_soir boolean, p_heure integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_artisan();
begin
  if p_apprendre is null or p_matin is null or p_soir is null or coalesce(p_heure, 0) not between 6 and 10 then
    raise exception 'Réglages incomplets' using errcode = '22023';
  end if;
  insert into public.assistant_settings (user_id, artisan_id, apprendre, matin, soir, heure)
  values ((select auth.uid()), v_artisan, p_apprendre, p_matin, p_soir, p_heure)
  on conflict (user_id) do update set artisan_id = v_artisan, apprendre = p_apprendre, matin = p_matin,
    soir = p_soir, heure = p_heure, updated_at = now();
end;
$$;

-- Écrit ou corrige une chose retenue, avec les contrôles communs à tous les chemins.
create function app.assistant_put_note(p_user uuid, p_artisan uuid, p_id uuid, p_note jsonb, p_origine text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_text text := btrim(regexp_replace(coalesce(p_note ->> 'texte', ''), '\s+', ' ', 'g'));
  v_sujet text := coalesce(p_note ->> 'sujet', 'habitude');
  v_client uuid := (p_note ->> 'client_id')::uuid;
  v_chantier uuid := (p_note ->> 'chantier_id')::uuid;
  v_id uuid;
begin
  if char_length(v_text) not between 1 and 240 then
    raise exception 'Une chose retenue compte de 1 à 240 caractères' using errcode = '22023';
  end if;
  if p_id is not null then
    update public.assistant_notes n
    set body = v_text, updated_at = now(),
      origine = case when p_origine = 'appris' then n.origine else p_origine end
    where n.id = p_id and n.user_id = p_user and n.artisan_id = p_artisan
    returning n.id into v_id;
    if v_id is null then
      raise exception 'C''est déjà oublié' using errcode = '22023';
    end if;
    return v_id;
  end if;
  if v_client is not null and not exists (
    select 1 from public.clients c where c.id = v_client and c.artisan_id = p_artisan
  ) then
    raise exception 'Client introuvable' using errcode = '42501';
  end if;
  if v_chantier is not null and not app.user_can_see_chantier(p_user, v_chantier, p_artisan) then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if v_sujet not in ('client', 'chantier') then
    v_client := null;
    v_chantier := null;
  end if;
  -- La même chose, mot pour mot : rien à ajouter.
  select n.id into v_id from public.assistant_notes n
  where n.user_id = p_user and n.artisan_id = p_artisan and lower(n.body) = lower(v_text)
    and n.client_id is not distinct from v_client and n.chantier_id is not distinct from v_chantier
  limit 1;
  if v_id is not null then
    update public.assistant_notes set updated_at = now() where id = v_id;
    return v_id;
  end if;
  if v_client is null and v_chantier is null then
    if (select count(*) from public.assistant_notes n
        where n.user_id = p_user and n.client_id is null and n.chantier_id is null) >= 80 then
      raise exception 'Quatre-vingts habitudes retenues au plus : retirez-en une' using errcode = '22023';
    end if;
  elsif (select count(*) from public.assistant_notes n
      where n.user_id = p_user and (n.client_id = v_client or n.chantier_id = v_chantier)) >= 15 then
    raise exception 'Quinze choses retenues au plus sur un même client : retirez-en une' using errcode = '22023';
  end if;
  insert into public.assistant_notes (user_id, artisan_id, body, sujet, client_id, chantier_id, origine)
  values (p_user, p_artisan, v_text, v_sujet, v_client, v_chantier, p_origine)
  returning id into v_id;
  return v_id;
end;
$$;

-- Depuis la page « Ce que Manon sait ».
create function public.assistant_save_note(p_id uuid, p_texte text, p_sujet text default 'habitude')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_artisan();
begin
  if p_id is null and p_sujet not in ('habitude', 'prix', 'horaires', 'fournisseur', 'ecriture') then
    raise exception 'Choisissez un sujet' using errcode = '22023';
  end if;
  return app.assistant_put_note((select auth.uid()), v_artisan, p_id,
    jsonb_build_object('texte', p_texte, 'sujet', p_sujet), 'ecrit');
end;
$$;

-- Tout oublier, d'un coup.
create function public.assistant_forget_all() returns void
language sql security definer set search_path = '' as $$
  delete from public.assistant_notes where user_id = (select auth.uid())
$$;

-- Ce que la personne a corrigé après l'assistante : message réécrit, devis changé, carte refusée.
alter table public.assistant_actions
  add column propose text check (char_length(propose) <= 5000),
  add column refusee boolean not null default false,
  add column appris_at timestamptz;

create function app.assistant_keep_proposed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.view ->> 'texte' is distinct from old.view ->> 'texte' and old.propose is null
     and old.status = 'a_confirmer' and (select auth.uid()) = old.user_id then
    new.propose := left(old.view ->> 'texte', 5000);
  end if;
  return new;
end;
$$;
create trigger assistant_actions_proposed before update of view on public.assistant_actions
  for each row execute function app.assistant_keep_proposed();

create or replace function public.assistant_drop_action(p_action_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.assistant_actions set status = 'ecartee', refusee = true
  where id = p_action_id and user_id = (select auth.uid()) and artisan_id = app.assistant_artisan()
    and status in ('a_confirmer', 'ecartee');
  if not found then
    raise exception 'Ce geste est déjà fait' using errcode = '22023';
  end if;
end;
$$;

-- Prix et lignes changés à la main entre le devis de l'assistante et celui qui est parti.
create function app.assistant_quote_changes(p_action public.assistant_actions) returns jsonb
language sql stable security definer set search_path = '' as $$
  with q as (
    select x.id from public.quotes x
    where x.chantier_id = (p_action.args ->> 'chantier_id')::uuid and x.artisan_id = p_action.artisan_id
      and x.status <> 'brouillon' and x.sent_at > p_action.done_at
    order by x.version limit 1
  ), avant as (
    select lower(btrim(l ->> 'designation')) as cle, l ->> 'designation' as nom,
      (l ->> 'unitPriceHtCents')::bigint as prix
    from jsonb_array_elements(case when jsonb_typeof(p_action.args -> 'lignes') = 'array'
      then p_action.args -> 'lignes' else '[]'::jsonb end) l
  ), apres as (
    select lower(btrim(l.designation)) as cle, l.designation as nom, l.unit_price_ht_cents::bigint as prix,
      l.unit::text as unite
    from public.quote_lines l join q on q.id = l.quote_id
  )
  select case when exists (select 1 from q) then (
    select coalesce(jsonb_agg(d.ligne), '[]'::jsonb) from (
      select jsonb_build_object('ligne', n.nom, 'unite', n.unite, 'avant_cents', a.prix, 'apres_cents', n.prix) as ligne
      from apres n join avant a using (cle) where a.prix is distinct from n.prix
      union all
      select jsonb_build_object('ligne', n.nom, 'unite', n.unite, 'ajoutee_cents', n.prix)
      from apres n where not exists (select 1 from avant a where a.cle = n.cle)
      union all
      select jsonb_build_object('ligne', a.nom, 'retiree', true)
      from avant a where not exists (select 1 from apres n where n.cle = a.cle)
      limit 25
    ) d
  ) end
$$;

-- Corrections pas encore apprises de la personne connectée.
create function public.assistant_lessons() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_artisan();
begin
  return coalesce((
    select jsonb_agg(x.lecon) from (
      select jsonb_strip_nulls(jsonb_build_object(
        'id', a.id, 'geste', a.kind, 'titre', a.view ->> 'titre',
        'chantier_id', a.args ->> 'chantier_id',
        'propose', a.propose,
        'corrige', case when a.propose is not null then a.view ->> 'texte' end,
        'refuse', nullif(a.refusee, false),
        'devis', case when a.kind = 'devis' and a.status = 'faite' then app.assistant_quote_changes(a) end
      )) as lecon
      from public.assistant_actions a
      where a.user_id = (select auth.uid()) and a.artisan_id = v_artisan and a.appris_at is null
        and a.created_at > now() - interval '60 days'
        and (a.refusee or (a.propose is not null and a.status = 'faite')
          or (a.kind = 'devis' and a.status = 'faite' and app.assistant_quote_changes(a) is not null))
      order by a.created_at desc limit 12
    ) x
  ), '[]'::jsonb);
end;
$$;

-- Ce que l'assistante a compris d'un échange. Appelée par la fonction serveur seule.
create function public.assistant_learn(p_user uuid, p_artisan uuid, p_notes jsonb, p_lessons uuid[] default '{}')
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_note jsonb;
  v_count integer := 0;
begin
  if app.artisan_id_of(p_user) is distinct from p_artisan then
    return 0;
  end if;
  update public.assistant_actions set appris_at = now() where id = any (p_lessons) and user_id = p_user;
  if not (app.assistant_settings_of(p_user) ->> 'apprendre')::boolean then
    return 0;
  end if;
  for v_note in select n from jsonb_array_elements(coalesce(p_notes, '[]'::jsonb)) n limit 6 loop
    begin
      perform app.assistant_put_note(p_user, p_artisan, (v_note ->> 'id')::uuid, v_note, 'appris');
      v_count := v_count + 1;
    exception when others then
      -- Une chose de trop ou mal dite ne fait pas perdre les autres.
      null;
    end;
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Fil : longues missions, points du matin et du soir
-- ---------------------------------------------------------------------------
alter table public.assistant_messages
  -- Dernier signe de vie d'une réponse en cours : une mission se fait en plusieurs passages.
  add column vu_at timestamptz,
  add column passage smallint not null default 1 check (passage between 1 and 12),
  add column mission jsonb check (mission is null
    or (jsonb_typeof(mission) = 'array' and pg_column_size(mission) <= 12000)),
  add column moment text check (moment in ('matin', 'soir')),
  add column moment_le date,
  add constraint assistant_messages_moment check ((moment is null) = (moment_le is null));
create unique index assistant_messages_moment_idx on public.assistant_messages (user_id, moment, moment_le)
  where moment is not null;

create function app.assistant_alive(m public.assistant_messages) returns boolean
language sql stable set search_path = '' as $$
  select m.status = 'en_cours' and coalesce(m.vu_at, m.created_at) > now() - interval '3 minutes'
$$;

create or replace function public.assistant_ask(p_question text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
  v_quota jsonb;
  v_question uuid;
  v_answer uuid;
begin
  if p_question is null or char_length(btrim(p_question)) not between 1 and 5000 then
    raise exception 'Votre message doit compter entre 1 et 5 000 caractères' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('assistante:' || v_user::text, 0));
  if exists (
    select 1 from public.assistant_messages m where m.user_id = v_user and app.assistant_alive(m)
  ) then
    raise exception 'Une réponse est déjà en préparation' using errcode = '55P03';
  end if;
  update public.assistant_messages set status = 'echec'
  where user_id = v_user and status = 'en_cours';
  v_quota := app.assistant_quota(v_user);
  if (v_quota ->> 'used')::int >= (v_quota ->> 'limit')::int then
    raise exception 'Questions du mois épuisées' using errcode = '53400';
  end if;
  insert into public.assistant_usage as u (user_id, month, questions)
  values (v_user, app.paris_month(now()), 1)
  on conflict (user_id, month) do update set questions = u.questions + 1;
  insert into public.assistant_messages (user_id, artisan_id, role, content)
  values (v_user, v_artisan, 'artisan', btrim(p_question))
  returning id into v_question;
  insert into public.assistant_messages (user_id, artisan_id, role, status, created_at)
  values (v_user, v_artisan, 'assistante', 'en_cours', now() + interval '1 millisecond')
  returning id into v_answer;
  return jsonb_build_object('question_id', v_question, 'reponse_id', v_answer, 'artisan_id', v_artisan);
end;
$$;

-- Passage suivant d'une mission de la personne connectée ; `null` si un autre l'a déjà repris.
create function public.assistant_continue(p_message_id uuid, p_passage integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_artisan();
  m public.assistant_messages;
  v_question public.assistant_messages;
begin
  update public.assistant_messages x set passage = p_passage, vu_at = now()
  where x.id = p_message_id and x.user_id = (select auth.uid()) and x.artisan_id = v_artisan
    and x.role = 'assistante' and app.assistant_alive(x) and x.passage = p_passage - 1
  returning x.* into m;
  if m.id is null then
    return null;
  end if;
  select q.* into v_question from public.assistant_messages q
  where q.user_id = m.user_id and q.role = 'artisan' and q.created_at < m.created_at
  order by q.created_at desc limit 1;
  return jsonb_build_object('question_id', v_question.id, 'question', v_question.content,
    'reponse_id', m.id, 'artisan_id', v_artisan, 'mission', coalesce(m.mission, '[]'::jsonb));
end;
$$;

create or replace function public.my_assistant_thread(p_limit integer default 30, p_before timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 60);
begin
  return jsonb_build_object(
    -- Les écrans montrent leur bouton « + ».
    'joindre', true,
    'reglages', app.assistant_settings_of(v_user),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'role', m.role,
        'status', case when m.status = 'en_cours' and not app.assistant_alive(m) then 'echec' else m.status end,
        'content', m.content,
        'result', m.result,
        'created_at', m.created_at,
        'vu', coalesce(m.vu_at, m.created_at),
        'mission', m.mission,
        'moment', m.moment,
        'fichiers', coalesce((
          select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'clip', f.clip,
            'second', f.second, 'name', f.name, 'path', f.path, 'mime', f.mime) order by f.position)
          from public.assistant_files f where f.message_id = m.id
        ), '[]'::jsonb),
        'actions', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', a.id, 'kind', a.kind, 'args', a.args - '{lignes,couts,champs,horaires,pieces}'::text[], 'view', a.view, 'status', a.status,
            'reversible', a.undo is not null, 'done_at', a.done_at
          ) order by a.position, a.created_at)
          from public.assistant_actions a where a.message_id = m.id
        ), '[]'::jsonb)
      ) order by m.created_at)
      from (
        select x.* from public.assistant_messages x
        where x.user_id = v_user and x.artisan_id = v_artisan
          and (p_before is null or x.created_at < p_before)
        order by x.created_at desc
        limit v_limit
      ) m
    ), '[]'::jsonb),
    'rappels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'texte', r.body, 'le', r.remind_at, 'chantier_id', r.chantier_id,
        'chantier', (select c.title from public.chantiers c where c.id = r.chantier_id)
      ) order by r.remind_at)
      from public.assistant_reminders r
      where r.user_id = v_user and r.artisan_id = v_artisan and r.sent_at is null
    ), '[]'::jsonb),
    'memoire', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', n.id, 'texte', n.body, 'sujet', n.sujet, 'origine', n.origine, 'le', n.updated_at,
        'client_id', n.client_id, 'chantier_id', n.chantier_id,
        'nom', coalesce(
          (select coalesce(nullif(btrim(k.company_name), ''), nullif(btrim(concat_ws(' ', k.first_name, k.last_name)), ''))
           from public.clients k where k.id = n.client_id),
          (select concat_ws(', ', nullif(btrim(p.first_name), ''), c.title) from public.chantiers c
           left join public.profiles p on p.user_id = c.particulier_id where c.id = n.chantier_id))
      )) order by n.sujet, n.created_at)
      from public.assistant_notes n
      where n.user_id = v_user and n.artisan_id = v_artisan
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Gestes qui manquaient
-- ---------------------------------------------------------------------------
create function app.assistant_more_kinds() returns text[]
language sql immutable set search_path = '' as $$
  select array['reception', 'reserves_levees', 'decaler_travaux', 'journal_client', 'demande_photos', 'virement',
    'depense_payee', 'corriger_depense', 'supprimer_depense', 'appel_rdv', 'appel_chantier', 'prix_appel_offres',
    'vitrine', 'retenir', 'oublier']
$$;

-- Jours de travaux déplacés, dans l'ordre qui ne les fait jamais se croiser.
create function app.assistant_move_slots(p_chantier uuid, p_days jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  for r in
    select (d ->> 'id')::uuid as id, (d ->> 'date')::date as jour, (d ->> 'debut')::time as debut,
      (d ->> 'fin')::time as fin, w.starts_at as avant
    from jsonb_array_elements(p_days) d
    join public.chantier_work_slots w on w.id = (d ->> 'id')::uuid and w.chantier_id = p_chantier
    order by case when ((d ->> 'date')::date + (d ->> 'debut')::time) at time zone 'Europe/Paris' > w.starts_at
      then -extract(epoch from w.starts_at) else extract(epoch from w.starts_at) end
  loop
    perform public.artisan_save_work_slot(p_chantier, r.jour, r.debut, r.fin, r.id);
  end loop;
end;
$$;

create function app.assistant_slots(p_chantier uuid, p_ids jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', w.id,
    'date', to_char(w.starts_at at time zone 'Europe/Paris', 'YYYY-MM-DD'),
    'debut', to_char(w.starts_at at time zone 'Europe/Paris', 'HH24:MI'),
    'fin', to_char(w.ends_at at time zone 'Europe/Paris', 'HH24:MI')) order by w.starts_at, w.id), '[]'::jsonb)
  from public.chantier_work_slots w where w.chantier_id = p_chantier and p_ids ? w.id::text
$$;

create function app.assistant_run_more(p_kind text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_artisan();
  v_chantier uuid := (p_args ->> 'chantier_id')::uuid;
  v_id uuid := (p_args ->> 'id')::uuid;
  v_ids jsonb;
  v_old jsonb;
  c public.chantiers;
  t public.tenders;
begin
  if v_chantier is not null then
    select * into c from public.chantiers x
    where x.id = v_chantier and x.artisan_id = v_artisan and app.can_see_chantier(x.id, x.artisan_id);
    if not found then
      raise exception 'Chantier introuvable' using errcode = '42501';
    end if;
  end if;
  case p_kind
    when 'reception' then
      if app.my_manager_artisan_id() is null then
        raise exception 'Réservé au patron ou au chef d''équipe' using errcode = '42501';
      end if;
      perform public.artisan_record_reception(v_chantier, (p_args ->> 'le')::date, p_args ->> 'reserves');
      return null;
    when 'reserves_levees' then
      if app.my_manager_artisan_id() is null then
        raise exception 'Réservé au patron ou au chef d''équipe' using errcode = '42501';
      end if;
      if c.origin = 'client' then
        perform public.artisan_record_reception(v_chantier, (p_args ->> 'le')::date, null);
      else
        perform public.artisan_signal_reserves_lifted(v_chantier, p_args ->> 'texte');
      end if;
      return null;
    when 'decaler_travaux' then
      select jsonb_agg(d -> 'id') into v_ids from jsonb_array_elements(p_args -> 'jours') d;
      v_old := app.assistant_slots(v_chantier, v_ids);
      if jsonb_array_length(v_old) <> jsonb_array_length(v_ids) then
        raise exception 'Le planning de ce chantier a changé : relisez-le' using errcode = '22023';
      end if;
      perform app.assistant_move_slots(v_chantier, p_args -> 'jours');
      return jsonb_build_object('avant', v_old, 'apres', app.assistant_slots(v_chantier, v_ids));
    when 'journal_client' then
      v_id := public.artisan_add_chantier_message(v_chantier, p_args ->> 'texte');
      return case when c.particulier_id is null then jsonb_build_object('id', v_id) end;
    when 'demande_photos' then
      perform public.request_photos_in_conversation(v_chantier, p_args ->> 'texte');
      return null;
    when 'virement' then
      if (p_args ->> 'recu')::boolean then
        perform public.artisan_confirm_transfer(v_id);
      else
        perform public.artisan_dismiss_transfer(v_id);
      end if;
      return null;
    when 'depense_payee', 'corriger_depense' then
      select jsonb_build_object('title', e.title, 'supplier_name', e.supplier_name, 'reference', e.reference,
        'kind', e.kind, 'category', e.category, 'issued_on', e.issued_on, 'due_on', e.due_on, 'paid_on', e.paid_on,
        'chantier_id', e.chantier_id, 'total_ht_cents', e.total_ht_cents, 'total_tva_cents', e.total_tva_cents,
        'notes', e.notes) into v_old
      from public.expenses e
      where e.id = v_id and e.artisan_id = v_artisan and e.artisan_id = app.my_pro_artisan_id()
      for update;
      if v_old is null then
        raise exception 'Dépense introuvable' using errcode = '42501';
      end if;
      if p_kind = 'depense_payee' then
        perform public.artisan_set_expense_paid(v_id, (p_args ->> 'le')::date);
      else
        perform public.artisan_save_expense(v_id, v_old || (p_args -> 'depense'), null);
      end if;
      return jsonb_build_object('id', v_id, 'avant', v_old);
    when 'supprimer_depense' then
      if app.my_pro_artisan_id() is distinct from v_artisan then
        raise exception 'Les dépenses sont au patron' using errcode = '42501';
      end if;
      insert into public.assistant_trash (bucket, path)
      select 'expense-documents', x.path from (select public.artisan_delete_expense(v_id) as path) x where x.path <> '';
      return null;
    when 'appel_rdv' then
      perform public.secretary_book_call((p_args ->> 'appel_id')::uuid, (p_args ->> 'date')::date,
        (p_args ->> 'heure')::time, (p_args ->> 'duree')::int, p_args ->> 'lieu');
      return null;
    when 'appel_chantier' then
      select jsonb_build_object('client_id', x.client_id, 'chantier_id', x.chantier_id, 'done_at', x.done_at) into v_old
      from public.secretary_calls x where x.id = (p_args ->> 'appel_id')::uuid and x.artisan_id = app.my_owned_artisan_id();
      if v_old is null then
        raise exception 'Appel introuvable' using errcode = '42501';
      end if;
      perform public.secretary_attach_call((p_args ->> 'appel_id')::uuid, c.client_id, v_chantier);
      return jsonb_build_object('avant', v_old);
    when 'prix_appel_offres' then
      t := app.my_tender((p_args ->> 'appel_offres_id')::uuid);
      select jsonb_agg(jsonb_build_object('id', l.id, 'prix', l.unit_price_ht_cents, 'source', l.price_source))
      into v_old from public.tender_lines l
      where l.tender_id = t.id and l.kind = 'poste'
        and l.id in (select (p ->> 'id')::uuid from jsonb_array_elements(p_args -> 'postes') p);
      if v_old is null then
        raise exception 'Postes introuvables' using errcode = '22023';
      end if;
      update public.tender_lines l set unit_price_ht_cents = (p ->> 'prix_cents')::integer, price_source = 'manuel'
      from jsonb_array_elements(p_args -> 'postes') p
      where l.tender_id = t.id and l.kind = 'poste' and l.id = (p ->> 'id')::uuid;
      return jsonb_build_object('appel_offres_id', t.id, 'avant', v_old, 'pose', p_args -> 'postes');
    when 'vitrine' then
      update public.artisans a set presentation = p_args ->> 'texte'
      from (select o.id, o.presentation from public.artisans o where o.id = app.my_owned_artisan_id() for update) o
      where a.id = o.id returning jsonb_build_object('avant', o.presentation, 'pose', a.presentation) into v_old;
      if v_old is null then
        raise exception 'Réservé au patron de l''entreprise' using errcode = '42501';
      end if;
      return v_old;
    when 'retenir' then
      return jsonb_build_object('id', app.assistant_put_note((select auth.uid()), v_artisan, null, p_args, 'dit'));
    when 'oublier' then
      delete from public.assistant_notes n where n.id = v_id and n.user_id = (select auth.uid())
      returning to_jsonb(n) into v_old;
      if v_old is null then
        raise exception 'C''est déjà oublié' using errcode = '22023';
      end if;
      return jsonb_build_object('ligne', v_old);
    else
      raise exception 'Geste inconnu' using errcode = '22023';
  end case;
end;
$$;

create function app.assistant_undo_more(p_kind text, p_undo jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_artisan();
  v_id uuid := (p_undo ->> 'id')::uuid;
  v_chantier uuid := (p_undo ->> 'chantier_id')::uuid;
  v_ids jsonb;
  t public.tenders;
begin
  case p_kind
    when 'decaler_travaux' then
      select jsonb_agg(d -> 'id') into v_ids from jsonb_array_elements(p_undo -> 'avant') d;
      if app.assistant_slots(v_chantier, v_ids) is distinct from p_undo -> 'apres' then
        raise exception 'Le planning a changé depuis : corrigez-le dans l''agenda' using errcode = '22023';
      end if;
      perform app.assistant_move_slots(v_chantier, p_undo -> 'avant');
    when 'journal_client' then
      delete from public.chantier_updates u
      using public.chantiers c
      where u.id = v_id and u.author_id = (select auth.uid()) and c.id = u.chantier_id
        and c.artisan_id = v_artisan and c.particulier_id is null;
    when 'depense_payee' then
      perform public.artisan_set_expense_paid(v_id, (p_undo #>> '{avant,paid_on}')::date);
    when 'corriger_depense' then
      perform public.artisan_save_expense(v_id, p_undo -> 'avant', null);
    when 'appel_chantier' then
      update public.secretary_calls x
      set client_id = (p_undo #>> '{avant,client_id}')::uuid, chantier_id = (p_undo #>> '{avant,chantier_id}')::uuid,
        done_at = (p_undo #>> '{avant,done_at}')::timestamptz
      where x.id = (p_undo ->> 'appel_id')::uuid and x.artisan_id = app.my_owned_artisan_id();
    when 'prix_appel_offres' then
      t := app.my_tender((p_undo ->> 'appel_offres_id')::uuid);
      -- Un prix changé depuis reste.
      update public.tender_lines l set unit_price_ht_cents = (a ->> 'prix')::integer, price_source = a ->> 'source'
      from jsonb_array_elements(p_undo -> 'avant') a, jsonb_array_elements(p_undo -> 'pose') p
      where l.tender_id = t.id and l.id = (a ->> 'id')::uuid and p ->> 'id' = a ->> 'id'
        and l.unit_price_ht_cents = (p ->> 'prix_cents')::integer;
    when 'vitrine' then
      update public.artisans a set presentation = p_undo ->> 'avant'
      where a.id = app.my_owned_artisan_id() and a.presentation = p_undo ->> 'pose';
      if not found then
        raise exception 'Votre présentation a changé depuis : corrigez-la dans votre fiche' using errcode = '22023';
      end if;
    when 'retenir' then
      delete from public.assistant_notes n where n.id = v_id and n.user_id = (select auth.uid());
    when 'oublier' then
      insert into public.assistant_notes
      select n.* from jsonb_populate_record(null::public.assistant_notes,
        '{"sujet": "habitude", "origine": "dit"}'::jsonb
          || jsonb_build_object('updated_at', now()) || (p_undo -> 'ligne')) n
      where n.user_id = (select auth.uid()) and n.artisan_id = v_artisan
      on conflict (id) do nothing;
    else
      raise exception 'Ce geste ne s''annule pas' using errcode = '22023';
  end case;
end;
$$;

create or replace function app.assistant_run(p_kind text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = any (app.assistant_office_kinds()) then
    return app.assistant_run_office(p_kind, p_args);
  elsif p_kind = any (app.assistant_more_kinds()) then
    return app.assistant_run_more(p_kind, p_args);
  end if;
  return app.assistant_run_second(p_kind, p_args);
end;
$$;

create or replace function app.assistant_undo(p_kind text, p_undo jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = any (app.assistant_office_kinds()) then
    perform app.assistant_undo_office(p_kind, p_undo);
  elsif p_kind = any (app.assistant_more_kinds()) then
    perform app.assistant_undo_more(p_kind, p_undo);
  else
    perform app.assistant_undo_second(p_kind, p_undo);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Points du matin et du soir
-- ---------------------------------------------------------------------------
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('app.notification_category(public.notification_type)'::regprocedure);
  v_line text := 'when ''recap_demain'' then ''rappels''';
begin
  if pg_catalog.strpos(v_def, v_line) = 0 then
    raise exception 'notification_category : ligne de repère introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_line, v_line || '
    when ''assistante_message'' then ''rappels''');
end;
$do$;

-- Sur le téléphone et dans l'espace, jamais par e-mail : le message entier est dans la discussion.
create function app.assistant_notify(p_user uuid, p_data jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, data, status)
  values (p_user, 'assistante_message', jsonb_strip_nulls(p_data), 'ignoree')
$$;

-- Longue mission terminée alors que la personne était partie. Appelée par la fonction serveur seule.
create function public.assistant_mission_done(p_message_id uuid) returns void
language sql security definer set search_path = '' as $$
  select app.assistant_notify(m.user_id, jsonb_build_object('moment', 'mission', 'texte', left(m.content, 180)))
  from public.assistant_messages m where m.id = p_message_id and m.role = 'assistante'
$$;

create function app.assistant_euros(p_cents bigint) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(to_char(p_cents / 100, 'FM999G999G999'), '[,. ]', ' ', 'g'))
    || case when p_cents % 100 = 0 then '' else ',' || lpad((p_cents % 100)::text, 2, '0') end || ' €'
$$;
create function app.assistant_clock(p_at timestamptz) returns text
language sql immutable set search_path = '' as $$
  select ltrim(to_char(p_at at time zone 'Europe/Paris', 'HH24'), '0') || ' h'
    || case when to_char(p_at at time zone 'Europe/Paris', 'MI') = '00' then ''
       else ' ' || to_char(p_at at time zone 'Europe/Paris', 'MI') end
$$;
create function app.assistant_client_name(c public.chantiers) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select coalesce(nullif(btrim(k.company_name), ''), nullif(btrim(concat_ws(' ', k.first_name, k.last_name)), ''))
     from public.clients k where k.id = c.client_id),
    (select nullif(btrim(p.first_name), '') from public.profiles p where p.user_id = c.particulier_id),
    'client de « ' || c.title || ' »')
$$;

-- Relances prêtes à confirmer, trois devis et trois paiements au plus. Rien quand les relances
-- partent déjà seules, ni moins d'une semaine après la dernière.
create function app.assistant_due_reminders(p_artisan uuid, p_now timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.carte), '[]'::jsonb) from (
    (select jsonb_build_object('kind', 'relance_devis',
      'args', jsonb_build_object('chantier_id', c.id, 'devis_id', q.id),
      'view', jsonb_build_object(
        'titre', 'Relancer ' || app.assistant_client_name(c) || ' pour son devis',
        'fait', app.assistant_client_name(c) || ' relancé pour son devis',
        'details', jsonb_build_array(c.title, app.assistant_euros(q.total_ttc_cents) || ' TTC, envoyé il y a '
          || extract(day from p_now - q.sent_at)::int || ' jours'),
        'bouton', 'Relancer le client', 'chantier', c.id)) as carte
    from public.quotes q
    join public.chantiers c on c.id = q.chantier_id
    left join public.clients k on k.id = c.client_id
    left join public.artisan_pricing_settings s on s.artisan_id = q.artisan_id
    where q.artisan_id = p_artisan and q.status = 'envoye' and c.status = 'devis_envoye'
      and s.quote_reminder_days is null
      and q.sent_at < p_now - interval '6 days'
      and q.valid_until >= (p_now at time zone 'Europe/Paris')::date
      and coalesce(app.quote_last_reminder(q.id), '-infinity') < p_now - interval '7 days'
      and (c.client_id is null or k.email is not null)
    order by q.total_ttc_cents desc limit 3)
    union all
    (select jsonb_build_object('kind', 'relancer_paiement',
      'args', jsonb_build_object('chantier_id', c.id, 'tranche', o ->> 'tranche'),
      'view', jsonb_build_object(
        'titre', 'Relancer ' || app.assistant_client_name(c),
        'fait', 'Relance envoyée à ' || app.assistant_client_name(c),
        'details', jsonb_build_array(c.title, 'Pour ' || case o ->> 'tranche' when 'acompte' then 'l''acompte'
          when 'solde' then 'le solde' else 'le paiement au démarrage' end || ' : '
          || app.assistant_euros((o ->> 'montant_cents')::bigint)),
        'bouton', 'Envoyer la relance', 'chantier', c.id))
    from jsonb_array_elements(app.money_open_items(p_artisan)) o
    join public.chantiers c on c.id = (o ->> 'chantier_id')::uuid
    where o ->> 'tranche' in ('acompte', 'demarrage', 'solde')
      and (o ->> 'depuis')::timestamptz < p_now - interval '7 days'
      and coalesce((o ->> 'derniere_relance')::timestamptz, '-infinity') < p_now - interval '7 days'
      and coalesce((app.artisan_agents(p_artisan, p_now) -> 'agents' ->> 'comptable_avance')::boolean, false)
      and not exists (select 1 from public.payment_reminder_settings r where r.artisan_id = p_artisan and r.auto)
      and not exists (select 1 from public.transfer_notices n
        where n.chantier_id = c.id and n.kind = o ->> 'tranche' and n.status = 'annonce')
    order by (o ->> 'montant_cents')::bigint desc limit 3)
  ) x
$$;

-- Point du matin : la journée, ce qui presse, les relances prêtes. `null` : rien à dire.
create function app.assistant_morning(p_artisan uuid, p_patron boolean, p_now timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  v_monday boolean := extract(isodow from v_today) = 1;
  v_day text;
  v_todo text[] := '{}';
  v_ask text[] := '{}';
  v_cards jsonb := '[]'::jsonb;
  v_n integer;
  r record;
begin
  select string_agg(app.assistant_clock((e ->> 'debut')::timestamptz) || ', '
      || case e ->> 'genre' when 'rdv' then 'rendez-vous' when 'demarrage' then 'début des travaux' else 'travaux' end
      || ' : ' || (e ->> 'titre') || coalesce(' (' || nullif(concat_ws(', ', e ->> 'client', e ->> 'ville'), '') || ')', ''),
      E'\n- ' order by e ->> 'debut')
  into v_day from jsonb_array_elements(app.recap_events(p_artisan, v_today, v_today)) e;

  for r in
    select q.expires_at, coalesce(nullif(btrim(p.first_name), ''), 'un client') as nom
    from public.requests q left join public.profiles p on p.user_id = q.particulier_id
    where q.artisan_id = p_artisan and q.status = 'envoyee'
      and q.expires_at > p_now and q.expires_at < p_now + interval '30 hours'
    order by q.expires_at limit 4
  loop
    v_todo := v_todo || ('Répondre à la demande de ' || r.nom || ' avant '
      || case when (r.expires_at at time zone 'Europe/Paris')::date = v_today then '' else 'demain ' end
      || app.assistant_clock(r.expires_at));
  end loop;

  if p_patron then
    for r in
      select n.amount_cents, app.assistant_client_name(c) as nom from public.transfer_notices n
      join public.chantiers c on c.id = n.chantier_id
      where n.artisan_id = p_artisan and n.status = 'annonce' and n.created_at < p_now - interval '1 day'
      order by n.created_at limit 3
    loop
      v_todo := v_todo || ('Vérifier le virement annoncé par ' || r.nom || ' : ' || app.assistant_euros(r.amount_cents));
    end loop;
    for r in
      select coalesce(e.supplier_name, e.title) as nom, e.total_ttc_cents, e.due_on from public.expenses e
      where e.artisan_id = p_artisan and e.paid_on is null and e.due_on between v_today and v_today + 2
      order by e.due_on limit 3
    loop
      v_todo := v_todo || ('Payer ' || r.nom || coalesce(' : ' || app.assistant_euros(r.total_ttc_cents), '')
        || case r.due_on - v_today when 0 then ', aujourd''hui' when 1 then ', demain' else ', après-demain' end);
    end loop;
    for r in
      select t.name, t.due_on from public.tenders t
      where t.artisan_id = p_artisan and t.status = 'en_cours' and t.due_on - v_today in (0, 1, 3, 7) limit 3
    loop
      v_todo := v_todo || ('Appel d''offres « ' || r.name || ' » à rendre '
        || case r.due_on - v_today when 0 then 'aujourd''hui' when 1 then 'demain' else 'dans ' || (r.due_on - v_today) || ' jours' end);
    end loop;
    for r in
      select distinct on (d.type) d.type::text as type, d.date_fin from public.artisan_documents d
      where d.artisan_id = p_artisan and d.status = 'valide' and d.date_fin - v_today in (30, 15, 7, 2)
      order by d.type, d.date_fin desc
    loop
      v_todo := v_todo || ('Renouveler votre ' || case r.type when 'decennale' then 'assurance décennale'
        when 'rc_pro' then 'assurance RC Pro' when 'urssaf' then 'attestation Urssaf' else 'document' end
        || ' : fin dans ' || (r.date_fin - v_today) || ' jours');
    end loop;
    -- Une fois par semaine : les achats d'un chantier dépassent ce que le devis prévoyait.
    if v_monday then
      for r in
        select c.title, sum(e.total_ht_cents) as depense, max(prevu.cents) as prevu
        from public.chantiers c
        join public.expenses e on e.chantier_id = c.id
        join lateral (
          select sum(round(k.unit_cost_cents::numeric * l.quantity_milli / 1000))::bigint as cents
          from public.quotes q
          join public.quote_lines l on l.quote_id = q.id and not l.is_option
          join public.quote_line_costs k on k.quote_id = q.id and k.position = l.position
          where q.chantier_id = c.id and q.status = 'signe'
        ) prevu on true
        where c.artisan_id = p_artisan and c.status = 'en_cours'
        group by c.id, c.title having sum(e.total_ht_cents) > max(prevu.cents) and max(prevu.cents) > 0
        limit 3
      loop
        v_todo := v_todo || ('« ' || r.title || ' » : ' || app.assistant_euros(r.depense)
          || ' HT d''achats pour ' || app.assistant_euros(r.prevu) || ' prévus');
      end loop;
    end if;
    -- Un an après : l'entretien d'un appareil posé.
    for r in
      select c.title, app.assistant_client_name(c) as nom from public.chantiers c
      where c.artisan_id = p_artisan and c.status in ('receptionne', 'cloture')
        and c.title ~* '(chaudi|climatis|pompe à chaleur|poêle|chauffe-eau|vmc)'
        and exists (select 1 from public.chantier_events e where e.chantier_id = c.id
          and e.to_status = 'receptionne' and (e.created_at at time zone 'Europe/Paris')::date = v_today - 335)
      limit 2
    loop
      v_todo := v_todo || ('Un an bientôt chez ' || r.nom || ' (' || r.title || ') : proposer l''entretien');
      v_ask := v_ask || left('Propose l''entretien annuel à ' || r.nom, 80);
    end loop;
    v_cards := app.assistant_due_reminders(p_artisan, p_now);
  end if;

  -- Le lundi : jours sans rien dans les cinq qui viennent.
  if v_monday then
    select count(*)::int into v_n from generate_series(v_today, v_today + 4, interval '1 day') d
    where not exists (select 1 from jsonb_array_elements(app.recap_events(p_artisan, d::date, d::date)))
      and not exists (select 1 from public.artisan_absences a
        where a.artisan_id = p_artisan and d::date between a.starts_on and a.ends_on)
      and not exists (select 1 from public.artisan_blocked_slots b
        where b.artisan_id = p_artisan and (b.starts_at at time zone 'Europe/Paris')::date = d::date);
    if v_n >= 3 then
      v_todo := v_todo || (v_n || ' jours sont libres cette semaine');
      v_ask := v_ask || 'Qui puis-je relancer pour remplir ma semaine ?'::text;
    end if;
  end if;

  v_n := jsonb_array_length(v_cards);
  if v_day is null and cardinality(v_todo) = 0 and v_n = 0 then
    return null;
  end if;
  return jsonb_build_object(
    'texte', concat_ws(E'\n\n',
      case when v_day is null then 'Rien à l''agenda aujourd''hui.' else E'Votre journée :\n- ' || v_day end,
      case when cardinality(v_todo) > 0 then E'À ne pas oublier :\n- ' || array_to_string(v_todo[1:8], E'\n- ') end,
      case when v_n = 1 then 'J''ai préparé une relance : il ne reste qu''à confirmer.'
           when v_n > 1 then 'J''ai préparé ' || v_n || ' relances : il ne reste qu''à confirmer.' end),
    'court', concat_ws(' · ',
      case when v_day is null then null else (length(v_day) - length(replace(v_day, E'\n', '')) + 1) || ' à l''agenda' end,
      case when cardinality(v_todo) > 0 then cardinality(v_todo) || ' à ne pas oublier' end,
      case when v_n > 0 then v_n || case when v_n > 1 then ' relances prêtes' else ' relance prête' end end),
    'cartes', v_cards,
    'suggestions', to_jsonb(v_ask[1:2]));
end;
$$;

-- Point du soir : ce qui manque sur les chantiers du jour. `null` : rien à demander.
create function app.assistant_evening(p_artisan uuid, p_patron boolean, p_now timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_start timestamptz := ((p_now at time zone 'Europe/Paris')::date)::timestamp at time zone 'Europe/Paris';
  v_lines text[] := '{}';
  v_ask text[] := '{}';
  r record;
begin
  for r in
    select c.id, c.title, app.assistant_client_name(c) as nom,
      app.chantier_journal_open(c.status) and not exists (select 1 from public.chantier_updates u
        where u.chantier_id = c.id and u.kind = 'photo' and u.created_at >= v_start) as photos,
      p_patron and not exists (select 1 from public.expenses e
        where e.chantier_id = c.id and e.created_at >= v_start) as tickets
    from public.chantiers c
    where c.artisan_id = p_artisan and c.status <> 'annule' and exists (
      select 1 from public.chantier_work_slots w
      where w.chantier_id = c.id and w.starts_at >= v_start and w.starts_at < p_now)
    order by c.title limit 4
  loop
    if r.photos or r.tickets then
      v_lines := v_lines || (r.nom || ' (' || r.title || ') : ' || case when r.photos and r.tickets
        then 'ni photo ni ticket aujourd''hui' when r.photos then 'pas de photo aujourd''hui'
        else 'pas de ticket aujourd''hui' end);
    end if;
  end loop;
  if p_patron then
    for r in
      select app.assistant_client_name(c) as nom, c.title from public.appointments a
      join public.chantiers c on c.id = a.chantier_id
      where c.artisan_id = p_artisan and c.status = 'rdv_planifie' and a.status = 'planifie'
        and a.starts_at >= v_start and a.starts_at < p_now
        and not exists (select 1 from public.quotes q where q.chantier_id = c.id)
      order by a.starts_at limit 3
    loop
      v_lines := v_lines || ('Visite chez ' || r.nom || ' : racontez-la-moi, je vous écris le devis');
      v_ask := v_ask || left('Fais le devis pour ' || r.nom, 80);
    end loop;
  end if;
  if cardinality(v_lines) = 0 then
    return null;
  end if;
  return jsonb_build_object(
    'texte', E'Fin de journée, il me manque peut-être quelque chose :\n- ' || array_to_string(v_lines, E'\n- ')
      || E'\n\nJoignez vos photos et vos tickets ici, ou dites-moi ce qui a été fait : je range tout.',
    'court', array_to_string(v_lines[1:2], ' · '), 'cartes', '[]'::jsonb, 'suggestions', to_jsonb(v_ask[1:3]));
end;
$$;

-- Patron et chefs d'équipe, un point par moment et par jour, dans leur discussion.
create function app.send_assistant_briefs(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_local timestamp := p_now at time zone 'Europe/Paris';
  v_hour integer := extract(hour from v_local)::int;
  v_moment text;
  v_set jsonb;
  v_brief jsonb;
  v_message uuid;
  v_count integer := 0;
  r record;
begin
  if extract(isodow from v_local) = 7 then
    return 0;
  end if;
  v_moment := case when extract(minute from v_local) < 30 and v_hour between 6 and 10 then 'matin'
    when extract(minute from v_local) >= 30 and v_hour = 18 then 'soir' end;
  if v_moment is null then
    return 0;
  end if;
  for r in
    select a.id as artisan_id, u.user_id, u.user_id = a.user_id as patron
    from public.artisans a
    cross join lateral (
      select a.user_id
      union
      select m.user_id from public.artisan_members m
      where m.artisan_id = a.id and m.role = 'chef' and m.suspended_at is null
    ) u
    where a.status = 'valide' and app.artisan_subscription_active(a.id)
      and not exists (select 1 from public.artisan_absences x
        where x.artisan_id = a.id and v_local::date between x.starts_on and x.ends_on)
  loop
    begin
      v_set := app.assistant_settings_of(r.user_id);
      if not (v_set ->> v_moment)::boolean
        or (v_moment = 'matin' and (v_set ->> 'heure')::int <> v_hour)
        or exists (select 1 from public.assistant_messages m where m.user_id = r.user_id
          and (app.assistant_alive(m) or (m.moment = v_moment and m.moment_le = v_local::date))) then
        continue;
      end if;
      v_brief := case v_moment when 'matin' then app.assistant_morning(r.artisan_id, r.patron, p_now)
        else app.assistant_evening(r.artisan_id, r.patron, p_now) end;
      if v_brief is null then
        continue;
      end if;
      insert into public.assistant_messages (user_id, artisan_id, role, content, result, moment, moment_le)
      values (r.user_id, r.artisan_id, 'assistante', left(v_brief ->> 'texte', 6000),
        jsonb_build_object('ouvrir', '[]'::jsonb, 'suggestions', v_brief -> 'suggestions'), v_moment, v_local::date)
      returning id into v_message;
      insert into public.assistant_actions (message_id, user_id, artisan_id, position, kind, args, view)
      select v_message, r.user_id, r.artisan_id, x.n, x.c ->> 'kind', x.c -> 'args', x.c -> 'view'
      from jsonb_array_elements(v_brief -> 'cartes') with ordinality x (c, n);
      perform app.assistant_notify(r.user_id, jsonb_build_object('moment', v_moment,
        'texte', left(v_brief ->> 'court', 180)));
      v_count := v_count + 1;
    exception when others then
      -- Une entreprise dont le point échoue n'empêche pas les autres.
      raise warning 'point de Manon impossible : %', sqlerrm;
    end;
  end loop;
  return v_count;
end;
$$;
select cron.schedule('menao-points-assistante', '0,30 * * * *', 'select app.send_assistant_briefs()');

-- Membre retiré : ses réglages partent avec le reste.
create function app.forget_member_assistant_settings() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.assistant_settings where user_id = old.user_id and artisan_id = old.artisan_id;
  return null;
end;
$$;
create trigger artisan_members_forget_assistant_settings after delete on public.artisan_members
  for each row execute function app.forget_member_assistant_settings();

-- ---------------------------------------------------------------------------
-- 5. Droits et journal
-- ---------------------------------------------------------------------------
revoke all on function app.assistant_settings_of(uuid), app.assistant_put_note(uuid, uuid, uuid, jsonb, text),
  app.assistant_keep_proposed(), app.assistant_quote_changes(public.assistant_actions),
  app.assistant_alive(public.assistant_messages), app.assistant_more_kinds(),
  app.assistant_move_slots(uuid, jsonb), app.assistant_slots(uuid, jsonb), app.assistant_run_more(text, jsonb),
  app.assistant_undo_more(text, jsonb), app.assistant_notify(uuid, jsonb), app.assistant_euros(bigint),
  app.assistant_clock(timestamptz), app.assistant_client_name(public.chantiers),
  app.assistant_due_reminders(uuid, timestamptz), app.assistant_morning(uuid, boolean, timestamptz),
  app.assistant_evening(uuid, boolean, timestamptz), app.send_assistant_briefs(timestamptz),
  app.forget_member_assistant_settings() from public, anon, authenticated;
revoke all on function public.assistant_learn(uuid, uuid, jsonb, uuid[]), public.assistant_mission_done(uuid)
  from public, anon, authenticated;
grant execute on function public.assistant_learn(uuid, uuid, jsonb, uuid[]), public.assistant_mission_done(uuid)
  to service_role;
revoke all on function public.set_assistant_settings(boolean, boolean, boolean, integer),
  public.assistant_save_note(uuid, text, text), public.assistant_forget_all(), public.assistant_lessons(),
  public.assistant_continue(uuid, integer) from public, anon;
grant execute on function public.set_assistant_settings(boolean, boolean, boolean, integer),
  public.assistant_save_note(uuid, text, text), public.assistant_forget_all(), public.assistant_lessons(),
  public.assistant_continue(uuid, integer) to authenticated;

alter table public.ai_runs drop constraint ai_runs_function_name_check;
alter table public.ai_runs add constraint ai_runs_function_name_check
  check (function_name in (
    'analyze-need', 'transcribe', 'quote-from-voice', 'read-document', 'suggest-need',
    'describe-photo', 'read-expense', 'pro-assistant', 'client-assistant', 'commercial-copilot',
    'voice-assistant', 'artisan-assistant', 'read-dpgf', 'read-plan', 'read-catalog', 'plan-chat',
    'quote-draft', 'artisan-agent', 'quote-note', 'agent-memory'
  ));
