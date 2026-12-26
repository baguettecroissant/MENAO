# ADR 0571 : revêtements réglés par groupe de pièces (F-402)

- Statut : accepté
- Date : 2026-12-27

## Contexte

L'étape « Revêtements » demandait un sol, des murs et un plafond pour chaque pièce : 27 listes pour neuf
pièces, plus de cent pour un étage de bureaux. L'artisan raisonne autrement : « parquet dans les
chambres, carrelage partout ailleurs ».

## Décision

- Les pièces qui reçoivent d'office la même chose forment une ligne (`finishGroups`,
  `packages/core/src/finish-groups.ts`) : un choix vaut pour toutes.
- Le détail, pièce par pièce, s'ouvre sous la ligne. Une exception s'y règle ; la ligne du groupe
  affiche alors « Selon la pièce ».
- Les groupes suivent ce qui était proposé à l'ouverture de l'écran : changer un choix ne déplace rien.
- Une pièce dont l'architecte a écrit le revêtement ne se mélange pas à une pièce proposée par MENAO.
  Les sols à choisir passent devant.

## Conséquences

- Les données ne changent pas : chaque pièce garde ses propres revêtements.
- Au retour sur l'écran, les groupes se reforment d'après les choix enregistrés.
