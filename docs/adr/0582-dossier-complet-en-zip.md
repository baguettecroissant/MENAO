# ADR 0582 : le dossier de consultation complet, déposé d'un coup (F-412)

- Statut : accepté
- Date : 2026-12-27

## Contexte

L'architecte envoie un ZIP : règlement, CCTP par lot, DPGF par lot, plans. Depuis l'ADR 0580, MENAO y
trouve le DPGF ou les plans, mais l'artisan devait revenir trois fois au même ZIP : pour le DPGF, pour
le cahier des charges, puis pour les plans.

## Décision

- Du ZIP déposé avec « J'ai le DPGF de l'architecte », MENAO prend le DPGF (l'artisan dit lequel s'il
  y en a plusieurs), puis **joint les cahiers des charges de son lot** et ceux qui valent pour tous,
  cinq au plus. Le lot vient du nom du fichier, ou du dossier où il est rangé. Chaque pièce s'affiche
  avant l'envoi et se retire d'un geste.
- **Les plans ne sont pas lus d'office** : une lecture passe par l'IA et compte dans la formule. La
  page de l'appel d'offres propose « Utiliser ces plans », déjà sortis du ZIP.
- Le ZIP reste dans le navigateur le temps de la visite (`tender-zip.ts`) et n'est jamais envoyé. Page
  rechargée, il est oublié : l'artisan retrouve l'invitation habituelle à déposer ses plans.
- Déposé du côté « J'ai seulement les plans », un ZIP qui contient un DPGF propose de partir de lui,
  sans redéposer le fichier ni ressaisir le projet.
- Le nom du projet est proposé d'après celui du ZIP, sans « DCE », dates ni version, et seulement si
  le champ est vide.

## Conséquences

- Aucun changement en base ni dans les fonctions.
- Un cahier des charges qui n'a pas pu être joint (scan, fichier protégé) est signalé sur la page.
- Le tri se fait sur les noms : un fichier mal nommé reste à déposer à la main.
