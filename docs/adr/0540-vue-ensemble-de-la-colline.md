# 0540 — Vue d'ensemble de l'équipe : la ville vue de la colline (F-359)

Date : 25/12/2026

## Contexte

Les espaces du particulier (ADR 0535), de l'artisan (ADR 0536) et du conseiller (ADR 0538) ont reçu la
nouvelle présentation. L'administration, ouverte chaque jour par l'équipe, gardait l'ancienne : un titre sur
fond crème et des tuiles pastel devant chaque affaire à traiter.

## Décision

- **La « Vue d'ensemble » s'ouvre sur toute la ville**, vue de la colline du Château : la mer sous le titre, la
  plage en arc, la vieille ville, le cap et les Préalpes. C'est la même ville que sur le site et que dans les
  espaces, à l'heure qu'il est à Nice (aube, jour, soir, nuit). Rendu 3D fait à l'avance : huit paires d'images,
  la page n'en charge qu'une, aucun moteur 3D dans l'espace.
- **Compacte** : le quart de la largeur au plus, et la rangée de chiffres mord sur l'image. Sur un ordinateur
  portable, la première affaire à traiter reste visible sans défiler. Sur téléphone, le texte tient dans le ciel.
- **Rien ne bouge derrière le texte** : le ferry arrive du large et disparaît derrière le cap, le voilier et le
  pointu restent au mouillage devant la plage. Tout est fixe si la personne a demandé moins de mouvement.
- **Un objet réel par affaire** : le sablier d'une demande qui expire, la balance d'un litige, le parapluie d'une
  assurance qui arrive à échéance, la prise débranchée d'une notification perdue… L'urgence reste dite par sa
  pastille, jamais par l'objet seul.
- **Les deux onglets partagent le même en-tête** (`OverviewHead`), affiché dès le clic, avant les données.
- Aucun mot, aucun chiffre, aucune action ne change.
- Dans le même lot, le téléphone de l'accueil de menao.fr reprend l'écran de demande de l'application tel qu'il
  est depuis l'ADR 0537 : des icônes de métiers, plus d'emojis.
- **La toile de l'échafaudage porte le logo MENAO** (F-360) sur la ville de l'accueil, comme dans l'application et
  l'espace artisan : elle était grise et vierge. Bleu de la marque, à la lumière du jour, du soir et de la nuit ;
  logo entier au-dessus des palmiers sur ordinateur, symbole seul entre deux palmiers sur téléphone, où la toile
  est déplacée. Les planches et les treize images fixes (affiche d'attente, version sans animation) sont refaites
  ensemble : l'échange entre les deux ne se voit pas.

## Limites

- Le reste de l'administration (listes, fiches, réglages) garde volontairement sa présentation sobre : ce sont
  des écrans de travail.
