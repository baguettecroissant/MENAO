# ADR 0542 — E-mails aux couleurs du site (F-365)

- Statut : proposé (mise en service en production sur accord du propriétaire du projet)
- Date : 25 décembre 2026
- Suite de la refonte du site et des espaces (ADR 0525 à 0541). Complète l'ADR 0094.

## Contexte
Les e-mails étaient le dernier écran resté dans l'ancien style : bandeau bleu clair, logo seul. Ce sont pourtant les premiers messages lus par un artisan (bienvenue, code de connexion) et par son client (devis, rendez-vous).

## Décision
- **Un seul gabarit** pour toutes les notifications (`packages/emails/src/notification-email.tsx`), et les cinq modèles de compte de Supabase (`supabase/templates/*.html`) alignés dessus. **Aucun texte, aucun lien n'est modifié.**
- **Bandeau** : la baie du site avec le logo blanc, à l'heure de l'envoi (`skyMoment`, ADR 0535) : aube, jour, soir ou nuit. Les modèles de compte, qui ne savent pas calculer, gardent le plein jour.
- **La feuille** : titre et textes un peu plus grands (16 px, lisibles au téléphone), bouton plus large, code à six chiffres dans un encadré.
- **Le mètre** déroulé sur toute la largeur ferme la feuille, comme dans les espaces.
- **Images** dans `apps/web/public/images/email` : `bay-{dawn,day,evening,night}.jpg` (1 120 × 380, 90 à 116 Ko) et `tape.png` (23 Ko, fond transparent pour les messageries en mode sombre). `logo.png` reste en place : les e-mails déjà envoyés l'utilisent.
- **Messageries difficiles** : tableaux et styles en ligne seulement, dimensions écrites dans les balises, rien de superposé. Outlook pour Windows, qui ignore `max-width`, reçoit un tableau de 560 px que lui seul lit (notifications seulement : Supabase retire les commentaires de ses modèles). Images bloquées : le mot « MENAO » sur fond bleu clair, et tout le message.

## Mise en service
1. Le site d'abord (les images doivent répondre), puis les fonctions `notify`, `accountant-export` et `voice-assistant`, puis `node scripts/supabase-auth.mjs` pour les modèles de compte.
2. Sur la base de test, puis en production après accord.
