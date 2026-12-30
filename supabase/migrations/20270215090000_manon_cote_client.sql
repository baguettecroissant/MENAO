-- Manon répond au client sur ses travaux (F-488, ADR 0649) : ce que le client voit déjà, rien de plus.
-- Éteint tant que l'artisan ne l'allume pas. Une question sans réponse se transmet dans la conversation.

alter table public.assistant_settings add column clients boolean not null default false;

create or replace function app.assistant_settings_of(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
      'apprendre', coalesce(s.apprendre, true), 'matin', coalesce(s.matin, true),
      'soir', coalesce(s.soir, true), 'heure', coalesce(s.heure, 7))
    || case when exists (select 1 from public.artisans a where a.user_id = p_user) then
      jsonb_build_object('delai', coalesce(s.delai, 10), 'seule_ouverte', app.setting_enabled('manon_fait_seule'),
        'clients', coalesce(s.clients, false), 'confiance', (
        select jsonb_object_agg(g, app.assistant_trusts(p_user, g)) from unnest(app.assistant_gestures()) g))
      else '{}'::jsonb end
  from (select 1) x left join public.assistant_settings s on s.user_id = p_user
$$;

create function public.set_assistant_clients(p_ouvert boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.assistant_owner();
begin
  if p_ouvert is null then
    raise exception 'Réglage inconnu' using errcode = '22023';
  end if;
  insert into public.assistant_settings (user_id, artisan_id, clients) values ((select auth.uid()), v_artisan, p_ouvert)
  on conflict (user_id) do update set clients = excluded.clients, updated_at = now();
end;
$$;

-- Ce que le client a demandé, et ce qui lui a été répondu : lui et l'encadrement le relisent.
create table public.chantier_questions (
  id uuid primary key default gen_random_uuid(),
  chantier_id uuid not null references public.chantiers (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  question text not null check (char_length(question) between 2 and 400),
  -- Vide : elle ne savait pas.
  reponse text check (char_length(reponse) between 1 and 900),
  -- Le client a envoyé la question à l'artisan, dans la conversation.
  transmise_le timestamptz,
  created_at timestamptz not null default now()
);
create index chantier_questions_chantier_idx on public.chantier_questions (chantier_id, created_at desc);
create index chantier_questions_artisan_idx on public.chantier_questions (artisan_id);
create index chantier_questions_user_idx on public.chantier_questions (user_id);
alter table public.chantier_questions enable row level security;
revoke all on public.chantier_questions from anon, authenticated;
grant select on public.chantier_questions to authenticated;
create policy "chantier_questions : lecture par le client ou l'encadrement" on public.chantier_questions
  for select to authenticated using (
    user_id = (select auth.uid()) or artisan_id = (select app.my_manager_artisan_id())
  );

-- Allumé par l'artisan, sur un chantier vivant de ce client.
create function app.client_assistant_open(p_chantier_id uuid, p_user uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select c.artisan_id from public.chantiers c
  join public.artisans a on a.id = c.artisan_id and a.status = 'valide' and app.artisan_subscription_active(a.id)
  join public.assistant_settings s on s.user_id = a.user_id and s.clients
  where c.id = p_chantier_id and c.particulier_id = p_user and not app.conversation_closed(c.status)
    and c.status <> 'en_litige'
$$;

-- La page du client : elle est là ou non, qui elle est, et leurs derniers échanges.
create function public.chantier_assistant(p_chantier_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_artisan uuid := app.client_assistant_open(p_chantier_id, (select auth.uid()));
begin
  if v_artisan is null then
    return null;
  end if;
  return jsonb_build_object(
    'assistant', (select s.voice from public.secretary_settings s where s.artisan_id = v_artisan),
    'entreprise', (select coalesce(a.nom_commercial, a.raison_sociale) from public.artisans a where a.id = v_artisan),
    'questions', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'question', q.question, 'reponse', q.reponse,
        'transmise', q.transmise_le is not null, 'le', q.created_at) order by q.created_at)
      from (select * from public.chantier_questions x where x.chantier_id = p_chantier_id
        and x.user_id = (select auth.uid()) order by x.created_at desc limit 6) q), '[]'::jsonb));
end;
$$;

-- Avant de répondre : le droit, puis quinze questions par chantier et par jour au plus.
create function public.chantier_question_start(p_chantier_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if app.client_assistant_open(p_chantier_id, (select auth.uid())) is null then
    return 'ferme';
  end if;
  if not public.consume_rate_limit('chantier-question:' || p_chantier_id::text, 15, 86400) then
    return 'limite';
  end if;
  return 'ok';
end;
$$;

create function public.chantier_question_save(p_chantier_id uuid, p_user uuid, p_question text, p_reponse text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.client_assistant_open(p_chantier_id, p_user);
  v_id uuid;
begin
  if v_artisan is null then
    return null;
  end if;
  insert into public.chantier_questions (chantier_id, artisan_id, user_id, question, reponse)
  values (p_chantier_id, v_artisan, p_user, btrim(p_question), nullif(btrim(p_reponse), '')) returning id into v_id;
  return v_id;
end;
$$;

-- « Demander à Karim » : la question part dans la conversation, écrite par le client lui-même.
create function public.chantier_question_forward(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.chantier_questions;
begin
  select * into q from public.chantier_questions where id = p_id and user_id = (select auth.uid()) for update;
  if not found then
    raise exception 'Question introuvable' using errcode = '42501';
  end if;
  if q.transmise_le is not null then
    return;
  end if;
  perform public.send_message(q.chantier_id, q.question);
  update public.chantier_questions set transmise_le = now() where id = q.id;
end;
$$;

revoke all on function app.client_assistant_open(uuid, uuid) from public, anon, authenticated;
revoke all on function public.set_assistant_clients(boolean), public.chantier_assistant(uuid),
  public.chantier_question_start(uuid), public.chantier_question_forward(uuid) from public, anon;
grant execute on function public.set_assistant_clients(boolean), public.chantier_assistant(uuid),
  public.chantier_question_start(uuid), public.chantier_question_forward(uuid) to authenticated;
revoke all on function public.chantier_question_save(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.chantier_question_save(uuid, uuid, text, text) to service_role;

alter table public.ai_runs drop constraint ai_runs_function_name_check;
alter table public.ai_runs add constraint ai_runs_function_name_check
  check (function_name in ('analyze-need', 'transcribe', 'quote-from-voice', 'read-document', 'suggest-need',
    'describe-photo', 'read-expense', 'pro-assistant', 'client-assistant', 'commercial-copilot', 'voice-assistant',
    'artisan-assistant', 'read-dpgf', 'read-plan', 'read-catalog', 'plan-chat', 'quote-draft', 'artisan-agent',
    'quote-note', 'agent-memory', 'artisan-prepare', 'chantier-assistant'));
