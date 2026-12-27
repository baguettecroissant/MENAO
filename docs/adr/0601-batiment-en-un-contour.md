# ADR 0601 : le bâtiment en un contour, du gros œuvre à la toiture (F-434)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Les pièces d'un plan donnent les quantités des lots de second œuvre. Le maçon, le terrassier, le
plaquiste, le façadier, le couvreur et l'étancheur, eux, ne recevaient que des postes « à compléter » :
leurs quantités viennent du bâtiment entier, pas des pièces. L'artisan refaisait le même calcul poste
par poste, à partir de quatre ou cinq mesures toujours identiques.

## Décision

1. **Un seul contour, celui des murs extérieurs.** `outlineOfRooms`
   (`packages/core/src/plan-building.ts`) le propose à partir des pièces déjà tracées, sans appel au
   modèle : il réunit les pièces par-dessus les cloisons, puis ajoute l'épaisseur des murs.
   Terrasses et balcons restent dehors. L'artisan déplace un point, en ajoute un ou retrace ; sans
   image mesurable, il saisit la surface et le périmètre.
2. **Quinze postes calculés sous ses yeux** (`buildingPosts`), seulement pour les lots du dossier :
   décapage, fouilles, fondations, dallage, murs, plancher, doublage, cloisons, façades, échafaudage,
   charpente, couverture, gouttières, étanchéité, relevés. Chacun affiche son calcul.
3. **Une mesure absente se demande, elle ne se devine pas.** Le poste dit ce qu'il attend et mène au
   champ. Ce qui n'est pas compté s'écrit dans le calcul (« hors pignons », « portes non déduites »).
4. **Rien n'est compté deux fois.** Avec un terrassier au dossier, les fondations du maçon excluent la
   fouille ; des murs que l'on monte s'enduisent au lieu de se peindre ; un ouvrage déjà écrit au
   relevé décoche d'avance le poste du bâtiment.
5. **Les postes vivent dans le relevé** (`tender_works.building`) comme les autres ouvrages : ils se
   corrigent, passent dans le DPGF et y trouvent leur prix. Modifier le bâtiment remplace les postes
   calculés et garde ceux que l'artisan a corrigés à la main. Dans le DPGF, un poste calculé ne retire
   que le poste d'attente qu'il remplace.
6. **Contour, mesures et postes écartés sont gardés** dans `tenders.plan_building` ; l'écran rouvre
   tel qu'il a été laissé. Tant que la base n'a pas la colonne, la carte n'apparaît pas.

## Conséquences

- La même emprise sert pour tous les niveaux : un étage en retrait se corrige dans le relevé.
- Un toit à deux pans sur un bâtiment qui n'est pas rectangulaire demande la longueur des gouttières.
- L'épaisseur des murs vaut 30 cm par défaut et se change ; elle ne se lit pas sur le plan.
- Les épaisseurs, ferraillages et natures de sol restent à l'étude : MENAO compte, il ne dimensionne
  pas un ouvrage.
