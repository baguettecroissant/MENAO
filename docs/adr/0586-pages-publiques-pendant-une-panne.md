# ADR 0586 : une panne de la base ne vide plus les pages publiques (F-417)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Les pages publiques sont fabriquées à l'avance et refaites toutes les heures (spec §4.4). Leurs lectures
ignoraient une erreur de la base et la prenaient pour une liste vide. Si la base ne répondait pas au
moment précis où une page se refaisait, le résultat restait en cache une heure : formules sans prix,
inscription sans aucun métier à choisir, pages « métier × ville » introuvables pour les moteurs de
recherche. La saturation de la base de test, dans la nuit du 26 au 27 décembre, l'a mis en évidence : des
lectures des formules et des communes ont échoué pendant la construction du site.

## Décision

- Les lectures des pages publiques passent par `mustRead` (ADR 0575) : une erreur passagère est retentée
  une fois, puis elle remonte. La page déjà en cache reste servie, et la suivante réessaie.
- Le catalogue des métiers et des villes, les artisans d'une ville, les fiches et la date d'ouverture ne
  sont donc jamais gardés vides à cause d'une panne.
- Un lien personnel (visite à confirmer, inscription préparée, espace partenaire) ne dit plus « ce lien
  n'existe plus » quand la base n'a simplement pas répondu.
- Une vraie absence (métier retiré, lien effacé) rend toujours une page introuvable.

## Conséquences

- Si la base ne répond pas pendant la construction du site, la mise en ligne échoue au lieu de publier
  des pages vides. C'est voulu : on relance.
- Une page jamais fabriquée affiche « Réessayer » pendant la panne.
