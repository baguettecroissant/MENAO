# ADR 0628 — Une fiche disparue ne sort plus l'artisan de son espace

- Statut : accepté
- Date : 29 décembre 2026
- F-465. Complète les ADR 0413 et 0590.

## Contexte
- L'assistante annule un devis à la demande de l'artisan : l'éditeur ouvert se relit, ne trouve plus rien et affichait la page 404 du site public.

## Décision
- Un écran dont la fiche n'existe plus ramène à **sa liste**, avec un message court (`Gone`, `GoneNotice`). L'espace, le menu et la discussion restent en place ; « Précédent » ne ramène pas à la fiche disparue.
- Une page du serveur introuvable dans `/pro` s'affiche dans l'espace (`not-found.tsx`), pas sur la page du site.
