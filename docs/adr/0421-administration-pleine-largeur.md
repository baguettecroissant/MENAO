# ADR 0421 — Administration en pleine largeur

- Statut : accepté le 02/12/2026 (« chaque écran de l'admin doit prendre la totalité de l'écran »).
- Fonctionnalité : F-222.

## Contexte

L'équipe pilote MENAO depuis l'administration, sur de grands écrans (27 pouces). Le contenu était
limité à une colonne centrée de 1 152 px : sur un écran de 2 560 px, plus de la moitié de la
largeur restait vide, et les tableaux, la carte du marché et la tour de contrôle (ADR 0420)
manquaient de place.

## Décision

1. **La coque de l'administration n'a plus de largeur maximale** (`app/admin/(app)/layout.tsx`) :
   le contenu va du menu au bord de l'écran, avec une marge de 16 px (téléphone) à 40 px (très grand
   écran). Les autres espaces (pro, client, commercial) gardent leur largeur.
2. **Aucun écran n'est réécrit** : listes, tableaux, cartes et grilles s'étirent d'eux-mêmes. Les
   textes d'introduction gardent leur largeur de lecture (`max-w-3xl`).
3. **L'écran de chargement** (`PageLoading inMain`) prend la même largeur que l'écran qu'il
   remplace, sans marge en double.

## Conséquences

- Vérifié en simulant la pleine largeur sur douze rubriques de l'administration en ligne (vue
  d'ensemble, boîte de réception, dossiers et fiche d'un artisan, objectifs, lancement et ses
  chiffres, marché, apporteurs, abonnements, réglages, journal) : aucun écran cassé.
- Restent perfectibles sur très grand écran, sans gêne : la carte du marché (tuiles vides sur les
  côtés) et les écrans en une seule colonne (chiffres du lancement), qui gagneraient à passer sur
  deux colonnes.
