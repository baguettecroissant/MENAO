# ADR 0630 — L'accord avant d'utiliser l'IA dans l'application

- Statut : accepté
- Date : 29 décembre 2026
- F-467. Complète les ADR 0113 et 0124.

## Contexte
- Apple demande, avant tout envoi de données personnelles à une IA tierce, de dire à qui elles vont et d'obtenir un accord (règle 5.1.2).
- L'artisan paie son abonnement sur le web. L'application ne le vend pas et ne doit pas donner l'impression de le faire (règles 3.1.1 et 3.1.3).

## Décision
- Au premier usage d'une fonction d'IA, l'application demande l'accord, avec le nom des prestataires (Anthropic et Mistral AI) et un lien vers la politique de confidentialité.
- L'accord est gardé sur le téléphone et se retire dans « Mon compte ». Un refus n'est pas gardé : la question revient à l'usage suivant.
- Sans accord, l'application reste utilisable. Un projet se décrit au clavier et ses critères se choisissent à la main (`sansIa` dans `analyze-need`).
- Sur iPhone, « Ma formule » n'affiche plus « Non compris dans votre formule ».

## Conséquences
- `analyze-need` doit être publiée avant l'application : sans elle, `sansIa` est ignoré et la description serait quand même lue.
- Le site n'est pas concerné.
