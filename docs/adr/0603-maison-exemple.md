# ADR 0603 : une maison dans l'espace d'exemples (F-436)

- Statut : accepté
- Date : 2026-12-27

## Contexte

« Le bâtiment en un contour » (ADR 0601) et le contrôle du gros œuvre (ADR 0602) parlent au maçon, au façadier et au couvreur. L'espace d'exemples ne montrait qu'un appartement (ADR 0588) : ces métiers n'y voyaient rien pour eux, et les conseillers n'avaient rien à leur montrer.

## Décision

- Une maison de plain-pied fictive : ses cotes vivent avec celles de l'appartement (`plan-example-data.ts`) et le même script dessine les planches. Contours, bâtiment, postes et DPGF viennent des calculs d'un vrai dossier (`space-examples-house.ts`).
- Une mesure changée (pente, hauteur, point du contour) recalcule les postes, puis le DPGF. Comme pour l'appartement, elle ne tient que dans l'adresse de la page : rien n'est enregistré.
- Le DPGF de l'architecte de cette maison s'ouvre aussi, relié à ses plans : pignons oubliés, toiture comptée à plat, deux cases vides, aucune gouttière. Les écarts ne sont pas écrits à la main, le vrai contrôle les trouve.
- « Demander à MENAO » reste réservé à l'appartement : sa discussion d'exemple est écrite pour lui.
- Le guide des conseillers dit quand ouvrir l'une ou l'autre.

## Aussi

- Dans un lot, les postes du bâtiment passent avant ceux des pièces, dans l'ordre du chantier : les murs avant la chape.
- « Couverture en tuiles de terre cuite », écrit par beaucoup d'architectes, trouve son prix : une tuile est en terre cuite, sauf si le DPGF dit « béton ».

## Conséquences

- Aucune migration, aucun appel à l'IA. L'espace d'exemples montre ces écrans même si la base de l'entreprise n'a pas encore `tenders.plan_building`.
- Après un changement de cotes, relancer `apps/web/scripts/plan-exemple.mjs`.
