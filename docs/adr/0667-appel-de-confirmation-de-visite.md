# ADR 0667 — Appel de confirmation d'une visite, sur un geste de l'artisan (F-508)

Date : 1er janvier 2027. Statut : accepté.

## Contexte

La formule Ultimate annonce des rappels de rendez-vous « par appel et SMS ». Le rappel de la veille par
e-mail et SMS existe (F-333) ; l'appel n'existait pas.

Depuis le 1er janvier 2023, un système automatisé ne peut pas appeler depuis un numéro géographique,
mobile ou en 09 ordinaire : il faut un numéro « polyvalent vérifié » (plan de numérotation, décision
Arcep 2022-1583). La même décision (7.1.3) ne considère pas comme automatisés les appels émis un par un,
sans parallélisation possible et sur la commande explicite d'une personne pour chaque appel.

## Décision

1. **Un geste, un appel.** Dans la fiche d'une visite, « Faire appeler par Manon » lance un seul appel.
   Rien ne part tout seul et l'assistante écrite n'a pas d'outil pour appeler. Des appels automatiques
   la veille demanderaient d'abord un numéro vérifié.
2. **Règles en base** (`visit_call_start`) : formule Ultimate, patron ou chef d'équipe, visite dans les
   sept jours, de 9 h à 19 h hors dimanches et jours fériés, un appel à la fois par entreprise, deux par
   jour et par visite, compteur du mois commun avec les SMS (300).
3. **Consigne fermée** : l'assistante demande si l'horaire convient, note « confirme », « à décaler » avec
   les disponibilités, ou « autre ». Elle ne donne ni prix ni nouvel horaire. Elle se présente comme
   « assistante vocale » et dit qu'elle est une intelligence artificielle si on le lui demande.
   `TODO(legal)` : formulation exacte à faire relire (règlement européen sur l'IA, article 50).
4. **Ne plus être appelé** : sur simple demande du client, son numéro est refusé pour cette entreprise
   (empreinte seulement, jamais le numéro).
5. **Client qui rappelle** : le numéro appelant est celui de MENAO. Pendant sept jours, un client appelé
   qui rappelle ce numéro tombe sur la secrétaire de la bonne entreprise.
6. **Données** : ni son ni conversation gardés. Le numéro est effacé après sept jours, l'appel après
   douze mois. Le numéro et l'auteur de l'appel ne sont pas lisibles depuis l'application.
7. **Assistante transitoire** : toute la configuration part avec l'appel. Rien à régler chez Vapi.

## Conséquences

- La réponse du client s'écrit au même endroit que celle du rappel de la veille
  (`appointments.client_confirmation`) ; une demande de report prévient l'artisan.
- Le compteur des SMS compte aussi les appels ; un appel coûte plus qu'un SMS à MENAO.
- Une fonction dédiée (`visit-call`) : `voice-assistant`, qui répond aux clients, n'est pas modifiée.
