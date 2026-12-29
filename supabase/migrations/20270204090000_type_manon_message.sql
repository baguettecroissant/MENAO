-- Manon, cerveau de l'artisan (F-472, ADR 0635) : type de notification, à part car une nouvelle
-- valeur ne s'utilise pas dans la migration qui la crée.
-- - « assistante_message » : point du matin, point du soir, longue mission terminée.
alter type public.notification_type add value if not exists 'assistante_message';
