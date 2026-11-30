# ADR 0410 — Fiche chantier en mode appli

- Statut : accepté le 30/11/2026 (« go pour la fiche chantier »). Suite des ADR 0405 à 0409.
- Fonctionnalité : F-211.

## Constat

- La fiche (/pro/chantiers/[id]) fait une quinzaine de lectures : détail, devis, paiements,
  factures, journal et photos signées, réception, avis, signalement, conversation, note du client,
  créneaux… Elle s'affiche en deux vues : rendez-vous jusqu'à l'acompte, puis suivi du chantier.
- Ces lectures passent par des fonctions réservées au serveur (URL signées, agenda, auteurs du
  journal). Les réécrire pour le navigateur serait long et risqué.

## Décision

1. **Une seule « vue » de la fiche** (`chantier-view.ts`, serveur), qui reprend à l'identique les
   lectures de la page et du suivi (déplacé dans `chantier-follow-up-data.ts`).
2. **La page n'attend plus la fiche** : elle vérifie le compte, puis envoie la promesse de la vue.
   Une fiche déjà ouverte s'affiche aussitôt depuis le cache, puis prend les données fraîches.
3. **Relecture en arrière-plan par une action serveur** (`refreshChantierView`), avec les mêmes
   droits que la page (compte, RLS, place dans l'équipe). Elle se déclenche au retour sur
   l'onglet et en direct, à chaque étape du chantier, visite ou message (`chantier_events`,
   `appointments`, `messages`, déjà diffusées : aucune migration).
4. Les enregistrements faits depuis la fiche relisent toujours la page (`revalidatePath`), qui
   remplace la vue en cache.

## Conséquences

- Chaque relecture en arrière-plan coûte un appel au Worker, ce qui reste négligeable.
- Les vues (`ChantierAppointmentView`, `ArtisanFollowUpView`) sont inchangées et toujours
  partagées avec les pages d'exemple.
