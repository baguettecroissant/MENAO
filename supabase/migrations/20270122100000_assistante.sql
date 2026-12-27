-- Assistante personnelle de l'artisan (F-422, ADR 0590) : une conversation continue par personne,
-- les gestes qu'elle prépare ou fait, ses rappels et ce qu'elle retient.
-- - Tout est privé : patron, chef d'équipe et ouvrier ont chacun la leur, l'équipe MENAO ne la lit pas.
-- - Un geste interne et réversible se fait aussitôt et s'annule ; ce qui part chez un client, ou ne
--   se défait pas, attend la confirmation de la personne.
-- - Chaque geste passe par la fonction existante, avec les droits de la personne : l'assistante ne
--   peut rien de plus qu'elle.

create table public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  role text not null check (role in ('artisan', 'assistante')),
  -- Une réponse se prépare même si la personne quitte la page.
  status text not null default 'terminee' check (status in ('en_cours', 'terminee', 'echec')),
  content text not null default '' check (char_length(content) <= 6000),
  -- Écrans à ouvrir et questions proposées avec la réponse.
  result jsonb check (result is null or (jsonb_typeof(result) = 'object' and pg_column_size(result) <= 60000)),
  created_at timestamptz not null default now(),
  check (role = 'assistante' or char_length(btrim(content)) >= 1)
);
create index assistant_messages_user_idx on public.assistant_messages (user_id, created_at desc);
create index assistant_messages_artisan_idx on public.assistant_messages (artisan_id, created_at);

create table public.assistant_actions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.assistant_messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  position smallint not null default 1 check (position between 1 and 30),
  kind text not null check (kind ~ '^[a-z_]{3,40}$'),
  args jsonb not null check (jsonb_typeof(args) = 'object' and pg_column_size(args) <= 20000),
  -- Ce que montre la carte : titre, détail, texte modifiable.
  view jsonb not null check (jsonb_typeof(view) = 'object' and pg_column_size(view) <= 20000),
  status text not null default 'a_confirmer'
    check (status in ('a_confirmer', 'faite', 'annulee', 'ecartee')),
  -- De quoi défaire ; null : le geste ne se défait pas.
  undo jsonb,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index assistant_actions_message_idx on public.assistant_actions (message_id, position);
create index assistant_actions_user_idx on public.assistant_actions (user_id);
create index assistant_actions_artisan_idx on public.assistant_actions (artisan_id);

create table public.assistant_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  chantier_id uuid references public.chantiers (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 300),
  remind_at timestamptz not null,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index assistant_reminders_due_idx on public.assistant_reminders (remind_at) where sent_at is null;
create index assistant_reminders_user_idx on public.assistant_reminders (user_id, remind_at);
create index assistant_reminders_artisan_idx on public.assistant_reminders (artisan_id);
create index assistant_reminders_chantier_idx on public.assistant_reminders (chantier_id);

create table public.assistant_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 240),
  created_at timestamptz not null default now()
);
create index assistant_notes_user_idx on public.assistant_notes (user_id, created_at);
create index assistant_notes_artisan_idx on public.assistant_notes (artisan_id);

-- Questions du mois, par personne : effacer la conversation ne remet pas le compteur à zéro.
create table public.assistant_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  month date not null,
  questions integer not null default 0 check (questions >= 0),
  primary key (user_id, month)
);
alter table public.assistant_usage enable row level security;
revoke all on public.assistant_usage from anon, authenticated;

alter table public.assistant_messages enable row level security;
alter table public.assistant_actions enable row level security;
alter table public.assistant_reminders enable row level security;
alter table public.assistant_notes enable row level security;
revoke all on public.assistant_messages, public.assistant_actions,
  public.assistant_reminders, public.assistant_notes from anon, authenticated;
grant select on public.assistant_messages, public.assistant_actions,
  public.assistant_reminders, public.assistant_notes to authenticated;
create policy "assistant_messages : lecture par la personne" on public.assistant_messages
  for select to authenticated
  using (user_id = (select auth.uid()) and artisan_id = (select app.my_artisan_id()));
