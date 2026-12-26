# ADR 0487 — Évaluation de la dictée du devis (F-294)

Date : 15/12/2026 · Statut : accepté

## Contexte

La dictée multilingue (F-292, ADR 0485) est en ligne. Comme pour l'analyse des demandes et la
lecture des plans, sa qualité doit se mesurer sur des cas connus avant de l'ouvrir à tous les
artisans, et à chaque changement de consigne ou de modèle.

## Décision

- La consigne, le message et la lecture de la réponse de `quote-from-voice` sortent dans
  `quote-from-voice/voice.ts`, partagé par l'Edge Function et l'évaluation (comportement
  inchangé).
- `quote-from-voice/eval/run.ts` et `cas.json` : 24 dictées fictives (portugais, espagnol,
  italien, anglais, allemand, néerlandais, français, mélange), avec lignes, quantités, unités,
  prix (dicté, repris, à compléter ou gardé), lignes modifiées et retirées, langue et traduction
  attendues. Indicateurs suivis : cas réussis, prix inventés, références forcées.
- `--estimation` d'abord (aucun appel), puis lancement payant avec l'accord du responsable et un
  plafond de dépense. Rien n'est enregistré en base ; la transcription n'est pas notée.

## Résultat du 15/12/2026

Claude Sonnet 5.5, 2 passes : 39/40 (97,5 %), 0 prix inventé, 0 référence forcée, environ
0,14 $. Seul écart : laque brillante dictée laissée à compléter alors que la bibliothèque
contenait une laque satinée ; ce choix prudent est désormais accepté par le cas.

## Complément du 26/12/2026 (F-378, ADR 0548)

Quatre dictées ajoutées, avec des ouvrages de la bibliothèque MENAO parmi les références (24 au total). L'évaluation
payante n'a pas été relancée depuis : le résultat ci-dessus porte sur les 20 premières.
