# 0661 — Accueil des particuliers et film Pro : écrans à jour

- Date : 2026-12-31
- Statut : acceptée ; complète les ADR 0660 et 0525
- Fonctionnalité : F-501

## Contexte

L'espace des particuliers a changé d'aspect le 30 décembre ; l'accueil du site montrait encore l'ancien. Le
film de `/pro` montrait deux écrans dépassés : la demande reçue et l'argent.

## Décision

- **Les six écrans de l'accueil et celui du paiement** sont repris de l'application réelle, avec les mêmes
  personnes et les mêmes montants inventés. Aucun texte du site ne change.
- **La saisie en direct** dans le téléphone de l'accueil garde son principe : seules les mesures du champ et
  de la bande des métiers sont recalées dans `live-screen.ts`.
- **Le film** garde ses plans, sa voix, sa musique et ses sous-titres ; seules les deux scènes d'écran sont
  tournées de nouveau. Le fichier prend un nouveau nom (`menao-film-pro-4`) : les anciens restent en cache.

## Conséquences

- Un écran du particulier qui change d'aspect demande de refaire son image et, pour la recherche, ses mesures.
