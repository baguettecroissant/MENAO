# 0614 — Espace artisan « Établi » : le menu et la matière du site (F-452)

Date : 28/12/2026 · Statut : acceptée · Suite des ADR 0405 et 0447 · Remplace la sonnette de l'ADR 0590

## Contexte

Le site public a une direction artistique forte (plaques émaillées, vrais objets photographiés, murs
d'enduit). L'espace artisan, lui, avait un menu blanc à petites icônes grises et des boutons noirs :
« trop simpliste, on dirait du Word ». Trois directions ont été montrées ; « Établi » est retenue. La
règle donnée avec elle : simple visuellement, fluide et facile pour l'artisan.

## Décision

- **Un menu propre à l'espace artisan** (`workbench-menu.tsx`, `workbench.css`), et à son espace
  d'exemples. Les autres espaces gardent `sidebar.tsx`, allégé de ce qui ne servait qu'à l'artisan.
  - La plaque émaillée porte le nom de l'entreprise et l'état de sa fiche (« Fiche visible »).
    Une note apparaît dessous seulement s'il y a quelque chose à faire.
  - Un objet réel par rubrique, ceux des pages elles-mêmes. L'éphéméride est à la date du jour.
  - La rubrique ouverte est une carte blanche posée sur l'enduit.
  - Replié, il ne montre que les objets. Sur un écran bas, tout se resserre pour tenir sans défiler.
- **Manon a un visage** : le portrait d'une personne fictive (`manon.webp`), à la place de la sonnette.
  Sur ordinateur, elle a sa carte dans le menu et ne couvre plus les pages ; sur téléphone et iPad
  debout, elle reste en bas à droite. Une onde bleue part de son portrait pendant qu'elle travaille.
  La carte se pose par portail dans `#agent-menu` : l'assistante reste montée à côté des pages.
- **Cobalt à la place du noir** : `--color-ink` (`bg-ink`, `border-ink`) vaut l'encre partout, et
  `#2746c9` dans l'espace artisan. Il sert aux choix retenus, aux onglets et aux boutons pleins. Les
  info-bulles et les fonds de photo restent en `bg-foreground`.
- **Fond uni**, cartes plus rondes à l'ombre chaude, par les variables de `.wk` : aucune page réécrite.

## Appli

Même portrait et même onde à la place de la sonnette (`ManonFace`) ; en service au prochain build.

## Corrigé au passage

Une panne passagère de la lecture des demandes s'affichait « 0 demande » : `artisanActivity` et
`fetchActivity` font maintenant remonter l'erreur, et l'écran refait la lecture (F-406).

## Conséquences

- Un nouvel écran de l'espace artisan met ses aplats pleins en `bg-ink`, jamais en `bg-foreground`.
- La sonnette reste l'objet des notifications vides.
- Une rubrique ajoutée au menu artisan demande un objet (`object` dans `nav-config.ts`).

## Départ vers Stripe (28/12/2026)

La note « Fiche masquée » du menu montre partout un lien vers les disponibilités, donc une lecture
d'avance sur chaque page (ADR 0416). Les actions du serveur passent l'une après l'autre : lancée
pendant un départ vers Stripe, cette lecture visait l'adresse de Stripe et la CSP la bloquait. Sans
effet pour l'artisan, mais inutile : pendant les 10 s qui suivent l'envoi d'un formulaire, les
lectures d'avance attendent (`components/app/screen-switch.tsx`, commun aux espaces).
