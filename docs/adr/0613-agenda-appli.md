# 0613 — Agenda de l'appli : les trois vues du site (F-451)

Date : 28/12/2026 · Statut : acceptée · Suite de l'ADR 0612 · Remplace les écrans des ADR 0402 et 0516

## Contexte

L'agenda du site est passé à trois vues simples (ADR 0612). L'appli gardait la journée en grille
d'heures, les pastilles de jours, la légende et l'appui long pour déplacer. Demande du 28/12 : refaire
l'agenda « que ce soit web et app ».

## Décision

- **Les mêmes vues, dans le même ordre** : « Planning », « Mois », « Chantiers »
  (`/pro-agenda?vue=mois|chantiers&date=`), avec les mêmes règles (`agenda-planning.ts`,
  `agenda-works.ts`) et les mêmes couleurs (`AGENDA_COLORS`, `WORKS_COLORS`).
- **Planning** : une liste de jours à partir d'aujourd'hui, cinq semaines d'emblée puis quatre de plus à
  l'approche du bas. « Jours d'avant » remonte. Toucher un moment libre ajoute au premier créneau
  libre.
- **Plus de grille d'heures ni d'appui long** : un rendez-vous se déplace par « Modifier » dans sa fiche.
- **« Choisir les dates »** ouvre l'ajout sur le bon chantier : ni type ni liste à parcourir, la
  journée de travail entière déjà proposée.
- La recherche se fait sur place, sur la même période que le site.

## Sur le site aussi

- **Congés** : les jours qui se suivent tiennent sur une ligne par semaine, « Absent jusqu'au
  21 février ».
- **Premier jour d'un chantier** : `artisan_chantiers` ne donne que le dernier jour posé. Le premier se
  lit dans `chantier_work_slots` à l'ouverture de la vue (`worksToDate`, `worksStarts`), sans migration.
  Avant cela, un chantier posé du 5 au 8 janvier sans démarrage convenu s'affichait « 8 janv. ».
- **Heures d'un chantier** : l'ajout propose la journée de travail, plus une seule heure, tant que
  l'heure n'est pas choisie à la main.

- **Avertissements vrais** : une journée de travaux qui passe par la pause de midi n'est plus « en dehors
  de vos horaires » (`slotWarnings`, `workDay`). Le formulaire lit les semaines des jours choisis avant
  de dire « libre » ; il ne connaissait que la période affichée.
- **Relecture après chaque enregistrement**, sans attendre la liaison en direct.

## Conséquences

- L'appli n'a pas de mise à jour à distance : ces écrans arrivent au prochain build.
- La vue « Chantiers » de l'appli n'a pas de frise : la place manque sur un téléphone, comme sur le site.
