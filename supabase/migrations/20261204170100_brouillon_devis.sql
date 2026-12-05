-- Brouillon de devis prêt dès l'acceptation (F-235, ADR 0433). Maquette du lot 94 validée le
-- 04/12/2026 (« ok validé, code-le ») : dès que l'artisan accepte la demande (visite fixée ou
-- créneaux proposés), MENAO prépare le devis à partir de la demande, de ses photos et des prix de
-- l'artisan (Edge Function quote-draft). Le prix vient toujours d'une référence de l'artisan ou de ses réglages, jamais du
-- modèle ; sinon « À chiffrer » à 0 €, et l'envoi attend qu'une telle ligne soit chiffrée ou relue.
-- Premium et Ultimate (code « entreprise »), coupable dans « Mes réglages de devis ».

-- ---------------------------------------------------------------------------
-- Droit de formule
-- ---------------------------------------------------------------------------
update public.plans
set limites = jsonb_set(coalesce(limites, '{}'::jsonb), '{agents,brouillon_devis}',
  to_jsonb(code in ('premium', 'entreprise')), true);

-- ---------------------------------------------------------------------------
-- Réglages : interrupteur et lignes ajoutées à chaque brouillon
-- ---------------------------------------------------------------------------
alter table public.artisan_pricing_settings
  add column auto_draft boolean not null default true;

