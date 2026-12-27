# ADR 0602 : le gros œuvre d'un DPGF contrôlé par le bâtiment (F-435)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Le contrôle d'un DPGF par ses plans (ADR 0556) compare ce qui se mesure dans les pièces : sols, peintures, portes, appareils. Le maçon, le façadier, le couvreur et l'étancheur n'y trouvaient rien. Depuis « Le bâtiment en un contour » (ADR 0601), MENAO connaît les murs extérieurs, les hauteurs et la toiture.

## Décision

- `buildingMeasures` donne, pour chaque ouvrage du bâtiment, sa quantité **et la fourchette des métrés justes** : dallage dans œuvre ou hors tout, murs avec ou sans déduction des ouvertures. Une quantité de l'architecte dans la fourchette, à 5 % près, est conforme.
- Quand la mesure n'est qu'un minimum (fondations sans refends, débords de toit inconnus), elle prouve un oubli, jamais un surplus : MENAO se tait.
- `buildingKind` ne reconnaît une ligne que si elle **commence par l'ouvrage** : « Peinture sur murs » ou « Isolant sous dallage » n'en sont pas. Démolitions, reprises, une seule façade, abris et variantes sont écartés.
- Plusieurs lignes qui dépassent le total se recouvrent peut-être (enduit puis peinture) : rien n'est dit.
- Deux oublis fréquents sont signalés sans ligne au DPGF : les gouttières d'une couverture, les relevés d'une étanchéité, et seulement si aucune ligne n'en parle.
- Bâtiment pas encore tracé et gros œuvre au DPGF : une ligne propose de le tracer.
- Le chat des plans reçoit les mêmes écarts.

## Conséquences

- Aucune migration ; tant que la base n'a pas `tenders.plan_building`, le contrôle reste celui d'avant.
- Les règles ont été relues sur les intitulés réels de nos listes de mesure et sur la bibliothèque : les murs à peindre ou à lessiver n'y passent plus pour des murs à monter.
- `plan-chat` est à redéployer pour que le chat en profite.
