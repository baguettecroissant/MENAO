# ADR 0428 — Démo de l'espace commercial depuis le back-office

- Statut : accepté le 03/12/2026 (« go pour le bouton dans l'admin »).
- Fonctionnalité : F-230. Suite de l'ADR 0344 (démo par lien) et de l'ADR 0423 (mode démonstration
  de l'admin).

## Contexte

La démo de l'espace commercial ne s'ouvrait que par son lien à clé secrète, à activer d'abord.
Un compte de l'équipe qui ouvre `/commercial` est renvoyé vers le back-office : pour voir l'espace
d'un conseiller, il fallait activer le lien public, ce qui l'ouvre à quiconque l'a reçu.

## Décision

Un bouton « Voir l'espace commercial en démonstration » en tête de l'onglet Commerciaux ouvre
`/commercial/demo/equipe` dans un nouvel onglet. La route vérifie que le compte connecté est de
l'équipe (admin ou support, rôle lu dans `app_metadata`), pose le cookie de la démo avec la valeur
`equipe` (au lieu d'une clé) et ouvre `/commercial`.

`commercialDemoActive()` accepte cette valeur seulement si un compte de l'équipe est connecté : le
rôle est revérifié à chaque page, comme la clé l'est pour le lien. Un cookie `equipe` posé à la main
sans compte de l'équipe n'ouvre rien. « Quitter la démo » ramène alors à l'onglet Commerciaux.

Le reste est celui de l'ADR 0344 : conseillère fictive, client sans base, actions arrêtées avant
d'agir. Le lien public reste indépendant et peut rester désactivé.

## Téléphone : plus de barre du haut dans l'espace commercial

Retour de l'utilisateur le même jour : sur téléphone, la barre du haut (menu, logo, cloche, compte)
fait doublon avec les cinq onglets du bas (ADR 0427). Elle est retirée dans l'espace commercial sur
téléphone. La cloche reste, en pastille flottante en haut à droite (`NotificationBell`, variante
`floating`). Le compte s'ouvre depuis « Outils » → « Moi » ; le tiroir du menu n'a plus de bouton
sur téléphone, les onglets et « Outils » mènent à tous les écrans. Les autres espaces ne changent
pas.

## Conséquences

- Aucune migration, aucune écriture : la démo n'a ni compte commercial ni base.
- Le cookie dure 7 jours ; tant qu'il est là, un compte de l'équipe qui ouvre `/commercial` voit la
  démo au lieu d'être renvoyé au back-office.
- Le bouton est visible aussi en mode démonstration de l'admin (c'est un simple lien).
