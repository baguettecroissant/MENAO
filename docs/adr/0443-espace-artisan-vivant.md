# ADR 0443 — Espace artisan « vivant » dans l'appli (lot 101)

- Statut : accepté le 07/12/2026 (maquette lot 101 validée : « cest validé »).
- Fonctionnalité : F-245. S'appuie sur l'ADR 0405 (espace pro en mode appli), l'ADR 0423-0424
  (cache des écrans par onglet) et l'ADR 0199 (en-tête pilule).

## Contexte

L'espace artisan de l'appli était juste mais terne : des tableaux de chiffres, des icônes de
casque partout, un statut technique (« Signature · 1/5 ») au lieu de l'étape du chantier, et
aucun moment marquant quand l'argent arrive. Les données utiles (photo du chantier, métier,
budget, distance) existaient en base sans être renvoyées à l'appli.

## Décision

1. **Six étapes, six couleurs** (`ARTISAN_STAGES` dans `packages/core`) : visite, devis, signé,
   travaux, réception, clôture. La même couleur partout : liste et fiche des chantiers, accueil,
   agenda, devis. « Étape 4 sur 6 · Travaux » remplace le statut technique.
2. **Accueil « ma journée »** : le chantier du jour en grand (photo, sinon la tuile du métier),
   la journée heure par heure avec « Maintenant », les appels de la secrétaire, « À faire » en
   cartes qui défilent, l'encaissé du mois face au **mois précédent entier** avec les barres des
   huit derniers mois, puis « À surveiller » (document qui expire, niveau, dernier avis).
3. **Demandes** : trois chiffres (à traiter, plus urgente, délai moyen), cartes avec vignette,
   **anneau du délai de réponse** qui se vide et rougit sous 24 h, pastille « Nouvelle » pendant
   24 h. La fiche s'ouvre sur un bandeau photo. Les heures de l'anneau et des chiffres sont des
   heures pleines (même arrondi partout).
4. **Chantiers** : liseré et pastille de l'étape, dernière photo du fil en vignette, filtres
   comptés juste ; la fiche s'ouvre sur un bandeau photo, la frise en couleurs, la prochaine
   étape et l'échéancier en barres.
5. **Argent** : nouvel onglet « Vue d'ensemble » (encaissé du mois, barres, à venir, en attente
   de signature, dépenses et marge du mois), devis avec une couleur par état, et un **moment
   « paiement reçu »** en plein écran à l'ouverture de la notification (confettis légers,
   vibration de réussite une seule fois par paiement). **Aucun délai de versement promis** :
   Stripe le fixe.
6. **Bouton central** « Que voulez-vous faire ? » : six actions (photo, dicter un devis,
   nouveau devis, dépense, rendez-vous, bloquer un créneau), avec le chantier du jour en tête.
7. **Données** : la migration `20261207160000_boite_artisan_vivante` ajoute `budget`,
   `distance_km` et `trade_code` à `artisan_inbox()`, `trade_code` et `photo_path` (dernière
   photo du fil) à `artisan_chantiers()`. Les conditions d'accès des deux fonctions sont
   inchangées ; les photos restent dans le bucket privé, lues par URL signée.
8. **Calculs dans `packages/core`** (`artisan-live.ts`, `money-ensemble.ts`,
   `chantier-filters.ts`, `schedule-status.ts`) : étape, délai de réponse, mois face au mois
   précédent, barres, marge, journée. Montants en centimes.
9. Le cache des onglets passe en version 2 : les anciennes données gardées sur le téléphone
   n'avaient pas la nouvelle forme.

## Conséquences

- Écarts assumés avec la maquette : pas de météo (clé Météo-France attendue), pas de « vu
  n fois » ni de « signé le » sur les devis, pas de ligne « Fin prévue » sur la liste des
  chantiers, marge calculée sur les factures HT du mois (libellé « Facturé − dépenses (HT) »),
  proposition de passage limitée à 2-3 créneaux (« Proposer 3 créneaux à … »).
- L'agenda passe la secrétaire en rose : le violet est désormais la couleur des visites.
- Le titre « Mon grade MENAO » devient « Mon niveau ».
- La fonction `notify` doit être redéployée sur staging pour que la notification d'un paiement
  ouvre le moment « paiement reçu ».
