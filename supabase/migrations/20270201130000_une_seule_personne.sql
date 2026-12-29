-- F-459 (ADR 0623) : une seule personne, partout. L'assistant choisi par l'artisan (Manon, Marine, Max
-- ou Jules) porte le même nom, le même visage et la même voix à l'écrit comme au téléphone : son choix,
-- jusqu'ici lu par la page des appels seulement, est connu de toute l'entreprise, et se change même
-- sans la réponse au téléphone dans la formule.

-- Contexte de l'espace pro : la personne choisie, pour le patron comme pour son équipe (le seul réglage
-- de la secrétaire qu'un ouvrier apprend ainsi).
create or replace function public.my_team_context()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object('artisan_id', a.id, 'role', 'patron', 'suspendu', false,
       'entreprise', coalesce(a.nom_commercial, a.raison_sociale),
       'assistant', (select s.voice from public.secretary_settings s where s.artisan_id = a.id))
     from public.artisans a where a.user_id = (select auth.uid())),
    (select jsonb_build_object(
       'artisan_id', case when m.suspended_at is null then m.artisan_id end,
       'role', m.role, 'suspendu', m.suspended_at is not null,
       'entreprise', coalesce(a.nom_commercial, a.raison_sociale),
       'assistant', case when m.suspended_at is null
         then (select s.voice from public.secretary_settings s where s.artisan_id = a.id) end)
     from public.artisan_members m
     join public.artisans a on a.id = m.artisan_id
     where m.user_id = (select auth.uid()))
  )
$$;

-- Choix de l'assistant seul : le patron ou un chef d'équipe, quelle que soit la formule. Les autres
-- réglages des appels ne bougent pas.
create function public.save_assistant_voice(p_voice text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
begin
  if v_artisan is null then
    raise exception 'Réservé aux artisans' using errcode = '42501';
  end if;
  if p_voice is null or p_voice not in ('claire', 'lucie', 'marcel', 'alexandre') then
    raise exception 'Voix inconnue.' using errcode = '22023';
  end if;
  insert into public.secretary_settings (artisan_id, voice) values (v_artisan, p_voice)
  on conflict (artisan_id) do update set voice = excluded.voice, updated_at = now();
end;
$$;
revoke execute on function public.save_assistant_voice(text) from public, anon;
grant execute on function public.save_assistant_voice(text) to authenticated;