create policy "assistant_actions : lecture par la personne" on public.assistant_actions
  for select to authenticated
  using (user_id = (select auth.uid()) and artisan_id = (select app.my_artisan_id()));
create policy "assistant_reminders : lecture par la personne" on public.assistant_reminders
  for select to authenticated
  using (user_id = (select auth.uid()) and artisan_id = (select app.my_artisan_id()));
create policy "assistant_notes : lecture par la personne" on public.assistant_notes
  for select to authenticated
  using (user_id = (select auth.uid()) and artisan_id = (select app.my_artisan_id()));

-- Garde-fou de dépense, bien au-delà d'un usage normal ; réglable sans déploiement.
insert into public.platform_settings (key, value) values ('assistante_questions_mois', '600')
  on conflict (key) do nothing;

alter table public.ai_runs drop constraint ai_runs_function_name_check;
alter table public.ai_runs add constraint ai_runs_function_name_check
  check (function_name in (
    'analyze-need', 'transcribe', 'quote-from-voice', 'read-document', 'suggest-need',
    'describe-photo', 'read-expense', 'pro-assistant', 'client-assistant', 'commercial-copilot',
    'voice-assistant', 'artisan-assistant', 'read-dpgf', 'read-plan', 'read-catalog', 'plan-chat',
    'quote-draft', 'artisan-agent'
  ));

-- ---------------------------------------------------------------------------
-- Conversation
-- ---------------------------------------------------------------------------

create function app.paris_month(p_at timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', p_at at time zone 'Europe/Paris')::date
$$;
revoke execute on function app.paris_month(timestamptz) from public, anon, authenticated;

create function app.assistant_quota(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'used', coalesce((
      select u.questions from public.assistant_usage u
      where u.user_id = p_user and u.month = app.paris_month(now())
    ), 0),
    'limit', coalesce((
      select (s.value #>> '{}')::int from public.platform_settings s
      where s.key = 'assistante_questions_mois' and jsonb_typeof(s.value) = 'number'
    ), 600)
  )
$$;
revoke execute on function app.assistant_quota(uuid) from public, anon, authenticated;

-- Une réponse qui échoue ne compte pas.
create function app.assistant_refund()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.assistant_usage set questions = greatest(questions - 1, 0)
  where user_id = new.user_id and month = app.paris_month(new.created_at);
  return null;
end;
$$;
revoke execute on function app.assistant_refund() from public, anon, authenticated;
create trigger assistant_messages_refund after update of status on public.assistant_messages
  for each row when (old.status = 'en_cours' and new.status = 'echec')
  execute function app.assistant_refund();

-- Entreprise de la personne connectée ; refus pour un compte sans fiche ou un membre suspendu.
create function app.assistant_artisan()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_artisan_id();
begin
  if v_artisan is null then
    raise exception 'Réservé aux artisans' using errcode = '42501';
  end if;
  return v_artisan;
end;
$$;
revoke execute on function app.assistant_artisan() from public, anon, authenticated;

-- Question posée : elle s'enregistre avec la place de sa réponse, que la fonction serveur remplit.
create function public.assistant_ask(p_question text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
  v_quota jsonb;
  v_question uuid;
  v_answer uuid;
begin
  if p_question is null or char_length(btrim(p_question)) not between 1 and 2000 then
    raise exception 'Votre message doit compter entre 1 et 2 000 caractères' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('assistante:' || v_user::text, 0));
  if exists (
    select 1 from public.assistant_messages m
    where m.user_id = v_user and m.status = 'en_cours' and m.created_at > now() - interval '3 minutes'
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

-- Fil de la personne : derniers messages avec leurs gestes, rappels à venir et ce qui est retenu.
create function public.my_assistant_thread(p_limit integer default 30, p_before timestamptz default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 60);
begin
  return jsonb_build_object(
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'role', m.role,
        'status', case when m.status = 'en_cours' and m.created_at < now() - interval '3 minutes'
                       then 'echec' else m.status end,
        'content', m.content,
        'result', m.result,
        'created_at', m.created_at,
        'actions', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', a.id, 'kind', a.kind, 'args', a.args, 'view', a.view, 'status', a.status,
            'reversible', a.undo is not null, 'done_at', a.done_at
          ) order by a.position, a.created_at)
          from public.assistant_actions a where a.message_id = m.id
        ), '[]'::jsonb)
      ) order by m.created_at)
      from (
        select * from public.assistant_messages x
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
      select jsonb_agg(jsonb_build_object('id', n.id, 'texte', n.body) order by n.created_at)
      from public.assistant_notes n
      where n.user_id = v_user and n.artisan_id = v_artisan
    ), '[]'::jsonb)
  );
