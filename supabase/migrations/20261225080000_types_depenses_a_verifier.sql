-- F-302, lot 115 C « Zéro saisie » (ADR 0495) : type de notification « ticket envoyé par un membre
-- de l'équipe », pour le patron. À part, car une nouvelle valeur d'énumération ne s'utilise pas dans
-- la migration qui la crée.
alter type public.notification_type add value 'ticket_envoye';
