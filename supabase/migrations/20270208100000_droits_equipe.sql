-- Droits de l'équipe MENAO et file « À traiter » (F-479, ADR 0640).
--
-- Cinq rôles : direction (admin), relation clients (support), responsable commercial, marketing et
-- comptabilité. Pour chaque rubrique de l'administration, un niveau (0 rien, 1 voir, 2 agir), et
-- cinq gestes graves réglés à part. La direction change ces droits d'un clic ; la base les applique
-- à chaque lecture et à chaque action, double authentification exigée.

-- ---------------------------------------------------------------- rôles et droits
create or replace function app.team_roles()
returns public.app_role[]
language sql
immutable
set search_path = ''
as $$
  select array['admin', 'support', 'responsable_commercial', 'marketing', 'comptabilite', 'verification']::public.app_role[]
$$;

create table public.team_rights (
  role public.app_role not null,
  key text not null check (key in ('artisans', 'clients', 'croissance', 'commerciaux', 'argent', 'reglages',
    'dossiers', 'litiges', 'retrait', 'comptes', 'banque')),
  level smallint not null check (level between 0 and 2),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  primary key (role, key),
  -- La direction peut tout : ses droits ne s'écrivent pas, donc ne se perdent pas.
  constraint team_rights_role check (role::text in ('support', 'responsable_commercial', 'marketing', 'comptabilite', 'verification')),
  -- Un geste grave est permis ou non.
  constraint team_rights_geste check (key not in ('dossiers', 'litiges', 'retrait', 'comptes', 'banque') or level in (0, 2))
);
comment on table public.team_rights is
  'Droits de l''équipe MENAO par rôle et par rubrique (ADR 0640) : 0 rien, 1 voir, 2 agir.';
alter table public.team_rights enable row level security;
revoke all on public.team_rights from public, anon, authenticated;
grant select on public.team_rights to authenticated;

insert into public.team_rights (role, key, level)
select r.role::public.app_role, k.key, coalesce((r.droits ->> k.key)::smallint, 0)
from (values
  ('support', '{"artisans":2,"clients":2,"dossiers":2,"litiges":2}'::jsonb),
  ('responsable_commercial', '{"artisans":1,"croissance":1,"commerciaux":2}'),
  ('marketing', '{"croissance":2}'),
  ('comptabilite', '{"commerciaux":1,"argent":2,"banque":2}'),
  ('verification', '{"artisans":2,"dossiers":2}')
) as r (role, droits)
cross join unnest(array['artisans', 'clients', 'croissance', 'commerciaux', 'argent', 'reglages',
  'dossiers', 'litiges', 'retrait', 'comptes', 'banque']) as k (key);

/** Niveau d'un rôle pour un droit, sans regarder la session (alertes de l'équipe). */
create or replace function app.role_level(p_role public.app_role, p_key text)
returns smallint
language sql
stable security definer
set search_path = ''
as $$
  select case when p_role = 'admin' then 2::smallint
    else coalesce((select t.level from public.team_rights t where t.role = p_role and t.key = p_key), 0::smallint) end
$$;

/** Membre de l'équipe MENAO, en double authentification. */
create or replace function app.is_team()
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select coalesce(app.jwt_role() = any (app.team_roles()) and (auth.jwt() ->> 'aal') = 'aal2', false)
$$;

/** Le plus haut niveau du membre connecté parmi ces droits ; 0 hors de l'équipe. */
create or replace function app.team_level(variadic p_keys text[])
returns smallint
language sql
stable security definer
set search_path = ''
as $$
  select case
    when not app.is_team() then 0::smallint
    when app.jwt_role() = 'admin' then 2::smallint
    else coalesce((select max(t.level) from public.team_rights t
                   where t.role = app.jwt_role() and t.key = any (p_keys)), 0::smallint)
  end
$$;

create or replace function app.can_view(variadic p_keys text[])
returns boolean language sql stable security definer set search_path = ''
as $$ select app.team_level(variadic p_keys) >= 1 $$;

create or replace function app.can_act(variadic p_keys text[])
returns boolean language sql stable security definer set search_path = ''
as $$ select app.team_level(variadic p_keys) >= 2 $$;

create or replace function app.require_view(variadic p_keys text[])
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not app.can_view(variadic p_keys) then
    raise exception 'Votre accès n''ouvre pas cette rubrique.' using errcode = '42501';
  end if;
end;
$$;

create or replace function app.require_act(variadic p_keys text[])
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not app.can_act(variadic p_keys) then
    raise exception 'Votre accès ne permet pas cette action.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function app.role_level(public.app_role, text) from public, anon, authenticated;
grant execute on function app.is_team(), app.team_level(text[]), app.can_view(text[]), app.can_act(text[]),
  app.require_view(text[]), app.require_act(text[]), app.team_roles() to authenticated, anon, service_role;

create policy "team_rights : lecture de ses droits, ou de tous par la direction"
on public.team_rights for select to authenticated
using ((select app.is_admin()) or ((select app.is_team()) and role = (select app.jwt_role())));

