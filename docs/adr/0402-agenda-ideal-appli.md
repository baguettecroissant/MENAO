# ADR 0402 — Agenda idéal, lot 89c : l'agenda de l'appli

- Statut : accepté. Maquette lot 89 (planches 5 à 8) validée le 29/11/2026 (« go ») ; suite
  demandée le 29/11 (« go la suite »). Décisions du 29/11 : pas d'onglet Agenda (il reste dans
  « Actions rapides › Mon agenda » et sur l'accueil) ; e-mail et notification, pas de SMS.
- Fonctionnalité : F-202. Suite des ADR 0400 (base) et 0401 (site) ; reste 89d.

## Décision

- **Deux vues**, comme demandé pour le téléphone :
  - **Jour** : bande des 7 jours avec un point de couleur par élément, flèches de semaine, glisser
    vers la gauche ou la droite pour changer de jour, résumé du jour (RDV, chantier, proposés,
    première heure), grille horaire (horaires en clair, heure actuelle en rouge) ;
  - **Mois** : grille du mois avec points, absences en orange, jours libres en vert ; toucher un
    jour affiche sa liste en dessous.
- **Fiche** en feuille qui monte du bas : itinéraire (Plans), chantier ou demande, modifier,
  retirer ; « Lecture seule » pour l'ouvrier.
- **Créer et modifier** (`/pro-agenda/nouveau`) : saisie en langage naturel tapée ou dictée (même
  `parseQuickEntry` que le site, dictée existante), type, jour, heures, durée ; visite rattachée à
  une demande, chantier sur plusieurs jours (jours travaillés), créneau perso avec lieu et
  répétition ; avertissements pendant la saisie ; « Prévenir le client » pour les jours de travaux.
  Toucher une heure libre de la grille ouvre « Nouveau » à cette heure.
- **Déplacer** : appui long sur un rendez-vous, puis toucher la nouvelle heure (ou un autre jour
  dans la bande, puis l'heure). Choix fait plutôt que le glisser au doigt : sans conflit avec le
  défilement de l'écran, et utilisable avec VoiceOver. Confirmation pour un rendez-vous client,
  puis « Annuler » comme ailleurs dans l'appli (ADR 0195).
- Mêmes calculs que le site dans le cœur (`movedItem`, `dayHeadline`, `freeDays`, `monthWeeks`),
  mêmes fonctions en base (ADR 0400, 0401). L'ancien écran de la semaine (`agenda-screen`) est
  retiré ; « Bloquer un créneau » des actions rapides reste en place.

## Conséquences

- Aucune migration ni fonction Edge. À essayer sur iPhone (Expo Go) : déplacement, dictée,
  fiche, création d'un chantier sur plusieurs jours.
