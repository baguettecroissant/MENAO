# ADR 0567 : dans un DPGF tiré des plans, une surface ne se compte jamais deux fois (F-398)

- Statut : accepté
- Date : 2026-12-26

## Contexte

Le DPGF d'un dossier de plans réunit deux sources : des postes calculés d'office à partir des
revêtements de chaque pièce (« Parquet », 40,2 m²), et des ouvrages écrits sur le plan ou demandés à
« Demander à MENAO » (« Sol stratifié », pièce par pièce). Le même sol pouvait être dans les deux.
Au forfait, l'offre devient trop chère ; dans l'autre sens, un ouvrage oublié reste à la charge de
l'entreprise. Les trois mêmes sols stratifiés occupaient aussi trois lignes, avec trois prix à tenir.

Autre écart : renommer une pièce faisait perdre leur pièce à ses ouvrages, à ses symboles et à son
contour ; corriger sa surface laissait l'ancienne quantité sur les ouvrages qui la reprennent.

## Décision

- **L'ouvrage écrit l'emporte, pièce par pièce** (`packages/core/src/plan-covered.ts`). MENAO reconnaît
  dans une désignation ce qu'elle couvre : sol, ragréage, plinthes, faïence, peinture des murs ou du
  plafond, faux plafond, ponçage. Le poste calculé garde les autres pièces. « Carrelage, y compris
  ragréage et plinthes » retire les trois.
- **Le sol écrit fait foi pour ses travaux liés** : du carrelage écrit dans une chambre prévue en
  parquet appelle ragréage et plinthes de carrelage, pas des plinthes bois.
- **Même ouvrage dans plusieurs pièces : un seul poste**, ses pièces dans la désignation, le détail par
  pièce dans le calcul. Un prix déjà choisi sur l'un d'eux est gardé.
- **Un ouvrage écrit sans quantité** qui couvre le sol, le plafond ou la faïence d'une pièce mesurée
  prend cette mesure, au lieu de rester « à compléter ».
- **Quantités calculées à deux décimales** (27,13 m²), comme dans leur détail et sur un DPGF.
- **Le relevé suit les pièces** (`app.follow_plan_rooms`) : nom et surface se reportent sur les ouvrages,
  les symboles et les contours. Une quantité écrite sur le plan ou saisie par l'artisan ne bouge pas.

## Conséquences

- Un ouvrage sans pièce (« Parquet chêne, 40 m² ») s'ajoute au poste calculé : rien ne dit quelles
  pièces il couvre. L'artisan retire alors le revêtement des pièces concernées.
- Deux pièces du même nom : l'ouvrage va à celle dont il a la surface, et un renommage ne reporte rien.
- La migration peut passer avant ou après le site.

La liste des appels d'offres se range aussi par date de remise : le plus urgent d'abord.
