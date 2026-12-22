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
