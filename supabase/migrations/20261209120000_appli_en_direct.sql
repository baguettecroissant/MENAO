-- F-263 (test de A à Z, lot 2) : l'application se met à jour en direct. Elle suit déjà
-- chantier_events, requests, appointments, chantier_work_slots et messages ; s'y ajoutent les
-- notifications (presque chaque action prévient quelqu'un), les factures et les avis. Les règles
-- d'accès (RLS) filtrent ce que chacun reçoit : ses notifications, les factures et avis de ses
-- chantiers.
do $$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_table in array array['notifications', 'invoices', 'reviews'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                     and schemaname = 'public' and tablename = v_table) then
        execute format('alter publication supabase_realtime add table public.%I', v_table);
      end if;
    end loop;
  end if;
end;
$$;

-- Même nom de l'artisan dans toutes les notifications du client (point 52) : « créneaux
-- proposés » donnait la raison sociale, les autres le nom affiché (app.artisan_display_name).
create or replace function app.appointment_proposals_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.notify(new.particulier_id, 'creneaux_proposes', jsonb_build_object(
    'request_id', new.request_id,
    'artisan', app.artisan_display_name(new.artisan_id),
    'creneaux', to_jsonb(new.slots)
  ));
  return null;
end;
$$;
revoke execute on function app.appointment_proposals_notify() from public, anon, authenticated;
