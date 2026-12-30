# 0637 — Les étapes de l'inscription prolongent la porte bleue, la charte perd ses émoticônes

Date : 29/12/2026 · Fonctionnalités : F-475 (charte), F-476 (étapes)

## Contexte

Après la création du compte, l'artisan passait de la porte bleue (F-228) à une chemise cartonnée posée
sur un établi (F-348) : feuilles à angles vifs, pinces, trombones, crayon. L'ensemble faisait trop carré
et ne ressemblait plus au reste. La charte qualité ajoutait des fusées, des mains et des cœurs, jugés
enfantins pour un document qu'on signe.

## Décision

- **Étapes** : la proposition 1 des trois maquettes. Photo de la porte (clé), de la sacoche ou de la cour
  ouverte selon l'étape ; sur téléphone une bande puis une fiche crème aux coins ronds, sur ordinateur la
  fiche à gauche et la photo fixe à droite. L'étape à faire maintenant est une grande carte bleue qui
  s'ouvre d'un toucher ; les autres sont des cartes blanches. Tout reste dans `dossier.css`, limité à
  `.ob-page` : les mêmes écrans ouverts depuis « Mon entreprise » ne changent pas.
- **Charte** : ni émoticône ni icône décorative. De grands chiffres, des titres, des filets ; une coche
  verte quand une règle est acceptée ; le sceau de MENAO une fois signée. Les champs `emoji` sont retirés
  de `packages/core/src/charter.ts`. Aucune règle n'a changé : la version reste V5, rien n'est à re-signer.

## Conséquences

- Les images de la chemise, de la planche et du trombone sont supprimées.
- `--grow` (agrandissement à partir de 1 920 px) et la barre du bas fixe gardent leur fonctionnement :
  jamais de `rotate`, `translate`, `filter` ni `clip-path` sur un parent de cette barre.
