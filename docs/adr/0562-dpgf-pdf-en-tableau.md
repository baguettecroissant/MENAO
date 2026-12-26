# ADR 0562 : le DPGF en PDF se lit comme un tableau, l'IA en secours (F-393)

- Statut : accepté
- Date : 2026-12-26

## Contexte

Un DPGF en PDF partait toujours au modèle de langage (ADR 0288). Au-delà de quelques pages, sa
réponse dépassait la limite et l'artisan lisait « Trop long : demandez l'Excel ». Or un DPGF en PDF
est presque toujours un tableau produit par un logiciel : les mots et leur place y sont écrits.

## Décision

- Le navigateur lit les mots et les traits du PDF (pdf.js, déjà présent), et `packages/core`
  (`dpgf-pdf.ts`) en refait la grille : en-tête sur une à quatre lignes, colonnes, rangs, suites de
  texte, pages. La grille passe ensuite par `parseDpgfGrid`, comme un Excel.
- Les lignes sont enregistrées par `artisan_import_tender_lines`, qui existait déjà, avec
  `sheet = {"reader": "table"}`. Ni migration, ni nouvelle fonction.
- **Au moindre doute, rien n'est deviné** : un document scanné, un texte courant, une page tournée ou
  un découpage qui laisse trop de phrases coupées rend `null`, et le PDF part au modèle comme avant.
- L'artisan peut toujours demander « Le relire avec l'IA » juste après la lecture.
- Les titres de colonnes reconnus sont élargis (« Nature des prestations », « N° de prix », « Unité de
  mesure »), pour l'Excel aussi.

## Mesures

Douze mises en page écrites à la main : toutes justes, dont une de 900 postes sur 35 pages (0,2 s).
Tirages de 300 documents aux mises en page tirées au hasard (police, traits, alignement, notes,
numéros, prix) : 291 à 298 documents sans aucune erreur sur 300.

## Conséquences

- Gratuit, quelques secondes, jusqu'à 1 000 lignes : la limite de longueur ne vaut plus que pour les
  PDF scannés.
- Restent possibles : un rang coupé par un saut de page dont la suite est rattachée au mauvais poste.
  L'écran invite donc à parcourir les postes avant de chiffrer.
- La limite de 25 s et de 300 pages évite de bloquer un téléphone sur un document qui n'est pas un
  tableau.
