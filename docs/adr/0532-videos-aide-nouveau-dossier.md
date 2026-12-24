# 0532 — Les seize vidéos d'aide montrent le nouveau dossier (F-350)

Date : 24/12/2026

## Contexte

Le dossier de l'artisan a changé d'allure (ADR 0531) : une chemise bleue sur l'établi, des feuilles,
un mètre ruban pour l'avancement, et la même page crème et bois pour l'inscription. Les seize vidéos
d'aide (ADR 0524), refaites la veille, montraient encore les anciens écrans. Un artisan qui ouvre une
vidéo doit reconnaître l'écran qu'il a sous les yeux.

L'application lit les mêmes fichiers, mais ses écrans à elle n'ont pas changé.

## Décision

- **Les écrans sont refilmés, rien d'autre ne bouge** : même voix, mêmes textes, mêmes durées, mêmes
  décors. Chaque élément soulevé hors du téléphone est recalé sur sa nouvelle place, et les cases à
  cocher prennent le trait de crayon du dossier.
- **Deux séries dans le même compartiment** : celle du site sous `aide-videos/site/`, celle de
  l'application à la racine, intacte. `helpVideoUrls(url, id, "site" | "app")` choisit ; sans
  précision, c'est l'application, pour que les versions déjà installées ne changent pas.
- **Dépôt** : `scripts/aide-videos.mjs --prefixe site`. Les sources et les captures restent hors Git,
  dans `medias/films/aide-v3`.

## Limites

- Quand un écran du dossier change, sa vidéo est à refaire : les captures sont prises sur un compte
  fictif de la base de test.
- Quand l'application prendra la nouvelle allure, `HelpVideoCard` demandera la série du site et les
  anciens fichiers pourront partir.
- Chaque série a son numéro de version (`HELP_VIDEO_FILES`) : l'augmenter après un nouveau dépôt, les
  navigateurs gardent une adresse 24 heures.
