# ADR 0564 : dans un DPGF, les postes d'abord (F-395)

- Statut : accepté
- Date : 2026-12-26

## Contexte

Le contrôle sur les plans (ADR 0556), le cahier des charges (ADR 0560) et les repères se sont ajoutés
au-dessus des postes. Sur un téléphone de 390 px, le premier poste arrivait à 1 090 px du haut, et à
plus de 2 100 px une fois les plans reliés : il fallait défiler deux écrans et demi avant de chiffrer.

## Décision

- Les pièces du dossier (plans, cahier des charges) tiennent chacune sur une ligne, côte à côte sur
  grand écran. Le dépôt des plans s'ouvre dans la page.
- La quantité mesurée sur les plans se propose **sur la ligne du poste**, avec « Prendre ». Le bloc du
  contrôle garde son résumé et le montant qui manque ; son détail (écarts, ouvrages absents, question
  à l'architecte) est replié, sauf quand on arrive de la comparaison (`#controle`).
- Sur téléphone, les repères disparaissent (la barre du bas donne déjà le total et ce qui reste à
  chiffrer) et cette barre ne montre qu'un geste : enregistrer s'il y a une modification, sinon rendre.
- La TVA de l'offre se choisit au pied du tableau, à côté du total TTC qu'elle change.
- Dans la liste, un dossier sans poste dit ce qu'il reste à faire, sans total à 0 €.

## Conséquences

Premier poste à 616 px sur téléphone (938 px avec les plans et le cahier des charges). Aucune donnée ni
règle de calcul ne change.
