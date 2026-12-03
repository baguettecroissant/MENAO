# ADR 0427 — Espace commercial en cinq rubriques

- Statut : accepté le 02/12/2026 (maquette du lot 91 validée : « ok validé, go pour le code »).
- Fonctionnalité : F-229. Suite des ADR 0394 à 0399 (espace commercial V2).

## Contexte

L'espace commercial avait grandi lot après lot : 30 écrans, 10 entrées de menu à plat sur
ordinateur (Bien démarrer, Mon code, Inscriptions, Aujourd'hui, Ma tournée, Mon planning, Prospects,
Mes gains, Guide, Démo) et 4 onglets différents sur téléphone. L'accueil n'était pas le même selon
l'appareil. Contacts chauds, annonces, défi, objections, entraînement et facturation ne s'ouvraient
que par un lien. Retour de l'utilisateur : « un peu fadasse », « les écrans sont mélangés ».

## Décision

Cinq rubriques, les mêmes sur ordinateur et sur téléphone, dans l'ordre d'une journée :

1. **Accueil** (`/commercial/journee`) : un bandeau illustré (le jour, la semaine en validés sur
   objectif, les gains du mois), puis ce qu'il y a à faire.
2. **Terrain** (`/commercial/prospects`, `/commercial/tournee`) : la liste, la carte et la tournée
   sont trois vues d'un même endroit (`TerrainTabs`).
3. **Inscrire un artisan** (`/commercial/inscriptions`) : le geste qui rapporte. Bouton central de
   la barre du téléphone, bouton en tête du menu sur ordinateur. L'écran propose les trois façons
   de faire (avec lui, par lien, par QR code), rappelle le code, puis montre le suivi.
4. **Gains** (`/commercial/resultats`).
5. **Outils** (`/commercial/outils`, nouvelle page) : tout le reste, rangé en « Pour vendre »,
   « L'équipe » et « Moi ».

Aucune adresse ne change et aucun écran ne disparaît : seuls le menu, la barre du téléphone et
quatre en-têtes d'écran changent. `COMMERCIAL_TABS` sert aux deux appareils ; `COMMERCIAL_SIGNUP`
porte le bouton d'inscription.

## Conséquences

- Le bouton « Plus » de la barre du téléphone disparaît : « Outils » le remplace, le menu complet
  reste derrière le bouton du haut.
- La vue de l'accueil lit en plus `commercial_pace` et `commercial_gains` (deux lectures en
  parallèle des autres). Un chiffre illisible n'est pas affiché.
- « Mon code » (`/commercial`) n'est plus dans le menu : on y arrive par « Inscrire un artisan ».
- L'accueil montre la tournée en cours (arrêts faits, prochain arrêt), ou invite à en préparer une.
- Dans la liste des prospects, le métier est en couleur d'après le code d'activité (sur ordinateur ;
  sur téléphone le nom garde toute la largeur).
- « Près de moi » n'est pas un filtre de la liste : c'est l'onglet « Tournée », qui propose déjà les
  prospects les plus proches depuis la position ou une commune (`commercial_tour_candidates`).
  Trier la liste par distance demanderait de changer `commercial_prospects` et d'envoyer la position
  au serveur à chaque page : non retenu.
