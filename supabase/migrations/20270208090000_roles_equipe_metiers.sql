-- Équipe MENAO par métier (F-479, ADR 0640) : responsable commercial, marketing, comptabilité.
-- Seules, car une valeur d'enum ne s'utilise pas dans la transaction qui l'ajoute.
alter type public.app_role add value if not exists 'responsable_commercial';
alter type public.app_role add value if not exists 'marketing';
alter type public.app_role add value if not exists 'comptabilite';
