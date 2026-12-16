-- F-298, payer depuis le lien sans compte (lot 113, ADR 0491) : types de notification « virement
-- annoncé par le client » et « situation payée par carte », pour l'artisan.
-- À part, car une nouvelle valeur d'énumération ne s'utilise pas dans la migration qui la crée.
alter type public.notification_type add value 'virement_annonce';
alter type public.notification_type add value 'situation_payee';
