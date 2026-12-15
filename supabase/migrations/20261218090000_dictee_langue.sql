-- Dictée multilingue (F-292, ADR 0485) : langue de la dictée du devis, réglée par l'entreprise.
-- null = reconnaissance automatique (par défaut) ; sinon une des langues proposées
-- (@menao/core DICTATION_LANGUAGES). Le devis reste toujours en français.
alter table public.artisan_pricing_settings
  add column dictation_language text
    check (dictation_language is null or dictation_language in ('fr', 'pt', 'es', 'it', 'en', 'de', 'nl'));

-- Patron ou chef d'équipe (mêmes droits que les autres réglages du devis) ; null = automatique.
create function public.artisan_set_dictation_language(p_language text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.library_artisan();
  v_language text := nullif(btrim(p_language), '');
begin
  if v_language is not null and v_language not in ('fr', 'pt', 'es', 'it', 'en', 'de', 'nl') then
    raise exception 'Langue non proposée.' using errcode = '22023';
  end if;
  insert into public.artisan_pricing_settings (artisan_id, dictation_language) values (v_artisan, v_language)
  on conflict (artisan_id) do update set dictation_language = excluded.dictation_language;
end;
$$;
revoke execute on function public.artisan_set_dictation_language(text) from public, anon;
grant execute on function public.artisan_set_dictation_language(text) to authenticated;
