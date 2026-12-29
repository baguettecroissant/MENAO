# ADR 0632 — Se rendre indisponible depuis la vue Mois

- Statut : accepté
- Date : 29 décembre 2026
- F-469. Complète les ADR 0612 et 0613.

## Contexte
- Une absence ne se déclarait que dans « Mes disponibilités », avec deux dates à saisir. L'artisan regarde son mois : c'est là qu'il veut bloquer des jours.

## Décision
- Vue Mois, site et application : on choisit des jours, puis « Me rendre indisponible ». Sur ordinateur, glisser sur plusieurs jours suffit ; sur téléphone, « Bloquer ce jour », puis toucher les autres.
- Journée entière : une absence par suite de jours. Matin ou après-midi : un créneau bloqué par jour, aux horaires de l'artisan.
- Un jour absent se libère de la même façon : l'absence qui le couvre est retirée ou coupée en deux, motif gardé.
- « Annuler » après chaque geste. Les rendez-vous déjà pris ne bougent pas, et leur nombre est dit avant d'enregistrer.
- Mêmes fonctions de base qu'avant, sans migration. La règle est dans `packages/core` (`agenda-days-off.ts`) : au premier refus, ce qui vient d'être fait est défait.

## Conséquences
- Un enregistrement fait plusieurs appels : une coupure de connexion au milieu peut laisser une partie faite. L'agenda est relu aussitôt et montre l'état réel.
- Les pages d'exemple montrent le mois sans ce choix, comme les autres ajouts.
