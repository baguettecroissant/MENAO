# ADR 0569 : trouver le prix d'un poste resté « à chiffrer » (F-400)

- Statut : accepté
- Date : 2026-12-26

## Contexte

MENAO propose d'office un prix quand un ouvrage répond exactement au poste (ADR 0548). Les autres
restent « à chiffrer » : « Douches », « Production d'eau chaude », « Générateur de chaleur ». L'artisan
devait alors ouvrir sa bibliothèque dans un autre onglet et recopier le prix.

« Surface chauffée » et « Surface climatisée », écrites par MENAO dans un DPGF tiré de plans, ne sont pas
des ouvrages : elles ne pouvaient recevoir aucun prix.

## Décision

- « Trouver un prix » s'affiche sous un poste sans prix. Le tiroir s'ouvre sur les ouvrages proches :
  ceux de l'entreprise d'abord, puis ceux de MENAO, dans le métier du lot même s'il n'est pas suivi
  (`worksNearPost`, `packages/core/src/price-finder.ts`).
- L'ordre : métier du lot, neuf avant dépannage, unité du poste, puis l'ouvrage même avant ses
  accessoires. Une recherche par mots remplace la liste.
- Plusieurs ouvrages s'additionnent, chacun avec sa quantité pour UNE unité du poste : une douche vaut
  un receveur, une paroi et une colonne.
- MENAO ne choisit pas à la place de l'artisan : un chauffe-eau de 100 L et un de 300 L ne se valent pas.
- Un prix proposé d'après un ouvrage MENAO se change par « Choisir un autre ouvrage ».
- La liste est celle de l'éditeur de devis (`ArticlePicker`) : un seul composant, les mêmes prix.
- Les deux surfaces passent dans le détail du générateur et du groupe extérieur, qu'elles aident à
  choisir.

## Conséquences

- Le prix repris devient celui de l'artisan (« manuel ») : la base ne garde pas de quels ouvrages il vient.
- Rien ne s'affiche sur les pages d'exemple publiques, qui n'ont pas de bibliothèque.
