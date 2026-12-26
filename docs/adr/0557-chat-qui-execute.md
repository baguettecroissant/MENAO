# ADR 0557 : « Demander à MENAO » exécute la demande (F-388)

Date : 26/12/2026. Statut : accepté. Complète les ADR 0346 et 0347.

## Contexte

Le chat répondait à des questions de métré sur un relevé de plans. Il ne connaissait ni le DPGF, ni les
prix de l'artisan, ni les temps de pose, et ne savait rien modifier. Un DPGF reçu de l'architecte n'avait
pas de chat du tout.

## Décision

- **Le chat travaille sur tout le dossier** : relevé, plans, DPGF ligne par ligne, écarts avec les plans
  (ADR 0556), bibliothèque de l'entreprise et de MENAO. Il s'ouvre aussi depuis un DPGF reçu.
- **Le modèle choisit, MENAO calcule.** Il désigne un ouvrage par son code et donne des quantités ; prix,
  heures, durée et achats viennent de `packages/core` (`plan-chat-price.ts`). Une réponse dont un chiffre
  ne vient d'aucun outil est renvoyée une fois au modèle, puis signalée à l'artisan
  (`plan-chat-check.ts`).
- **Rien ne change sans l'artisan.** « Passe les chambres en parquet », « augmente le lot de 5 % »
  préparent des changements (`plan-chat-actions.ts`) montrés avant et après. « Appliquer » les relit en
  base, les rapporte au dossier du moment, puis les enregistre en une fois
  (`artisan_apply_plan_chat`) ; un changement ne se fait pas deux fois.
- **Un DPGF calculé des plans se recalcule sans perdre les choix de l'artisan** : une quantité saisie reste
  tant que son calcul n'a pas bougé ; un prix saisi reste ; un ouvrage choisi à la place de celui proposé
  reste aussi.
- **Un poste oublié par l'architecte s'ajoute** dans un DPGF reçu, à la main ou depuis le chat. Le fichier
  Excel rendu garde le cadre de l'architecte : les postes ajoutés vont dans leur propre feuille, avec leur
  total.
- **Le travail se voit** : la fonction répond au fil de l'eau (`text/event-stream`), étape par étape. Sans
  cette option, elle répond comme avant, pour une application déjà installée.

## Conséquences

- Une réponse complexe demande plusieurs allers-retours avec le modèle : 14 au plus, 125 secondes.
- Le site s'affiche sans la migration : le chat d'un DPGF reçu et l'ajout d'un poste n'apparaissent
  qu'ensuite.
- Un prix vient d'une bibliothèque ou de l'artisan. Sans l'un ni l'autre, l'ouvrage est dit « sans prix »
  et reste hors du total.
