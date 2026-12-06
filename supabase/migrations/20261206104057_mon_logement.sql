-- « Mon logement » (F-237, lot 96, ADR 0435) : le particulier décrit une fois son logement
-- (adresse, type et étage, surface et pièces, année, chauffage, statut) ; ces informations sont
-- reprises dans chaque demande envoyée, pour que les artisans chiffrent plus vite et plus juste.
-- Une résidence principale et, au besoin, une résidence secondaire.
--
-- L'adresse ne quitte jamais la table : la copie jointe à la demande n'en garde rien (l'adresse
-- exacte de la demande reste montrée après acceptation seulement, comme avant).

create table public.client_logements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'principale' check (kind in ('principale', 'secondaire')),
  adresse text check (char_length(adresse) between 1 and 200),
  code_postal text check (code_postal ~ '^[0-9]{5}$'),
  ville_nom text check (char_length(ville_nom) between 1 and 100),
  type text check (type in ('appartement', 'maison')),
  etage smallint check (etage between 0 and 60),
  ascenseur boolean,
  surface_m2 integer check (surface_m2 between 5 and 5000),
  pieces smallint check (pieces between 1 and 50),
  annee_construction smallint check (annee_construction between 1000 and 2100),
  chauffage text check (chauffage in (
    'gaz_individuel', 'gaz_collectif', 'electrique', 'pompe_a_chaleur', 'fioul',
    'bois_granules', 'reseau_chaleur', 'autre'
  )),
  statut text check (statut in ('proprietaire_occupant', 'proprietaire_bailleur', 'locataire')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind)
);
create trigger client_logements_set_updated_at before update on public.client_logements
  for each row execute function app.set_updated_at();
alter table public.client_logements enable row level security;

create policy "client_logements : lecture par le propriétaire ou l'équipe"
  on public.client_logements for select to authenticated
  using (user_id = (select auth.uid()) or (select app.is_staff()));
create policy "client_logements : ajout par le propriétaire"
  on public.client_logements for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "client_logements : modification par le propriétaire"
  on public.client_logements for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "client_logements : suppression par le propriétaire"
  on public.client_logements for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.client_logements from anon;
grant select, insert, update, delete on public.client_logements to authenticated;

-- Copie du logement dans la demande, sans l'adresse : figée au premier envoi à un artisan (une
-- modification ultérieure du logement ne change pas les demandes déjà envoyées).
alter table public.projects add column logement jsonb;

comment on column public.projects.logement is
  'Logement du particulier au premier envoi (F-237) : type, étage, ascenseur, surface, pièces, année, chauffage, statut. Jamais l''adresse.';

-- Logement à joindre : celui du même code postal que la demande, sinon la résidence principale.
create function app.logement_snapshot(p_user_id uuid, p_code_postal text)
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
  from public.client_logements l
  where l.user_id = p_user_id
  order by (l.code_postal is not distinct from p_code_postal and p_code_postal is not null) desc,
    (l.kind = 'principale') desc
  limit 1
$$;
revoke execute on function app.logement_snapshot(uuid, text) from public, anon, authenticated;

create function app.requests_copy_logement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.projects p
  set logement = app.logement_snapshot(p.user_id, p.code_postal)
  where p.id = new.project_id and p.logement is null;
  return null;
end;
$$;
revoke execute on function app.requests_copy_logement() from public, anon, authenticated;

create trigger requests_copy_logement after insert on public.requests
  for each row execute function app.requests_copy_logement();

-- L'artisan voit la copie dans le détail de la demande (et de son chantier, qui le reprend). La
-- fonction en place est complétée d'une seule ligne, pour garder les droits de l'équipe
-- (migration 20261107150000) et la photo du particulier (migration 20261117120000).
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.artisan_request_detail(uuid)'::regprocedure);
  v_urgence constant text := $a$'urgence', p.urgence,$a$;
begin
  if pg_catalog.strpos(v_def, 'p.logement') > 0 then
    return;
  end if;
  if pg_catalog.strpos(v_def, v_urgence) = 0 then
    raise exception 'artisan_request_detail : ligne « urgence » introuvable';
  end if;
  v_def := pg_catalog.replace(v_def, v_urgence, v_urgence || $a$ 'logement', p.logement,$a$);
  execute v_def;
end;
$do$;
