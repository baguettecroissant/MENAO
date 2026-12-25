# ADR 0541 — Cartes de partage : le décor et le titre de chaque page (F-361)

Date : 25/12/2026 · Remplace le point « Images de partage » de l'[ADR 0094](0094-visuels-site-erreurs-partage-emails.md)

## Contexte

Un lien MENAO envoyé par WhatsApp, par SMS ou sur un réseau social s'affiche avec une image, un titre et une description (Open Graph). C'est souvent la première chose qu'un artisan ou un candidat conseiller voit de MENAO, avant d'ouvrir le lien.

Relevé sur menao.fr le 25/12/2026 :

- seuls l'accueil, `/pro`, les métiers, les villes, les guides et les fiches avaient leur propre aperçu ;
- toutes les autres pages (formules, inscription, « Devenir conseiller », garanties, questions fréquentes…) partageaient la même image, à l'ancienne charte, et **le titre de l'accueil** ;
- les pages `/pro/<métier>` montraient la carte destinée aux particuliers.

## Décision

- **Une carte par page**, tirée de la vraie page : son décor et son titre, sans menu, texte d'appui ni bouton (1 200 × 630, JPEG, 150 Ko au plus). Une maison par métier, en deux versions : particulier et artisan.
- **Titre et description** : ceux de la page. La mise en page racine n'en déclare plus pour le partage ; Next.js reprend alors ceux de chaque page.
- **Code** : `sharedAs("formules", "/pro/formules")` (`lib/site/images.ts`) dans les métadonnées de la page. La liste des cartes est typée. Sans réglage, une page reçoit la carte générale : la ville et le logo.
- **Outil** : `apps/web/scripts/cartes-partage.mjs`, avec le site lancé, refait toutes les cartes ou quelques-unes. Il se place à midi, un jour de février (ni nuit, ni décor de Noël), sans animation.
- Fichiers statiques : aucun rendu d'image à la demande, rien de plus dans le programme du site (règle 13).

## Conséquences

- **Quand le haut d'une page change** (titre, photo, décor), refaire sa carte et la regarder.
- WhatsApp et les réseaux gardent l'ancien aperçu en mémoire quelque temps pour un lien déjà envoyé ; un lien jamais partagé montre tout de suite la nouvelle carte.
- Les guides gardent leur couverture ; la fiche d'un artisan garde sa photo, ou la carte de son métier.
- Aucun mot du site ne change.
