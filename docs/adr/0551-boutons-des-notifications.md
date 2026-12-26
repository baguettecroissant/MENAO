# ADR 0551 : répondre depuis la notification (F-381)

Date : 26 décembre 2026. Suite de l'ADR 0222 (« Accepter en un toucher ») et de la revue de l'appli (ADR 0546).

## Contexte

La vitesse de réponse décide souvent du chantier. La notification d'une nouvelle demande arrivait bien, mais il
fallait ouvrir l'appli, retrouver la demande, puis accepter. Même chose pour répondre à un message.

## Décision

- Nouvelle demande et ses rappels : deux boutons, « Accepter » et « Voir ». « Accepter » ouvre la demande avec la feuille des trois
  créneaux déjà affichée : l'artisan vérifie les heures et envoie. Rien n'est proposé au client sans ce dernier geste.
- Message : un bouton « Répondre » avec un champ. Le texte part comme un message ordinaire à l'ouverture de la
  conversation ; s'il ne part pas (réseau coupé), il revient dans le champ avec l'erreur.
- Les boutons ouvrent l'application (`opensAppToForeground`). Répondre sans l'ouvrir demanderait de lire la
  session d'un téléphone verrouillé et une dépendance native de plus (`expo-task-manager`).
- Trois défauts vus seulement sur l'iPhone simulé, corrigés : les deux jeux de boutons se déclarent l'un après l'autre
  (ensemble, le second effaçait le premier) ; la feuille des créneaux attend que l'écran soit arrivé ; une feuille,
  une photo ou un aperçu resté ouvert se ferme quand une notification ouvre un autre écran (`useDismissable`).
- Les noms et la lecture des boutons sont dans `packages/core/src/push-actions.ts`, testés. La fonction `notify`
  ajoute `categoryId` ; l'application déclare les boutons à chaque ouverture.

## Conséquences

- Visible seulement avec la prochaine version de l'application. Une version plus ancienne ignore `categoryId` et
  affiche la notification comme avant.
- La fonction `notify` est à redéployer. Dans l'ordre inverse, rien ne casse : pas de boutons, c'est tout.
