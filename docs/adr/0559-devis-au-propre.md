# ADR 0559 : un devis qui commence par quatre gestes, un DPGF repris lot par lot (F-390)

Date : 26/12/2026. Statut : accepté. Complète les ADR 0289, 0476 et 0492.

## Contexte

« Reprendre un DPGF » occupait une grande carte au milieu du devis, avec une liste et un bouton, même
pour un artisan qui n'en a qu'un. La retenue de garantie, rare, avait sa carte et son interrupteur sur
chaque devis. Et un DPGF repris perdait ses lots : ils arrivaient dans la description de chaque ligne.

## Décision

- **Quatre gestes pour remplir un devis**, même taille, même ligne : dicter, mes articles, modèles et
  anciens devis, reprendre un DPGF. Le dernier n'apparaît que si un appel d'offres a au moins un prix.
- **Un toucher suffit** : choisir l'appel d'offres dans la liste reprend ses postes ; « Annuler » revient
  en arrière.
- **Chaque lot du DPGF devient une partie du devis** (`tenderQuoteLines`), avec son sous-total. Une
  désignation trop longue pour une ligne reste entière dans la description.
- **Remise, note et retenue de garantie** sont trois liens dans une seule carte ; ils s'ouvrent quand ils
  servent.

## Conséquences

- La règle de reprise reste dans `packages/core`, avec ses essais.
- Un devis compte 200 lignes au plus : au-delà, le nombre de postes laissés de côté est dit, comme avant.
- Aucune migration.
