# ADR 0626 — Conseiller en copie du message à l'assureur

- Statut : accepté
- Date : 29 décembre 2026
- F-463. Complète l'ADR 0347 (message prêt pour l'assureur).

## Contexte
- L'assureur répond souvent plusieurs jours après. L'artisan ne revient pas toujours finir son dossier.

## Décision
- Quand l'artisan s'est inscrit avec un conseiller, celui-ci est **en copie** du message, et le texte prie l'assureur de « répondre à tous ». Le conseiller reçoit l'attestation et rappelle l'artisan.
- L'artisan le voit avant d'envoyer et peut décocher la copie. Le message part toujours de sa messagerie : MENAO n'envoie rien.
- `my_signup_advisor()` rend le nom et l'adresse professionnelle du seul conseiller de l'artisan connecté, s'il est actif.

## Conséquences
- Migration `20270201160000`, essai pgTAP 295 ; même écran sur le site et dans l'application.
