# ADR 0568 : les mesures prises à la main restent sur le plan (F-399)

- Statut : accepté
- Date : 2026-12-26

## Contexte

« Mesurer sur le plan » (ADR 0327) enregistre chaque tracé, mais l'écran repartait vide à chaque visite :
l'artisan ne voyait plus ce qu'il avait déjà mesuré, ne pouvait pas reprendre un contour tracé à la
main, et devait recaler l'échelle d'une photo.

## Décision

- Les mesures encore au relevé se redessinent sur le plan, et se listent sous « Déjà au relevé ».
  Toucher une ligne ouvre la bonne page et fait ressortir le tracé.
- « Corriger un contour » accepte aussi un contour tracé à la main : la pièce prend la nouvelle mesure.
- L'échelle d'une page déjà mesurée se déduit du plus long tracé dont la valeur n'a pas changé
  (`scaleFromMarks`). L'artisan peut toujours la recaler sur une cote.
- La valeur affichée est celle du relevé, pas un nouveau calcul. Deux pièces du même nom : leurs tracés
  s'affichent sans valeur ni correction, rien ne disant lequel est à qui.
- Aucune donnée nouvelle : tout se déduit de `plan_marks`, des pièces et des ouvrages
  (`packages/core/src/plan-marks.ts`).

## Conséquences

- Une longueur ou un comptage se corrige ou se retire dans « Ce qu'il y a à faire », comme avant : son
  tracé disparaît du plan avec l'ouvrage.
- Une pièce renommée garde son tracé une fois la migration `20270116100000` passée.
