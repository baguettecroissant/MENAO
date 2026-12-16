-- F-299, retenue de garantie (lot 114, ADR 0492) : paiement « retenue » (libérée un an après la
-- réception, sans nouvelle facture) et notifications : échéance proche ou atteinte (artisan),
-- réserve signalée par le client (artisan), réserve levée (particulier).
-- À part, car une nouvelle valeur d'énumération ne s'utilise pas dans la migration qui la crée.
alter type public.payment_kind add value 'retenue';
alter type public.notification_type add value 'retenue_echeance';
alter type public.notification_type add value 'retenue_reserve';
alter type public.notification_type add value 'retenue_reserve_levee';
