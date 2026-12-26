# ADR 0574 : l'espace artisan se met en page selon la largeur de la carte (F-405)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Sur un iPad à l'horizontale (1 024 px), le menu de l'espace artisan prend environ 270 px. Les grilles
déclenchées par la largeur de l'écran (`md:`, `lg:`) passaient donc en plusieurs colonnes alors qu'il
ne restait que 750 px : montants qui se chevauchent sur l'accueil, « Marge réelle » hors de sa carte
sur la fiche d'un chantier, boutons sur deux ou trois lignes, rendez-vous illisibles dans la semaine.

## Décision

- Une carte qui contient des chiffres ou des boutons côte à côte devient un conteneur (`@container`)
  et choisit ses colonnes selon **sa** largeur (`@lg:`, `@xl:`, `@4xl:`), pas selon l'écran.
- Accueil : montant du mois entier et sur une ligne ; « À surveiller » passe sous « Ce mois-ci » tant
  que l'écran fait moins de 1 280 px ; les rendez-vous à venir tiennent sur deux ou trois lignes.
- Fiche d'un chantier : rentabilité en trois lignes dans une carte étroite, en trois tuiles sinon.
- Argent, relances et agenda de la semaine : même règle.
- Marges latérales de 40 px seulement à partir de 1 280 px.

## Conséquences

- Rien ne change sur ordinateur ; le téléphone ne change que pour la rentabilité, plus compacte.
- Pour toute nouvelle carte de l'espace artisan : vérifier 1 024 × 698 et 768 × 954, pas seulement le
  téléphone et l'ordinateur.
