-- F-296, lot 112 F2 (ADR 0489) : types de la suite de l'avenant. À part, car une nouvelle valeur
-- d'énumération ne s'utilise pas dans la migration qui la crée.

-- Acompte demandé à la signature d'un avenant : paiement et facture d'acompte de l'avenant.
alter type public.payment_kind add value 'acompte_avenant';
alter type public.invoice_kind add value 'acompte_avenant';
