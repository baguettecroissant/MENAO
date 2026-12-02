-- Relevé automatique des dépenses publicitaires chez Meta (F-225, ADR 0424).
--
-- La tour de contrôle (ADR 0420) demandait de saisir chaque jour la dépense de chaque campagne.
-- L'Edge Function `ads-sync` lit désormais la dépense et les clics chez Meta (lecture seule) et
-- les enregistre ici. Quatre pièces :
-- 1. l'identifiant de la campagne chez la régie, sur la campagne de la tour ;
-- 2. l'origine de chaque dépense (saisie à la main ou relevée chez Meta) ;
-- 3. l'état du dernier relevé, montré aux administrateurs ;
-- 4. la planification : un relevé toutes les trois heures.
--
-- Rien n'est jamais écrit chez Meta. Montants en centimes. Lecture réservée aux administrateurs.

-- ---------------------------------------------------------------------------
-- Campagne de la régie rattachée à une campagne de la tour
-- ---------------------------------------------------------------------------
alter table public.ad_campaigns
  add column regie_id text check (regie_id is null or regie_id ~ '^[0-9]{5,25}$');
-- Une campagne de la régie n'alimente qu'une campagne de la tour.
create unique index ad_campaigns_regie_idx on public.ad_campaigns (canal, regie_id)
  where regie_id is not null;

alter table public.ad_campaign_days
  add column source text not null default 'saisie' check (source in ('saisie', 'meta'));

-- ---------------------------------------------------------------------------
-- État du dernier relevé, par régie
-- ---------------------------------------------------------------------------
create table public.ad_sync_state (
  regie text primary key check (regie in ('meta')),
  statut text not null check (statut in ('ok', 'erreur', 'non_configure')),
  -- Code court de l'échec (« meta:190 », « http:502 », « devise ») : jamais le message de la régie.
  erreur text check (erreur is null or char_length(erreur) <= 40),
  -- Dernière tentative et dernier relevé réussi.
  tente_le timestamptz not null default now(),
  releve_le timestamptz,
  -- Campagnes rattachées et jours enregistrés au dernier relevé réussi.
  campagnes integer not null default 0 check (campagnes >= 0),
  jours integer not null default 0 check (jours >= 0),
  -- Campagnes de la régie sans campagne dans la tour : [{ "id": "...", "nom": "..." }].
  non_reliees jsonb not null default '[]'::jsonb check (jsonb_typeof(non_reliees) = 'array')
);

alter table public.ad_sync_state enable row level security;
revoke all on public.ad_sync_state from anon, authenticated;
grant select on public.ad_sync_state to authenticated;
create policy "ad_sync_state : lecture par les administrateurs"
  on public.ad_sync_state for select to authenticated
  using ((select app.is_admin()));

