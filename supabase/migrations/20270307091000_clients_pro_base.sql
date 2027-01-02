-- F-517 : les clients professionnels (SIREN, TVA, adresse de facturation) sont compris dans toutes
-- les formules, Base comprise. Ils étaient réservés à Premium et Ultimate depuis F-285 (ADR 0480).
update public.plans
set limites = jsonb_set(limites, '{agents,clients_pro}', 'true')
where code = 'base';
