# ADR 0589 : la liste des fournitures sort du devis signé (F-421)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Un devis signé dit déjà tout ce qu'il faut acheter : chaque ligne vient d'un ouvrage, et chaque
ouvrage connaît ses fournitures, ses chutes et son temps. L'artisan refaisait pourtant ce compte à la
main avant d'appeler son fournisseur. Et un devis tiré d'un DPGF perdait le lien avec l'ouvrage dont
venait son prix : ni marge, ni fournitures.

## Décision

1. **`purchaseList` (`packages/core/src/purchase-list.ts`)** réunit la même fourniture de toutes les
   lignes, chutes comprises, et arrondit au-dessus une seule fois, à la fin. Un avenant signé en
   moins retire sa part. Les options non retenues n'y sont pas.
2. **D'où vient l'ouvrage d'une ligne** (`lib/artisan/line-works.ts`) : l'ouvrage de l'entreprise,
   puis celui de MENAO dont vient le prix. À défaut, pour un prix tapé à la main, l'ouvrage MENAO qui
   ressemble, marqué « À vérifier ». Le mémoire technique lit ses temps par la même fonction.
3. **Une ligne inconnue est dite inconnue.** Elle est listée à part, jamais devinée ni oubliée.
4. **La liste part sans aucun prix** (message ou fichier Excel, colonne « Prix unitaire HT » vide) :
   c'est au fournisseur de donner les siens, et l'artisan ne montre ni ses achats ni sa marge.
5. **Un seul endroit par dossier** : l'onglet « Argent » d'un chantier signé, et « Rendre le DPGF »
   d'un appel d'offres chiffré. Rien n'est lu avant l'ouverture. Réservé à ceux qui voient l'argent
   de l'entreprise (droit `money`).
6. **Un devis tiré d'un DPGF garde l'ouvrage et son coût** quand le prix vient de la bibliothèque de
   l'entreprise et que l'unité est la même. « Tout effacer » du brouillon de MENAO laisse ces lignes.
7. Dans un fichier CSV, un nom qui commence comme une formule est rendu à du texte.

## Conséquences

- Aucune migration, aucun appel à l'IA, aucune dépendance.
- La note « déjà en stock » reste sur l'appareil : elle ne suit pas l'artisan de son ordinateur à son
  téléphone.
- Ce qui se loue ou s'évacue (étais, benne, décharge) est rangé à part, hors de la liste envoyée et de
  son total. Les autres frais d'un ouvrage de l'entreprise n'y figurent pas.
- Le total est une estimation : prix d'achat de l'artisan quand il est connu, sinon milieu de la
  fourchette publique.
