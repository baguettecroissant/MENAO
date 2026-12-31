# 0660 — Page Pro : écrans à jour et section Manon

- Date : 2026-12-31
- Statut : acceptée ; complète l'ADR 0150 (badges des magasins)
- Fonctionnalité : F-500

## Contexte

Les écrans montrés sur `/pro` dataient d'avant la refonte de l'espace artisan, et l'assistante, devenue
centrale, n'y tenait que dans une petite carte.

## Décision

- **Les écrans sont ceux de l'application réelle**, avec des clients et des montants inventés : téléphone du
  haut de page, accueil sur ordinateur, fiche de chantier, demande.
- **Manon a sa section** : cinq demandes à toucher, la réponse se joue dans un téléphone. La mise en scène
  avance seule tant que le visiteur ne touche rien ; avec « réduire les animations », elle montre l'état
  final. Aucun appel à l'IA : textes d'exemple dans `fr.ts`.
- **Les réponses respectent les règles de l'assistante** : rien ne part sans l'accord de l'artisan, la voix
  est annoncée dès Premium.
- **Trois cartes** s'ajoutent aux outils : Mon solde, Mes notes, Note technique.
- **Le badge App Store est masqué** partout (`APP_STORE_OPEN` dans `lib/site/stores.ts`) tant qu'Apple n'a
  pas publié l'application : le lien menait à une page introuvable.

## Conséquences

- À la publication par Apple : passer `APP_STORE_OPEN` à `true` et remettre l'essai du badge.
- Un écran de l'espace artisan qui change d'aspect demande de refaire son image ici.
