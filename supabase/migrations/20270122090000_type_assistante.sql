-- Assistante personnelle (F-422, ADR 0590) : type de notification, à part car une nouvelle valeur
-- ne s'utilise pas dans la migration qui la crée.
-- - « assistante_rappel » : un rappel demandé à l'assistante arrive à l'heure dite.
alter type public.notification_type add value if not exists 'assistante_rappel';
