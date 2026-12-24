# 0538 — Espace commercial : la rue des ateliers (F-356)

Date : 25/12/2026

## Contexte

Le client regarde la baie depuis chez lui (ADR 0535), l'artisan la voit de son chantier (ADR 0536). L'espace
commercial gardait des tuiles pastel, un écran sombre pour « Montrer l'appli » et des pages étroites sur grand
écran. Les conseillers se forment le 4 janvier 2027 : ils travaillent au téléphone entre deux visites, sur iPad
devant l'artisan, et sur ordinateur le soir.

## Décision

- **Une rue niçoise de cinq ateliers** (plombier, électricien, carreleur, menuisier, peintre). Chaque artisan
  validé dans la semaine lève son rideau et allume sa vitrine ; le scooter MENAO attend devant le prochain ; des
  fanions quand l'objectif est atteint. Même heure que Nice, quatre lumières, images fixes répétées.
- **L'atelier d'un artisan précis** (`ShopFront`) : son nom sur l'enseigne. Il sert à l'inscription (le rideau monte
  à chaque étape), à la fiche d'un prospect (rideau baissé) et à celle d'un artisan (levé s'il est validé et
  visible, à moitié en vérification, à peine en cours d'inscription, baissé sinon). Le nom de l'entreprise est
  écrit par la feuille de style : il n'est ni relu deux fois, ni trouvé deux fois par un lecteur d'écran.
- **« Montrer l'appli » est claire** : un mur au soleil, une tablette avec le vrai espace artisan, une note de
  calcul sur papier. On la montre dehors, en plein jour, sur iPad.
- **Un objet réel par outil** : micro pour les objections, combiné pour l'entraînement, carte routière pour la
  tournée, carnet pour le guide, cocarde pour le badge. Les avancements sont au mètre ruban, les étapes et les
  tâches cochées au crayon, les notes du coach en petites cases.
- **Neutre à neuf dixièmes**, comme les deux autres espaces : la couleur ne dit plus que l'état.
- **Deux colonnes à partir de 1 280 px seulement** : avec le menu, un iPad de 1 024 px laisse 756 px utiles.
- **« Votre demande est envoyée »** (client) : la lettre entre dans la porte de chaque artisan contacté, son nom
  gravé sur une plaque de laiton.

## Limites

- Aucun texte, prix, prime, calcul ni règle n'a changé ; aucune migration, aucune dépendance.
- Mouvement réduit : la rue est déjà en place, sans scooter qui roule ni rideau qui monte.
- Facturation, quiz, documents A4, cartes et mémo restent sobres.
- Le planning partage ses pièces avec le lancement de l'administration : le mètre et les cases y apparaissent aussi.
- Les images viennent de prises réelles recomposées, rangées hors du dépôt.
