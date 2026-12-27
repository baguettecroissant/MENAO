# ADR 0604 : la secrétaire et l'assistante après les essais au vrai modèle (F-437)

- Statut : accepté
- Date : 27/12/2026

## Contexte

Avant la mise en service, les deux bancs d'essai ont tourné avec le vrai modèle : 68 demandes à
l'assistante de l'espace artisan (66 justes) et 52 appels simulés à la secrétaire du téléphone
(46 justes). Les écarts de la secrétaire avaient presque tous la même suite : l'appelant raccroche
et rien n'est gardé, parce qu'elle faisait encore confirmer un numéro ou ouvrait l'agenda.

## Décision

Ce que le modèle suit mal passe côté serveur ; la consigne raccourcit.

- **Numéro dicté de travers** : `dictatedPhone` reconnaît le numéro qui appelle quand il est redit
  avec un chiffre ou une paire en moins ou en trop. Un autre numéro complet reste celui qui est
  dicté ; un numéro qui ne ressemble pas est redemandé.
- **Aucun numéro dicté** : le serveur prend celui qui appelle, plutôt que de refuser le message.
- **Visite** : la variable `regle_visite` porte une seule règle, proposer un créneau ou prendre un
  message, selon le réglage, les horaires et les minutes.
- **« En ce moment »** : la réponse de l'outil rappelle la consigne passagère de l'artisan.
- **Rendez-vous introuvable** : elle ne dit plus « je ne le trouve pas » ni « j'annule » avant de
  savoir.
- **Assistante** : un message reformulé dans la même réponse corrige sa carte ; il ne reste jamais
  deux cartes pour le même client.

## Conséquences

- La consigne Vapi se publie après les fonctions `voice-assistant` et `voice-session`, qui envoient
  `regle_visite`.
- Le banc de la secrétaire accepte un numéro dicté égal à celui qui appelle : c'est ce que garde le
  serveur.