-- « Préparer un brouillon dès que j'accepte une demande » (patron ou chef d'équipe).
create function public.artisan_set_auto_draft(p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.library_artisan();
begin
  if p_on is null then
    raise exception 'Réglage invalide.' using errcode = '22023';
  end if;
  insert into public.artisan_pricing_settings (artisan_id, auto_draft) values (v_artisan, p_on)
  on conflict (artisan_id) do update set auto_draft = excluded.auto_draft;
end;
$$;
revoke execute on function public.artisan_set_auto_draft(boolean) from public, anon;
grant execute on function public.artisan_set_auto_draft(boolean) to authenticated;

-- « Ajouté à chaque brouillon » : protection du chantier, déplacement… (10 lignes au plus).
create table public.artisan_draft_lines (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  position smallint not null check (position between 1 and 10),
  designation text not null check (char_length(btrim(designation)) between 1 and 200),
  line_type public.quote_line_type not null default 'autre',
  unit public.quote_unit not null default 'forfait',
  quantity_milli integer not null default 1000 check (quantity_milli between 1 and 100000000),
  unit_price_ht_cents integer not null check (unit_price_ht_cents between 0 and 100000000),
  unit_cost_cents integer check (unit_cost_cents is null or unit_cost_cents between 0 and 100000000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (artisan_id, position)
);
create trigger artisan_draft_lines_set_updated_at before update on public.artisan_draft_lines
  for each row execute function app.set_updated_at();
alter table public.artisan_draft_lines enable row level security;
-- Lecture : l'entreprise (patron et chef d'équipe) ; écriture par artisan_save_draft_lines.
revoke all on public.artisan_draft_lines from anon, authenticated;
grant select on public.artisan_draft_lines to authenticated;
create policy "artisan_draft_lines : l'entreprise seule"
  on public.artisan_draft_lines for select to authenticated
  using (artisan_id = (select app.my_manager_artisan_id()));

-- Remplace toutes les lignes : [{ designation, type, unit, quantityMilli, unitPriceHtCents,
-- unitCostCents, active }].
create function public.artisan_save_draft_lines(p_lines jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.library_artisan();
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) > 10 then
    raise exception 'Dix lignes au plus.' using errcode = '22023';
  end if;
  delete from public.artisan_draft_lines where artisan_id = v_artisan;
  insert into public.artisan_draft_lines (artisan_id, position, designation, line_type, unit,
    quantity_milli, unit_price_ht_cents, unit_cost_cents, active)
  select v_artisan, l.ord::smallint, btrim(l.v ->> 'designation'),
    coalesce((l.v ->> 'type')::public.quote_line_type, 'autre'),
    coalesce((l.v ->> 'unit')::public.quote_unit, 'forfait'),
    coalesce((l.v ->> 'quantityMilli')::integer, 1000),
    (l.v ->> 'unitPriceHtCents')::integer,
    (l.v ->> 'unitCostCents')::integer,
    coalesce((l.v ->> 'active')::boolean, true)
  from jsonb_array_elements(p_lines) with ordinality as l(v, ord);
exception
  when invalid_text_representation or check_violation or not_null_violation
    or numeric_value_out_of_range then
    raise exception 'Vérifiez les lignes : désignation, quantité et prix.' using errcode = '22023';
end;
$$;
revoke execute on function public.artisan_save_draft_lines(jsonb) from public, anon;
grant execute on function public.artisan_save_draft_lines(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- File des brouillons : un par demande acceptée
-- ---------------------------------------------------------------------------
create type public.quote_auto_draft_status as enum ('a_preparer', 'en_cours', 'pret', 'echec');

create table public.quote_auto_drafts (
  -- La demande acceptée (le chantier, quand il existe, est celui de cette demande).
  request_id uuid primary key references public.requests (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  status public.quote_auto_draft_status not null default 'a_preparer',
  -- Essais du traitement en cours (repris trois fois au plus après une panne).
  attempts smallint not null default 0 check (attempts between 0 and 10),
  -- Préparations demandées pour cette demande (« Réessayer » compris), cinq au plus.
  runs smallint not null default 1 check (runs between 1 and 5),
  locked_at timestamptz,
  -- Lignes au format de l'éditeur avec coût et origine (parseDraftLines, @menao/core).
  lines jsonb check (lines is null or (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) <= 50)),
  -- Points à vérifier pendant la visite.
  checks jsonb not null default '[]'::jsonb
    check (jsonb_typeof(checks) = 'array' and jsonb_array_length(checks) <= 6),
  failure text check (failure is null or failure in ('trop_court', 'vide', 'indisponible')),
  photos smallint not null default 0 check (photos between 0 and 20),
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  ready_at timestamptz,
  -- Repris dans le devis enregistré, ou écarté par l'artisan (« Devis vide », « Tout effacer »).
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quote_auto_drafts_queue_idx on public.quote_auto_drafts (created_at)
  where status in ('a_preparer', 'en_cours');
create index quote_auto_drafts_artisan_idx on public.quote_auto_drafts (artisan_id);
create trigger quote_auto_drafts_set_updated_at before update on public.quote_auto_drafts
  for each row execute function app.set_updated_at();
alter table public.quote_auto_drafts enable row level security;
-- Lecture : l'entreprise (patron et chef d'équipe), comme les coûts ; ni le client, ni l'ouvrier.
-- Écriture : fonctions seulement.
revoke all on public.quote_auto_drafts from anon, authenticated;
grant select on public.quote_auto_drafts to authenticated;
create policy "quote_auto_drafts : l'entreprise seule"
  on public.quote_auto_drafts for select to authenticated
  using (artisan_id = (select app.my_manager_artisan_id()));

-- Brouillon automatique permis : formule qui le comprend, interrupteur allumé (par défaut).
create function app.quote_draft_allowed(p_artisan_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((app.artisan_agents(p_artisan_id) -> 'agents' ->> 'brouillon_devis')::boolean, false)
    and coalesce((select s.auto_draft from public.artisan_pricing_settings s
                  where s.artisan_id = p_artisan_id), true)
$$;
revoke execute on function app.quote_draft_allowed(uuid) from public, anon, authenticated;

-- Appel immédiat de quote-draft (pg_net, envoyé après la validation de la transaction). Sans les
-- secrets du coffre (tests, base locale), rien ne part ; le cron reste le filet.
create function app.kick_quote_drafts()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'menao_notify_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'menao_notify_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := regexp_replace(v_url, '/notify/?$', '/quote-draft'),
    body := jsonb_build_object('action', 'run'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-menao-secret', v_secret),
    timeout_milliseconds := 150000
  );
end;
$$;
revoke execute on function app.kick_quote_drafts() from public, anon, authenticated;

-- La demande passe en « acceptée » quand l'artisan fixe la visite ou propose ses créneaux
-- (demandes directes comprises) : le brouillon se prépare sans attendre le choix du client.
create function app.queue_quote_draft()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if app.quote_draft_allowed(new.artisan_id) then
    insert into public.quote_auto_drafts (request_id, artisan_id)
    values (new.id, new.artisan_id)
    on conflict (request_id) do nothing;
    perform app.kick_quote_drafts();
  end if;
  return new;
end;
$$;
create trigger requests_queue_quote_draft_insert after insert on public.requests
  for each row when (new.status = 'acceptee')
  execute function app.queue_quote_draft();
create trigger requests_queue_quote_draft after update of status on public.requests
  for each row when (new.status = 'acceptee' and old.status is distinct from 'acceptee')
  execute function app.queue_quote_draft();

-- Devis encore attendu pour la demande : acceptée, sans chantier ou chantier au rendez-vous.
create function app.quote_draft_open(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.requests r
    left join public.chantiers c on c.request_id = r.id
    where r.id = p_request_id and r.status = 'acceptee'
      and (c.id is null or c.status = 'rdv_planifie')
  )
$$;
revoke execute on function app.quote_draft_open(uuid) from public, anon, authenticated;

-- Filet (toutes les 2 minutes) : traitement bloqué depuis 5 minutes repris (trois essais au plus),
-- puis relance de la fonction s'il reste des brouillons à préparer.
create function app.retry_quote_drafts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_waiting integer;
begin
  update public.quote_auto_drafts
  set status = case when attempts >= 3 then 'echec'::public.quote_auto_draft_status
                    else 'a_preparer' end,
      failure = case when attempts >= 3 then 'indisponible' else failure end,
      locked_at = null
  where status = 'en_cours' and locked_at < now() - interval '5 minutes';
  select count(*)::int into v_waiting from public.quote_auto_drafts where status = 'a_preparer';
  if v_waiting > 0 then
    perform app.kick_quote_drafts();
  end if;
  return v_waiting;
end;
$$;
revoke execute on function app.retry_quote_drafts() from public, anon, authenticated;
select cron.schedule('menao-brouillons-devis', '*/2 * * * *', 'select app.retry_quote_drafts()');

-- Purge : brouillons de plus de 90 jours.
create function app.purge_quote_auto_drafts()
returns integer
language sql
security definer
set search_path = ''
as $$
  with d as (delete from public.quote_auto_drafts where updated_at < now() - interval '90 days' returning 1)
  select count(*)::int from d
$$;
revoke execute on function app.purge_quote_auto_drafts() from public, anon, authenticated;
select cron.schedule('menao-purge-brouillons-devis', '55 3 * * *', 'select app.purge_quote_auto_drafts()');

-- ---------------------------------------------------------------------------
-- Pour quote-draft (rôle service)
-- ---------------------------------------------------------------------------
-- Brouillons à préparer, pris un par un (verrou), essai compté.
create function public.quote_draft_claim(p_limit integer)
returns table (request_id uuid, artisan_id uuid)
language sql
security definer
set search_path = ''
as $$
  update public.quote_auto_drafts d
  set status = 'en_cours', locked_at = now(), attempts = d.attempts + 1
  where d.request_id in (
    select q.request_id from public.quote_auto_drafts q
    where q.status = 'a_preparer'
    order by q.created_at
    limit least(greatest(coalesce(p_limit, 1), 1), 10)
    for update skip locked
  )
  returning d.request_id, d.artisan_id
$$;
revoke execute on function public.quote_draft_claim(integer) from public, anon, authenticated;
grant execute on function public.quote_draft_claim(integer) to service_role;

-- Fin d'une préparation : prêt (lignes et points à vérifier), échec, ou panne reprise plus tard
-- (« indisponible » avant le troisième essai). Prêt : le patron est prévenu, si la demande attend
-- toujours son devis et que le brouillon n'a pas été écarté entre-temps.
create function public.quote_draft_finish(
  p_request_id uuid,
  p_lines jsonb,
  p_checks jsonb,
  p_failure text,
  p_photos integer,
  p_duration_ms integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.quote_auto_drafts;
  v_user uuid;
  v_chantier uuid;
  v_title text;
  v_client text;
  v_lines integer;
  v_to_price integer;
  v_total bigint;
begin
  select * into d from public.quote_auto_drafts where request_id = p_request_id for update;
  if not found or d.status <> 'en_cours' then
    return;
  end if;
  if p_failure is not null then
    update public.quote_auto_drafts set
      status = case when p_failure = 'indisponible' and d.attempts < 3
                    then 'a_preparer'::public.quote_auto_draft_status else 'echec' end,
      failure = p_failure,
      locked_at = null,
      duration_ms = p_duration_ms
    where request_id = p_request_id;
    return;
  end if;

  update public.quote_auto_drafts set
    status = 'pret',
    lines = p_lines,
    checks = coalesce(p_checks, '[]'::jsonb),
    failure = null,
    photos = least(greatest(coalesce(p_photos, 0), 0), 20),
    duration_ms = p_duration_ms,
    ready_at = now(),
    locked_at = null
  where request_id = p_request_id;

  if d.settled_at is not null or not app.quote_draft_open(p_request_id) then
    return;
  end if;
  select a.user_id, c.id,
    left(coalesce(c.title, nullif(btrim(p.summary), ''), t.label, 'Demande'), 300),
    cp.first_name
  into v_user, v_chantier, v_title, v_client
  from public.requests r
  join public.artisans a on a.id = r.artisan_id
  join public.projects p on p.id = r.project_id
  left join public.trades t on t.code = p.trade_code
  left join public.chantiers c on c.request_id = r.id
  left join public.profiles cp on cp.user_id = r.particulier_id
  where r.id = p_request_id;
  if v_user is null then
    return;
  end if;
  select count(*)::int,
    count(*) filter (where (l ->> 'unitPriceHtCents')::bigint = 0)::int,
    coalesce(sum(round((l ->> 'quantityMilli')::numeric * (l ->> 'unitPriceHtCents')::numeric / 1000)), 0)::bigint
  into v_lines, v_to_price, v_total
  from jsonb_array_elements(p_lines) l;
  perform app.notify(v_user, 'brouillon_devis_pret', jsonb_build_object(
    'demande_id', p_request_id,
    'chantier_id', v_chantier,
    'titre', v_title,
    'client', v_client,
    'lignes', v_lines,
    'a_chiffrer', v_to_price,
    'total_ht_centimes', v_total
  ));
end;
$$;
revoke execute on function public.quote_draft_finish(uuid, jsonb, jsonb, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.quote_draft_finish(uuid, jsonb, jsonb, text, integer, integer)
  to service_role;

-- ---------------------------------------------------------------------------
-- Pour l'artisan (patron et chef d'équipe)
-- ---------------------------------------------------------------------------
-- « Réessayer » après un échec, ou « Préparer le brouillon » quand il n'a pas été préparé
-- (interrupteur coupé, demande acceptée avant F-235). Demande acceptée, devis pas encore envoyé ;
-- cinq préparations par demande au plus.
create function public.artisan_prepare_quote_draft(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.library_artisan();
  d public.quote_auto_drafts;
begin
  if not coalesce((app.artisan_agents(v_artisan) -> 'agents' ->> 'brouillon_devis')::boolean, false) then
    raise exception 'Le brouillon de devis est compris dans les formules Premium et Ultimate.'
      using errcode = '42501';
  end if;
  if not exists (select 1 from public.requests r where r.id = p_request_id and r.artisan_id = v_artisan)
    or not app.quote_draft_open(p_request_id) then
    raise exception 'Cette demande n''attend plus de brouillon.' using errcode = '22023';
  end if;
  select * into d from public.quote_auto_drafts where request_id = p_request_id for update;
  if not found then
    insert into public.quote_auto_drafts (request_id, artisan_id) values (p_request_id, v_artisan);
  elsif d.status in ('a_preparer', 'en_cours') then
    return;
  elsif d.runs >= 5 then
    raise exception 'Cinq brouillons déjà préparés pour cette demande : complétez celui-ci.'
      using errcode = '22023';
  else
    update public.quote_auto_drafts set
      status = 'a_preparer', attempts = 0, runs = d.runs + 1, lines = null,
      checks = '[]'::jsonb, failure = null, ready_at = null, settled_at = null, locked_at = null
    where request_id = p_request_id;
  end if;
  perform app.kick_quote_drafts();
end;
$$;
revoke execute on function public.artisan_prepare_quote_draft(uuid) from public, anon;
grant execute on function public.artisan_prepare_quote_draft(uuid) to authenticated;

-- Brouillon repris dans le devis enregistré, ou écarté (« Devis vide », « Tout effacer »).
create function public.artisan_settle_quote_draft(p_request_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.quote_auto_drafts set settled_at = now()
  where request_id = p_request_id and artisan_id = app.library_artisan() and settled_at is null
$$;
revoke execute on function public.artisan_settle_quote_draft(uuid) from public, anon;
grant execute on function public.artisan_settle_quote_draft(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Origine des lignes du devis, gardée avec leur coût (privé)
-- ---------------------------------------------------------------------------
alter table public.quote_line_costs
  alter column unit_cost_cents drop not null,
  add column origin jsonb check (origin is null or (jsonb_typeof(origin) = 'object'
    and pg_column_size(origin) <= 4000)),
  add constraint quote_line_costs_cost_or_origin check (unit_cost_cents is not null or origin is not null);

-- Même fonction, l'origine en plus : [{ position, unitCostCents, workId, origin }].
create or replace function public.artisan_save_quote_costs(p_quote_id uuid, p_costs jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.library_artisan();
begin
  if not exists (
    select 1 from public.quotes q
    where q.id = p_quote_id and q.artisan_id = v_artisan and q.status = 'brouillon'
  ) then
    raise exception 'Devis introuvable.' using errcode = '22023';
  end if;
  if p_costs is null or jsonb_typeof(p_costs) <> 'array' or jsonb_array_length(p_costs) > 200 then
    raise exception 'Coûts invalides.' using errcode = '22023';
  end if;
  delete from public.quote_line_costs where quote_id = p_quote_id;
  insert into public.quote_line_costs (quote_id, position, unit_cost_cents, work_id, origin)
  select p_quote_id, (c ->> 'position')::smallint, (c ->> 'unitCostCents')::integer,
    w.id,
    case when jsonb_typeof(c -> 'origin') = 'object' and pg_column_size(c -> 'origin') <= 4000
      then c -> 'origin' end
  from jsonb_array_elements(p_costs) c
  left join public.artisan_works w
    on w.id::text = c ->> 'workId' and w.artisan_id = v_artisan
  where c ->> 'unitCostCents' is not null
    or (jsonb_typeof(c -> 'origin') = 'object' and pg_column_size(c -> 'origin') <= 4000)
  on conflict (quote_id, position) do nothing;
end;
$$;

-- L'envoi attend : une ligne « À chiffrer » du brouillon encore à 0 € et pas relue.
create function app.check_quote_lines_priced()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.quote_line_costs c
    join public.quote_lines l on l.quote_id = c.quote_id and l.position = c.position
    where c.quote_id = new.id
      and l.unit_price_ht_cents = 0
      and c.origin ->> 'source' = 'a_chiffrer'
      and coalesce(c.origin ->> 'verified', 'false') <> 'true'
  ) then
    raise exception 'Chiffrez les lignes à 0 € avant d''envoyer le devis, ou retirez-les.'
      using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger quotes_lines_priced before update of status on public.quotes
  for each row when (old.status = 'brouillon' and new.status = 'envoye')
  execute function app.check_quote_lines_priced();

-- ---------------------------------------------------------------------------
-- Journal de l'IA
-- ---------------------------------------------------------------------------
alter table public.ai_runs drop constraint ai_runs_function_name_check;
alter table public.ai_runs add constraint ai_runs_function_name_check
  check (function_name in (
    'analyze-need', 'transcribe', 'quote-from-voice', 'read-document', 'suggest-need',
    'describe-photo', 'read-expense', 'pro-assistant', 'client-assistant', 'commercial-copilot',
    'voice-assistant', 'artisan-assistant', 'read-dpgf', 'read-plan', 'read-catalog', 'plan-chat',
    'quote-draft'
  ));
