-- F-295, lot 112 F1 (ADR 0488) : types des avenants. À part, car une nouvelle valeur
-- d'énumération ne s'utilise pas dans la migration qui la crée.

-- Journal du chantier : avenant envoyé au client, avenant signé (sans changer l'état).
alter type public.chantier_event add value 'avenant_envoye';
alter type public.chantier_event add value 'avenant_signe';

-- Avenant reçu (au particulier), signé ou refusé (à l'artisan).
alter type public.notification_type add value 'avenant_recu';
alter type public.notification_type add value 'avenant_signe';
alter type public.notification_type add value 'avenant_refuse';
