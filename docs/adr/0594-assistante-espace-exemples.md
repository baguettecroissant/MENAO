# ADR 0594 : L'assistante dans l'espace d'exemples (F-426)

- Statut : accepté
- Date : 2026-12-27

## Contexte

L'assistante personnelle (ADR 0590) se tient au coin de chaque page de l'espace artisan, mais
manquait à l'espace d'exemples (ADR 0184), celui que l'artisan découvre pendant la vérification de
son dossier et que les conseillers montrent sur le terrain (ADR 0205, ADR 0522). La vraie assistante
lit et écrit dans la base, et chaque question a un coût : elle ne peut pas répondre à la place d'une
entreprise fictive, ni dépendre du réseau d'un parking.

## Décision

- **La même sonnette, la même discussion, les mêmes cartes.** `AgentCorner` et `AgentPanel` reçoivent
  l'assistante (`Agent`) : la vraie (`useAgent`) ou celle des exemples (`useExampleAgent`).
- **Des demandes prêtes à toucher, sans saisie.** Les réponses sont écrites dans
  `packages/core/src/space-examples-agent.ts` à partir des données que montrent les écrans d'exemple :
  même visite, mêmes appels, même devis en attente, même solde à recevoir. Les gestes passent par
  `prepareAgentActions`, comme les vrais ; les créneaux par `agentFreeSlots`.
- **Aucun appel à l'IA, à la base ni au réseau.** Tout se joue dans le navigateur, et repart de zéro
  quand la page est rechargée. Une ligne le dit sous la discussion.
- Le point du jour (`BriefView`) est partagé ; ses lignes viennent de `exampleDay`, comme l'accueil
  d'exemple.

## Conséquences

- La démonstration ne coûte rien, répond toujours pareil et ne peut écrire à personne.
- Une donnée d'exemple changée change la réponse : l'essai du cœur rejoue toutes les demandes à
  72 moments de la semaine (week-end, vendredi, soir, changement d'année).
- Un geste fait dans la discussion (créneau bloqué) n'apparaît pas dans l'agenda d'exemple, qui vient
  du serveur.
