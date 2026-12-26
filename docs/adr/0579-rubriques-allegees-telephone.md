# ADR 0579 : les rubriques « Argent » et « Ma vitrine » allégées sur téléphone (F-410)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Sur téléphone, les cinq onglets d'« Argent » répétaient la même phrase et les deux mêmes boutons
(« Ajouter une dépense », « Nouveau devis ») avant leur contenu : un tiers du premier écran. Le bouton
« Ajouter une dépense » revenait une seconde fois dans la carte de la marge. Dans les listes, la
seconde ligne était coupée : « avoir de… », « Visite le 24/12 à 10h… ».

## Décision

- La phrase d'introduction ne s'affiche, sur téléphone, que sur le premier onglet de la rubrique.
- Chaque onglet ne montre que son ajout : « Nouveau devis » sur Devis et la bibliothèque, « Ajouter
  une dépense » sur Dépenses, à côté du titre. Factures et Clients ont déjà le leur dans la page. La
  vue d'ensemble garde les deux.
- Le second « Ajouter une dépense » de la vue d'ensemble disparaît, à toutes les tailles.
- Les titres et les détails des listes passent sur deux lignes sur téléphone au lieu d'être coupés.
- Un état sans aucun devis (« Refusés 0 ») ne s'affiche plus.

Rien ne change sur ordinateur, à part le doublon et les états vides.

## Conséquences

- Le contenu remonte d'une centaine de points sur les quatre onglets.
- `SectionTabs` décrit les ajouts de chaque onglet dans `phone` : un nouvel onglet doit y dire le sien.
