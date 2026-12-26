# ADR 0556 : DPGF contrôlé par les plans (F-387)

Date : 26/12/2026. Statut : accepté.

## Contexte

L'architecte envoie le plus souvent un DPGF **et** des plans. MENAO savait lire l'un ou les autres,
jamais les deux ensemble. Or les quantités d'un DPGF sont parfois fausses, ou laissées vides avec la
mention « à vérifier par l'entreprise » : à prix global, l'erreur est pour l'artisan.

## Décision

- **Un DPGF se relie à un relevé de plans** (`tenders.plan_tender_id`, fonction
  `artisan_link_tender_plans`). Le relevé garde ses écrans ; il s'ouvre depuis le DPGF et ne compte
  plus comme un autre dossier dans la liste.
- **Le calcul est dans `packages/core/src/plan-control.ts`** et ne dépend d'aucune IA : chaque ligne est
  reconnue par des mots et par son unité, puis comparée au métré que MENAO fait déjà (`planTakeoff`).
  Vingt et un ouvrages sont reconnus. Le reste est annoncé « non contrôlé », jamais donné pour juste.
- **L'endroit compte** (`plan-place.ts`) : « Peinture des plafonds, étage », ou un titre « Étage »
  au-dessus de la ligne, ne se compare qu'aux pièces de l'étage. Un niveau que les plans ne montrent pas
  est mis de côté. Les appareils et les prises, comptés sur tous les plans à la fois, ne se comparent
  pas s'ils sont demandés pour un seul niveau.
- **Les plinthes suivent leur sol** : celles d'un lot carrelage ne sont pas celles de toute la maison.
- **Une marge selon la mesure** : 5 % (10 % pour les murs et les plinthes), 5 points de plus quand la
  mesure est estimée. Un nombre doit être le même.
- **Rien ne change sans un clic** : l'artisan prend une quantité, remplit les cases vides, ou écrit à
  l'architecte avec un message préparé, qu'il envoie lui-même.
- **Tant que la base n'a pas la colonne**, le contrôle n'est pas proposé : le site peut être mis en
  ligne avant la migration.

## Conséquences

- Les sols ne se comparent un par un qu'une fois le revêtement de chaque pièce choisi.
- Un DPGF dont les lignes ne disent ni l'ouvrage ni l'unité reste « non contrôlé ».
- La valeur de l'écart suit les prix de l'artisan : sans prix, seule la quantité est montrée.
