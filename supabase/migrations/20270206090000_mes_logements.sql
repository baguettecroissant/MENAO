-- « Mes logements » (F-477, ADR 0638) : un particulier a un logement ; un investisseur en a plusieurs,
-- un architecte ceux de ses clients. Autant de biens qu'on veut, chacun avec son usage (j'y habite,
-- secondaire, loué, pour un client, autre) et son nom.
--
-- L'application déjà installée enregistre avec `on conflict (user_id, kind)` : `kind` reste donc la
-- place « principale » ou « secondaire » qu'elle connaît, unique par compte, et vaut null pour les
-- autres biens, qu'elle ne voit pas.

alter table public.client_logements
  alter column kind drop not null,
  add column usage text,
  add column nom text check (char_length(nom) between 1 and 80);
update public.client_logements set usage = kind;

create function app.client_logement_usage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.usage := coalesce(new.usage, new.kind, 'autre');
  if new.usage = 'principale' then
    new.kind := 'principale';
  elsif new.kind is distinct from new.usage then
    new.kind := null;
  end if;
  -- La première résidence secondaire prend la place que connaît l'application.
  if new.usage = 'secondaire' and new.kind is null and not exists (
    select 1 from public.client_logements l
    where l.user_id = new.user_id and l.kind = 'secondaire' and l.id <> new.id
  ) then
    new.kind := 'secondaire';
  end if;
  if tg_op = 'INSERT' and (
    select count(*) from public.client_logements l where l.user_id = new.user_id
  ) >= 300 then
    raise exception 'too_many_logements' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function app.client_logement_usage() from public, anon, authenticated;

create trigger client_logements_usage before insert or update on public.client_logements
  for each row execute function app.client_logement_usage();

alter table public.client_logements
  alter column usage set not null,
  add constraint client_logements_usage_check
    check (usage in ('principale', 'secondaire', 'location', 'client', 'autre')),
  add constraint client_logements_usage_kind_check
    check (kind is null or kind = usage);

comment on column public.client_logements.usage is
  'Ce que le bien est pour le compte : principale, secondaire, location, client, autre (F-477).';
comment on column public.client_logements.nom is
  'Nom donné au bien, ou nom du client ou du projet. Jamais montré à un artisan (F-477).';

-- ---------- Le logement d'une demande ----------

alter table public.projects
  add column logement_id uuid references public.client_logements (id) on delete set null;
create index projects_logement_id_idx on public.projects (logement_id) where logement_id is not null;

comment on column public.projects.logement_id is
  'Bien choisi par le particulier pour cette demande (F-477). Vide : retrouvé par l''adresse, voir app.project_logement.';

-- « 12, rue des Essais » et « 12 Rue des Essais 06000 Nice » : comparées sans accents ni ponctuation.
create function app.address_key(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(pg_catalog.regexp_replace(
    pg_catalog.translate(
      pg_catalog.lower(p_text), 'àâäéèêëîïôöùûüç', 'aaaeeeeiioouuuc'
    ), '[^a-z0-9]+', '', 'g'), '')
$$;
revoke execute on function app.address_key(text) from public, anon, authenticated;

-- Le bien d'une demande : celui choisi, celui du chantier parent, celui de la même adresse, ou le seul
-- du même code postal quand la demande n'a pas de rue.
create function app.project_logement(p_project_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select l.id from public.client_logements l
     where l.id = coalesce(p.logement_id, parent.logement_id) and l.user_id = p.user_id
       -- Demande déplacée dans une autre commune : ce n'est plus ce bien.
       and (l.code_postal is null or p.code_postal is null or l.code_postal = p.code_postal)),
    (select l.id
     from public.client_logements l
     where l.user_id = p.user_id and l.code_postal = p.code_postal and p.adresse is not null
       and pg_catalog.starts_with(app.address_key(p.adresse), app.address_key(l.adresse))
     order by pg_catalog.char_length(app.address_key(l.adresse)) desc, (l.kind = 'principale') desc nulls last,
       l.created_at
     limit 1),
    (select (pg_catalog.array_agg(l.id))[1]
     from public.client_logements l
     where l.user_id = p.user_id and l.code_postal = p.code_postal and p.adresse is null
     having pg_catalog.count(*) = 1)
  )
  from public.projects p
  left join public.projects parent on parent.id = p.parent_project_id
  where p.id = p_project_id
$$;
revoke execute on function app.project_logement(uuid) from public, anon, authenticated;

-- Les demandes du compte connecté et leur bien, pour les ranger dans « Mes logements ».
create function public.particulier_logement_projects()
returns table (project_id uuid, logement_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, app.project_logement(p.id)
  from public.projects p
  where p.user_id = (select auth.uid())
    and exists (select 1 from public.client_logements l where l.user_id = p.user_id)
$$;
revoke execute on function public.particulier_logement_projects() from public, anon;
grant execute on function public.particulier_logement_projects() to authenticated;

-- ---------- Copie jointe à la demande : le bon bien, quand il y en a plusieurs ----------

drop function app.logement_snapshot(uuid, text);
create function app.logement_snapshot(p_project_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select nullif(jsonb_strip_nulls(jsonb_build_object(
    'type', l.type,
    'etage', l.etage,
    'ascenseur', l.ascenseur,
    'surface_m2', l.surface_m2,
    'pieces', l.pieces,
    'annee_construction', l.annee_construction,
    'chauffage', l.chauffage,
    'statut', l.statut
  )), '{}'::jsonb)
  from public.projects p
  join public.client_logements l on l.user_id = p.user_id
  where p.id = p_project_id
    -- Le bien d'un client ou d'un locataire ne décrit jamais la demande d'une autre adresse.
    and (l.kind is not null or l.id = app.project_logement(p.id))
  order by (l.id = app.project_logement(p.id)) desc nulls last,
    (l.code_postal is not distinct from p.code_postal and p.code_postal is not null) desc,
    (l.kind = 'principale') desc nulls last
  limit 1
$$;
revoke execute on function app.logement_snapshot(uuid) from public, anon, authenticated;

create or replace function app.requests_copy_logement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.projects p
  set logement = app.logement_snapshot(p.id)
  where p.id = new.project_id and p.logement is null;
  return null;
end;
$$;
