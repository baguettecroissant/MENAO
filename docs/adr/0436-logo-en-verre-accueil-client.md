# ADR 0436 — Le logo MENAO en verre et en lumière dans l'accueil du particulier

Date : 6 décembre 2026 · Fonctionnalité : F-238 · Lot 97 (piste A premium) · Complète l'ADR 0435

## Contexte

Le bandeau bleu de l'accueil du particulier montrait une maison au trait (fenêtres, rouleau,
clé). Pour un visuel plus créatif et plus proche de la marque, la piste A propose d'utiliser le
logo lui-même (le toit et le sourire). Une première version au trait a été jugée « trop cheap ».
La version premium, faite d'images générées, a été validée le 6 décembre 2026 (« ok validé, code
la piste A premium ») : planche P97SigneV2.

## Décision

- **Le visuel** : le logo est un objet en verre dépoli posé dans le bleu MENAO, avec une lumière
  chaude entre le toit et le sourire. Les images ont été générées une fois (Codex) puis
  compressées. Les originaux sont gardés hors du dépôt (`medias/illustrations/lot97-logo-verre`).
- **Quatre états, trois visuels** (`clientHeroMood`, `@menao/core`) :
  - `accueil` : nouveau particulier (ni chantier ni demande) ;
  - `urgent` : une demande urgente (`projects.urgence`) attend encore la réponse d'un artisan.
    La lueur est orangée, avec deux halos ;
  - `termine` : la première chose à faire est de noter l'artisan d'un chantier fini. Des éclats
    dorés entourent le logo ;
  - `en_cours` : tous les autres cas. La lumière est douce, avec le même visuel que l'accueil.
- **Site** :
  - nouveau particulier sur grand écran : le visuel paysage occupe tout le fond du bandeau
    (`LightBackdrop`, WebP 960 et 1536 px, 9 à 20 Ko). Le texte et la saisie restent sur la
    moitié gauche ;
  - accueil avec chantiers et petits écrans : le logo seul, détouré en fondu transparent, est
    posé sur le dégradé du bandeau (`LightMark`, WebP de 38 Ko) ;
  - l'accueil avec chantiers a maintenant un bandeau bleu bas : date, « Bonjour », chose à faire
    et une pastille d'état (« 2 chantiers en cours », « Demande urgente envoyée », « Chantier
    terminé »).
- **Application** : même logo détouré (PNG transparents, `LightMark`), dans le bandeau du nouveau
  particulier et dans un nouveau bandeau bleu en tête de l'accueil avec chantiers, avec la même
  pastille.
- **Animation**, une seule fois à l'ouverture :
  - sur le site, le visuel se pose en fondu en 0,9 s, puis la lueur s'allume et redescend
    (1,6 s en tout) ;
  - dans l'application, c'est un fondu de 0,9 s ;
  - aucune animation si l'appareil demande moins d'animations.
- Le titre « Bonjour {prénom} » reste le titre de l'accueil dans tous les états. Les titres de
  la planche (« C'est parti », « Bravo ! ») ne sont pas repris : ils changeraient le h1 de la page.

## Conséquences

- Les images sont fixes et pré-générées. Il n'y a ni optimisation d'images payante, ni appel à
  un service au chargement (spec §4.4). Les images sont servies depuis le cache.
- Pour changer de visuel, il faut régénérer les images et les recompresser. Le cadrage
  (`object-position` 50 % 42 %) et la position de la lueur supposent le logo au même endroit.
- La maison au trait reste utilisée pour « Mon logement ».
- Une seule requête de plus au chargement de l'accueil : l'urgence des projets des demandes
  encore ouvertes.
