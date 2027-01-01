# ADR 0673 — Espace commercial V3 : la journée, le terrain, l'équipe (F-514)

Date : 1er janvier 2027. Statut : accepté. Complète les ADR 0418, 0453, 0538, 0625 et 0645.

## Contexte

Cinq conseillers commencent le 4 janvier : trois salariés, deux indépendants. Un responsable d'équipe
pourrait arriver plus tard. Les remarques reçues du terrain demandaient une seule liste de ce qu'il faut
faire, un vrai planning, les numéros visibles, des documents à envoyer et une vue d'équipe. Les garages
et le scooter plaisent : ils restent.

## Décision

1. **Cinq rubriques au téléphone** : Accueil, Planning, Terrain, Résultats, Outils, avec « Inscrire »
   toujours sous la main. Ce qui est personnel (primes, factures, carte, compte) est dans « Mon espace ».
   L'ancien planning de lancement garde tout, à `/commercial/lancement`.
2. **Une seule liste « À faire »**, calculée par la base (`commercial_todo`) : relances, essais qui finissent,
   dossiers bloqués, liens non ouverts, tâches, propositions du responsable. Cocher vaut pour la journée.
3. **Un planning** (`commercial_events`) réunit rendez-vous, appels, tournées et rendez-vous pris par Manon.
   Un seul rendez-vous à venir par prospect.
4. **La suite d'un contact se note en un geste**, après une visite ou un appel, avec les mêmes règles
   (`app.check_visit_outcome`).
5. **La présentation** part par un lien personnel, au nom et au métier de l'artisan, sans prix des formules
   supérieures (F-503). On sait si elle est ouverte ; le lien expire après 120 jours.
6. **Le livre d'or** : l'artisan écrit lui-même, coche son accord, et peut faire retirer son mot. Rien n'est
   publié sur le site.
7. **Le responsable** voit les résultats, les relances en retard et la couverture du secteur. Pour un
   salarié, un nombre de visites par jour, jamais d'heure. Pour un **indépendant, aucun agenda** : la base
   ne le renvoie pas, pas plus qu'un rendez-vous passé. Les tâches que chacun écrit pour soi ne sont
   jamais montrées. Aucune position n'est jamais enregistrée. L'accès est donné dans l'admin.
8. **Le classement de la semaine** suit le réglage d'équipe existant et ne montre que des nombres.

## Conséquences

- Cinq tables nouvelles, RLS activée, lecture et écriture par fonctions seulement (test 317).
- L'espace de démonstration contient tout, y compris la vue du responsable, sans rien enregistrer.
- Les captures du guide de formation montrent encore l'ancienne version et restent à refaire.
- TODO(legal) : les ambassadeurs (artisans qui en recommandent d'autres) restent une idée présentée, sans
  récompense ni engagement, jusqu'à l'avis du cabinet.
