-- Questions écrites à l'assistante, par formule et par entreprise (F-511, ADR 0670). Décision de la
-- direction du 1er janvier 2027 : 300 en Base, 800 en Premium, 2 000 en Ultimate, par mois civil
-- (heure de Paris), pendant l'essai comme ensuite. Toute l'équipe partage le même compteur.
-- Une question parlée ne compte pas tant qu'il reste des minutes de voix : elle a déjà les siennes.

update public.plans p
set limites = jsonb_set(p.limites, '{agents,assistante_questions}', to_jsonb(x.questions), true)
from (values ('base', 300), ('premium', 800), ('entreprise', 2000)) as x (code, questions)
where p.code = x.code and p.limites ? 'agents';

-- L'ancien garde-fou, le même pour tous et par personne, ne sert plus.
delete from public.platform_settings where key = 'assistante_questions_mois';

-- ---------------------------------------------------------------------------
-- Compteur : par entreprise, avec la part de chacun
-- ---------------------------------------------------------------------------
alter table public.assistant_usage
  add column artisan_id uuid references public.artisans (id) on delete cascade;
update public.assistant_usage u set artisan_id = coalesce(
  (select m.artisan_id from public.assistant_messages m where m.user_id = u.user_id order by m.created_at desc limit 1),
  (select a.id from public.artisans a where a.user_id = u.user_id limit 1),
  (select k.artisan_id from public.artisan_members k where k.user_id = u.user_id limit 1));
delete from public.assistant_usage where artisan_id is null;
alter table public.assistant_usage
  alter column artisan_id set not null,
  drop constraint assistant_usage_pkey,
  add primary key (artisan_id, month, user_id);
create index assistant_usage_user_idx on public.assistant_usage (user_id);
comment on table public.assistant_usage is
  'Questions écrites à l''assistante, par entreprise, par mois et par personne (F-511). Écrit par assistant_ask.';

alter table public.assistant_messages add column hors_quota boolean not null default false;
comment on column public.assistant_messages.hors_quota is
  'Réponse à une question parlée, comptée en minutes de voix et non en questions (F-511).';

