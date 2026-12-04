# ADR 0432 — Récapitulatifs du soir et du dimanche de l'artisan

Date : 4 décembre 2026 · Fonctionnalité : F-234 · Complète les ADR 0033, 0183, 0237 et 0400

## Contexte

Demande du 4 décembre 2026 : un rappel le dimanche pour la semaine qui arrive et un rappel le soir
pour le lendemain. L'artisan reçoit déjà des rappels un par un (rendez-vous de la veille,
démarrage des travaux) ; il lui manque une vue d'ensemble, sans ouvrir l'agenda.

## Décision

- **Deux notifications** : `recap_demain` (chaque soir) et `recap_semaine` (le dimanche, à la
  place du récapitulatif du soir). Notification dans l'application et e-mail ; jamais de SMS.
- **Destinataires** : le patron et les chefs d'équipe non suspendus des entreprises validées.
  Chacun a ses réglages (`profiles.notification_preferences.recap` : `soir`, `semaine`, `heure`),
  activés par défaut, heure d'envoi de 17 h à 21 h (18 h par défaut, heure de Paris).
  `my_recap_preferences()` et `set_recap_preferences()` ; écran Notifications du site et de
  l'application, carte « Récapitulatifs » visible de ces seuls comptes.
- **Contenu calculé en base, sans IA** : `app.recap_events` (rendez-vous, jours de travaux,
  démarrages ; un démarrage couvert par un jour de travaux n'est pas répété) et
  `app.recap_pending` (demandes sans réponse, devis envoyés sans réponse, paiements à encaisser).
  Avec Manon (Premium, Ultimate), le nombre d'appels pris : du jour pour le soir, des sept
  derniers jours pour le dimanche. Les jours sans rien de prévu, du lundi au vendredi, sont
  calculés à l'affichage (`packages/emails`).
- **Pas de bruit** : le soir, rien si le lendemain est vide ; le dimanche, rien si rien n'est
  prévu ni n'attend. Une seule fois par jour visé (`data.jour`).
- **Envoi** : `app.enqueue_recaps()` chaque heure (`menao-recapitulatifs`), qui ne traite que les
  personnes dont c'est l'heure. Le passage à l'heure d'été ne décale rien.
- **Catégorie « rappels »** : l'e-mail se coupe avec les autres rappels, la notification reste
  dans l'espace ; l'interrupteur du récapitulatif, lui, coupe tout.
- **Données** : titre du chantier, ville, prénom du client. Ni adresse, ni téléphone, ni e-mail
  (règle 11).
- **Formules** : compris dans les trois ; ligne « Récapitulatif du soir et de la semaine » du
  comparatif (`plan_features`).

## Conséquences

- Les rappels unitaires (`rdv_rappel`, `demarrage_rappel`) restent envoyés : ils arrivent la
  veille à heure fixe et sont partagés avec les ouvriers du chantier, pas le récapitulatif.
- Les créneaux « perso / bureau » de l'agenda ne figurent pas dans le récapitulatif.
- Toute modification des textes impose de redéployer la fonction `notify`.
