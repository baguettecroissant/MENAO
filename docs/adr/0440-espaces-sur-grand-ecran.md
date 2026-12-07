# ADR 0440 — Espaces client et pro sur grand écran

- Statut : accepté le 07/12/2026 (« j'aimerais qu'on adapte les écrans de MENAO sur grand écran,
  car là ça fait beaucoup de marge »).
- Fonctionnalité : F-241. Suite de l'administration en pleine largeur (ADR 0421, 0422).

## Contexte

Les pages de l'espace client et de l'espace pro étaient bridées à 1 024 ou 1 152 px. Sur un écran
externe de 27 pouces (2 560 px), la configuration de la plupart des artisans au bureau, plus de la
moitié de la largeur restait vide.

## Décision

1. **Largeur des pages : 140rem (2 240 px)**, jeton `--container-app` (`max-w-app`), à la place de
   `max-w-5xl` et `max-w-6xl` dans les pages des deux espaces. Les formulaires et pages de lecture
   étroites (`max-w-3xl`) et l'inscription ne changent pas.
2. **Deux paliers** dans le thème : `3xl` = 1 800 px (même seuil que l'administration) et
   `4xl` = 2 200 px. En dessous de 1 536 px, l'affichage est identique.
3. **Les grilles gagnent des colonnes** au lieu d'étirer les cartes :
   - accueil du particulier : chantiers sur 3 puis 4 colonnes, terminés sur 4 puis 5, choses à faire
     côte à côte, demandes en attente sur 2 colonnes, idées du mois sur 6 ;
   - « Mes artisans » sur 4 puis 5 colonnes, « Mes documents » sur 2 colonnes ;
   - fiche d'un chantier : les trois photos du suivi sur une ligne, colonne de droite à 26rem ;
   - messagerie : liste des conversations à 26rem ;
   - tableau de bord pro : les cartes de droite sur deux colonnes.
4. Les listes en tableau (chantiers, devis, factures, demandes) prennent simplement la largeur.

## Conséquences

- Aucune donnée ni requête nouvelle ; uniquement des classes d'affichage.
- Vérifié à 2 560 et 1 440 px sur le compte de démonstration du particulier (staging) et sur les
  exemples de l'espace pro.
- Un nouvel écran des espaces utilise `max-w-app` et prévoit ses colonnes en `3xl`/`4xl`.
