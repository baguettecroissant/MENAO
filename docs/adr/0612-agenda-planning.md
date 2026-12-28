# 0612 — Agenda de l'artisan : planning, mois et chantiers (F-450)

Date : 28/12/2026 · Statut : acceptée · Remplace les choix d'affichage des ADR 0401, 0405 et 0516

## Contexte

L'agenda empilait quatre vues (jour, semaine, mois, liste), une grille d'heures, une colonne de
filtres, une légende, des statistiques et des couleurs franches. Demande du 28/12 : le refaire
entièrement, « simple visuellement, fluide et facile pour l'artisan », puis y voir les chantiers
passés et à venir.

## Décision

- **Trois vues** : « Planning », « Mois » et « Chantiers » (`?vue=semaine|mois|chantiers&date=`). Les
  anciens liens (`vue=jour`, `vue=liste`, `?semaine=`, `?jour=`) ouvrent le planning au bon jour.
- **Planning** : plus de grille d'heures. Sur ordinateur (1 280 px et plus), sept colonnes, une carte
  par rendez-vous et une bande par chantier de plusieurs jours ; ailleurs, une liste de jours qui
  défile et lit les semaines suivantes en descendant. Ce qui est libre est écrit en toutes lettres,
  le toucher ajoute. Le prochain rendez-vous du jour porte l'heure de départ et l'itinéraire.
- **Chantiers** : signés seulement, en quatre groupes (en cours, à venir, dates à choisir,
  terminés), sur une frise de seize semaines avec un trait pour aujourd'hui ; en cartes sur
  téléphone et tablette. Une fin inconnue n'est jamais inventée : « Depuis le 25 déc. ».
- **Trois couleurs douces** (`AGENDA_COLORS`) : client, chantier, perso. Le type est toujours écrit
  sur la carte, donc pas de légende. Un créneau proposé garde un contour pointillé.
- **Règles dans `packages/core`** : `agenda-planning.ts` (jours libres, semaines, prochain
  rendez-vous) et `agenda-works.ts` (groupes et place sur la frise).
- La recherche passe par la loupe (28 jours passés, 182 à venir) ; l'équipe par un menu de choix.

## Conséquences

- L'appli garde l'ancien écran jusqu'à sa propre refonte, avec ses règles dans
  `apps/mobile/src/components/pro/agenda/hour-grid-rules.ts`, à supprimer à ce moment-là.
- Déplacer un rendez-vous à la souris change le jour, pas l'heure ; l'heure se change dans la fiche.

## Renvoi vers Manon

« Quand je ne décroche pas » passe de 20 à 15 secondes (`FORWARD_AFTER_SECONDS`) : la messagerie de
l'opérateur prenait l'appel avant Manon. Les réseaux n'acceptent que des paliers de 5 secondes. Une
ligne déjà branchée garde son ancien délai tant que le code n'est pas recomposé.
