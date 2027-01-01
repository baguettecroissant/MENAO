-- F-511 (ADR 0670) : message à l'équipe quand l'assistante d'un artisan coûte cher dans le mois.
-- Ajouté seul : une valeur nouvelle ne s'utilise pas dans la transaction qui la crée.
alter type public.notification_type add value if not exists 'equipe_cout_assistante';
