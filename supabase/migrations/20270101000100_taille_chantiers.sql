-- Taille de chantiers (F-334, ADR 0517).
--
-- 1. Curseur de l'artisan : plage de chantiers qu'il veut recevoir, [job_min_cents,
--    job_max_cents] sur des paliers fixes (null : sans limite). Par défaut 0 – sans limite ;
--    l'ancien budget minimum (ADR 0164) est repris comme minimum.
-- 2. Estimation interne de chaque demande (jamais montrée au particulier) : calculée par l'Edge
--    Function analyze-need avec le barème (packages/core/src/job-size.ts), enregistrée en
--    variantes par métier et par surface (`size_variants`) ; un déclencheur choisit la variante
--    du métier et de la surface du projet, pour que l'estimation reste juste quand le particulier
--    change ses critères. Le budget du particulier reste prioritaire, appliqué à chaque recherche
--    (`app.project_size_range`), même s'il est donné après l'estimation.
-- 3. Recherche : la règle du budget minimum est remplacée par le chevauchement de la fourchette
--    de la demande et de la plage de l'artisan. Projet sans estimation ni budget : [0, sans
--    limite], comme avant. L'artisan choisi par le particulier (sa fiche, sa carte de visite,
--    « Redemander un devis ») n'est pas écarté par la taille.
-- 4. Suivi : aperçu de l'effet du curseur pour l'artisan, statistiques et demandes sans artisan à
--    la bonne taille pour la tour de contrôle.
--
-- Montants en centimes TTC. Mêmes paliers, seuils et règles dans packages/core/src/job-size.ts.

