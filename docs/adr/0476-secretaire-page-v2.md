# 0476 — Page Secrétaire simplifiée (V2)

- Statut : accepté
- Date : 12/12/2026
- Fonctionnalité : F-280

## Contexte

La page Secrétaire (site `/pro/secretaire` et appli) empilait tout : en-tête avec « L'appeler
pour essayer » et « Mettre en pause », quatre grosses cartes de chiffres, la liste complète des
appels en grandes cartes (jusqu'à 100, sans pagination), la carte « Votre ligne », « Ce qu'elle
fait pour vous » avec un petit lien « Tout régler », et une carte « Entendre votre secrétaire »
qui doublait le bouton du haut. Retour de l'utilisateur : trop long, réglages mal placés,
doublons. Maquette « V2 simplifiée » validée le 12/12/2026.

## Décision

- **En haut** : la secrétaire et son état, un interrupteur « En service / En pause » et un seul
  bouton « Réglages » (roue dentée dans l'appli). Un bandeau jaune n'apparaît que si la ligne
  demande une action (vérifier ou brancher).
- **Chiffres** sur une seule ligne (site) ou trois petites cases (appli).
- **« Ce qu'elle fait pour vous »** en pastilles, grises quand la règle est coupée, avec
  « Modifier ».
- **Appels** façon boîte de réception : onglets « À traiter / Traités / Tous » (site) ou
  « À traiter / Tous » (appli), regroupés par jour, une ligne compacte par appel, 20 à la fois
  avec « Voir les suivants ». Sur grand écran, le détail de l'appel choisi s'affiche à droite ;
  ailleurs, toucher un appel ouvre sa fiche. Dans l'appli, glisser un appel vers la gauche le
  marque traité, et un bouton rappelle directement.
- **Réglages** : la carte « Votre ligne », l'essai (« Entendre votre secrétaire ») et le détail
  des règles y passent ; plus de doublon sur la page des appels.

La pagination se fait côté écran sur les 100 derniers appels déjà chargés (inchangé).
Enregistrements audio : toujours aucun (ADR 0472), en attente d'une décision.

## Conséquences

- `SecretaryInbox` (client) remplace `SecretaryCallList` ; `secretaryDutyRules` partage les
  règles entre les pastilles et le détail.
- `?vue=traites` redevient un onglet à part entière.
