# ADR 0627 — Outils, guide et entraînement des commerciaux

- Statut : accepté
- Date : 29 décembre 2026
- F-464. Complète les ADR 0205, 0224, 0398 et 0427.

## Contexte
- Le guide était un long texte. La réponse à une objection demandait un appel à l'IA, donc du réseau et quelques secondes devant l'artisan.
- L'entraînement à voix haute n'était pas en service et coûtait 18 ¢ la minute.

## Décision
- L'entraînement à voix haute est **retiré** (site, fonction `commercial-copilot`, script Vapi). La base garde son réglage, forcé à 0 minute.
- Les objections (`objections.ts`) et les appels types (`calls.ts`) sont des **données** : une seule source pour l'écran, le guide et la consigne de l'IA. Réponse, question et preuve s'affichent sans IA ; l'IA ne sert que pour une objection inédite ou une autre formulation.
- Les appels se suivent étape par étape, prénom et code remplis. L'inscription accompagnée est une vraie liste à cocher, gardée sur l'appareil, sans aucun nom.
- L'entraînement écrit montre le fil de l'échange et les objections probables, puis la meilleure note par artisan. Le test de vente d'un candidat reste sans aide.
- La lecture des plans passe à Opus 5.6, au même prix que le 5.5 (complète l'ADR 0324).

## Conséquences
- Une réponse corrigée dans le code n'atteint l'IA qu'après la publication de `commercial-copilot`.