drop function app.assistant_quota(uuid);
create function app.assistant_quota(p_artisan_id uuid)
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
      -- Sans formule en cours : les droits de Base.
      coalesce(
        (app.artisan_agents(p_artisan_id) #>> '{agents,assistante_questions}')::int,
        (select (p.limites #>> '{agents,assistante_questions}')::int from public.plans p where p.code = 'base'),
        0) as incluses,
      coalesce((
        select sum(u.questions)::int from public.assistant_usage u
        where u.artisan_id = p_artisan_id and u.month = app.paris_month(now())
      ), 0) as utilisees
  ) x
$$;
revoke execute on function app.assistant_quota(uuid) from public, anon, authenticated;

-- Une réponse qui échoue ne compte pas ; une question parlée ou une habitude n'avait pas compté.
create or replace function app.assistant_refund()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not new.hors_quota and new.moment is null then
    update public.assistant_usage set questions = greatest(questions - 1, 0)
    where artisan_id = new.artisan_id and user_id = new.user_id and month = app.paris_month(new.created_at);
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Poser une question
-- ---------------------------------------------------------------------------
drop function public.assistant_ask(text, uuid);
create function public.assistant_ask(
  p_question text,
  p_appel uuid default null,
  -- Il lui parle et l'écoute ; ignoré quand la formule n'a pas ou plus de minutes de voix.
  p_voix boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
  v_spoken boolean;
  v_question uuid;
  v_answer uuid;
begin
  if p_question is null or char_length(btrim(p_question)) not between 1 and 5000 then
    raise exception 'Votre message doit compter entre 1 et 5 000 caractères' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('assistante:' || v_user::text, 0));
  if exists (
    select 1 from public.assistant_messages m
    where m.user_id = v_user and m.moment is distinct from 'habitude' and app.assistant_alive(m)
  ) then
    raise exception 'Une réponse est déjà en préparation' using errcode = '55P03';
  end if;
  update public.assistant_messages set status = 'echec'
  where user_id = v_user and status = 'en_cours' and moment is distinct from 'habitude';
  v_spoken := coalesce(p_voix, false) and (app.assistant_voice(v_artisan) ->> 'restantes')::int > 0;
  if not v_spoken then
    -- Deux personnes de l'équipe à la fois : l'une après l'autre, la limite tient.
    perform pg_advisory_xact_lock(hashtextextended('assistante-questions:' || v_artisan::text, 0));
    if (app.assistant_quota(v_artisan) ->> 'restantes')::int <= 0 then
      raise exception 'Questions du mois épuisées' using errcode = '53400';
    end if;
    insert into public.assistant_usage as u (artisan_id, user_id, month, questions)
    values (v_artisan, v_user, app.paris_month(now()), 1)
    on conflict (artisan_id, month, user_id) do update set questions = u.questions + 1;
  end if;
  insert into public.assistant_messages (user_id, artisan_id, role, content)
  values (v_user, v_artisan, 'artisan', btrim(p_question))
  returning id into v_question;
  insert into public.assistant_messages (user_id, artisan_id, role, status, created_at, hors_quota)
  values (v_user, v_artisan, 'assistante', 'en_cours', now() + interval '1 millisecond', v_spoken)
  returning id into v_answer;
  update public.assistant_messages set appel_id = p_appel
  where id in (v_question, v_answer) and exists (select 1 from public.assistant_calls c
    where c.id = p_appel and c.user_id = v_user and c.statut in ('repondu', 'termine') and c.repondu_le > now() - interval '30 minutes');
  return jsonb_build_object('question_id', v_question, 'reponse_id', v_answer, 'artisan_id', v_artisan,
    'questions', app.assistant_quota(v_artisan));
end;
$$;
revoke all on function public.assistant_ask(text, uuid, boolean) from public, anon;
grant execute on function public.assistant_ask(text, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Montrer où l'on en est : dans la discussion et dans « Ma formule »
-- ---------------------------------------------------------------------------
do $do$
declare
  r record;
  v_def text;
begin
  for r in
    select * from (values
      ('public.my_assistant_thread(integer, timestamptz)', '''joindre'', true,'),
      ('public.my_ai_agents()', '''assistante'', app.assistant_voice(v_artisan),')
    ) as x (fonction, repere)
  loop
    v_def := pg_catalog.pg_get_functiondef(r.fonction::regprocedure);
    if pg_catalog.strpos(v_def, r.repere) = 0 then
      raise exception '% : ligne de repère introuvable', r.fonction;
    end if;
    execute pg_catalog.replace(v_def, r.repere, r.repere || '
    ''questions'', app.assistant_quota(v_artisan),');
  end loop;
end;
$do$;

-- Comparatif des formules : la limite se lit avant de s'engager.
update public.plan_features set ordre = ordre + 1 where ordre >= 60;
insert into public.plan_features (categorie, libelle, detail, valeurs, ordre) values
  ('Manon, votre assistante personnelle', 'Questions écrites à Manon par mois',
   'Ce que vous lui écrivez ou lui dictez dans MENAO, pour toute l''entreprise. Les conversations à la voix ont leurs propres minutes.',
   '{"base": "300", "premium": "800", "entreprise": "2 000"}'::jsonb, 60);

-- ---------------------------------------------------------------------------
-- Équipe : ce que chaque artisan utilise de l'assistante, et ce que cela coûte environ.
-- ---------------------------------------------------------------------------
-- Coût estimé en centimes (mesures du 1er janvier 2027, arrondies au-dessus) : 3 la question écrite,
-- 7 la minute de conversation dans MENAO, 9 la minute au téléphone. Élevé au-delà de 30 € dans le
-- mois, 100 € en Ultimate. Un seul calcul, pour l'écran et pour le message.
create function app.assistant_costs(p_month date)
returns table (artisan_id uuid, entreprise text, formule text, questions int, incluses int,
  secondes_voix int, secondes_telephone int, cout_cents int, eleve boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select y.*, y.cout > case when y.plan = 'entreprise' then 10000 else 3000 end
  from (
    select a.id, coalesce(a.nom_commercial, a.raison_sociale), app.artisan_agents(a.id) ->> 'formule' as plan,
      x.questions, (app.assistant_quota(a.id) ->> 'incluses')::int, x.voix, x.telephone,
      x.questions * 3 + ceil(x.voix / 60.0)::int * 7 + ceil(x.telephone / 60.0)::int * 9 as cout
    from (
      select t.artisan, sum(t.questions)::int as questions, sum(t.voix)::int as voix, sum(t.telephone)::int as telephone
      from (
        select u.artisan_id as artisan, u.questions, 0 as voix, 0 as telephone
        from public.assistant_usage u where u.month = p_month
        union all
        select v.artisan_id, 0, v.seconds, 0 from public.assistant_voice_usage v where v.month = p_month
        union all
        select c.artisan_id, 0, 0, c.seconds from public.voice_usage c where c.month = p_month
      ) t
      group by t.artisan
    ) x
    join public.artisans a on a.id = x.artisan
    where x.questions + x.voix + x.telephone > 0
  ) y
$$;
revoke execute on function app.assistant_costs(date) from public, anon, authenticated;

create function public.admin_assistant_usage(p_month date default null)
returns table (artisan_id uuid, entreprise text, formule text, questions int, incluses int,
  secondes_voix int, secondes_telephone int, cout_cents int, eleve boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform app.require_view('argent');
  return query
  select c.* from app.assistant_costs(coalesce(date_trunc('month', p_month)::date, app.paris_month(now()))) c
  order by c.eleve desc, c.cout_cents desc, c.artisan_id
  limit 500;
end;
$$;
revoke execute on function public.admin_assistant_usage(date) from public, anon;
grant execute on function public.admin_assistant_usage(date) to authenticated;

-- Une seule alerte par artisan et par mois.
create table public.assistant_cost_alerts (
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  month date not null,
  cost_cents integer not null check (cost_cents >= 0),
  created_at timestamptz not null default now(),
  primary key (artisan_id, month)
);
comment on table public.assistant_cost_alerts is
  'F-511 (ADR 0670) : artisans dont l''équipe a déjà été prévenue dans le mois. Lue et écrite par la base seulement.';
alter table public.assistant_cost_alerts enable row level security;
revoke all on public.assistant_cost_alerts from anon, authenticated;

-- Chaque matin, un seul message pour tous les nouveaux dépassements, à qui gère l'argent.
create function app.send_assistant_cost_alerts(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
begin
  with fresh as (
    insert into public.assistant_cost_alerts (artisan_id, month, cost_cents)
    select c.artisan_id, app.paris_month(p_now), c.cout_cents
    from app.assistant_costs(app.paris_month(p_now)) c
    where c.eleve
    on conflict do nothing
    returning artisan_id, cost_cents
  )
  select jsonb_agg(jsonb_build_object(
    'entreprise', coalesce(a.nom_commercial, a.raison_sociale), 'cout_centimes', f.cost_cents
  ) order by f.cost_cents desc, a.id)
  into v_rows
  from fresh f join public.artisans a on a.id = f.artisan_id;
  if v_rows is null then
    return 0;
  end if;
  perform app.notify(p.user_id, 'equipe_cout_assistante', jsonb_build_object('artisans', v_rows))
  from public.profiles p
  where p.role = any (app.team_roles()) and app.role_level(p.role, 'argent') > 1;
  return jsonb_array_length(v_rows);
end;
$$;
revoke execute on function app.send_assistant_cost_alerts(timestamptz) from public, anon, authenticated;

select cron.schedule('menao-cout-assistante', '15 7 * * *', 'select app.send_assistant_cost_alerts()');
