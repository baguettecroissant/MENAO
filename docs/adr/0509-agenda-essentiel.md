# 0509 — Agenda essentiel (lot 2 de la refonte de l'espace artisan, F-323)

Date : 19/12/2026 · Statut : accepté (plan de la refonte validé, carte blanche pour le lot 2)

## Contexte

La carte de l'agenda (site et appli) a relevé des manques sur le terrain : impossible de fixer
la visite d'un client du carnet (chantier « Mes clients », ADR 0480), un créneau répété ne se
supprimait qu'en entier, la fiche d'un rendez-vous n'avait ni « Appeler » ni « Écrire » (sauf
pour un appel de la secrétaire, sur le site), l'appli gardait un second formulaire « Bloquer un
créneau » en double du formulaire de l'agenda, sans bouton « Aujourd'hui », avec des cibles
petites et des jours de la semaine écrits dans le code.

## Décision

- **Jour retiré d'une série** : colonne `artisan_blocked_slots.skipped_dates date[]` et
  `skip_artisan_blocked_slot_day(id, jour)` (le jour doit tomber sur la série). Les occurrences
  sautent ces jours partout : `app.blocked_slot_occurrences` (abonnement .ics, secrétaire),
  `agendaItemsFrom` et l'assistant (`packages/core`). Fiche : « Supprimer ce jour » à côté de
  « Supprimer la série ».
- **Visite d'un client du carnet** : `artisan_plan_client_visit(chantier, jour, heure, durée)`,
  seulement pour un chantier d'origine « client » encore en `rdv_planifie` et sans visite
  prévue ; rien n'est envoyé (le client n'est pas sur MENAO). Ensuite la visite se déplace comme
  les autres. Dans le formulaire, ces chantiers rejoignent la liste « Demande ou client »
  (identifiant préfixé `CLIENT_VISIT_PREFIX`).
- **Fiche du rendez-vous** : « Appeler » (téléphone du client, lu avec les droits de la fiche du
  chantier, ou de l'appelant pour la secrétaire) et « Écrire » (conversation du chantier, chantiers
  MENAO seulement), lus à l'ouverture ; rien sur les pages d'exemple.
- **Un seul formulaire** : la tuile « Bloquer un créneau » de l'appli est retirée (« Rendez-vous »
  ouvre le formulaire de l'agenda, choix « Perso ») ; l'ancienne adresse `/pro-agenda/bloquer`
  redirige vers ce formulaire.
- **Appli** : bouton « Aujourd'hui » (vues Jour et Mois), flèches de 44 points, blocs courts de
  28 points avec zone de toucher élargie ; initiales des jours dans les textes (site et appli).

## Conséquences

- L'annulation d'une visite depuis l'agenda n'est pas ajoutée : elle reste sur la fiche du
  chantier (lot 6, agenda avancé).
- Les textes et fonctions de l'ancien écran « Bloquer » de l'appli restent jusqu'au grand
  rangement (lot 5).
