# ADR 0543 — Film de l'accueil, « La goutte » (F-372)

- Statut : proposé
- Date : 25 décembre 2026
- Suite de la refonte du site (ADR 0525) et du film de l'Espace Pro (ADR 0275). Remplace l'ancienne vidéo de présentation (ADR 0278), retirée de l'accueil avec la refonte.

## Contexte
L'accueil n'avait plus de film : l'ancienne vidéo ne suivait plus le style du site et son image de couverture était faible. Le propriétaire du projet a demandé une nouvelle version. Le film s'adresse aux particuliers seulement ; celui des artisans reste sur `/pro`.

## Décision
- **Une idée** : un robinet qui goutte depuis deux ans. La goutte bat la mesure du film et de sa musique ; quand le chantier est fini, elle s'arrête, et le film se tait avec elle. 52,8 secondes, dans la salle de bain de la page « Comment ça marche ».
- **Fidèle au service** : écrans actuels de MENAO, trois artisans au plus, devis ligne par ligne dont la somme tombe juste, acompte puis solde après la réception. Aucun avis, aucun chiffre d'activité ; seule date visible, sur le devis, postérieure à l'ouverture des demandes (1er avril 2027).
- **Couverture vivante** : la première image du film. Toutes les 2,6 secondes, la goutte se détache et tombe sur le bouton de lecture. Le film vu, le robinet neuf la remplace, et plus rien ne tombe.
- **Place** : après les preuves, avant les métiers. Aucun texte ajouté à la page, seulement des étiquettes pour les lecteurs d'écran et des sous-titres.
- **Composant** : `Film` (`components/pro-landing/film.tsx`) sert aux deux films. Il garde l'image d'aperçu devant la vidéo jusqu'à la première image (plus de cadre gris sur une connexion lente) et accepte une image de fin et un décor animé. `HomeFilm` (`components/home-decors/home-film.tsx`) apporte l'eau.

## Poids et accès
- Rien n'est demandé avant que le film approche de l'écran : 28 ou 91 Ko d'aperçu selon l'écran, 34 Ko pour l'eau. La vidéo (17,7 Mo) part au clic, l'image de fin pendant la lecture.
- Vidéo servie par `media.menao.fr` (R2 « menao-media », ADR 0407), jamais dans Git ni dans le programme Cloudflare (`public/.assetsignore`).
- L'eau est une bande de 48 images déplacée par `transform` ; elle ne s'anime qu'à l'écran. Mouvement réduit : la goutte reste pendue.

## Remplacer le film
Toujours un nouveau numéro de fichier (`menao-film-accueil-3.*`), le cache étant d'un an. Ne pas interroger l'adresse avant le dépôt : Cloudflare garderait quatre heures la réponse « introuvable » (d'où le numéro 2 dès la première version). Sources (page, partition, voix, outils) hors Git, dans `medias/films/la-goutte/`.
