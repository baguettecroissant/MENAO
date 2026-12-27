# ADR 0584 : la suite d'une offre, jusqu'au devis (F-415)

- Statut : accepté
- Date : 2026-12-27
- Remplace le parcours de l'ADR 0289, s'appuie sur l'ADR 0480

## Contexte

Pour passer un appel d'offres en devis, MENAO demandait au maître d'ouvrage de décrire ses travaux
depuis la fiche publique de l'artisan (ADR 0289) : trois étapes, impensables pour une mairie ou un
promoteur. Depuis, l'ADR 0480 permet un devis pour un client de l'artisan, signé en ligne sans compte.
La page n'en profitait pas. Le suivi (envoyé, retenu, non retenu) était caché dans « Modifier ».

## Décision

- **« Devis à faire signer en ligne »** rejoint les autres façons de rendre l'offre. Il ouvre le tiroir
  « Nouveau devis » : le client du carnet ou un nouveau, puis le chantier, au nom du projet.
- L'éditeur s'ouvre avec `?dpgf=<appel d'offres>` : **s'il est vide, il reprend seul les postes
  chiffrés**, un lot par partie, les options en lignes « Option ».
- **Une question à la fois** au bas de la page : « Offre envoyée à l'architecte ? », puis « L'architecte a
  répondu ? ». « Marché obtenu » ouvre aussitôt le devis, et reste rappelé en tête de la page.
- Le tiroir rappelle que le client est celui qui signe et paie, pas l'architecte.
- L'ancien encart en trois étapes disparaît.

## Conséquences

- Aucune migration : le chantier déjà créé est retrouvé par son nom, celui du projet. S'il est renommé
  ensuite, la page propose de nouveau de créer un devis.
- Les clients venus d'une demande MENAO ne sont pas proposés ici : leur devis part de leur chantier,
  avec « Reprendre un DPGF ».
- Un client professionnel demande la formule Premium ou Ultimate ; les appels d'offres sont dans
  Ultimate.
