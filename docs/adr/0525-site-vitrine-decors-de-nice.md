# 0525 — Site vitrine refait : décors de Nice et scènes animées (F-348)

Date : 24/12/2026

## Contexte

Les pages publiques, aux dégradés bleus et aux illustrations génériques, ne montraient ni le métier,
ni la région où MENAO ouvre. L'accueil et la page /pro doivent convaincre en quelques secondes,
surtout sur téléphone, d'où viendront la plupart des visiteurs. Plusieurs directions ont été montées
entières sur des adresses d'aperçu ; l'équipe a retenu la ville pour l'accueil et l'appartement en
travaux pour /pro.

## Décision

- **Un seul style, photo réaliste, lumière de Nice** pour toutes les pages publiques : une scène en
  haut, le titre sur un mur vide, puis une feuille claire. Titres, prix et textes ne changent pas,
  sauf demande explicite.
- **Accueil** (`components/home-decors`) : une grande ville en 3D, en images calculées d'avance
  (`components/decors/city`). Le téléphone planté sur la promenade recopie la recherche, puis raconte
  le projet au défilement. Suivent l'immeuble des métiers, la parole du fondateur, les garanties et
  la carte en relief.
- **/pro** (`components/decors/photo`) : l'artisan sur son chantier, du matin au soir.
- **Autres pages** (`components/site-decors`) : une idée par page clé (l'œil de la porte pour les
  garanties, une façade par métier, l'interphone des questions, le cadastre des villes…), avec des
  briques communes (`scene-hero`, `wall`, `paper`, `check-list`, `tape-steps`).
- **En-tête posé sur la photo**, sans bulle : il prend la couleur de la scène qui passe dessous
  (`data-head`, `components/site/header-tone.ts`).
- **Bulle d'aide** : un mètre ruban MENAO remplace le personnage (remplace l'ADR 0430 pour le site).
- **Vidéos** : celle de l'accueil est retirée (remplace l'ADR 0278). Le film de vente de /pro est
  corrigé, sans la mention d'un abonnement « sans engagement » ; il est servi par media.menao.fr
  (ADR 0407), et seuls son affiche et ses sous-titres restent dans le dépôt.
- **Rappel des délais** : 24 heures pour accepter ou refuser une demande, 72 heures pour envoyer le
  devis (charte artisan) ; côté particulier, « sous 72 h » reste le délai de réponse (ADR 0153).

## Règles techniques

- **three.js 0.188** est la seule dépendance ajoutée. Elle est chargée après le premier affichage,
  seulement sur l'accueil et /pro, et seulement si l'appareil a une vraie carte graphique.
- **Image fixe d'abord.** L'image d'attente a le même cadrage que la première image de l'animation
  (`decors/city/posters.ts`), la scène la remplace sans saut. Mouvement réduit, économie de données,
  appareil trop lent ou sans JavaScript : la page garde ses images fixes et tous ses textes.
- **Aucune optimisation d'images payante** (règle 13) : fichiers AVIF et WebP préparés à l'avance,
  choisis par `<picture>` selon la forme de l'écran.
- **Dimensions des AVIF écrites à la main** : la construction lit mal la taille de ces fichiers.
- **iPhone** : la barre d'état et la barre d'adresse prennent la couleur du bord de la scène
  (`pro-landing/edges.tsx`).
- **Jamais `visibility` pour cacher un élément agrandi au défilement**, seulement `opacity` : sur un
  grand écran, Chrome perdait des morceaux d'image.
- **Jamais une tête coupée** (F-374) : chaque photo de métier donne la hauteur de la tête de l'artisan
  (`head`, `site-decors/trades/shots.ts`) ; elle est placée juste sous le linteau de la porte, puis
  sous le menu une fois entré, sur tous les formats d'écran.
- Les photos sont générées et ne montrent que des personnes fictives (`docs/images`). Aucun client,
  témoignage ni compteur inventé.

## Limites

- Les écrans de l'espace commercial montrés sur « Devenir conseiller » datent d'avant sa refonte
  (lot 91) : à refaire.
- `TODO(legal)` : la réponse « Un souci sur le chantier ? » de la page Garanties attend la relecture
  de l'avocate.
- L'intérieur de l'espace client et de l'espace artisan ne change pas.
