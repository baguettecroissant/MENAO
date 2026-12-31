# 0659 — Un seul plan de l'espace artisan, lu par l'assistant et par les écrans

- Date : 2026-12-31
- Statut : acceptée ; remplace, dans l'ADR 0236, la consigne de tenir le guide à jour à la main
- Fonctionnalité : F-499

## Contexte

Un artisan a demandé à l'assistant où mettre son logo : il ne savait pas. Les emplacements étaient écrits à
la main dans un guide, des cartes avaient changé de nom, et la liste des écrans qu'il pouvait ouvrir était
recopiée à trois endroits (cœur, site, application).

## Décision

- **Un plan unique** : `packages/core/src/space-map.ts`. Pour chaque écran : à quoi il sert, son chemin sur
  le site et dans l'application, ses adresses, le texte de son bouton, qui y a accès, dès quelle formule. Il
  dit aussi ce qui n'existe pas, pour que l'assistant ne l'invente pas.
- **Tout le monde le lit** : l'assistant de l'espace, l'aide, les boutons du site et de l'application.
- **L'assistant donne le chemin et le bouton** qui ouvre l'écran, selon l'endroit d'où l'artisan écrit.
- **Il voit ce qui manque** : logo, paiement en ligne, présentation, photos (`readCompany`).
- **Dans l'application** : ni nom de formule, ni prix, ni écran d'achat (règle 10).
- **La CI refuse un plan périmé** (`pnpm plan:check`) : page absente du plan, adresse disparue, ou libellé
  cité entre guillemets qui n'est plus affiché. Une page qui n'est pas une destination se déclare, avec son
  explication, dans `scripts/plan-espace.mjs`.

## Conséquences

- Un écran ajouté, déplacé ou renommé impose de mettre le plan à jour dans la même PR.
- La consigne s'allonge ; elle est en cache chez Anthropic, l'effet sur le coût d'une question reste faible.
- 61 questions « où est… » s'ajoutent à l'évaluation (`--categorie=plan`).