-- ---------------------------------------------------------------------------
-- Rattachement à la main (admins, journalisé)
-- ---------------------------------------------------------------------------
-- `p_regie_id` null : la campagne n'est plus relevée automatiquement.
create function public.admin_set_ad_campaign_regie(p_id uuid, p_regie_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_regie text := nullif(btrim(coalesce(p_regie_id, '')), '');
  v_canal public.acquisition_channel;
begin
  perform app.require_admin();
  select c.canal into v_canal from public.ad_campaigns c where c.id = p_id;
  if v_canal is null then
    raise exception 'Campagne introuvable.' using errcode = '22023';
  end if;
  if v_regie is not null then
    if v_canal <> 'meta' then
      raise exception 'Le relevé automatique ne concerne que les campagnes Meta.' using errcode = '22023';
    end if;
    if v_regie !~ '^[0-9]{5,25}$' then
      raise exception 'Identifiant Meta invalide : des chiffres seulement.' using errcode = '22023';
    end if;
    if exists (select 1 from public.ad_campaigns c
               where c.canal = v_canal and c.regie_id = v_regie and c.id <> p_id) then
      raise exception 'Cette campagne Meta alimente déjà une autre campagne.' using errcode = '22023';
    end if;
  end if;
  update public.ad_campaigns c set regie_id = v_regie
  where c.id = p_id and c.regie_id is distinct from v_regie;
  if found then
    perform app.audit('pub.campagne_rattachee', 'ad_campaign', p_id,
      jsonb_build_object('regie', 'meta', 'rattachee', v_regie is not null));
  end if;
end;
$$;
revoke execute on function public.admin_set_ad_campaign_regie(uuid, text) from public, anon;
grant execute on function public.admin_set_ad_campaign_regie(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Enregistrement d'un relevé (Edge Function ads-sync, clé serveur)
-- ---------------------------------------------------------------------------
-- `p_liens` : rattachements trouvés par le nom, [{ "campagne": uuid, "regie_id": "..." }].
-- `p_jours` : dépenses, [{ "campagne": uuid, "jour": "AAAA-MM-JJ", "depense": centimes, "clics": n }].
-- `p_non_reliees` : campagnes de la régie sans campagne dans la tour.
-- Un échec (`p_statut` <> 'ok') ne touche ni aux dépenses ni à la date du dernier relevé réussi.
create function public.record_ad_sync(
  p_regie text,
  p_statut text,
  p_erreur text default null,
  p_liens jsonb default '[]'::jsonb,
  p_jours jsonb default '[]'::jsonb,
  p_non_reliees jsonb default '[]'::jsonb
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_liens integer := 0;
  v_jours integer := 0;
  v_campagnes integer := 0;
begin
  if p_regie is distinct from 'meta' then
    raise exception 'Régie inconnue.' using errcode = '22023';
  end if;
  if p_statut is null or p_statut not in ('ok', 'erreur', 'non_configure') then
    raise exception 'Statut inconnu.' using errcode = '22023';
  end if;

  if p_statut <> 'ok' then
    insert into public.ad_sync_state (regie, statut, erreur, tente_le)
    values (p_regie, p_statut, left(p_erreur, 40), now())
    on conflict (regie) do update
      set statut = excluded.statut, erreur = excluded.erreur, tente_le = excluded.tente_le;
    return json_build_object('liens', 0, 'jours', 0, 'campagnes', 0);
  end if;

  -- Rattachements trouvés par le nom : seulement une campagne Meta encore libre, et un
  -- identifiant que personne n'utilise.
  with liens as (
    select distinct on (l.regie_id) l.campagne, l.regie_id
    from jsonb_to_recordset(coalesce(p_liens, '[]'::jsonb)) as l(campagne uuid, regie_id text)
    where l.regie_id ~ '^[0-9]{5,25}$'
    order by l.regie_id, l.campagne
  ),
  maj as (
    update public.ad_campaigns c set regie_id = l.regie_id
    from liens l
    where c.id = l.campagne and c.canal = 'meta' and c.regie_id is null
      and not exists (select 1 from public.ad_campaigns o
                      where o.canal = 'meta' and o.regie_id = l.regie_id)
    returning c.id
  )
  select count(*) into v_liens from maj;

  -- Dépenses : seulement pour une campagne rattachée ; le relevé remplace la saisie du jour.
  with jours as (
    select distinct on (j.campagne, j.jour) j.campagne, j.jour, j.depense, j.clics
    from jsonb_to_recordset(coalesce(p_jours, '[]'::jsonb))
      as j(campagne uuid, jour date, depense integer, clics integer)
    join public.ad_campaigns c on c.id = j.campagne and c.canal = 'meta' and c.regie_id is not null
    where j.jour between date '2026-01-01' and v_today + 1
      and j.depense between 0 and 10000000
      and (j.clics is null or j.clics between 0 and 10000000)
    order by j.campagne, j.jour
  ),
  ecrits as (
    insert into public.ad_campaign_days (campaign_id, jour, depense, clics, source, updated_by)
    select j.campagne, j.jour, j.depense, j.clics, 'meta', null from jours j
    on conflict (campaign_id, jour) do update
      set depense = excluded.depense, clics = excluded.clics, source = 'meta',
          updated_at = now(), updated_by = null
    returning campaign_id
  )
  select count(*) into v_jours from ecrits;

  select count(*) into v_campagnes
  from public.ad_campaigns c where c.canal = 'meta' and c.regie_id is not null;

  insert into public.ad_sync_state
    (regie, statut, erreur, tente_le, releve_le, campagnes, jours, non_reliees)
  values (p_regie, 'ok', null, now(), now(), v_campagnes, v_jours,
          case when jsonb_typeof(p_non_reliees) = 'array' then p_non_reliees else '[]'::jsonb end)
  on conflict (regie) do update
    set statut = 'ok', erreur = null, tente_le = excluded.tente_le,
        releve_le = excluded.releve_le, campagnes = excluded.campagnes, jours = excluded.jours,
        non_reliees = excluded.non_reliees;

  return json_build_object('liens', v_liens, 'jours', v_jours, 'campagnes', v_campagnes);
end;
$$;
revoke execute on function public.record_ad_sync(text, text, text, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.record_ad_sync(text, text, text, jsonb, jsonb, jsonb)
  to service_role;

-- ---------------------------------------------------------------------------
-- Planification : un relevé toutes les trois heures
-- ---------------------------------------------------------------------------
-- Rien n'est demandé tant qu'aucune campagne Meta n'est ouverte (avant le lancement).
create function app.request_ad_sync()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.ad_campaigns c
                 where c.canal = 'meta' and c.statut <> 'terminee') then
    return false;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'menao_notify_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'menao_notify_secret';
  if v_url is null or v_secret is null then
    return false;
  end if;
  perform net.http_post(
    url := regexp_replace(v_url, '/notify/?$', '/ads-sync'),
    body := jsonb_build_object('regie', 'meta'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-menao-secret', v_secret),
    timeout_milliseconds := 60000
  );
  return true;
end;
$$;
revoke execute on function app.request_ad_sync() from public, anon, authenticated;
select cron.schedule('menao-releve-pubs', '20 */3 * * *', 'select app.request_ad_sync()');
