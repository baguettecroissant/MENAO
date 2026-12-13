# ADR 0478 — Annonce du lancement « Rendez-vous le 1er avril » (F-283, lot 110)

Date : 13/12/2026 · Statut : accepté

## Contexte
Tant que les demandes de devis sont fermées (ADR 0387), la recherche affichait « Les demandes de
devis ouvrent au printemps 2027 ». Ce message donnait l'impression d'un site inachevé.

## Décision
- Piste B du lot 110, validée : carte sombre avec les jours restants (comptés en jours du
  calendrier français, `daysUntilLaunch` dans `packages/core`, calculés dans le navigateur car les
  pages sont en cache), « Rendez-vous le 1er avril », trois promesses et « Me prévenir ».
- Date d'ouverture au public : `LAUNCH_DATE = "2027-04-01"` (`packages/core/src/launch.ts`).
- Même annonce partout où les demandes sont fermées : fenêtre de la recherche, demande préparée,
  widget des partenaires.
- « Me prévenir » réutilise la liste de l'application (`launch_alerts`,
  `subscribe_launch_alert`, ADR 0442) : aucune nouvelle table. Le bouton, avec la mention « Un seul
  e-mail, le jour de l'ouverture, puis plus rien », vaut accord pour cet e-mail
  (TODO(legal) dans `launch-actions.ts`).

## Conséquences
L'envoi du 1er avril (Brevo ou Resend) reste à faire depuis cette liste ; les adresses sont
supprimées une fois l'alerte envoyée.
