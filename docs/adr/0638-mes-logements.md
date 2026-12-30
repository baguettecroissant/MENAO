# 0638 — « Mes logements » : autant de biens qu'on veut, chacun avec son usage

Date : 29/12/2026 · Fonctionnalité : F-477

## Contexte

« Mon logement » (ADR 0435) gardait une résidence principale et une secondaire. Un investisseur, un
gestionnaire ou un architecte a plusieurs biens, souvent ceux de ses clients.

## Décision

- `client_logements` gagne `usage` (principale, secondaire, location, client, autre) et `nom`. Une seule
  résidence principale, 300 biens au plus.
- **Compatibilité** : l'application déjà installée enregistre avec `on conflict (user_id, kind)`. `kind`
  reste donc sa place (principale ou secondaire, unique) et vaut null pour les autres biens. Un
  déclencheur le déduit de `usage`.
- **Un seul bien : rien ne change**, la page d'avant s'ouvre, avec un lien pour en ajouter un. Dès le
  deuxième : liste, recherche, filtres utiles seulement, puis la fiche de chaque bien avec ses devis et
  ses chantiers.
- **Chaque demande a son bien** : choisi au départ (« Pour quel logement ? », `projects.logement_id`),
  sinon retrouvé par l'adresse, ou par le code postal quand un seul bien y est. En cas de doute, aucun.
- La description jointe à la demande vient du bon bien. L'artisan ne voit jamais le nom donné au bien, ni
  son usage, ni donc le nom d'un client.

## Conséquences

- Ordre de mise en service : migration `20270206090000`, fonction `analyze-need`, puis le site.
- Un bien supprimé laisse ses demandes et chantiers dans l'espace, sans lien.
