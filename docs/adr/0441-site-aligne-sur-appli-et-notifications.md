# ADR 0441 — Espace particulier du site aligné sur l'appli, notifications par pages

- Statut : accepté le 07/12/2026 (« fais la PR pour aligner le site », « l'écran des
  notifications, il n'y avait pas de pagination »).
- Fonctionnalité : F-242. Reprend sur le site les règles de l'ADR 0439 (appli).

## Contexte

Les onze retouches de l'espace particulier faites dans l'appli (ADR 0439) n'étaient pas toutes
sur le site. Un rendez-vous fixé sur un chantier commencé n'y apparaissait pas, et « Mes
artisans » proposait « Redemander un devis » pendant un chantier en cours. Le centre de
notifications affichait jusqu'à 50 notifications d'un seul bloc, sans suite possible.

## Décision

1. **Mêmes règles que l'appli** :
   - prochain passage par `upcomingIntervention` (carte et fiche) ;
   - jauge en quatre étapes dans la fiche, à la place de la frise ;
   - « Voir N autres choses à faire » au-delà de trois (la liste se déplie) ;
   - « Noter {artisan} » sur un chantier clôturé sans avis (onglet « Terminés », « Mes artisans ») ;
   - « Mes artisans » : « Redemander un devis » une fois le chantier terminé, sinon « Voir le
     chantier » ; la note en étoiles (score sur 100 converti, `reviewStars`), jamais « 98 / 5 » ;
   - « Rendez-vous à choisir » : nom du projet au-dessus des créneaux ; une demande acceptée
     rappelle qu'un créneau attend un choix ;
   - demandes en attente : le sujet en titre, le métier sur la ligne de la ville, le délai en jours
     au-delà de 24 h, le téléphone au format « 06 12 34 56 78 » ;
   - liste des conversations datée comme une messagerie (`formatListDate`) ;
   - « Mes documents » sans pastille de type ; titres sans coupure après un trait d'union
     (`keepHyphens`).
2. **Le signalement d'un message reste un lien visible** sur le site : plus sûr au regard du
   TODO(legal) de l'ADR 0439 (DSA, article 16).
3. **Notifications par pages** : 20 à l'ouverture, rangées en « Aujourd'hui », « Hier », « Cette
   semaine », « Plus tôt » (`notificationGroups`), puis « Afficher les notifications plus
   anciennes » ajoute les 20 suivantes. `my_notifications` reçoit un curseur (date et identifiant
   de la dernière notification affichée) ; sans curseur, le résultat est le même qu'avant.

## Conséquences

- Migration `20261207120000_notifications_par_pages.sql` (fonction remplacée, mêmes droits) et
  test pgTAP `202_notifications_par_pages`. L'appli appelle toujours `my_notifications` avec la
  seule limite : rien ne change pour elle.
- La page suivante en échec affiche un message au lieu d'une fin de liste.
- Appli (F-243, 07/12/2026) : même liste par pages dans le centre de notifications (20 à la
  fois, mêmes quatre groupes, même bouton). Le repère suit la dernière ligne reçue, même quand
  elle est masquée dans l'appli (paiement de l'abonnement, règle 10). Les pages plus anciennes
  restent au retour sur l'écran et sont oubliées quand on tire la liste vers le bas.
