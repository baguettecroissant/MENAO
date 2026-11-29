# ADR 0401 — Agenda idéal, lot 89b : l'écran du site

- Statut : accepté. Maquette lot 89 (planches 1 à 4) validée le 29/11/2026 (« go ») ; plan du lot
  89b validé le 29/11 (« go »), notification du client pour les jours de travaux comprise.
- Fonctionnalité : F-201. Suite de l'ADR 0400 (base, F-200) ; restent 89c (appli) et 89d (trajets,
  météo, « en route », vue équipe).

## Décision

- **Une page, quatre vues** : `/pro/agenda?vue=jour|semaine|mois|liste&date=AAAA-MM-JJ`. Les anciens
  liens (`?semaine=…&jour=…`, secrétaire, tableau de bord) ouvrent la semaine sur le jour donné.
  Calculs dans le cœur (`agenda-view.ts`) : vue et date lues de l'adresse, jours affichés,
  période précédente ou suivante, numéro de semaine ISO, barres des chantiers sur plusieurs jours,
  recherche sans accents, résumé du jour, ce qu'il faut enregistrer après un glisser-déposer.
- **Écran** (`components/agenda/board/`) : colonne de gauche (« Nouveau », mini-calendrier, calques
  à afficher retenus sur l'appareil, créneaux en attente du client, disponibilités, raccourcis),
  barre d'outils (aujourd'hui, période, vues, recherche), grille horaire (jour ou semaine : horaires
  en clair, absences rayées, barre « Journée » des chantiers, heure actuelle), mois (jours libres en
  vert, remplissage par semaine, prochain jour libre), liste sur 30 jours, fiche à droite sur grand
  écran ou en tiroir. Sur téléphone, la semaine devient une bande des jours et la grille du jour
  choisi.
- **Créer** : glisser dans la grille, « Nouveau » ou la touche N ouvrent la saisie rapide. Le texte
  libre (`parseQuickEntry`, sans IA) remplit le type, le jour, les heures, la durée et devine la
  demande ou le chantier. Une visite se rattache toujours à une demande (elle crée le chantier,
  comme « Fixer un rendez-vous ») ; un chantier se planifie sur un ou plusieurs jours (jours
  travaillés seulement) ; un créneau perso a un motif, un lieu et peut se répéter chaque semaine.
  Les avertissements existants (hors horaires, absence, conflit) s'affichent pendant la saisie.
- **Déplacer et allonger** : glisser une visite, un jour de travaux ou un créneau non répété ;
  tirer son bas pour l'allonger (pas de 15 min). Pour un rendez-vous client, une confirmation :
  la visite déplacée prévient le client par la notification existante ; pour un jour de travaux,
  « Prévenir le client » (coché par défaut) envoie `travaux_modifies` (e-mail et notification, pas
  de SMS, décision du 29/11) avec les jours à venir, un seul message tant que le précédent n'est pas
  parti (`artisan_notify_work_days`). « Annuler » reste 10 secondes après chaque déplacement.
- **Droits** : patron et chef d'équipe modifient (contrôles en base) ; l'ouvrier voit, en lecture ;
  les pages d'exemple montrent tout et n'enregistrent rien.
- L'ancien écran semaine (`agenda-screen`, `week-view`, `agenda-item-details`, `block-slot-button`)
  est retiré.

## Conséquences

- Mise en service : `db push` (migrations `20261130100000_type_travaux_modifies` et
  `20261130100100_agenda_site`), `functions deploy notify` (nouveau modèle d'e-mail).
- Tests : cœur `agenda-view`, e-mails `travaux_modifies`, pgTAP 190, bout en bout `agenda.spec`
  (créneau perso créé avec « Nouveau » et supprimé depuis sa fiche).
