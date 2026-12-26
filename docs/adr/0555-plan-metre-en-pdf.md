# ADR 0555 : plan métré en PDF (F-386)

Date : 26/12/2026. Statut : accepté.

## Contexte

MENAO mesure les pièces et compte les symboles sur les plans, mais l'artisan ne pouvait montrer que des
tableaux. Un plan colorié, pièce par pièce, prouve le métré à l'architecte et au client, et sert sur le
chantier. Les mesures prises à la main n'étaient jamais réaffichées.

## Décision

- **Une page par sujet** : surfaces, revêtements de sol, électricité, mesures prises sur le plan. Le plan
  à gauche, avec ses repères numérotés ; le récapitulatif à droite, à la suite sur une autre page s'il
  est long. Le choix de ce qui est montré est dans `planSheetViews` (`packages/core`), le dessin dans
  `packages/documents/src/plan-pdf.ts`.
- **La page d'origine est reprise telle quelle** (traits et textes vectoriels, nets à l'agrandissement) ;
  les couleurs sont posées en « produit », les cotes restent lisibles. Le cadrage suit ce qui est
  mesuré : sur une grande feuille, les pièces ne sont pas minuscules.
- **L'image de la page prend le relais** pour une photo, un PDF protégé ou illisible, et un PDF dont des
  calques sont masqués (repris dans un autre fichier, ils réapparaîtraient).
- **Le PDF est fabriqué dans le navigateur**, à partir d'une route qui renvoie les vues et les liens
  signés. Les plans pèsent des dizaines de mégaoctets : trop pour la mémoire d'un Worker ou d'une Edge
  Function. Rien n'est conservé. Aucune migration, aucune fonction à redéployer, aucune dépendance
  nouvelle (`pdf-lib` et son moteur sont déjà chargés pour l'aperçu du devis).
- **Une surface estimée est signalée** : contour en pointillés, astérisque et note « à vérifier ».
- Le téléchargement est possible avant « J'ai vérifié les quantités » : ce document ne porte aucun prix
  et aide justement à vérifier.

## Conséquences

- Les annotations ajoutées par-dessus un PDF (commentaires) ne sont pas reprises.
- La couleur d'une pièce vient de son nom (`roomUse`) : elle n'entre jamais dans un calcul.
- Une pièce sans contour n'apparaît pas sur le plan : elle reste dans « Mes pièces ».
