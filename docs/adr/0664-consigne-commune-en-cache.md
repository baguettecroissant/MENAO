# ADR 0664 — Une seule consigne en cache pour tous les artisans (F-505)

Date : 01/01/2027. Statut : accepté.

## Contexte

La consigne de l'assistante et ses outils pèsent environ 50 000 jetons. Relus depuis le cache, ils coûtent
0,005 $ ; écrits, 0,125 $. Or la consigne contenait le prénom choisi (quatre), le site ou l'application, et
le droit de joindre un fichier : autant de textes différents, donc autant de caches séparés, gardés cinq
minutes. Une question posée après un silence coûtait 0,13 $ au lieu de 0,02 à 0,03 $, soit près de la
moitié du coût de l'assistante écrite en production.

## Décision

- `AGENT_GUIDE` est une constante : mêmes caractères pour tous, sans valeur insérée. Le guide de l'espace
  y parle de « l'assistant », sans prénom.
- `agentSelf` suit, en moins de 5 000 signes : prénom et genre, fichiers joints, et la formule.
- Le texte commun est la version neutre, sans achat ni chemin vers un achat. Le site y ajoute la formule de
  chaque écran ; l'application ne la reçoit jamais (CLAUDE.md règle 10).
- La consigne commune reste une heure en cache (écriture à 2 fois le prix d'entrée au lieu de 1,25).
  `ai_runs` compte ce prix exactement.
- `eval/run.ts --apercu`, lancé par la CI, refuse deux versions de la partie commune et tout achat cité
  dans l'application.

## Conséquences

- Simulation, 100 questions par artisan et par mois : environ 35 % de moins à 10 artisans, 55 % à 50 ;
  l'écart se réduit ensuite, l'ancien cache servant déjà souvent. Avec un ou deux artisans, l'heure de
  cache coûte un peu plus cher qu'avant.
- Les outils dépendent de la place dans l'entreprise : un chef d'équipe et un ouvrier gardent leur propre
  cache. Leur montrer les outils du patron pour économiser n'est pas souhaitable.
- Ajouter une valeur dans `AGENT_GUIDE` fait perdre tout le bénéfice : elle va dans `agentSelf` ou avec la
  demande.
