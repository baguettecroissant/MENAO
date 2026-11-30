# ADR 0412 — Bibliothèque d'ouvrages en mode appli

- Statut : accepté le 30/11/2026 (« ensuite go Bibliothèque d'ouvrages ? »). Suite des ADR 0405
  à 0411.
- Fonctionnalité : F-213.

## Constat

- La Bibliothèque (/pro/bibliotheque) relit tout à chaque ouverture : réglages, jusqu'à
  2 000 fournitures, 2 000 ouvrages et leurs composants. S'y ajoutent les prix des factures, la
  hausse annulable et les métiers.
- Les onglets (ouvrages, fournitures), les filtres par métier et la recherche passaient par
  l'adresse. Chaque clic, et chaque recherche validée, refaisait donc toutes ces lectures sur
  le serveur.

## Décision

1. **Une seule « vue » de la page** (`library-page-view.ts`, serveur) : premier passage
   (F-147) ou bibliothèque. La page vérifie le droit « argent », puis envoie la promesse de la vue
   sans l'attendre. Une bibliothèque déjà ouverte s'affiche aussitôt depuis le cache, puis prend
   les données fraîches.
2. **Relecture au retour sur l'onglet** par l'action serveur `refreshLibraryPageView`, avec les
   mêmes droits que la page.
3. **Filtres dans le navigateur.** Les onglets, les métiers et la recherche filtrent sur place,
   et la recherche filtre dès la saisie. L'adresse suit, par `history.replaceState`, et les
   liens gardent leur adresse pour l'ouverture dans un nouvel onglet. La page d'exemple en
   profite aussi.
4. **Retour d'une action qui change la bibliothèque** (import, hausse, annulation, prix des
   factures, suppression d'un ouvrage, premier passage) : la page attend les données fraîches au
   lieu d'afficher l'ancienne liste, car le message annonce un changement. Les actions posent pour
   cela un paramètre dans l'adresse ; `hausse`, `supprime` et `depart` sont nouveaux.

## Conséquences

- La fiche d'un ouvrage, l'import, la hausse et les prix des factures restent préparés par le
  serveur : ce sont des écrans de saisie.
- Au retour sur la liste après une modification d'ouvrage, l'ancienne liste s'affiche un instant
  avant les données fraîches, comme sur les autres listes de l'espace.
- Les tests de bout en bout de la hausse attendent la nouvelle adresse (`?hausse=1`).
