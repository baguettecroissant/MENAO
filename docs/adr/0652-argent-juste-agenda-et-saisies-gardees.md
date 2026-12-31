# 0652. Un argent juste, un agenda complet, et rien de perdu en route

Date : 2026-12-31 · Statut : acceptée · Fonctionnalité : F-491

## Contexte

Trois relectures critiques (argent, chantiers et agenda, espace du particulier) ont trouvé une trentaine de défauts dans des fonctions qui existaient déjà : chiffres de l'écran « Argent » qui ne suivaient pas les règles de la base, chantiers de plus de deux mois enregistrés sur un seul jour, saisies effacées quand le réseau coupe. Aucune nouvelle fonction, aucune migration.

## Décision

- **Un seul calcul de l'argent** (`packages/core/src/money-ledger.ts`), calqué sur `app.money_month` et `app.quote_balance`, qui font foi : l'encaissé compte les factures libres et les situations réglées, un avoir se retire de la marge, le reste dû suit avenants, situations, avoirs et retenue. « Tout est à jour » ne se dit que s'il ne reste rien à recevoir.
- **Un chantier se pose en entier** (`agenda-work-days.ts`) : jours travaillés du premier au dernier, sans fériés ni congés, 120 jours au plus comme en base, par appels de soixante. Tous les jours sont contrôlés, et le jour déjà pris est nommé.
- **Une série garde son premier jour** quand on la modifie depuis l'une de ses semaines.
- **Retirer un jour de travaux se confirme**, l'avis au client se choisit, et « Annuler » le remet. Un avis qui ne part pas ne fait plus croire que l'enregistrement a échoué.
- **Une coupure de réseau est un refus ordinaire** (`reachServer`, `reachAction`) : le texte reste, l'erreur se lit, on réessaie. Une erreur d'écran garde le menu (`SpaceError`).
- **Un brouillon vit le temps de la visite** (`sessionStorage`), jamais sur le serveur ; une note interne ne revient jamais dans le message au client.
- **Une lecture ratée ne se montre plus comme une liste vide.**
- **Un devis expiré ne se signe plus** : l'action devient « Demander une nouvelle version ». Le dernier jour de validité compte encore.

## Conséquences

- Les montants affichés par l'écran « Argent » changent pour les artisans qui ont des factures libres, des situations, des avenants ou des avoirs : c'est l'ancien chiffre qui était faux.
- La base reste seule juge des plafonds et des droits ; les écrans évitent seulement de proposer ce qu'elle refuserait.

## Vu à l'écran, puis corrigé

- La saisie rapide de l'agenda (`parseQuickEntry`) lit une plage à cheval sur deux mois ou deux
  années (« du 1er mars au 28 mai »), une fin seule (« jusqu'au 20 janvier »), une longueur
  (« pendant 3 semaines », « 3 jours » en jours de semaine) et un délai (« dans 2 semaines »).
  Avant, la fin était perdue sans rien dire et le chantier tenait sur un seul jour.
- Un client du carnet, sans compte MENAO, ne se voit plus proposer « Prévenir le client » : l'écran
  dit à l'artisan de le prévenir lui-même.
- L'appli compte « il y a N jours » au calendrier de Paris, comme le site.
