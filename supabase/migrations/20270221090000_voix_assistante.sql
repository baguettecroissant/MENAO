-- La voix de l'assistante (F-494, ADR 0655) : elle répond dans l'espace de l'artisan avec la voix
-- choisie pour ses appels. Comprise dès Premium, avec ses propres minutes : lui parler n'entame pas
-- celles qui servent à répondre aux clients au téléphone. Base : elle écoute et répond par écrit.
-- `assistante_minutes` : minutes de réponse à voix haute par mois civil (heure de Paris).

update public.plans p
set limites = jsonb_set(p.limites, '{agents,assistante_minutes}', to_jsonb(x.minutes), true)
from (values ('base', 0), ('premium', 200), ('entreprise', 500)) as x (code, minutes)
where p.code = x.code and p.limites ? 'agents';

create table public.assistant_voice_usage (
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  seconds integer not null default 0 check (seconds >= 0),
  primary key (artisan_id, month)
);
comment on table public.assistant_voice_usage is
  'Secondes parlées par l''assistante dans l''espace, par entreprise et par mois (F-494). Écrit par assistant_voice_spend.';
alter table public.assistant_voice_usage enable row level security;
revoke all on public.assistant_voice_usage from anon, authenticated;
grant select on public.assistant_voice_usage to authenticated;
create policy "assistant_voice_usage : lecture par l'artisan ou l'équipe"
  on public.assistant_voice_usage for select to authenticated
  using (artisan_id = (select app.my_artisan_id()) or (select app.can_view('artisans')));

create function app.assistant_voice(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('incluses', x.incluses, 'utilisees', x.utilisees,
    'restantes', greatest(x.incluses - x.utilisees, 0))
  from (
    select
      greatest(coalesce((app.artisan_agents(p_artisan_id) #>> '{agents,assistante_minutes}')::int, 0), 0) * 60
        as incluses,
      coalesce((
        select u.seconds from public.assistant_voice_usage u
        where u.artisan_id = p_artisan_id and u.month = app.paris_month(now())
      ), 0) as utilisees
  ) x
$$;

-- Pour la fonction assistant-speech : les droits du moment et la voix choisie.
create function public.assistant_voice_state(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select app.assistant_voice(p_artisan_id) || jsonb_build_object('voix', (
    select s.voice from public.secretary_settings s where s.artisan_id = p_artisan_id
  ))
$$;

create function public.assistant_voice_spend(p_artisan_id uuid, p_seconds integer)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.assistant_voice_usage as u (artisan_id, month, seconds)
  values (p_artisan_id, app.paris_month(now()), greatest(p_seconds, 0))
  on conflict (artisan_id, month) do update set seconds = u.seconds + excluded.seconds
$$;
revoke execute on function public.assistant_voice_state(uuid), public.assistant_voice_spend(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.assistant_voice_state(uuid), public.assistant_voice_spend(uuid, integer)
  to service_role;

-- « Mes minutes » : celles de l'assistante, à côté de celles des appels.
create or replace function public.my_ai_agents()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_artisan_id();
begin
  if v_artisan is null then
    return null;
  end if;
  return app.artisan_agents(v_artisan) || jsonb_build_object(
    'assistante', app.assistant_voice(v_artisan),
    'appels', coalesce((
      select jsonb_agg(jsonb_build_object('agent', u.agent, 'secondes', u.seconds, 'le', u.created_at)
        order by u.created_at desc)
      from (
        select * from public.voice_usage where artisan_id = v_artisan order by created_at desc limit 10
      ) u
    ), '[]'::jsonb));
end;
$$;

alter table public.ai_runs drop constraint ai_runs_function_name_check;
alter table public.ai_runs add constraint ai_runs_function_name_check
  check (function_name in ('analyze-need', 'transcribe', 'quote-from-voice', 'read-document', 'suggest-need',
    'describe-photo', 'read-expense', 'pro-assistant', 'client-assistant', 'commercial-copilot', 'voice-assistant',
    'artisan-assistant', 'read-dpgf', 'read-plan', 'read-catalog', 'plan-chat', 'quote-draft', 'artisan-agent',
    'quote-note', 'agent-memory', 'artisan-prepare', 'chantier-assistant', 'assistant-speech'));
