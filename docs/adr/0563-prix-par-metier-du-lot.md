# ADR 0563 : un DPGF se chiffre avec la bibliothèque du métier de chaque lot (F-394)

- Statut : accepté
- Date : 2026-12-26

## Contexte

Les prix proposés (ADR 0548) étaient cherchés dans les métiers de l'entreprise, quel que soit le
lot : le lot « Carrelage » d'un DPGF tous corps d'état ne recevait presque rien, ou le prix d'un
ouvrage voisin. Et un poste rédigé par un architecte (« …, collé au mortier-colle C2, joints de
3 mm, compris découpes ») n'était pas reconnu : ses précisions pesaient autant que l'ouvrage.

## Décision

- `lot-trades.ts` lit le métier dans le nom du lot, sinon dans le titre le plus large au-dessus du
  poste. Un lot peut en réunir plusieurs (« Plâtrerie - Peinture »).
- Sans lot ni titre qui le dise, on cherche dans les métiers de l'entreprise, puis dans celui que dit
  le poste (« Peinture acrylique sur murs »).
- Les précisions d'exécution, dites après l'ouvrage, départagent deux ouvrages sans jamais écarter
  le bon. Un autre ouvrage compris dans le poste (« compris volet roulant ») continue de compter.
- La règle reste sévère : un poste laissé « à chiffrer » vaut mieux que le prix d'un autre ouvrage.
  La source et l'ouvrage retenu sont toujours affichés.

## Mesures

Hors dépôt (`medias/bibliotheque/outils/dpgf`), avec la bibliothèque complète :

| Liste                                      | Avant    | Après    | Prix faux |
| ------------------------------------------ | -------- | -------- | --------- |
| 868 postes courts, 8 listes d'origine      | 734      | 735      | 8, connus |
| 71 postes d'architecte, liste de réglage   | 44       | 69       | 0         |
| 83 postes d'architecte, liste de contrôle  | 52       | 72       | 0         |

La seconde liste a d'abord été mesurée sans y avoir touché (57 sur 83), puis a servi à ajouter des
tournures générales : le vrai score sur un document inconnu est entre les deux.

## Conséquences

Un DPGF de tous les lots ouvre jusqu'à quinze métiers, un lot après l'autre. Le calcul de 744 postes
prend 0,3 s.