-- Anciennes gardes : l'équipe « relation » est maintenant celle qui voit les clients, l'équipe
-- « vérification » celle qui voit les artisans. Double authentification exigée partout.
create or replace function app.is_staff()
returns boolean language sql stable set search_path = ''
as $$ select app.can_view('clients') $$;

create or replace function app.is_verifier()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.can_view('artisans') $$;

/** Change un droit (direction seule). Prend effet tout de suite, sans reconnexion. */
create or replace function public.admin_set_team_right(p_role public.app_role, p_key text, p_level integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old smallint;
begin
  perform app.require_admin();
  select t.level into v_old from public.team_rights t where t.role = p_role and t.key = p_key for update;
  if not found then
    raise exception 'Droit inconnu.' using errcode = '22023';
  end if;
  if p_level is null or p_level not between 0 and 2
    or (p_level = 1 and p_key in ('dossiers', 'litiges', 'retrait', 'comptes', 'banque')) then
    raise exception 'Niveau inconnu.' using errcode = '22023';
  end if;
  if v_old = p_level then
    return;
  end if;
  update public.team_rights set level = p_level, updated_at = now(), updated_by = (select auth.uid())
  where role = p_role and key = p_key;
  perform app.audit('equipe.droit', 'compte', null,
    jsonb_build_object('role', p_role, 'droit', p_key, 'niveau', p_level, 'ancien_niveau', v_old));
end;
$$;
revoke all on function public.admin_set_team_right(public.app_role, text, integer) from public, anon;
grant execute on function public.admin_set_team_right(public.app_role, text, integer) to authenticated;

-- ---------------------------------------------------------------- gardes des fonctions
-- Chaque fonction jusqu'ici réservée à l'admin (ou au support) reçoit le droit de sa rubrique :
-- « voir » pour une lecture, « agir » pour une écriture. Liste explicite ; une fonction absente ou
-- déjà sans garde arrête la migration. Celles qui ne sont pas citées restent à la direction.
do $gardes$
declare
  r record;
  f record;
  v_def text;
  v_new text;
  v_keys text;
  v_found integer;
begin
  for r in
    select x.mode, x.keys, unnest(string_to_array(regexp_replace(btrim(x.fonctions), '\s+', ' ', 'g'), ' ')) as nom
    from (values
      -- Clients
      ('act', 'clients', 'admin_moderate_message admin_moderate_review staff_mark_ticket_junk
        staff_review_held_requests staff_set_ticket_status staff_take_ticket staff_decide_request_report
        staff_send_selection'),
      ('act', 'litiges', 'admin_close_dispute'),
      ('view', 'clients,artisans', 'admin_user_account admin_user_emails'),
      ('act', 'comptes', 'admin_erase_account admin_log_account_action admin_reactivate_account admin_suspend_account'),
      -- Artisans
      ('view', 'artisans', 'admin_artisan_activity admin_artisan_menao_score admin_secretary_pilots team_call_list
        admin_new_artisans'),
      ('act', 'artisans', 'team_help_action'),
      ('act', 'dossiers', 'admin_complete_spot_check admin_decide_artisan admin_draw_spot_checks admin_review_document
        admin_verify_certification'),
      ('act', 'retrait', 'admin_radiate_artisan admin_reactivate_artisan admin_suspend_artisan'),
      ('view', 'artisans,commerciaux', 'admin_artisan_prepared_signup admin_artisan_referral'),
      ('view', 'artisans,croissance', 'admin_lead_targets'),
      ('act', 'artisans,croissance', 'admin_set_lead_target'),
      -- Croissance
      ('view', 'croissance', 'admin_control_tower admin_job_size_stats admin_launch_coverage admin_launch_figures
        admin_launch_accounts admin_market admin_acquisition_codes'),
      ('act', 'croissance', 'admin_save_acquisition_code admin_save_ad_campaign admin_save_ad_spend
        admin_set_ad_campaign_regie admin_copy_launch_tasks admin_delete_launch_member admin_delete_launch_task
        admin_import_launch_plan admin_save_launch_member admin_save_launch_settings admin_save_launch_task
        launch_set_task_status'),
      -- Commerciaux
      ('view', 'commerciaux,croissance', 'admin_commercial_pace admin_prospect_coverage admin_prospects_summary'),
      ('view', 'commerciaux,argent', 'admin_commercials admin_commercial_statement admin_commercial_statements
        admin_commercial_bonuses_to_pay admin_partners'),
      ('view', 'commerciaux', 'admin_candidate_test_context admin_commercial_coach admin_commercial_demo
        admin_commercial_detail admin_commercial_funnel admin_commercials_dashboard admin_commercials_onboarding
        admin_hot_contacts admin_partner_funnel admin_referral_summary admin_referrals commercial_current_challenge'),
      ('act', 'commerciaux', 'admin_add_commercial_zone admin_cancel_commercial_bonus admin_cancel_partner_commission
        admin_cancel_recruitment_meeting admin_cancel_referral admin_clear_commission_review
        admin_commercial_code_available admin_create_challenge admin_end_challenge admin_cv_deletions_done
        admin_decline_candidate admin_delete_announcement admin_publish_announcement admin_import_prospects
        admin_register_commercial admin_renew_partner_dashboard admin_rotate_commercial_demo admin_save_candidate_test
        admin_save_commercial_alert_settings admin_save_commercial_coach_settings admin_save_pace_settings
        admin_save_partner admin_save_partner_page admin_send_candidate_demo admin_set_commercial_contract
        admin_set_commercial_demo admin_set_commercial_pace admin_set_commercial_phone admin_set_commercial_status
        admin_set_commercial_zone admin_transfer_prospects'),
      -- Argent
      ('view', 'argent', 'admin_payment_counts admin_payment_summary admin_payments admin_subscription_counts
        admin_subscription_summary admin_subscriptions admin_plan_usage admin_voice_usage'),
      ('act', 'argent', 'admin_mark_commercial_bonuses_paid admin_mark_commercial_invoice_paid
        admin_mark_commissions_paid admin_grant_voice_minutes admin_menao_invoice_refuse admin_menao_invoice_retry'),
      ('view', 'argent,reglages', 'admin_einvoice_connections admin_einvoice_emissions'),
      ('act', 'argent,reglages', 'admin_einvoice_retry'),
      -- Réglages (l'équipe et ses droits restent à la direction)
      ('view', 'reglages', 'admin_ai_summary admin_audit_counts admin_audit_log admin_webhook_counts
        admin_webhook_events admin_references admin_test_accounts'),
      ('act', 'reglages', 'admin_add_reference admin_move_reference admin_rename_reference admin_set_reference_active
        admin_save_help_settings admin_save_reception_settings admin_save_request_settings admin_set_platform_setting
        admin_set_google_reviews admin_create_test_code admin_disable_test_code admin_delete_test_account
        admin_save_commercial_bonus_settings admin_save_partner_settings')
    ) as x (mode, keys, fonctions)
  loop
    v_keys := (select string_agg(quote_literal(k), ', ') from unnest(string_to_array(r.keys, ',')) as k);
    v_found := 0;
    for f in
      select p.oid from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = r.nom
    loop
      v_def := pg_catalog.pg_get_functiondef(f.oid);
      v_new := regexp_replace(v_def, 'app\.require_(admin|staff|verifier)\(\)',
        format('app.require_%s(%s)', r.mode, v_keys), 'g');
      v_new := regexp_replace(v_new, 'app\.is_(admin|staff|verifier)\(\)',
        format('app.can_%s(%s)', r.mode, v_keys), 'g');
      if v_new = v_def then
        raise exception 'Garde introuvable dans public.%', r.nom;
      end if;
      execute v_new;
      v_found := v_found + 1;
    end loop;
    if v_found = 0 then
      raise exception 'Fonction absente : public.%', r.nom;
    end if;
  end loop;
end;
$gardes$;

/** Remplace un passage exact d'une fonction, ou arrête la migration. */
create function pg_temp.remplacer_equipe(p_fonction regprocedure, p_ancien text, p_nouveau text)
returns void language plpgsql as $$
declare
  v_def text := pg_catalog.pg_get_functiondef(p_fonction);
begin
  if position(p_ancien in v_def) = 0 then
    raise exception 'Passage introuvable dans % : %', p_fonction, p_ancien;
  end if;
  execute replace(v_def, p_ancien, p_nouveau);
end;
$$;

select
  -- Répondre à un message : seulement qui peut agir sur les clients.
  pg_temp.remplacer_equipe('public.add_ticket_message(uuid, text)',
    'v_staff boolean := app.is_staff();', 'v_staff boolean := app.can_act(''clients'');'),
  -- L'IBAN d'un conseiller : le droit « coordonnées bancaires ».
  pg_temp.remplacer_equipe('public.admin_commercial_statements(date)',
    '''iban'', bi.iban', '''iban'', case when app.can_act(''banque'') then bi.iban end'),
  -- Tout membre de l'équipe peut être sur le planning du lancement.
  pg_temp.remplacer_equipe('app.my_launch_member_id()',
    '(app.jwt_role()::text = ''admin'' and app.is_admin())', 'app.is_team()'),
  -- « En direct » : chacun voit ce qui touche ses rubriques.
  pg_temp.remplacer_equipe('public.admin_activity(integer, integer, text[])',
    'if not app.is_admin() then', 'if not app.is_team() then'),
  pg_temp.remplacer_equipe('public.admin_activity(integer, integer, text[])',
    'where p_kinds is null or f.what = any (p_kinds)',
    'where (p_kinds is null or f.what = any (p_kinds))
    and case
      when f.what in (''dossier_envoye'', ''dossier_decision'') then (select app.can_view(''artisans''))
      when f.what = ''abonnement'' then (select app.can_view(''artisans'', ''argent''))
      when f.what in (''recherche'', ''demande_envoyee'') then (select app.can_view(''clients'', ''croissance''))
      else (select app.can_view(''clients''))
    end'),
  -- Listes des rôles de l'équipe.
  pg_temp.remplacer_equipe('app.staff_target(uuid)',
    'v_role not in (''admin'', ''support'', ''verification'')', 'not v_role = any (app.team_roles()::text[])'),
  pg_temp.remplacer_equipe('app.admin_account_target(uuid)',
    'v_role in (''admin'', ''support'', ''verification'')', 'v_role = any (app.team_roles())'),
  pg_temp.remplacer_equipe('public.admin_set_staff_role(uuid, public.app_role)',
    'p_role not in (''admin'', ''support'', ''verification'')', 'not p_role = any (app.team_roles())'),
  pg_temp.remplacer_equipe('public.admin_set_staff_role(uuid, public.app_role)',
    'Accès invalide : admin, support ou vérification.', 'Rôle inconnu.'),
  pg_temp.remplacer_equipe('public.admin_record_staff_invite(uuid, public.app_role)',
    'p_role not in (''admin'', ''support'', ''verification'')', 'not p_role = any (app.team_roles())'),
  pg_temp.remplacer_equipe('public.admin_record_staff_invite(uuid, public.app_role)',
    'Rôle invalide : admin, support ou vérification.', 'Rôle inconnu.'),
  pg_temp.remplacer_equipe('public.admin_staff_members()',
    'u.raw_app_meta_data ->> ''role'' in (''admin'', ''support'', ''verification'')',
    'u.raw_app_meta_data ->> ''role'' = any (app.team_roles()::text[])'),
  pg_temp.remplacer_equipe('public.admin_staff_members()',
    'order by case u.raw_app_meta_data ->> ''role'' when ''admin'' then 0 when ''verification'' then 1 else 2 end',
    'order by array_position(app.team_roles()::text[], u.raw_app_meta_data ->> ''role'')'),
  -- Alertes : ceux dont les droits couvrent la rubrique.
  pg_temp.remplacer_equipe('app.artisans_notify_submission()',
    'p.role in (''admin'', ''verification'')', 'p.role = any (app.team_roles()) and app.role_level(p.role, ''dossiers'') > 0'),
  pg_temp.remplacer_equipe('app.notify_overdue_tickets()',
    'p.role in (''admin'', ''support'')', 'p.role = any (app.team_roles()) and app.role_level(p.role, ''clients'') > 0'),
  pg_temp.remplacer_equipe('app.commercial_candidates_notify_team()',
    'p.role = ''admin''', 'p.role = any (app.team_roles()) and app.role_level(p.role, ''commerciaux'') > 1'),
  pg_temp.remplacer_equipe('app.remind_expiring_documents(date)',
    'p.role = ''admin''', 'p.role = any (app.team_roles()) and app.role_level(p.role, ''dossiers'') > 0');

create or replace function app.admin_role_matches(p_filter text, p_role public.app_role)
returns boolean language sql immutable set search_path = ''
as $$
  select case coalesce(p_filter, 'tous')
    when 'particuliers' then p_role = 'particulier'
    when 'artisans' then p_role in ('artisan', 'artisan_en_attente')
    when 'equipe' then p_role = any (app.team_roles())
    else true
  end
$$;

-- Demandes d'aide et rappels : ceux qui suivent les artisans ; les messages : ceux qui suivent les clients.
do $alertes$
declare
  r record;
  v_def text;
begin
  for r in select p.oid, p.proname from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where (n.nspname, p.proname) in (('public', 'request_help'), ('app', 'send_camille_recap'), ('app', 'tickets_notify_team'))
  loop
    v_def := pg_catalog.pg_get_functiondef(r.oid);
    if position('p.role in (''admin'', ''support'')' in v_def) = 0 then
      raise exception 'Alerte introuvable dans %', r.proname;
    end if;
    if r.proname = 'tickets_notify_team' then
      -- Le premier envoi est celui des rappels (« rappel_pro »), le second celui des messages.
      v_def := regexp_replace(v_def, 'p\.role in \(''admin'', ''support''\)',
        'p.role = any (app.team_roles()) and app.role_level(p.role, ''artisans'') > 1');
      v_def := replace(v_def, 'p.role in (''admin'', ''support'')',
        'p.role = any (app.team_roles()) and app.role_level(p.role, ''clients'') > 0');
    else
      v_def := replace(v_def, 'p.role in (''admin'', ''support'')',
        'p.role = any (app.team_roles()) and app.role_level(p.role, ''artisans'') > 1');
    end if;
    execute v_def;
  end loop;
end;
$alertes$;

-- ---------------------------------------------------------------- politiques de lecture
do $politiques$
declare
  r record;
  p record;
  v_using text;
  v_check text;
  v_expr text;
  v_found integer;
begin
  for r in
    select x.garde, x.expr, unnest(string_to_array(regexp_replace(btrim(x.tables), '\s+', ' ', 'g'), ' ')) as cible
    from (values
      ('admin', 'app.can_view(''croissance'')', 'acquisition_code_attributions acquisition_codes ad_campaign_attributions
        ad_campaign_days ad_campaigns ad_sync_state launch_alerts launch_members launch_settings launch_targets
        launch_tasks'),
      ('admin', 'app.can_view(''artisans'', ''croissance'')', 'artisan_lead_targets'),
      ('admin', 'app.can_view(''commerciaux'')', 'candidate_cv_deletions commercial_alert_settings
        commercial_announcement_reads commercial_announcements commercial_appointments commercial_attributions
        commercial_bonus_settings commercial_candidates commercial_challenges commercial_coach_settings
        commercial_coach_usage commercial_formation_results commercial_hot_contacts commercial_onboarding
        commercial_trainings commercial_weekly_tips partner_attributions partner_settings prepared_signups
        prospect_briefs prospect_follows prospect_reports prospects recruitment_meetings'),
      ('admin', 'app.can_view(''commerciaux'', ''argent'')', 'commercial_bonuses commercial_invoices commercial_statements
        commercials partner_commissions partners'),
      ('admin', 'app.can_act(''banque'')', 'commercial_billing'),
      ('admin', 'app.can_view(''artisans'', ''commerciaux'')', 'artisan_referral_codes artisan_referrals'),
      ('admin', 'app.can_view(''artisans'')', 'artisan_reviews'),
      ('admin', 'app.can_view(''artisans'', ''argent'')', 'artisan_free_months subscription_contracts
        subscription_term_acceptances subscriptions'),
      ('admin', 'app.can_view(''reglages'')', 'ai_runs audit_logs test_codes'),
      ('admin', 'app.can_act(''dossiers'')', 'artisan_documents'),
      ('verifier', 'app.can_act(''dossiers'')', 'artisan_documents'),
      ('staff', 'app.can_act(''banque'')', 'artisan_bank_details'),
      -- Un litige se règle en sachant ce qui a été payé : la relation clients garde cette lecture.
      ('staff', 'app.can_view(''argent'', ''litiges'')', 'payments invoice_payments'),
      ('staff', 'app.can_view(''argent'')', 'menao_einvoice_account menao_invoices_in
        menao_invoices_out'),
      ('staff', 'app.can_view(''argent'', ''reglages'')', 'einvoice_connections einvoice_emissions einvoice_reports'),
      ('staff', 'app.can_view(''artisans'')', 'help_requests help_settings secretary_line_checks secretary_transfers
        secretary_sms secretary_spam_calls artisan_scores voice_usage voice_credits'),
      ('staff', 'app.can_act(''artisans'')', 'secretary_numbers'),
      ('staff', 'app.is_team()', 'platform_settings reception_settings trades work_types')
    ) as x (garde, expr, tables)
  loop
    v_found := 0;
    for p in
      select policyname, cmd, qual, with_check from pg_catalog.pg_policies
      where schemaname = 'public' and tablename = r.cible
        and coalesce(qual, '') || coalesce(with_check, '') like '%app.is_' || r.garde || '()%'
    loop
      -- Écrire demande le niveau « agir ».
      v_expr := case when p.cmd in ('INSERT', 'UPDATE', 'DELETE') then replace(r.expr, 'app.can_view(', 'app.can_act(')
        else r.expr end;
      v_using := replace(p.qual, 'app.is_' || r.garde || '()', v_expr);
      v_check := replace(p.with_check, 'app.is_' || r.garde || '()', v_expr);
      execute format('alter policy %I on public.%I', p.policyname, r.cible)
        || coalesce(' using (' || regexp_replace(v_using, '\) AS is_(admin|staff|verifier)', ')', 'g') || ')', '')
        || coalesce(' with check (' || regexp_replace(v_check, '\) AS is_(admin|staff|verifier)', ')', 'g') || ')', '');
      v_found := v_found + 1;
    end loop;
    if v_found = 0 then
      raise exception 'Politique introuvable : % (%)', r.cible, r.garde;
    end if;
  end loop;

  -- Fichiers privés, par casier.
  for r in
    select * from (values
      ('artisan-documents', 'app.can_act(''dossiers'')', 'app.can_act(''dossiers'')', 2),
      ('subscription-contracts', 'app.can_view(''artisans'', ''argent'')', '', 1),
      ('candidate-cvs', 'app.can_view(''commerciaux'')', 'app.can_act(''commerciaux'')', 2),
      ('commercial-documents', 'app.can_view(''commerciaux'', ''argent'')', '', 1),
      ('menao-einvoices', 'app.can_view(''argent'')', '', 1)
    ) as x (casier, voir, agir, combien)
  loop
    v_found := 0;
    for p in
      select policyname, cmd, qual, with_check from pg_catalog.pg_policies
      where schemaname = 'storage' and tablename = 'objects'
        and qual like '%''' || r.casier || '''::text%'
        and qual ~ 'app\.is_(admin|staff|verifier)\(\)'
    loop
      v_expr := case when p.cmd = 'SELECT' then r.voir else r.agir end;
      v_using := regexp_replace(p.qual, 'app\.is_(admin|staff|verifier)\(\)( AS is_(admin|staff|verifier))?', v_expr, 'g');
      execute format('alter policy %I on storage.objects using (%s)', p.policyname, v_using);
      v_found := v_found + 1;
    end loop;
    if v_found <> r.combien then
      raise exception 'Casier % : % politiques au lieu de %', r.casier, v_found, r.combien;
    end if;
  end loop;
end;
$politiques$;

alter policy "help_notes : lecture par l'équipe" on public.help_notes
  using ((select app.can_view('artisans')));
alter policy "help_notes : ajout par l'équipe, en son nom" on public.help_notes
  with check ((select app.can_act('artisans')) and author_id = (select auth.uid()));
alter policy "ticket_notes : ajout par l'équipe, en son nom" on public.ticket_notes
  with check ((select app.can_act('clients')) and author_id = (select auth.uid()));
-- Les noms de l'équipe, pour toute l'équipe ; ceux des artisans, pour qui suit les artisans.
alter policy "profiles : lecture par la vérification (artisans et équipe)" on public.profiles
  using (
    ((select app.is_team()) and role = any (app.team_roles()))
    or ((select app.can_view('artisans'))
      and exists (select 1 from public.artisans a where a.user_id = profiles.user_id))
  );

-- ---------------------------------------------------------------- « À traiter »
-- Qui s'occupe d'un élément qui n'a pas déjà son responsable (tickets et demandes d'aide ont le leur).
create table public.team_task_claims (
  kind text not null check (kind in ('dossier', 'document', 'assurance', 'controle', 'demande',
    'abonnement', 'paiement', 'commission', 'candidat')),
  ref_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (kind, ref_id)
);
create index team_task_claims_user_id_idx on public.team_task_claims (user_id);
comment on table public.team_task_claims is '« Je m''en occupe » de la file « À traiter » (ADR 0640).';
alter table public.team_task_claims enable row level security;
revoke all on public.team_task_claims from public, anon, authenticated;
grant select on public.team_task_claims to authenticated;
create policy "team_task_claims : lecture par l'équipe"
on public.team_task_claims for select to authenticated
using ((select app.is_team()));

/** Famille d'un ticket : un onglet de « À traiter ». */
create or replace function app.ticket_family(p_type public.ticket_type)
returns text language sql immutable set search_path = ''
as $$
  select case
    when p_type::text in ('litige', 'avis', 'message', 'expertise', 'reserves') then 'litiges'
    when p_type::text in ('demande_sans_reponse', 'demande_signalee', 'particulier_a_verifier', 'faux_particulier') then 'demandes'
    when p_type::text in ('rappel_pro', 'accompagnement') then 'appels'
    else 'messages'
  end
$$;

/** Tout ce qu'il y a à faire et que le membre connecté a le droit de faire. */
create or replace function app.team_task_rows()
returns table (
  kind text, id uuid, family text, who text, place text, amount_cents bigint,
  received_at timestamptz, due_at timestamptz, owner_id uuid, data jsonb
)
language sql
stable security definer
set search_path = ''
as $$
  with droits as (
    -- Chacun ne reçoit que ce qu'il peut faire : le droit d'agir, pas seulement de voir.
    select app.can_act('clients') as clients, app.can_act('artisans') as artisans,
      app.can_act('dossiers') as dossiers, app.can_act('argent') as argent, app.can_act('commerciaux') as commerciaux,
      app.can_act('reglages') as reglages, (now() at time zone 'Europe/Paris')::date as jour
  )
  -- Messages, litiges, signalements, rappels
  select 'ticket', t.id, f.family,
    coalesce(nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
      case when t.type = 'rappel_pro' then substring(t.message from 'Prénom : ([^\n]+)') end, t.contact_email),
    coalesce(p.ville_nom, c.ville_nom,
      case when t.type = 'rappel_pro' then substring(t.message from 'Commune : ([^\n]+)') end),
    null::bigint, t.created_at, t.due_at, t.handled_by,
    jsonb_build_object('type', t.type, 'objet', t.subject, 'chantier', c.title,
      'metier', case when t.type = 'rappel_pro' then substring(t.message from 'Métier : ([^\n]+)') end)
  from droits d
  cross join public.tickets t
  cross join lateral (select app.ticket_family(t.type) as family) f
  left join public.profiles pr on pr.user_id = t.user_id
  left join public.chantiers c on c.id = t.chantier_id
  left join public.projects p on p.id = t.project_id
  where t.status <> 'resolu'
    and case when f.family = 'appels' then d.artisans else d.clients end
  union all
  -- Aide demandée pendant l'inscription
  select 'aide', q.id, 'appels', coalesce(a.nom_commercial, a.raison_sociale, a.siret), a.adresse_commune,
    null, q.created_at, q.due_at, q.handled_by,
    jsonb_build_object('artisan_id', a.id, 'etape', q.step, 'moyen', q.channel, 'metier', m.label)
  from droits d
  cross join public.help_requests q
  join public.artisans a on a.id = q.artisan_id
  left join lateral (select tr.label from public.artisan_trades at join public.trades tr on tr.code = at.trade_code
    where at.artisan_id = a.id order by tr.label limit 1) m on true
  where d.artisans and q.status = 'ouverte' and (q.hidden_until is null or q.hidden_until <= now())
    and not (q.auto_close and q.wished_at is null and app.signup_step_passed(q.artisan_id, q.step))
  union all
  -- Dossiers à vérifier, sous 48 heures
  select 'dossier', a.id, 'dossiers', coalesce(a.nom_commercial, a.raison_sociale, a.siret), a.adresse_commune,
    null, coalesce(a.submitted_at, a.created_at), coalesce(a.submitted_at, a.created_at) + interval '48 hours',
    cl.user_id, jsonb_build_object('artisan_id', a.id, 'metier', m.label)
  from droits d
  cross join public.artisans a
  left join public.team_task_claims cl on cl.kind = 'dossier' and cl.ref_id = a.id
  left join lateral (select tr.label from public.artisan_trades at join public.trades tr on tr.code = at.trade_code
    where at.artisan_id = a.id order by tr.label limit 1) m on true
  where d.dossiers and a.status = 'en_verification'
  union all
  -- Documents renouvelés par un artisan déjà validé
  select 'document', doc.id, 'dossiers', coalesce(a.nom_commercial, a.raison_sociale, a.siret), a.adresse_commune,
    null, doc.created_at, doc.created_at + interval '48 hours', cl.user_id,
    jsonb_build_object('artisan_id', a.id, 'document', doc.type)
  from droits d
  cross join public.artisan_documents doc
  join public.artisans a on a.id = doc.artisan_id
  left join public.team_task_claims cl on cl.kind = 'document' and cl.ref_id = doc.id
  where d.dossiers and doc.status = 'en_attente' and a.status in ('valide', 'suspendu')
  union all
  -- Assurances qui expirent sous 7 jours, sans nouvelle attestation
  select 'assurance', doc.id, 'dossiers', coalesce(a.nom_commercial, a.raison_sociale, a.siret), a.adresse_commune,
    null, (doc.date_fin - 7)::timestamp at time zone 'Europe/Paris',
    (doc.date_fin + 1)::timestamp at time zone 'Europe/Paris', cl.user_id,
    jsonb_build_object('artisan_id', a.id, 'document', doc.type, 'date_fin', doc.date_fin)
  from droits d
  cross join public.artisan_documents doc
  join public.artisans a on a.id = doc.artisan_id
  left join public.team_task_claims cl on cl.kind = 'assurance' and cl.ref_id = doc.id
  where d.dossiers and doc.status = 'valide' and doc.type in ('decennale', 'rc_pro')
    and doc.date_fin <= d.jour + 7 and a.status in ('valide', 'suspendu')
    and not exists (select 1 from public.artisan_documents n
      where n.artisan_id = doc.artisan_id and n.type = doc.type and n.status = 'en_attente')
  union all
  -- Contrôles tirés au sort ce mois-ci
  select 'controle', sc.id, 'dossiers', coalesce(a.nom_commercial, a.raison_sociale, a.siret), a.adresse_commune,
    null, sc.drawn_at, (sc.period + interval '1 month')::timestamp at time zone 'Europe/Paris', cl.user_id,
    jsonb_build_object('artisan_id', a.id)
  from droits d
  cross join public.artisan_spot_checks sc
  join public.artisans a on a.id = sc.artisan_id
  left join public.team_task_claims cl on cl.kind = 'controle' and cl.ref_id = sc.id
  where d.dossiers and sc.result is null and sc.period = date_trunc('month', d.jour)::date
  union all
  -- Demandes sans réponse qui expirent sous 12 heures, une ligne par projet
  select 'demande', p.id, 'demandes', nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''), p.ville_nom,
    null, p.created_at, r.fin, cl.user_id,
    jsonb_build_object('metier', tr.label, 'artisans', r.nombre)
  from droits d
  cross join (
    select x.project_id, min(x.expires_at) as fin, count(*) as nombre from public.requests x
    where x.status = 'envoyee' and x.expires_at > now() and x.expires_at <= now() + interval '12 hours'
    group by x.project_id
  ) r
  join public.projects p on p.id = r.project_id
  left join public.trades tr on tr.code = p.trade_code
  left join public.profiles pr on pr.user_id = p.user_id
  left join public.team_task_claims cl on cl.kind = 'demande' and cl.ref_id = p.id
  where d.clients
    -- Déjà suivie par un ticket « sans réponse » : une seule ligne.
    and not exists (select 1 from public.tickets t where t.project_id = p.id
      and t.type = 'demande_sans_reponse' and t.status <> 'resolu')
  union all
  -- Abonnements impayés
  select 'abonnement', s.id, 'argent', coalesce(a.nom_commercial, a.raison_sociale, a.siret), a.adresse_commune,
    pl.prix_mensuel_ht_centimes::bigint, coalesce(s.past_due_since, s.updated_at), null, cl.user_id,
    jsonb_build_object('artisan_id', a.id, 'formule', s.plan_code)
  from droits d
  cross join public.subscriptions s
  join public.artisans a on a.id = s.artisan_id
  left join public.plans pl on pl.code = s.plan_code
  left join public.team_task_claims cl on cl.kind = 'abonnement' and cl.ref_id = s.id
  where d.argent and s.status in ('past_due', 'unpaid')
  union all
  -- Paiements de chantier échoués depuis 7 jours (MENAO n'encaisse rien : aider l'artisan et son client)
  select 'paiement', pa.id, 'argent', coalesce(a.nom_commercial, a.raison_sociale, a.siret), c.ville_nom,
    pa.amount_cents, pa.updated_at, null, cl.user_id,
    jsonb_build_object('artisan_id', a.id, 'chantier_id', c.id, 'chantier', c.title)
  from droits d
  cross join public.payments pa
  join public.artisans a on a.id = pa.artisan_id
  left join public.chantiers c on c.id = pa.chantier_id
  left join public.team_task_claims cl on cl.kind = 'paiement' and cl.ref_id = pa.id
  where d.argent and pa.status = 'echoue' and pa.updated_at >= now() - interval '7 days'
  union all
  -- Commissions de partenaires retenues pour vérification
  select 'commission', pc.id, 'argent', pn.nom, null, pc.amount_cents::bigint, pc.created_at, null, cl.user_id,
    jsonb_build_object('partenaire_id', pn.id, 'nature', pc.kind, 'motif', pc.review_reason)
  from droits d
  cross join public.partner_commissions pc
  join public.partners pn on pn.id = pc.partner_id
  left join public.team_task_claims cl on cl.kind = 'commission' and cl.ref_id = pc.id
  where d.argent and pc.review_reason is not null and pc.status in ('en_attente', 'validee')
  union all
  -- Candidatures de conseillers
  select 'candidat', ca.id, 'candidats', btrim(concat_ws(' ', ca.first_name, ca.last_name)), ca.sector, null,
    ca.created_at, coalesce(ca.last_contact_at, ca.created_at) + interval '72 hours', cl.user_id,
    jsonb_build_object('etape', ca.stage, 'score', ca.test_score)
  from droits d
  cross join public.commercial_candidates ca
  left join public.team_task_claims cl on cl.kind = 'candidat' and cl.ref_id = ca.id
  where d.commerciaux and ca.stage in ('nouveau', 'a_appeler', 'entretien')
  union all
  -- Notifications Stripe ou DocuSeal bloquées
  select 'notification', '00000000-0000-4000-8000-000000000000'::uuid, 'technique', null, null, null,
    min(w.received_at), null, null, jsonb_build_object('nombre', count(*))
  from droits d
  cross join public.webhook_events w
  where d.reglages and w.processed_at is null
    and app.webhook_event_state(w.processed_at, w.failures, w.received_at) in ('en_echec', 'bloquee')
  having count(*) > 0
$$;
revoke all on function app.team_task_rows() from public, anon, authenticated;

/** La file « À traiter », la plus pressée d'abord, avec le nom de la personne qui s'en occupe. */
create or replace function public.team_tasks()
returns jsonb
language plpgsql
stable security definer
set search_path = ''
as $$
begin
  if not app.is_team() then
    raise exception 'Réservé à l''équipe MENAO' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'kind', r.kind, 'id', r.id, 'family', r.family, 'who', r.who, 'place', r.place,
      'amount_cents', r.amount_cents, 'received_at', r.received_at, 'due_at', r.due_at,
      'owner', coalesce(nullif(btrim(o.first_name), ''), app.team_member_name(r.owner_id)),
      'mine', coalesce(r.owner_id = (select auth.uid()), false),
      'data', r.data
    ) order by r.due_at nulls last, r.received_at)
    from (select * from app.team_task_rows() x order by x.due_at nulls last, x.received_at limit 500) r
    left join public.profiles o on o.user_id = r.owner_id
  ), '[]'::jsonb);
end;
$$;

/** Le nombre d'éléments, pour la pastille du menu. */
create or replace function public.team_task_count()
returns integer
language plpgsql
stable security definer
set search_path = ''
as $$
begin
  if not app.is_team() then
    raise exception 'Réservé à l''équipe MENAO' using errcode = '42501';
  end if;
  return (select count(*)::integer from app.team_task_rows());
end;
$$;

/** « Je m'en occupe » (ou je laisse la main) ; reprendre à quelqu'un d'autre est permis. */
create or replace function public.team_take_task(p_kind text, p_id uuid, p_take boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
begin
  if not app.is_team() then
    raise exception 'Réservé à l''équipe MENAO' using errcode = '42501';
  end if;
  -- La file ne contient que ce que le membre peut faire.
  if p_kind = 'notification'
    or not exists (select 1 from app.team_task_rows() r where r.kind = p_kind and r.id = p_id) then
    raise exception 'C''est déjà réglé.' using errcode = '22023';
  end if;

  if p_kind = 'ticket' then
    update public.tickets set
      handled_by = case when p_take then v_me end,
      status = case when p_take and status = 'ouvert' then 'en_cours'::public.ticket_status else status end
    where id = p_id;
  elsif p_kind = 'aide' then
    update public.help_requests set handled_by = case when p_take then v_me end where id = p_id;
  elsif p_take then
    insert into public.team_task_claims (kind, ref_id, user_id) values (p_kind, p_id, v_me)
    on conflict (kind, ref_id) do update set user_id = excluded.user_id, created_at = now();
  else
    delete from public.team_task_claims where kind = p_kind and ref_id = p_id;
  end if;
end;
$$;

revoke all on function public.team_tasks(), public.team_task_count(), public.team_take_task(text, uuid, boolean)
  from public, anon;
grant execute on function public.team_tasks(), public.team_task_count(), public.team_take_task(text, uuid, boolean)
  to authenticated;