end;
$$;

-- Conversation effacée ; les rappels et ce qui est retenu restent (chacun se retire à part).
create function public.assistant_clear()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.assistant_messages where user_id = (select auth.uid())
$$;

-- ---------------------------------------------------------------------------
-- Gestes
-- ---------------------------------------------------------------------------

-- Fait le geste avec les droits de la personne connectée ; rend de quoi le défaire, sinon null.
create function app.assistant_run(p_kind text, p_args jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
  v_chantier uuid := (p_args ->> 'chantier_id')::uuid;
  v_id uuid;
  v_text text;
  v_new text;
  v_old jsonb;
  v_ids jsonb;
  v_flag boolean;
begin
  case p_kind
    -- Vers le client.
    when 'message' then
      perform public.send_message(v_chantier, p_args ->> 'texte');
      return null;
    when 'creneaux' then
      perform public.propose_conversation_slots(v_chantier,
        array(select x::timestamptz from jsonb_array_elements_text(p_args -> 'creneaux') x),
        p_args ->> 'texte');
      return null;
    when 'creneaux_demande' then
      perform public.artisan_propose_slots((p_args ->> 'demande_id')::uuid,
        array(select x::timestamptz from jsonb_array_elements_text(p_args -> 'creneaux') x));
      return null;
    when 'rdv_demande' then
      v_id := public.artisan_fix_appointment((p_args ->> 'demande_id')::uuid,
        (p_args ->> 'date')::date, (p_args ->> 'heure')::time);
      if p_args ? 'duree' then
        perform public.artisan_update_appointment(v_id, (p_args ->> 'date')::date,
          (p_args ->> 'heure')::time, (p_args ->> 'duree')::int);
      end if;
      return null;
    when 'refuser_demande' then
      perform public.artisan_respond_request((p_args ->> 'demande_id')::uuid, false,
        (p_args ->> 'motif')::public.refusal_reason, p_args ->> 'precision');
      return null;
    when 'deplacer_rdv' then
      perform public.artisan_update_appointment(v_chantier, (p_args ->> 'date')::date,
        (p_args ->> 'heure')::time, (p_args ->> 'duree')::int);
      return null;
    when 'visite' then
      perform public.artisan_plan_client_visit(v_chantier, (p_args ->> 'date')::date,
        (p_args ->> 'heure')::time, (p_args ->> 'duree')::int);
      return null;
    when 'annuler_visite' then
      perform public.artisan_cancel_visit((p_args ->> 'rendez_vous_id')::uuid, p_args ->> 'motif');
      return null;
    when 'en_route' then
      perform public.artisan_on_my_way(v_chantier, (p_args ->> 'minutes')::int);
      return null;
    when 'relancer_devis' then
      perform public.artisan_resend_quote_email((p_args ->> 'devis_id')::uuid);
      return null;
    when 'relancer_paiement' then
      perform public.artisan_send_payment_reminder(v_chantier, (p_args ->> 'tranche')::public.payment_kind);
      return null;
    when 'demarrage' then
      perform public.artisan_confirm_start(v_chantier, (p_args ->> 'date')::date, (p_args ->> 'heure')::time);
      return null;
    when 'prevenir_jours' then
      perform public.artisan_notify_work_days(v_chantier);
      return null;
    when 'travaux_termines' then
      perform public.artisan_declare_finished(v_chantier);
      return null;
    when 'repondre_avis' then
      perform public.artisan_reply_review((p_args ->> 'avis_id')::uuid, p_args ->> 'texte');
      return null;
    when 'nouveau_chantier' then
      v_id := (p_args ->> 'client_id')::uuid;
      if v_id is null then
        v_id := public.artisan_save_client(null, p_args -> 'client');
      end if;
      v_id := public.artisan_create_client_chantier(v_id, p_args ->> 'titre', p_args ->> 'adresse',
        p_args ->> 'code_postal', p_args ->> 'ville');
      if jsonb_typeof(p_args -> 'visite') = 'object' then
        perform public.artisan_plan_client_visit(v_id, (p_args #>> '{visite,date}')::date,
          (p_args #>> '{visite,heure}')::time, coalesce((p_args #>> '{visite,duree}')::int, 60));
      end if;
      return null;
    -- Message écrit pour un client qui n'est pas sur MENAO : la personne l'envoie de son téléphone.
    when 'sms' then
      return null;

    -- Agenda.
    when 'bloquer' then
      v_id := public.save_artisan_blocked_slot((p_args ->> 'date')::date, (p_args ->> 'debut')::time,
        (p_args ->> 'fin')::time, p_args ->> 'motif', p_args ->> 'lieu', (p_args ->> 'jusquau')::date);
      return jsonb_build_object('id', v_id);
    when 'liberer' then
      select to_jsonb(b) into v_old from public.artisan_blocked_slots b
      where b.id = (p_args ->> 'id')::uuid and b.artisan_id = v_artisan;
      if v_old is null then
        raise exception 'Ce créneau n''est plus dans l''agenda' using errcode = '22023';
      end if;
      -- Rendez-vous pris par la secrétaire : son message retrouvera le créneau s'il est remis.
      select m.id into v_id from public.secretary_messages m
      where m.blocked_slot_id = (p_args ->> 'id')::uuid and m.artisan_id = v_artisan
      limit 1;
      perform public.delete_artisan_blocked_slot((p_args ->> 'id')::uuid);
      return jsonb_strip_nulls(jsonb_build_object('ligne', v_old, 'message', v_id));
    when 'absence' then
      v_id := public.add_artisan_absence((p_args ->> 'du')::date, (p_args ->> 'au')::date, p_args ->> 'motif');
      return jsonb_build_object('id', v_id);
    when 'retirer_absence' then
      select to_jsonb(x) into v_old from public.artisan_absences x
      where x.id = (p_args ->> 'id')::uuid and x.artisan_id = v_artisan;
      if v_old is null then
        raise exception 'Cette absence n''est plus dans l''agenda' using errcode = '22023';
      end if;
      perform public.delete_artisan_absence((p_args ->> 'id')::uuid);
      return jsonb_build_object('ligne', v_old);
    when 'jours_travaux' then
      select coalesce(jsonb_agg(w.id), '[]'::jsonb) into v_ids
      from public.chantier_work_slots w where w.chantier_id = v_chantier;
      perform public.artisan_plan_work_days(v_chantier,
        array(select x::date from jsonb_array_elements_text(p_args -> 'jours') x),
        (p_args ->> 'debut')::time, (p_args ->> 'fin')::time);
      select coalesce(jsonb_agg(w.id), '[]'::jsonb) into v_ids
      from public.chantier_work_slots w where w.chantier_id = v_chantier and not v_ids ? w.id::text;
      return jsonb_build_object('ids', v_ids);
    when 'pause' then
      select a.paused into v_flag from public.artisans a where a.id = v_artisan;
      perform public.set_artisan_paused((p_args ->> 'en_pause')::boolean);
      return jsonb_build_object('en_pause', coalesce(v_flag, false));

    -- Carnet et notes.
    when 'client' then
      return jsonb_build_object('id', public.artisan_save_client(null, p_args -> 'client'));
    when 'note_chantier' then
      return jsonb_build_object('id', public.send_internal_note(v_chantier, p_args ->> 'texte'));
    when 'note_visite' then
      select a.artisan_notes into v_text from public.appointments a
      where a.chantier_id = v_chantier order by a.created_at desc limit 1;
      v_new := btrim(concat_ws(E'\n', nullif(btrim(v_text), ''), p_args ->> 'texte'));
      perform public.artisan_save_appointment_notes(v_chantier, v_new);
      return jsonb_build_object('texte', coalesce(v_text, ''), 'pose', v_new);
    when 'dictee_devis' then
      select d.transcript into v_text from public.quote_dictations d where d.chantier_id = v_chantier;
      -- À la suite de ce qui est déjà dicté : rien ne se perd.
      v_new := btrim(concat_ws(E'\n', nullif(btrim(v_text), ''), p_args ->> 'texte'));
      if char_length(v_new) > 5000 then
        raise exception 'La dictée de ce devis dépasse 5 000 caractères : ouvrez le devis pour la reprendre'
          using errcode = '22023';
      end if;
      perform public.artisan_save_dictation(v_chantier, v_new);
      return jsonb_build_object('texte', v_text, 'pose', v_new);

    -- Assistante et secrétaire.
    when 'rappel' then
      if (select count(*) from public.assistant_reminders r where r.user_id = v_user and r.sent_at is null) >= 100 then
        raise exception 'Cent rappels à venir au plus' using errcode = '22023';
      end if;
      if (p_args ->> 'le')::timestamptz <= now() then
        raise exception 'Choisissez un moment à venir' using errcode = '22023';
      end if;
      if (p_args ->> 'le')::timestamptz > now() + interval '1 year' then
        raise exception 'Un rappel se donne au plus un an à l''avance' using errcode = '22023';
      end if;
      if v_chantier is not null and not exists (
        select 1 from public.chantiers c
        where c.id = v_chantier and c.artisan_id = v_artisan and app.can_see_chantier(c.id, c.artisan_id)
      ) then
        raise exception 'Chantier introuvable' using errcode = '42501';
      end if;
      insert into public.assistant_reminders (user_id, artisan_id, chantier_id, body, remind_at)
      values (v_user, v_artisan, v_chantier, btrim(p_args ->> 'texte'), (p_args ->> 'le')::timestamptz)
      returning id into v_id;
      return jsonb_build_object('id', v_id);
    when 'retirer_rappel' then
      delete from public.assistant_reminders r
      where r.id = (p_args ->> 'id')::uuid and r.user_id = v_user and r.sent_at is null
      returning to_jsonb(r) into v_old;
      if v_old is null then
        raise exception 'Ce rappel n''est plus à venir' using errcode = '22023';
      end if;
      return jsonb_build_object('ligne', v_old);
    when 'retenir' then
      if (select count(*) from public.assistant_notes n where n.user_id = v_user) >= 40 then
        raise exception 'Quarante choses retenues au plus : retirez-en une' using errcode = '22023';
      end if;
      insert into public.assistant_notes (user_id, artisan_id, body)
      values (v_user, v_artisan, btrim(p_args ->> 'texte'))
      returning id into v_id;
      return jsonb_build_object('id', v_id);
    when 'oublier' then
      delete from public.assistant_notes n
      where n.id = (p_args ->> 'id')::uuid and n.user_id = v_user
      returning to_jsonb(n) into v_old;
      if v_old is null then
        raise exception 'C''est déjà oublié' using errcode = '22023';
      end if;
      return jsonb_build_object('ligne', v_old);
    when 'appel_traite' then
      select c.done_at is not null into v_flag from public.secretary_calls c
      where c.id = (p_args ->> 'appel_id')::uuid and c.artisan_id = v_artisan;
      perform public.secretary_call_done((p_args ->> 'appel_id')::uuid, (p_args ->> 'traite')::boolean);
      return jsonb_build_object('traite', coalesce(v_flag, false));
    when 'secretaire_pause' then
      select s.paused into v_flag from public.secretary_settings s where s.artisan_id = v_artisan;
      perform public.secretary_set_paused((p_args ->> 'en_pause')::boolean);
      return jsonb_build_object('en_pause', coalesce(v_flag, false));
    when 'secretaire_consigne' then
      if app.my_manager_artisan_id() is null then
        raise exception 'Réservé au patron ou au chef d''équipe' using errcode = '42501';
      end if;
      select s.instructions into v_text from public.secretary_settings s where s.artisan_id = v_artisan;
      v_new := concat_ws(E'\n', nullif(btrim(v_text), ''), btrim(p_args ->> 'texte'));
      if char_length(v_new) > 600 then
        raise exception 'Les consignes de votre secrétaire dépassent 600 caractères : raccourcissez-les dans ses réglages'
          using errcode = '22023';
      end if;
      insert into public.secretary_settings (artisan_id, instructions) values (v_artisan, v_new)
      on conflict (artisan_id) do update set instructions = v_new, updated_at = now();
      return jsonb_build_object('texte', v_text, 'pose', v_new);
    else
      raise exception 'Geste inconnu' using errcode = '22023';
  end case;
end;
$$;
revoke execute on function app.assistant_run(text, jsonb) from public, anon, authenticated;

-- Défait un geste, avec les mêmes droits.
create function app.assistant_undo(p_kind text, p_undo jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
  v_id uuid := (p_undo ->> 'id')::uuid;
  v_row jsonb := p_undo -> 'ligne';
  v_now text;
begin
  -- Un texte corrigé depuis ne se remet pas à l'ancien : la correction serait perdue.
  if p_undo ? 'pose' then
    case p_kind
      when 'note_visite' then
        select a.artisan_notes into v_now from public.appointments a
        where a.chantier_id = (p_undo ->> 'chantier_id')::uuid order by a.created_at desc limit 1;
      when 'dictee_devis' then
        select d.transcript into v_now from public.quote_dictations d
        where d.chantier_id = (p_undo ->> 'chantier_id')::uuid;
      else
        select x.instructions into v_now from public.secretary_settings x where x.artisan_id = v_artisan;
    end case;
    if v_now is distinct from p_undo ->> 'pose' then
      raise exception 'Ce texte a changé depuis : corrigez-le directement dans sa page' using errcode = '22023';
    end if;
  end if;
  case p_kind
    when 'bloquer' then
      perform public.delete_artisan_blocked_slot(v_id);
    when 'liberer' then
      insert into public.artisan_blocked_slots
      select b.* from jsonb_populate_record(null::public.artisan_blocked_slots, v_row) b
      where b.artisan_id = app.my_manager_artisan_id();
      update public.secretary_messages m set blocked_slot_id = (v_row ->> 'id')::uuid
      where m.id = (p_undo ->> 'message')::uuid and m.artisan_id = app.my_manager_artisan_id()
        and m.blocked_slot_id is null;
    when 'absence' then
      perform public.delete_artisan_absence(v_id);
    when 'retirer_absence' then
      insert into public.artisan_absences
      select x.* from jsonb_populate_record(null::public.artisan_absences, v_row) x
      where x.artisan_id = app.my_manager_artisan_id();
    when 'jours_travaux' then
      perform public.artisan_delete_work_slot(w.id)
      from public.chantier_work_slots w
      where w.artisan_id = v_artisan and p_undo -> 'ids' ? w.id::text;
    when 'pause' then
      perform public.set_artisan_paused((p_undo ->> 'en_pause')::boolean);
    when 'client' then
      -- Fiche servie entre-temps : elle reste, on la range seulement.
      if exists (select 1 from public.chantiers c where c.client_id = v_id)
        or exists (select 1 from public.invoices i where i.client_id = v_id) then
        perform public.artisan_archive_client(v_id, true);
      else
        delete from public.clients c where c.id = v_id and c.artisan_id = app.my_owned_artisan_id();
      end if;
    when 'note_chantier' then
      delete from public.chantier_notes n where n.id = v_id and n.author_id = v_user;
    when 'note_visite' then
      perform public.artisan_save_appointment_notes((p_undo ->> 'chantier_id')::uuid, p_undo ->> 'texte');
    when 'dictee_devis' then
      if p_undo ->> 'texte' is null then
        perform public.artisan_delete_dictation((p_undo ->> 'chantier_id')::uuid);
      else
        perform public.artisan_save_dictation((p_undo ->> 'chantier_id')::uuid, p_undo ->> 'texte');
      end if;
    when 'rappel' then
      delete from public.assistant_reminders r where r.id = v_id and r.user_id = v_user;
    when 'retirer_rappel' then
      insert into public.assistant_reminders
      select r.* from jsonb_populate_record(null::public.assistant_reminders, v_row) r
      where r.user_id = v_user and r.artisan_id = v_artisan;
    when 'retenir' then
      delete from public.assistant_notes n where n.id = v_id and n.user_id = v_user;
    when 'oublier' then
      insert into public.assistant_notes
      select n.* from jsonb_populate_record(null::public.assistant_notes, v_row) n
      where n.user_id = v_user and n.artisan_id = v_artisan;
    when 'appel_traite' then
      perform public.secretary_call_done((p_undo ->> 'appel_id')::uuid, (p_undo ->> 'traite')::boolean);
    when 'secretaire_pause' then
      perform public.secretary_set_paused((p_undo ->> 'en_pause')::boolean);
    when 'secretaire_consigne' then
      update public.secretary_settings set instructions = p_undo ->> 'texte', updated_at = now()
      where artisan_id = app.my_manager_artisan_id();
    else
      raise exception 'Ce geste ne s''annule pas' using errcode = '22023';
  end case;
end;
$$;
revoke execute on function app.assistant_undo(text, jsonb) from public, anon, authenticated;

-- Texte relu et corrigé sur la carte : gardé aussitôt, quelle que soit la façon de confirmer.
create function public.assistant_edit_action(p_action_id uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text text := btrim(coalesce(p_text, ''));
begin
  if char_length(v_text) not between 1 and 2000 then
    raise exception 'Le message doit compter entre 1 et 2 000 caractères' using errcode = '22023';
  end if;
  update public.assistant_actions
  set args = args || jsonb_build_object('texte', v_text), view = view || jsonb_build_object('texte', v_text)
  where id = p_action_id and user_id = (select auth.uid()) and artisan_id = app.assistant_artisan()
    and status = 'a_confirmer' and args ? 'texte' and view ? 'texte';
  if not found then
    raise exception 'Ce message n''attend plus d''être confirmé' using errcode = '22023';
  end if;
end;
$$;

-- Geste confirmé (ou fait d'office par la fonction serveur, avec la session de la personne). Une
-- seule fois, même touché deux fois. `p_text` : texte relu et corrigé avant l'envoi.
create function public.assistant_run_action(p_action_id uuid, p_text text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.assistant_actions;
  v_undo jsonb;
begin
  select * into a from public.assistant_actions
  where id = p_action_id and user_id = (select auth.uid()) and artisan_id = app.assistant_artisan()
  for update;
  if not found then
    raise exception 'Geste introuvable' using errcode = '42501';
  end if;
  if a.status <> 'a_confirmer' then
    return jsonb_build_object('status', a.status, 'reversible', a.undo is not null);
  end if;
  if nullif(btrim(p_text), '') is not null and a.args ? 'texte' then
    a.args := a.args || jsonb_build_object('texte', btrim(p_text));
    a.view := a.view || jsonb_build_object('texte', btrim(p_text));
  end if;
  v_undo := app.assistant_run(a.kind, a.args);
  if v_undo is not null then
    -- Repères nécessaires pour défaire plus tard.
    v_undo := v_undo || jsonb_strip_nulls(jsonb_build_object(
      'chantier_id', a.args -> 'chantier_id', 'appel_id', a.args -> 'appel_id'));
  end if;
  update public.assistant_actions
  set status = 'faite', done_at = now(), undo = v_undo, args = a.args, view = a.view
  where id = a.id;
  return jsonb_build_object('status', 'faite', 'reversible', v_undo is not null);
end;
$$;

create function public.assistant_undo_action(p_action_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.assistant_actions;
begin
  select * into a from public.assistant_actions
  where id = p_action_id and user_id = (select auth.uid()) and artisan_id = app.assistant_artisan()
  for update;
  if not found then
    raise exception 'Geste introuvable' using errcode = '42501';
  end if;
  if a.status = 'annulee' then
    return;
  end if;
  if a.status <> 'faite' or a.undo is null then
    raise exception 'Ce geste ne s''annule pas' using errcode = '22023';
  end if;
  perform app.assistant_undo(a.kind, a.undo);
  update public.assistant_actions set status = 'annulee' where id = a.id;
end;
$$;

-- « Non merci » : la proposition est écartée. Un geste déjà fait ne s'écarte pas, il s'annule.
create function public.assistant_drop_action(p_action_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.assistant_actions set status = 'ecartee'
  where id = p_action_id and user_id = (select auth.uid()) and artisan_id = app.assistant_artisan()
    and status in ('a_confirmer', 'ecartee');
  if not found then
    raise exception 'Ce geste est déjà fait' using errcode = '22023';
  end if;
end;
$$;

-- Retirés depuis la liste, sans passer par la conversation.
create function public.assistant_drop_reminder(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.assistant_reminders where id = p_id and user_id = (select auth.uid())
$$;

create function public.assistant_forget(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.assistant_notes where id = p_id and user_id = (select auth.uid())
$$;

revoke execute on function
  public.assistant_ask(text), public.my_assistant_thread(integer, timestamptz), public.assistant_clear(),
  public.assistant_edit_action(uuid, text), public.assistant_run_action(uuid, text),
  public.assistant_undo_action(uuid),
  public.assistant_drop_action(uuid), public.assistant_drop_reminder(uuid), public.assistant_forget(uuid)
  from public, anon;
grant execute on function
  public.assistant_ask(text), public.my_assistant_thread(integer, timestamptz), public.assistant_clear(),
  public.assistant_edit_action(uuid, text), public.assistant_run_action(uuid, text),
  public.assistant_undo_action(uuid),
  public.assistant_drop_action(uuid), public.assistant_drop_reminder(uuid), public.assistant_forget(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Rappels et ménage
-- ---------------------------------------------------------------------------

-- Rappels arrivés à l'heure : notification et push. Ceux d'un membre suspendu attendent son retour.
create function app.send_assistant_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_count integer := 0;
begin
  for r in
    select x.* from public.assistant_reminders x
    where x.sent_at is null and x.remind_at <= now()
      and app.artisan_id_of(x.user_id) = x.artisan_id
    order by x.remind_at
    limit 500
    for update skip locked
  loop
    update public.assistant_reminders set sent_at = now() where id = r.id;
    perform app.notify(r.user_id, 'assistante_rappel', jsonb_build_object(
      'texte', r.body,
      'chantier_id', r.chantier_id,
      'titre', (select c.title from public.chantiers c where c.id = r.chantier_id)
    ));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke execute on function app.send_assistant_reminders() from public, anon, authenticated;
select cron.schedule('menao-rappels-assistante', '*/5 * * * *', 'select app.send_assistant_reminders()');

-- Membre retiré de l'équipe : son assistante s'efface avec sa place.
create function app.forget_member_assistant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.assistant_messages where user_id = old.user_id and artisan_id = old.artisan_id;
  delete from public.assistant_reminders where user_id = old.user_id and artisan_id = old.artisan_id;
  delete from public.assistant_notes where user_id = old.user_id and artisan_id = old.artisan_id;
  return null;
end;
$$;
revoke execute on function app.forget_member_assistant() from public, anon, authenticated;
create trigger artisan_members_forget_assistant after delete on public.artisan_members
  for each row execute function app.forget_member_assistant();

-- La conversation se garde quatre-vingt-dix jours ; un rappel passé aussi.
create function app.purge_assistant()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.assistant_messages where created_at < now() - interval '90 days';
  delete from public.assistant_reminders where sent_at < now() - interval '90 days';
  delete from public.assistant_usage where month < app.paris_month(now() - interval '90 days');
$$;
revoke execute on function app.purge_assistant() from public, anon, authenticated;
select cron.schedule('menao-purge-assistante', '47 3 * * *', 'select app.purge_assistant()');
