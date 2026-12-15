-- F-297, finitions du lot 112 F2 (ADR 0490) : type de notification « acompte de l'avenant reçu ».
-- À part, car une nouvelle valeur d'énumération ne s'utilise pas dans la migration qui la crée.
alter type public.notification_type add value 'acompte_avenant_paye';