-- ---------------------------------------------------------------------------
-- Paliers, classes et fourchettes
-- ---------------------------------------------------------------------------
-- Paliers du curseur (JOB_SIZE_STEPS_CENTS) : 0, 300, 1 000, 3 000, 5 000, 10 000, 20 000,
-- 50 000 et 100 000 €.
create function app.is_job_size_step(p_cents integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_cents = any (array[0, 30000, 100000, 300000, 500000, 1000000, 2000000, 5000000, 10000000])
$$;

-- Chevauchement de deux fourchettes [min, max), null : sans limite (jobRangesOverlap). Se toucher
-- ne suffit pas ; une fourchette réduite à un point vaut [min, min + 1).
create function app.job_ranges_overlap(p_a_min integer, p_a_max integer, p_b_min integer, p_b_max integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- greatest() ignore les null : la borne « sans limite » est traitée à part.
  select coalesce(p_a_min, 0) < case when p_b_max is null then 2147483647
      else greatest(p_b_max, coalesce(p_b_min, 0) + 1) end
    and coalesce(p_b_min, 0) < case when p_a_max is null then 2147483647
      else greatest(p_a_max, coalesce(p_a_min, 0) + 1) end
$$;

-- Classe d'un montant (jobSizeClassOfValue) : dépannage sous 1 000 €, petits travaux sous
-- 5 000 €, rénovation sous 30 000 €, gros chantier au-delà.
create function app.job_size_class_of(p_cents numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_cents is null then null
    when p_cents < 100000 then 'depannage'
    when p_cents < 500000 then 'petits_travaux'
    when p_cents < 3000000 then 'renovation'
    else 'gros_chantier'
  end
$$;

-- Classe d'une fourchette (jobSizeClassOf) : moyenne géométrique, bas relevé au dixième du haut ;
-- sans maximum, 1,5 fois le minimum ; [0, sans limite] n'a pas de classe.
create function app.job_size_class_of_range(p_min integer, p_max integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_max is null then
      case when coalesce(p_min, 0) > 0 then app.job_size_class_of(p_min * 1.5) end
    else app.job_size_class_of(sqrt(
      greatest(coalesce(p_min, 0)::numeric, greatest(p_max, coalesce(p_min, 0))::numeric / 10, 1)
      * greatest(p_max, coalesce(p_min, 0))::numeric))
  end
$$;

-- Fourchette effective d'une demande : le budget du particulier s'il l'a donné (bornes de sa
-- tranche, BUDGET_RANGES_CENTS ; pour un lot d'un chantier à plusieurs métiers, de 0 au haut de la
-- tranche, le budget valant pour le chantier entier), sinon l'estimation enregistrée, sinon
-- [0, sans limite].
create function app.project_size_range(
  p_budget public.project_budget,
  p_size_min integer,
  p_size_max integer,
  p_lot boolean default false,
  out min_cents integer,
  out max_cents integer
)
language sql
immutable
set search_path = ''
as $$
  select
    case
      when p_budget is not null then case when p_lot then 0 else b.lo end
      when p_size_min is not null then p_size_min
      else 0
    end,
    case
      when p_budget is not null then b.hi
      when p_size_min is not null then p_size_max
    end
  from (
    select
      case p_budget
        when '1000_5000' then 100000
        when '5000_15000' then 500000
        when '15000_50000' then 1500000
        when 'plus_50000' then 5000000
        else 0
      end as lo,
      case p_budget
        when 'moins_1000' then 100000
        when '1000_5000' then 500000
        when '5000_15000' then 1500000
        when '15000_50000' then 5000000
      end as hi
  ) b
$$;

revoke execute on function app.is_job_size_step(integer) from public, anon, authenticated;
revoke execute on function app.job_ranges_overlap(integer, integer, integer, integer) from public, anon, authenticated;
revoke execute on function app.job_size_class_of(numeric) from public, anon, authenticated;
revoke execute on function app.job_size_class_of_range(integer, integer) from public, anon, authenticated;
revoke execute on function app.project_size_range(public.project_budget, integer, integer, boolean)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Curseur de l'artisan
-- ---------------------------------------------------------------------------
-- Modifiable seulement par les fonctions ci-dessous (aucun droit de mise à jour de colonne).
alter table public.artisans
  add column job_min_cents integer not null default 0,
  add column job_max_cents integer,
  add constraint artisans_job_min_palier check (job_min_cents = any (array[0, 30000, 100000, 300000, 500000, 1000000, 2000000, 5000000, 10000000])),
  add constraint artisans_job_max_palier check (job_max_cents is null or job_max_cents = any (array[0, 30000, 100000, 300000, 500000, 1000000, 2000000, 5000000, 10000000])),
  add constraint artisans_job_min_sous_max check (job_max_cents is null or job_min_cents < job_max_cents);

comment on column public.artisans.job_min_cents is
  'Taille de chantiers (ADR 0517) : montant minimum des chantiers voulus, en centimes TTC (palier).';
comment on column public.artisans.job_max_cents is
  'Taille de chantiers (ADR 0517) : montant maximum des chantiers voulus, en centimes TTC (palier) ; null : sans limite.';

-- Reprise de l'ancien budget minimum (artisanJobRangeFromBudgetMinimum).
update public.artisans set job_min_cents = case budget_minimum
    when '1000_5000' then 100000
    when '5000_15000' then 500000
    when '15000_50000' then 1000000
    when 'plus_50000' then 5000000
    else 0
  end
where budget_minimum is not null;

-- Réglage par le patron (p_max_cents null ou absent : sans limite). L'ancien budget minimum suit le
-- minimum, pour les applications installées qui l'affichent encore.
create function public.set_artisan_job_range(p_min_cents integer, p_max_cents integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
begin
  if v_artisan is null then
    raise exception 'Réservé aux artisans' using errcode = '42501';
  end if;
  if p_min_cents is null or not app.is_job_size_step(p_min_cents)
    or (p_max_cents is not null and not app.is_job_size_step(p_max_cents)) then
    raise exception 'Montant hors des paliers proposés.' using errcode = '22023';
  end if;
  if p_max_cents is not null and p_max_cents <= p_min_cents then
    raise exception 'Le maximum doit être supérieur au minimum.' using errcode = '22023';
  end if;
  update public.artisans set
    job_min_cents = p_min_cents,
    job_max_cents = p_max_cents,
    budget_minimum = case
      when p_min_cents >= 5000000 then 'plus_50000'
      when p_min_cents >= 1000000 then '15000_50000'
      when p_min_cents >= 500000 then '5000_15000'
      when p_min_cents >= 100000 then '1000_5000'
    end::public.project_budget
  where id = v_artisan;
end;
$$;
revoke execute on function public.set_artisan_job_range(integer, integer) from public, anon;
grant execute on function public.set_artisan_job_range(integer, integer) to authenticated;

-- Ancien réglage (applications installées) : même comportement, et le minimum suit. Un maximum
-- devenu inférieur ou égal au nouveau minimum est levé.
create or replace function public.set_artisan_budget_minimum(p_budget text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_budget text := nullif(btrim(coalesce(p_budget, '')), '');
  v_min integer;
begin
  if v_artisan is null then
    raise exception 'Réservé aux artisans' using errcode = '42501';
  end if;
  if v_budget is not null and v_budget not in ('1000_5000', '5000_15000', '15000_50000', 'plus_50000') then
    raise exception 'Budget minimum inconnu.' using errcode = '22023';
  end if;
  v_min := case v_budget
    when '1000_5000' then 100000
    when '5000_15000' then 500000
    when '15000_50000' then 1000000
    when 'plus_50000' then 5000000
    else 0
  end;
  update public.artisans set
    budget_minimum = v_budget::public.project_budget,
    job_min_cents = v_min,
    job_max_cents = case when job_max_cents is not null and job_max_cents <= v_min then null else job_max_cents end
  where id = v_artisan;
end;
$$;

-- ---------------------------------------------------------------------------
-- Estimation de la demande
-- ---------------------------------------------------------------------------
-- Écrites seulement côté serveur : aucune politique de modification sur projects pour les
-- particuliers (création par l'Edge Function, modification par des fonctions SECURITY DEFINER).
alter table public.projects
  add column size_min_cents integer check (size_min_cents >= 0),
  add column size_max_cents integer,
  add column size_class text check (size_class in ('depannage', 'petits_travaux', 'renovation', 'gros_chantier')),
  add column size_confidence text check (size_confidence in ('haute', 'moyenne', 'faible')),
  add column size_basis text check (size_basis in ('budget', 'bareme', 'ia', 'type_travaux', 'inconnu')),
  add column size_prestations jsonb check (size_prestations is null or jsonb_typeof(size_prestations) = 'array'),
  add column size_estimated_at timestamptz,
  -- Variantes calculées par analyze-need (JobSizeVariants) : par métier puis par surface.
  add column size_variants jsonb check (size_variants is null or jsonb_typeof(size_variants) = 'object'),
  add constraint projects_size_max_sur_min check (size_max_cents is null or size_max_cents >= size_min_cents);

comment on column public.projects.size_min_cents is
  'Taille de chantiers (ADR 0517) : bas de la fourchette estimée, en centimes TTC ; interne, jamais montré au particulier.';
comment on column public.projects.size_max_cents is
  'Taille de chantiers (ADR 0517) : haut de la fourchette estimée ; null : sans plafond.';
comment on column public.projects.size_variants is
  'Taille de chantiers (ADR 0517) : estimations par métier et par surface, choisies par le déclencheur projects_apply_size.';

-- Variante du métier et de la surface du projet. Un lot lit les variantes du projet principal :
-- celle de son métier, sinon [0, plafond du chantier entier]. Pas de variantes : estimation
-- retirée (la recherche retombe sur le budget, sinon sur [0, sans limite]).
create function app.projects_apply_size()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_root jsonb;
  v_key text := coalesce(new.surface::text, 'aucune');
  v_entry jsonb;
  v_main jsonb;
begin
  if new.parent_project_id is null then
    v_root := new.size_variants;
  else
    select p.size_variants into v_root from public.projects p where p.id = new.parent_project_id;
  end if;
  if v_root is null or jsonb_typeof(v_root -> 'by_trade') is distinct from 'object' then
    new.size_min_cents := null;
    new.size_max_cents := null;
    new.size_class := null;
    new.size_confidence := null;
    new.size_basis := null;
    new.size_prestations := null;
    new.size_estimated_at := null;
    return new;
  end if;
  v_main := coalesce(v_root -> 'by_trade' -> (v_root ->> 'main'), v_root -> 'by_trade' -> '_') -> v_key;
  v_entry := v_root -> 'by_trade' -> new.trade_code -> v_key;
  if v_entry is null and new.parent_project_id is null then
    -- Métier corrigé par le particulier : même description, même chantier.
    v_entry := v_main;
  end if;
  if v_entry is null then
    v_entry := jsonb_build_object(
      'min_cents', 0,
      'max_cents', v_main -> 'max_cents',
      'size_class', app.job_size_class_of_range(0, (v_main ->> 'max_cents')::integer),
      'confidence', 'faible',
      'basis', 'inconnu',
      'prestations', '[]'::jsonb);
  end if;
  new.size_min_cents := greatest(coalesce((v_entry ->> 'min_cents')::integer, 0), 0);
  new.size_max_cents := (v_entry ->> 'max_cents')::integer;
  if new.size_max_cents is not null and new.size_max_cents < new.size_min_cents then
    new.size_max_cents := new.size_min_cents;
  end if;
  new.size_class := case when v_entry ->> 'size_class' in ('depannage', 'petits_travaux', 'renovation', 'gros_chantier')
    then v_entry ->> 'size_class' end;
  new.size_confidence := case when v_entry ->> 'confidence' in ('haute', 'moyenne', 'faible')
    then v_entry ->> 'confidence' else 'faible' end;
  new.size_basis := case when v_entry ->> 'basis' in ('budget', 'bareme', 'ia', 'type_travaux', 'inconnu')
    then v_entry ->> 'basis' else 'inconnu' end;
  new.size_prestations := case when jsonb_typeof(v_entry -> 'prestations') = 'array'
    then v_entry -> 'prestations' else '[]'::jsonb end;
  new.size_estimated_at := coalesce((v_root ->> 'estimated_at')::timestamptz, now());
  return new;
end;
$$;
revoke execute on function app.projects_apply_size() from public, anon, authenticated;

create trigger projects_apply_size
  before insert or update of surface, trade_code, size_variants, parent_project_id on public.projects
  for each row execute function app.projects_apply_size();

-- ---------------------------------------------------------------------------
-- Recherche : chevauchement des fourchettes
-- ---------------------------------------------------------------------------
-- Même classement qu'avant (ADR 0425) ; la règle du budget minimum (ADR 0164) est remplacée par
-- la taille de chantiers. p_ignore_size : sans ce filtre (tour de contrôle seulement).
create function app.match_artisans_core(p_project_id uuid, p_limit int, p_ignore_size boolean)
returns table (
  artisan_id uuid,
  display_name text,
  avatar_path text,
  experience_years smallint,
  zone_mode public.zone_mode,
  zone_radius_km smallint,
  zone_city text,
  zone_communes text[],
  available_now boolean,
  available_from date,
  distance_km numeric,
  specialties jsonb,
  verified boolean,
  menao_score smallint,
  hors_zone boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v public.projects;
  v_point extensions.geography;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  -- Rayon des artisans locaux, en kilomètres (0 : la règle est coupée).
  v_local integer := coalesce(
    (select (s.value #>> '{}')::integer from public.platform_settings s
     where s.key = 'classement_rayon_local_km'), 15);
  -- Fourchette effective de la demande (ADR 0517).
  v_min integer;
  v_max integer;
begin
  select * into v from public.projects p
  where p.id = p_project_id;
  if not found then
    raise exception 'Projet introuvable' using errcode = '42501';
  end if;
  if v.trade_code is null or v.ville_code_insee is null then
    return;
  end if;
  v_point := coalesce(v.location, v.ville_location);
  select r.min_cents, r.max_cents into v_min, v_max
  from app.project_size_range(v.budget, v.size_min_cents, v.size_max_cents, v.parent_project_id is not null) r;

  return query
  with candidats as (
    select
      a.id,
      coalesce(pr.first_name, a.nom_commercial, a.raison_sociale) as nom,
      pr.avatar_path as avatar,
      a.experience_years as experience,
      a.zone_mode as mode,
      a.radius_km as rayon,
      app.base_commune(a.base_label) as commune,
      app.artisan_zone_labels(a.id, a.zone_mode) as communes,
      (a.available_from is null or a.available_from <= v_today) as dispo,
      a.available_from as dispo_le,
      case when a.zone_mode = 'rayon' and v_point is not null
        then extensions.st_distance(a.base_location, v_point) end as distance_m,
      (
        select coalesce(jsonb_agg(jsonb_build_object('code', w.code, 'label', w.label) order by w.sort_order), '[]')
        from public.artisan_work_types aw
        join public.work_types w on w.code = aw.work_type_code
        where aw.artisan_id = a.id and w.trade_code = v.trade_code and w.active
      ) as specialites,
      app.artisan_verified_badge(a.id) as verifie,
      ms.score,
      app.artisan_is_newcomer(a.id) as nouveau,
      -- Demandes reçues sur 30 jours si l'artisan est à servir en priorité, sinon null (ADR 0420).
      app.artisan_priority_served(a.id) as servi,
      md5(p_project_id::text || a.id::text) as tirage,
      (
        (a.zone_mode = 'communes' and exists (
          select 1 from public.artisan_zones z where z.artisan_id = a.id and z.code_insee = v.ville_code_insee
        ))
        or (a.zone_mode = 'rayon' and v_point is not null and a.base_location is not null
          and extensions.st_dwithin(a.base_location, v_point, a.radius_km * 1000))
        or app.artisan_couvre_territoire(a.id, a.zone_mode, v.ville_code_insee)
      ) as en_zone,
      -- Zones région et France : après les artisans de proximité (ADR 0213).
      a.zone_mode in ('regions', 'france') as large,
      -- Artisan local (ADR 0425) : installé à moins de `classement_rayon_local_km` du chantier, ou
      -- qui a choisi ses communes une par une (pas d'adresse de départ dans ce mode).
      (v_local <= 0 or v_point is null
        or (a.base_location is not null
            and extensions.st_dwithin(a.base_location, v_point, v_local * 1000))
        or (a.zone_mode = 'communes' and a.base_location is null)) as proche,
      case when v_point is not null and a.base_location is not null
        then extensions.st_distance(a.base_location, v_point) end as distance_base
    from public.artisans a
    left join public.profiles pr on pr.user_id = a.user_id
    cross join lateral app.artisan_menao_score(a.id) ms
    where app.artisan_is_visible(a.id)
      and not a.paused
      and not app.artisan_absent(a.id, v_today)
      -- Taille de chantiers (ADR 0517) : la fourchette de la demande chevauche la plage de
      -- l'artisan ; l'artisan choisi par le particulier n'est pas écarté.
      and (p_ignore_size
        or a.id = v.preferred_artisan_id
        or app.job_ranges_overlap(v_min, v_max, a.job_min_cents, a.job_max_cents))
      and exists (select 1 from public.artisan_trades t where t.artisan_id = a.id and t.trade_code = v.trade_code)
      and (
        (a.zone_mode = 'communes' and exists (
          select 1 from public.artisan_zones z where z.artisan_id = a.id and z.code_insee = v.ville_code_insee
        ))
        or (a.zone_mode = 'rayon' and v_point is not null and a.base_location is not null
          and extensions.st_dwithin(a.base_location, v_point, a.radius_km * 1000))
        or app.artisan_couvre_territoire(a.id, a.zone_mode, v.ville_code_insee)
        -- Zone élargie (ADR 0165) : jusqu'à 20 km au-delà de sa zone (ZONE_WIDENING_KM).
        or (v_point is not null and a.base_location is not null
          and extensions.st_dwithin(a.base_location, v_point,
            ((case when a.zone_mode = 'rayon' then coalesce(a.radius_km, 0) else 0 end) + 20) * 1000))
      )
  ),
  -- Artisans de proximité d'abord (ADR 0213), disponibles tout de suite d'abord, puis les artisans
  -- locaux avant ceux qui viennent de loin (ADR 0425), puis les artisans en essai sous leur objectif
  -- de demandes, le moins servi en premier (ADR 0420), puis l'ordre au mérite : Score MENAO
  -- (ADR 0155), date de disponibilité, distance et tirage propre au projet.
  merite as (
    select c.*, row_number() over (
      order by c.large, c.dispo desc, c.proche desc, (c.servi is null), c.servi, c.score desc,
        c.dispo_le nulls first, c.distance_base nulls last, c.tirage
    ) as rang
    from candidats c
    where c.en_zone
  ),
  -- Place réservée (MAX_SEARCH_RESULTS = 5, NEWCOMER.position = 3) : seulement si aucun nouveau
  -- n'est déjà parmi les 5 premiers.
  place as (
    select m.id from merite m
    where m.nouveau and m.rang > 5
      and not exists (select 1 from merite x where x.nouveau and x.rang <= 5)
    order by m.dispo desc, m.tirage
    limit 1
  ),
  -- Hors de leur zone : après tous ceux de la zone, les plus proches d'abord.
  proches as (
    select c.*, row_number() over (
      order by c.distance_base, c.dispo desc, c.score desc, c.tirage
    ) as rang
    from candidats c
    where not c.en_zone
  ),
  liste as (
    select m.id, m.nom, m.avatar, m.experience, m.mode, m.rayon, m.commune, m.communes, m.dispo,
      m.dispo_le, round((m.distance_m / 1000)::numeric, 1) as km, m.specialites, m.verifie, m.score,
      false as hz, (case when m.id = (select p.id from place p) then 2.5 else m.rang end)::numeric as ordre
    from merite m
    union all
    select x.id, x.nom, x.avatar, x.experience, x.mode, x.rayon, x.commune, x.communes, x.dispo,
      x.dispo_le, round((x.distance_base / 1000)::numeric, 1), x.specialites, x.verifie, x.score,
      true, (1000000 + x.rang)::numeric
    from proches x
  )
  select l.id, l.nom, l.avatar, l.experience, l.mode, l.rayon, l.commune, l.communes, l.dispo, l.dispo_le,
    l.km, l.specialites, l.verifie, l.score, l.hz
  from liste l
  order by l.ordre
  limit least(greatest(coalesce(p_limit, 5), 1), 20);
end;
$$;
revoke execute on function app.match_artisans_core(uuid, int, boolean) from public, anon, authenticated;

-- Recherche et contrôle à l'envoi (match_artisans, send_project_requests, send_chantier_requests,
-- sélections de l'équipe, partenaires recommandés) : avec le filtre de taille.
create or replace function app.match_artisans_core(p_project_id uuid, p_limit int)
returns table (
  artisan_id uuid,
  display_name text,
  avatar_path text,
  experience_years smallint,
  zone_mode public.zone_mode,
  zone_radius_km smallint,
  zone_city text,
  zone_communes text[],
  available_now boolean,
  available_from date,
  distance_km numeric,
  specialties jsonb,
  verified boolean,
  menao_score smallint,
  hors_zone boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select * from app.match_artisans_core(p_project_id, p_limit, false)
$$;
revoke execute on function app.match_artisans_core(uuid, int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Aperçu pour l'artisan
-- ---------------------------------------------------------------------------
-- Demandes des 90 derniers jours dans ses métiers et sa zone (sans la zone élargie), et celles que
-- la plage essayée aurait écartées : trop petites (fourchette entièrement sous le minimum) ou trop
-- grosses (entièrement au-dessus du maximum). Des nombres seulement ; l'application n'affiche la
-- part écartée qu'à partir de 20 demandes.
create function public.artisan_job_range_preview(p_min_cents integer, p_max_cents integer default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_result jsonb;
begin
  if v_artisan is null then
    raise exception 'Réservé aux artisans' using errcode = '42501';
  end if;
  if p_min_cents is null or not app.is_job_size_step(p_min_cents)
    or (p_max_cents is not null and not app.is_job_size_step(p_max_cents)) then
    raise exception 'Montant hors des paliers proposés.' using errcode = '22023';
  end if;
  if p_max_cents is not null and p_max_cents <= p_min_cents then
    raise exception 'Le maximum doit être supérieur au minimum.' using errcode = '22023';
  end if;

  with artisan as (
    select a.id, a.zone_mode, a.base_location, a.radius_km
    from public.artisans a
    where a.id = v_artisan
  ),
  demandes as (
    select r.min_cents, r.max_cents
    from public.projects p
    cross join artisan a
    cross join lateral app.project_size_range(p.budget, p.size_min_cents, p.size_max_cents,
      p.parent_project_id is not null) r
    where p.created_at >= now() - interval '90 days'
      and p.status in ('criteres_valides', 'demande_envoyee')
      and p.trade_code in (select t.trade_code from public.artisan_trades t where t.artisan_id = a.id)
      and (
        (a.zone_mode = 'rayon' and a.base_location is not null and a.radius_km is not null
          and extensions.st_dwithin(
            coalesce(p.location, p.ville_location), a.base_location, a.radius_km * 1000
          ))
        or (a.zone_mode = 'communes' and p.ville_code_insee in (
          select z.code_insee from public.artisan_zones z where z.artisan_id = a.id
        ))
        or app.artisan_couvre_territoire(a.id, a.zone_mode, p.ville_code_insee)
      )
  )
  select jsonb_build_object(
    'total', count(*)::integer,
    'excluded_small', (count(*) filter (
      where d.max_cents is not null and not app.job_ranges_overlap(d.min_cents, d.max_cents, p_min_cents, null)
    ))::integer,
    'excluded_big', (count(*) filter (
      where p_max_cents is not null and not app.job_ranges_overlap(d.min_cents, d.max_cents, 0, p_max_cents)
    ))::integer
  ) into v_result
  from demandes d;
  return v_result;
end;
$$;
revoke execute on function public.artisan_job_range_preview(integer, integer) from public, anon;
grant execute on function public.artisan_job_range_preview(integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Tour de contrôle
-- ---------------------------------------------------------------------------
-- « Aucun artisan à la bonne taille » : des artisans auraient correspondu sans le filtre de taille,
-- aucun avec.
create function app.project_lacks_sized_match(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from app.match_artisans_core(p_project_id, 1, false))
    and exists (select 1 from app.match_artisans_core(p_project_id, 1, true))
$$;
revoke execute on function app.project_lacks_sized_match(uuid) from public, anon, authenticated;

-- Statistiques des estimations sur p_days jours (administrateurs) :
-- - estimated : demandes estimées ; with_quote : avec un premier devis envoyé ; in_range : ce
--   premier devis (total TTC) tombe dans la fourchette effective ; grave : écart de 2 classes ou
--   plus entre le devis et la fourchette ;
-- - refused_small, refused_big : refus « trop petit » et « trop gros » ;
-- - no_match : demandes ouvertes (critères validés, aucune demande en cours) sans artisan à la
--   bonne taille alors que d'autres auraient correspondu (50 au plus, les plus récentes) ;
-- - by_work_type : par type de travaux et classe estimée.
-- Sans donnée personnelle : métier, commune, classe et date seulement.
create function public.admin_job_size_stats(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_since timestamptz;
  v_result jsonb;
begin
  perform app.require_admin();
  if p_days is null or p_days not between 1 and 365 then
    raise exception 'Période : de 1 à 365 jours.' using errcode = '22023';
  end if;
  v_since := now() - make_interval(days => p_days);

  with estimes as (
    select p.id, p.work_type_codes, r.min_cents, r.max_cents,
      coalesce(case when p.budget is not null then app.job_size_class_of_range(r.min_cents, r.max_cents) end,
        p.size_class) as classe
    from public.projects p
    cross join lateral app.project_size_range(p.budget, p.size_min_cents, p.size_max_cents,
      p.parent_project_id is not null) r
    where p.size_estimated_at >= v_since
  ),
  devis as (
    select distinct on (c.project_id) c.project_id, q.total_ttc_cents
    from public.quotes q
    join public.chantiers c on c.id = q.chantier_id
    where q.sent_at is not null and c.project_id in (select e.id from estimes e)
    order by c.project_id, q.sent_at, q.created_at
  ),
  notes as (
    select e.*, d.total_ttc_cents is not null as avec_devis,
      d.total_ttc_cents >= e.min_cents and (e.max_cents is null or d.total_ttc_cents <= e.max_cents) as dedans,
      e.classe is not null and d.total_ttc_cents is not null and abs(
        array_position(array['depannage', 'petits_travaux', 'renovation', 'gros_chantier'], e.classe)
        - array_position(array['depannage', 'petits_travaux', 'renovation', 'gros_chantier'],
            app.job_size_class_of(d.total_ttc_cents))) >= 2 as grave,
      (select count(*) from public.requests rq
       where rq.project_id = e.id and rq.refusal_reason in ('trop_petit', 'trop_gros')) as refus_taille
    from estimes e
    left join devis d on d.project_id = e.id
  ),
  ouvertes as (
    select p.id, p.trade_code, p.ville_nom, p.size_class, p.created_at
    from public.projects p
    where p.created_at >= v_since
      and p.status in ('criteres_valides', 'demande_envoyee')
      and p.trade_code is not null and p.ville_code_insee is not null
      and not exists (
        select 1 from public.requests rq
        where rq.project_id = p.id and rq.status in ('envoyee', 'acceptee', 'a_verifier')
      )
    order by p.created_at desc
    limit 500
  ),
  sans_artisan as (
    select o.* from ouvertes o
    where app.project_lacks_sized_match(o.id)
    order by o.created_at desc
    limit 50
  ),
  par_type as (
    select w.code as work_type, n.classe,
      count(*)::integer as estimated,
      count(*) filter (where n.avec_devis)::integer as with_quote,
      count(*) filter (where n.dedans)::integer as in_range,
      coalesce(sum(n.refus_taille), 0)::integer as refused_size
    from notes n
    cross join lateral unnest(n.work_type_codes) as w(code)
    group by w.code, n.classe
  )
  select jsonb_build_object(
    'estimated', (select count(*)::integer from notes),
    'with_quote', (select count(*) filter (where n.avec_devis)::integer from notes n),
    'in_range', (select count(*) filter (where n.dedans)::integer from notes n),
    'grave', (select count(*) filter (where n.grave)::integer from notes n),
    'refused_small', (select count(*)::integer from public.requests rq
      where rq.refusal_reason = 'trop_petit' and rq.responded_at >= v_since),
    'refused_big', (select count(*)::integer from public.requests rq
      where rq.refusal_reason = 'trop_gros' and rq.responded_at >= v_since),
    'no_match', (select coalesce(jsonb_agg(jsonb_build_object(
        'project_id', s.id,
        'trade_code', s.trade_code,
        'commune', s.ville_nom,
        'size_class', s.size_class,
        'created_at', s.created_at
      ) order by s.created_at desc), '[]'::jsonb) from sans_artisan s),
    'by_work_type', (select coalesce(jsonb_agg(jsonb_build_object(
        'work_type', t.work_type,
        'size_class', t.classe,
        'estimated', t.estimated,
        'in_range_rate', case when t.with_quote > 0 then round(t.in_range::numeric / t.with_quote, 2) end,
        'refused_size', t.refused_size
      ) order by t.estimated desc, t.work_type, t.classe), '[]'::jsonb) from par_type t)
  ) into v_result;
  return v_result;
end;
$$;
revoke execute on function public.admin_job_size_stats(integer) from public, anon;
grant execute on function public.admin_job_size_stats(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Détail de la demande pour l'artisan
-- ---------------------------------------------------------------------------
-- Fourchette effective d'une demande, telle que l'artisan la lit : budget du particulier s'il l'a
-- donné, sinon estimation ; null quand rien n'est connu (anciennes demandes).
create function app.project_size_view(p_project_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when p.budget is not null or p.size_min_cents is not null then jsonb_build_object(
    'size_min_cents', r.min_cents,
    'size_max_cents', r.max_cents,
    'size_class', case when p.budget is not null
      then app.job_size_class_of_range(r.min_cents, r.max_cents) else p.size_class end,
    'size_confidence', case when p.budget is not null then 'haute' else p.size_confidence end,
    'size_basis', case when p.budget is not null then 'budget' else p.size_basis end,
    'size_prestations', coalesce(p.size_prestations, '[]'::jsonb)
  ) end
  from public.projects p
  cross join lateral app.project_size_range(p.budget, p.size_min_cents, p.size_max_cents,
    p.parent_project_id is not null) r
  where p.id = p_project_id
$$;
revoke execute on function app.project_size_view(uuid) from public, anon, authenticated;

-- La fonction en place est complétée à côté du budget annoncé, avec le même masque (patron et
-- chef seulement, pas l'ouvrier ; migration 20261107150000) : réécrire une ancienne version
-- effacerait les ajouts des migrations suivantes.
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.artisan_request_detail(uuid)'::regprocedure);
  v_budget constant text := $a$'budget', case when r.artisan_id = app.my_manager_artisan_id() then p.budget end,$a$;
begin
  if pg_catalog.strpos(v_def, 'app.project_size_view') > 0 then
    return;
  end if;
  if (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_budget, '')))
      / pg_catalog.length(v_budget) <> 1 then
    raise exception 'artisan_request_detail : ligne « budget » introuvable';
  end if;
  v_def := pg_catalog.replace(v_def, v_budget, v_budget || $a$
    -- Taille de chantiers (ADR 0517).
    'size_min_cents', case when r.artisan_id = app.my_manager_artisan_id() then app.project_size_view(p.id) -> 'size_min_cents' end,
    'size_max_cents', case when r.artisan_id = app.my_manager_artisan_id() then app.project_size_view(p.id) -> 'size_max_cents' end,
    'size_class', case when r.artisan_id = app.my_manager_artisan_id() then app.project_size_view(p.id) -> 'size_class' end,
    'size_confidence', case when r.artisan_id = app.my_manager_artisan_id() then app.project_size_view(p.id) -> 'size_confidence' end,
    'size_basis', case when r.artisan_id = app.my_manager_artisan_id() then app.project_size_view(p.id) -> 'size_basis' end,
    'size_prestations', case when r.artisan_id = app.my_manager_artisan_id() then app.project_size_view(p.id) -> 'size_prestations' end,$a$);
  execute v_def;
end;
$do$;
