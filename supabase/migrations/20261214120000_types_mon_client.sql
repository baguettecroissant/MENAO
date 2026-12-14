-- F-285, lot 111 B (ADR 0480) : types de « Mon client ». À part, car une nouvelle valeur d'énumération
-- ne s'utilise pas dans la migration qui la crée.

-- Chantier créé par l'artisan pour un client de son carnet, sans demande MENAO.
alter type public.chantier_event add value 'chantier_client';

-- E-mail au client de l'artisan, qui n'a pas de compte : devis à signer par lien, relances, signé.
alter type public.notification_type add value 'devis_client';
