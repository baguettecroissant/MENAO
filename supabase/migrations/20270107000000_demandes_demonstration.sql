-- Demandes de devis ouvertes aux seuls comptes de démonstration (F-346, ADR 0530). Google et Apple
-- essaient l'application avec ces comptes : avant l'ouverture (ADR 0501), la demande s'arrêtait sur
-- la date annoncée et passait pour une fonction inachevée. Le drapeau `demo` vit dans app_metadata
-- (posé par l'équipe, ADR 0456). Rien ne change pour le public, ni pour les autres comptes.

-- ---------------------------------------------------------------------------
-- 1. Ouverture vue par la session. `app.requests_open()` reste la vraie ouverture : alertes du
--    jour J, début des essais et tâches planifiées n'en dépendent que par la date.
-- ---------------------------------------------------------------------------
create function app.requests_open_for_session()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.requests_open() or app.is_demo_session()
$$;
revoke execute on function app.requests_open_for_session() from public, anon, authenticated;

-- Le numéro d'un compte de démonstration est fictif : aucun code SMS ne peut lui parvenir.
create or replace function public.requests_opening()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'opens_at', app.requests_opens_at(),
    'open', app.requests_open_for_session(),
    'sms', app.setting_enabled('verification_sms_particulier') and not app.is_demo_session()
  )
$$;

-- ---------------------------------------------------------------------------
-- 2. Un compte de démonstration ne voit que les artisans de démonstration : il ne propose jamais
--    un vrai artisan, et n'affiche la fiche de personne d'autre.
-- ---------------------------------------------------------------------------
create or replace function app.artisan_is_visible(p_artisan_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.artisans a
    where a.id = p_artisan_id and a.status = 'valide' and a.connect_charges_enabled
      and app.artisan_subscription_active(a.id)
      and case when app.is_demo_session() then app.is_demo_account(a.user_id) else not a.masque_public end
  )
$$;

-- ---------------------------------------------------------------------------
-- 3. Verrou de la base : quel que soit le chemin, une demande de démonstration ne peut pas arriver
--    chez un vrai artisan. Les autres comptes gardent la date d'ouverture et le code SMS.
-- ---------------------------------------------------------------------------
create or replace function app.guard_new_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.phone_verified := app.phone_verified_for(new.particulier_id, new.contact_phone, new.project_id);
  if auth.uid() is null then
    return new;
  end if;
  if app.is_demo_session() then
    if not exists (
      select 1 from public.artisans a where a.id = new.artisan_id and app.is_demo_account(a.user_id)
    ) then
      raise exception 'Un compte de démonstration n''écrit qu''à un artisan de démonstration.'
        using errcode = '22023', hint = 'compte_demonstration';
    end if;
    return new;
  end if;
  if not app.requests_open() then
    raise exception 'Les demandes de travaux ouvrent le %.', app.requests_opening_label()
      using errcode = '22023', hint = 'demandes_fermees';
  end if;
  if not new.phone_verified and app.setting_enabled('verification_sms_particulier') then
    raise exception 'Confirmez d''abord votre numéro avec le code reçu par SMS.'
      using errcode = '22023', hint = 'telephone_a_verifier';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Une demande de démonstration restée sans réponse n'ouvre pas de ticket à l'équipe.
-- ---------------------------------------------------------------------------
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef('app.requests_without_answer()'::regprocedure);
  v_old constant text := 'if r.email is not null then';
begin
  if (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_old, '')))
      / pg_catalog.length(v_old) <> 1 then
    raise exception 'app.requests_without_answer : texte attendu introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_old,
    'if r.email is not null and not app.is_demo_account(r.user_id) then');
end;
$do$;
