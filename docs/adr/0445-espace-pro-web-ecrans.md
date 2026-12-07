# ADR 0445 — Espace pro sur le site : les écrans restants (lot 103)

- Statut : accepté le 07/12/2026 (maquette lot 103 validée : « cest validé, code-le »).
- Fonctionnalité : F-247. Prolonge l'ADR 0444 (lot 102) sur les écrans qui n'avaient pas été
  repris : appels d'offres, Ma vitrine (fiche, avis, niveau), Mon profil, Secrétaire et Agenda.

## Contexte

Après le lot 102, l'accueil, les demandes, les chantiers et l'argent parlaient le langage de
l'appli (étapes en couleur, cartes, anneaux). Les autres écrans de l'espace pro gardaient
l'ancienne présentation : listes en lignes, tableaux nus, longues colonnes de rubriques, agenda
aux couleurs du lot 89 (visite bleue, chantier vert, Manon violette), chantiers de plusieurs
jours en colonnes étroites remplies de « Clim… ».

## Décision

1. **Appels d'offres** : liste en cartes (état en couleur, jours avant la remise en anneau,
   avancement du chiffrage, lots, total HT), chiffres et filtres par état en tête ; fiche avec
   en-tête commun (`TenderHeader` : maître d'œuvre, remise et compte à rebours, origine du DPGF),
   bandeau de chiffres, navigation par lot, filtres « À chiffrer » et « Écarts », sous-total du
   lot et barre du bas collante (total, enregistrer, rendre le DPGF). Nouveau DPGF : choix de
   l'origine en deux tuiles avant le formulaire. Calculs dans `packages/core`
   (`tender-board.ts` : `tenderDaysLeft`, `tenderListFigures`, `tenderLotProgress`,
   `tenderCardProgress`), testés.
2. **Ma fiche** : quatre chiffres (fiche complète, note, réponse, Score MENAO), grand aperçu de
   la fiche publique avec bannière, partage et conseils à droite ; détail du Score MENAO en
   barres. Le Score MENAO quitte « Mon niveau » pour vivre sur « Ma fiche ».
3. **Avis** : trois chiffres, filtres en pastilles, avis en cartes (initiales colorées, chantier
   réceptionné avec sa photo signée, liseré rouge tant qu'il attend une réponse), note des clients
   par critère à droite.
4. **Mon niveau** : bandeau doré comme l'appli (anneau du niveau, points, cinq paliers,
   récompense suivante), objectifs en cartes et badges en grille. « XP » devient « points ».
5. **Mon profil** : carte d'identité (bandeau, photo, badges, deux gestes), « Prochaine étape »,
   cinq rubriques en cartes avec une tuile de couleur et un état coloré par ligne, carte de visite
   « Nuit » à droite (QR code, copier, WhatsApp, impression) et parrainage en petite carte ; les
   onglets carte de visite et parrainage restent.
6. **Secrétaire** : la secrétaire a un visage (initiale sur fond rose, point vert quand elle
   répond), trois chiffres en cartes (minutes restantes en anneau), appels en cartes (urgent en
   rouge, rendez-vous en rose comme dans l'agenda), « Ce que Manon sait faire » et « Entendre
   Manon » à droite ; « Réglages » devient un bouton. Le prénom reste celui choisi par l'artisan.
7. **Agenda** : visite violette, chantier dans la couleur de son étape (`STAGE_COLORS`,
   `artisanStage`), Manon en rose, perso et bureau en gris, créneau proposé en pointillés bleus.
   En semaine, un chantier de plusieurs jours n'apparaît plus que dans sa bande du haut (photo,
   « jour n sur m », clic = fiche) ; la vue Jour garde les jours de travaux dans la grille pour
   les déplacer. Week-end hachuré, colonne du jour teintée. Étape, métier et photo viennent de la
   liste des chantiers déjà partagée (`artisan_chantiers`) et des photos signées des cartes du
   lot 102, lues dans le navigateur après l'agenda.

## Conséquences

- Les textes restent dans `fr.ts` ; les tests de bout en bout gardent leurs repères (noms
  accessibles, régions, liens) ; seul `appels-offres.spec.ts` choisit d'abord l'origine du DPGF.
- Aucune migration ni nouvelle dépendance. Photos en buckets privés et liens signés d'une heure
  (règle 8), sans optimisation d'image payante (règle 13).
- Pas encore faits (hors maquette codée) : « Créer une demande » depuis un message de la
  secrétaire, et la météo du jour dans l'agenda (attend la clé Météo-France).
