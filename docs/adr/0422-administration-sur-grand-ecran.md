# ADR 0422 — Administration sur grand écran

- Statut : accepté le 02/12/2026 (« go pour la 1 et la 2 »). Suite de la pleine largeur (ADR 0421).
- Fonctionnalité : F-223.

## Contexte

Depuis l'ADR 0421, l'administration occupe toute la largeur de l'écran. Les écrans s'étirent, mais
la place gagnée ne sert pas encore : la vue d'ensemble et les chiffres du lancement restent en une
ou deux colonnes, et ouvrir une fiche fait quitter la liste d'où l'on vient.

## Décision

1. **Seuil « grand écran » : 1 800 px de large** (`min-[1800px]:` et `useWideScreen`). En dessous,
   rien ne change.
2. **Fiche à côté de sa liste** (`components/admin/app/split-view.tsx`) : sur un grand écran, la
   fiche d'un artisan et celle d'un ticket gardent à leur gauche la dernière liste consultée de la
   rubrique, filtre, recherche et page compris (`lib/admin/last-list.ts`, retenue par
   `useAdminView` le temps de la visite). La ligne ouverte est surlignée et reste visible ; cliquer
   une autre ligne ouvre sa fiche sans quitter la liste ; « Toute la liste » y revient. L'adresse
   reste celle de la fiche. Après un rechargement, la liste par défaut de la rubrique est montrée.
3. **Vue d'ensemble en trois colonnes** : « À traiter », puis un résumé de la tour de contrôle
   (artisans à l'heure, cases en retard, budget conseillé, trois premières actions du jour) au-dessus
   des chiffres clés, puis l'activité en direct. Le résumé est calculé par le serveur
   (`towerSummary`, `lib/admin/control-tower-text.ts`) avec la vue de l'accueil. En dessous du seuil,
   il se range dans la colonne de droite.
4. **Chiffres du lancement sur deux colonnes** ; le chiffre héros et la grille de couverture gardent
   toute la largeur.
5. **Volets collants sous l'en-tête** (`top-20`) : la fiche d'une case de la tour de contrôle et la
   liste à côté d'une fiche ne glissent plus sous la barre du haut.

## Conséquences

- La vue de l'accueil lit en plus `admin_control_tower` (une lecture de plus par affichage).
- La liste à côté d'une fiche est lue par la même requête que l'écran de la liste : elle sort le
  plus souvent du cache, sans appel de plus.
- Les textes d'une action de la tour sont partagés entre l'écran et le résumé
  (`towerActionText`).
- Autres rubriques à fiche (demandes, chantiers, comptes, commerciaux) : même volet à ajouter si
  l'usage le confirme.
