# ADR 0573 : mesurer un poste du DPGF sur le plan (F-404)

- Statut : accepté
- Date : 2026-12-27

## Contexte

MENAO calcule les quantités du second œuvre avec les pièces du relevé. Les autres postes (cloisons,
doublages, étanchéité, terrassement) restaient « à compléter », et l'artisan qui doutait d'une quantité de
l'architecte devait sortir son kutch. Le métré à la main (ADR 0327) existait, mais il remplissait le relevé,
pas le poste.

## Décision

- Une règle dans la case de la quantité ouvre le plan du dossier, ou celui relié au DPGF reçu. Elle
  n'apparaît que pour une unité qui se mesure : m², ml, m³, u.
- L'unité et l'intitulé choisissent la façon de mesurer (`lineWays`, `packages/core/src/line-measure.ts`) :
  surface, longueur × hauteur, longueur, surface × épaisseur, nombre. L'artisan peut en changer.
- Il coche les pièces du relevé, touche leur contour, ou trace. Tout s'additionne ; un tracé peut se
  déduire (baie, trémie). Le calcul s'écrit à côté de la quantité.
- La planche (`plan-board.tsx`) est celle du métré à la main : un seul composant. Au doigt, glisser fait
  défiler le plan, toucher pose un point, tenir un point le déplace. Les plans portent le nom lu dessus.
- Les tracés vivent avec le poste (`tender_lines.quantity_marks`). La quantité est recalculée côté
  serveur avant d'être écrite par `artisan_measure_tender_line`.
- Une quantité retapée efface les tracés : ils ne la justifient plus (déclencheur).
- « Retirer la mesure » rend la quantité d'avant la première mesure.
- Un DPGF recalculé garde les postes mesurés, remis à jour sur les pièces corrigées. Une nouvelle version
  du DPGF les garde aussi.

## Conséquences

- La mesure d'un poste ne change pas le relevé : la même baie déduite deux fois se trace deux fois.
- Les anciens PDF, sans pages en images, n'ont que la liste des pièces.
- Sans la migration, la règle ne s'affiche pas.
