# ADR 0622 : l'espace particulier, « Chez vous »

- **Statut** : acceptée
- **Date** : 29 décembre 2026
- **Fonctionnalité** : F-461 (suite de F-353, ADR 0535, et de F-452, ADR 0614)

## Contexte

Le particulier avait gardé, sur ordinateur, un menu blanc à icônes (« du Word ») et la baie de Nice en
couverture de son accueil, jugée trop chargée. L'espace des artisans, lui, avait trouvé son style avec
« Établi ». Les écrans du particulier et son application plaisent : on garde tout ce qui existe.

## Décision

**La même famille, mais on est chez soi.** Le menu reprend le fond, les cartes et les vrais objets
d'« Établi » (`.wk`). En tête, sa maison ou son immeuble : les fenêtres s'allument à mesure que la fiche
du logement se remplit, et la plaque de la rue sert d'icône à « Mon logement ». « Démarrer un
chantier » reste sous la main ; l'aide, l'application, les notifications et les échanges passent dans le
pied et le menu du compte.

**La baie s'en va** de l'accueil du site, remplacée par la date, « Bonjour » et la chose à faire. Elle
reste dans l'application et, vue de la colline, sur la « Vue d'ensemble » de l'équipe.

**Le chantier avant l'artisan.** Dans les messages, la ligne et l'en-tête commencent par le chantier ;
sur ordinateur, la dernière conversation s'ouvre d'elle-même.

**Au téléphone, pas de barre du haut.** La cloche et le compte sont posés à côté du titre, sur les pages
de rubrique (`CLIENT_TOP_PAGES`) ; sur un devis à signer, le total et « Signer le devis » restent en bas
de l'écran.

**Un avenant à signer est une chose à faire** (`signer_avenant` dans `client-home.ts`), avec son
montant, sur le site comme dans l'application.

## Conséquences

- Rien n'est retiré : mêmes rubriques, mêmes pages, mêmes règles d'accès.
- La pastille « Nouveau » et le bas de menu de l'ancien espace disparaissent, comme les images de la baie
  vue des toits (gardées dans l'historique du dépôt).
- L'application prend le bleu nuit d'« Établi » pour ses choix et ses pastilles : visible à sa prochaine
  version.
