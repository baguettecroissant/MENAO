-- Espace pro en mode appli, lot R1 (F-206, ADR 0405) : tout ce que chaque page de l'espace pro lit
-- sur le compte, en un seul aller-retour au lieu de quatre à la suite (place dans l'équipe, fiche,
-- charte, profil, abonnement, documents surveillés, absences à venir).
create function public.pro_space_context(p_charter_version text, p_engagement_version text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_team jsonb := public.my_team_context();
  v_artisan uuid := nullif(v_team ->> 'artisan_id', '')::uuid;
  v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  if v_team is null then
    return null;
  end if;
  return jsonb_build_object(
    'equipe', v_team,
    'artisan', (
      select jsonb_build_object(
        'id', a.id, 'status', a.status, 'suspension_reason', a.suspension_reason,
        'radiation_reason', a.radiation_reason, 'connect_charges_enabled', a.connect_charges_enabled,
        'paused', a.paused, 'available_from', a.available_from,
        'examples_hidden_at', a.examples_hidden_at)
      from public.artisans a where a.id = v_artisan
    ),
    -- Charte et engagement en vigueur signés : l'affaire du patron, ses membres n'ont rien à signer.
    'charte', v_team ->> 'role' <> 'patron' or exists (
      select 1 from public.artisan_charter_acceptances c
      where c.artisan_id = v_artisan and c.version = p_charter_version
        and c.engagement_version = p_engagement_version
    ),
    'profil', (
      select jsonb_build_object('first_name', p.first_name, 'last_name', p.last_name,
        'avatar_path', p.avatar_path)
      from public.profiles p where p.user_id = (select auth.uid())
    ),
    'abonnement', (
      select jsonb_build_object('status', s.status, 'past_due_since', s.past_due_since)
      from public.subscriptions s where s.artisan_id = v_artisan
    ),
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object('type', d.type, 'status', d.status, 'date_fin', d.date_fin))
      from public.artisan_documents d
      where d.artisan_id = v_artisan and d.status in ('valide', 'en_attente')
    ), '[]'::jsonb),
    'absences', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'starts_on', x.starts_on, 'ends_on', x.ends_on,
        'label', x.label) order by x.starts_on)
      from public.artisan_absences x
      where x.artisan_id = v_artisan and x.ends_on >= v_today
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.pro_space_context(text, text) from public, anon;
grant execute on function public.pro_space_context(text, text) to authenticated;

-- Mises à jour poussées en direct dans l'agenda (lot R1) : visites, jours de travaux, créneaux.
-- Les règles d'accès (RLS) filtrent ce que chacun reçoit.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                   and schemaname = 'public' and tablename = 'appointments') then
      alter publication supabase_realtime add table public.appointments;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                   and schemaname = 'public' and tablename = 'chantier_work_slots') then
      alter publication supabase_realtime add table public.chantier_work_slots;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                   and schemaname = 'public' and tablename = 'artisan_blocked_slots') then
      alter publication supabase_realtime add table public.artisan_blocked_slots;
    end if;
  end if;
end;
$$;
