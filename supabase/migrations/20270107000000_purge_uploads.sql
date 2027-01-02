-- F-43 (ADR 0528) : purge quotidienne des fichiers bruts abandonnés dans « uploads ». Un document
-- est déposé dès qu'il est choisi, pour être lu (ADR 0176) : si l'artisan ferme l'onglet sans
-- l'envoyer, le fichier brut (souvent une pièce d'identité ou une attestation) y reste. Supabase
-- bloque la suppression directe dans storage.objects : la base liste ces fichiers, l'Edge Function
-- purge-uploads les retire par l'API Storage.

-- Fichiers bruts déposés il y a plus de 24 heures, les plus anciens d'abord. Un fichier envoyé est
-- rangé et retiré aussitôt (process-upload, expense-inbox) : passé ce délai, il est abandonné.
create function public.stale_uploads(p_limit int default 100)
returns table (name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'uploads'
    and o.created_at < now() - interval '24 hours'
  order by o.created_at, o.id
  limit least(greatest(coalesce(p_limit, 100), 1), 1000)
$$;
revoke execute on function public.stale_uploads(int) from public, anon, authenticated;
grant execute on function public.stale_uploads(int) to service_role;

-- Appel de purge-uploads, à côté de notify (même adresse de base, même secret), seulement s'il y a
-- un fichier à retirer. Aucun nom de fichier dans l'appel : il contient l'identifiant du compte.
create function app.dispatch_uploads_purge()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.stale_uploads(1)) then
    return false;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'menao_notify_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'menao_notify_secret';
  if v_url is null or v_secret is null or v_url !~ '/notify/?$' then
    return false;
  end if;
  perform net.http_post(
    url := regexp_replace(v_url, '/notify/?$', '/purge-uploads'),
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-menao-secret', v_secret),
    timeout_milliseconds := 140000
  );
  return true;
end;
$$;
revoke execute on function app.dispatch_uploads_purge() from public, anon, authenticated;
select cron.schedule('menao-purge-uploads', '5 4 * * *', 'select app.dispatch_uploads_purge()');
