-- F-339 (ADR 0522) : inscription de démonstration, montrée par les commerciaux et l'équipe avec une
-- entreprise fictive. L'étape du contrat affiche le vrai texte en vigueur : sa lecture s'ouvre aux
-- commerciaux actifs et à l'équipe. Les contrats des artisans gardent leurs droits.
drop policy "modèles de contrat : lecture par le patron et l'administration"
  on public.subscription_contract_templates;
create policy "modèles de contrat : lecture par le patron, les commerciaux et l'équipe"
  on public.subscription_contract_templates for select to authenticated
  using (
    (select app.my_owned_artisan_id()) is not null
    or (select app.my_commercial_id()) is not null
    or (select app.is_staff())
  );

-- L'espace de démonstration s'ouvre après l'inscription, à l'équipe aussi : le barème du grade, sans
-- progression ni donnée d'artisan (ADR 0205), lui devient lisible.
create or replace function public.grade_scale()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if app.my_commercial_id() is null and not app.is_staff() then
    raise exception 'Réservé aux commerciaux et à l''équipe' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'xp', 0,
    'level', 1,
    'levels', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'level', l.level, 'xp_min', l.xp_min, 'reward', l.reward, 'reward_detail', l.reward_detail
      ) order by l.level), '[]'::jsonb)
      from public.gamification_levels l
    ),
    'objectives', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'code', g.code, 'title', g.title, 'description', g.description, 'xp', g.xp,
        'target', g.target, 'progress', 0, 'achieved_at', null
      ) order by g.position), '[]'::jsonb)
      from public.gamification_objectives g
      where g.active
    ),
    'badges', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'code', g.code, 'label', g.label, 'description', g.description, 'target', g.target,
        'progress', 0, 'unlocked_at', null, 'seen', false
      ) order by g.position), '[]'::jsonb)
      from public.badges g
      where g.active
    ),
    'claims', '[]'::jsonb
  );
end;
$$;
