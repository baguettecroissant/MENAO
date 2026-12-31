-- Alertes de virement (F-498, ADR 0658) : valeurs d'énumération, à part car une nouvelle valeur ne
-- s'utilise pas dans la migration qui la crée.
alter type public.notification_type add value if not exists 'virement_parti';
alter type public.notification_type add value if not exists 'virement_arrive';
alter type public.notification_type add value if not exists 'virement_refuse';
