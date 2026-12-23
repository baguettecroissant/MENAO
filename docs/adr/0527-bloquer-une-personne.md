# 0527 — Bloquer une personne dans la messagerie (F-344)

Date : 23/12/2026

## Contexte

Google Play exige, pour toute application où deux personnes s'écrivent, de pouvoir signaler un
message **et** bloquer une personne. MENAO avait le signalement (F-40), pas le blocage.

## Décision

- **Le blocage vaut entre un particulier et une entreprise**, pas un salarié, et dans toutes leurs
  conversations. Chaque côté gère le sien (`conversation_blocks`). Pour l'entreprise, le patron ou un
  chef ; un ouvrier voit que l'entreprise a bloqué, sans pouvoir débloquer.
- **La base tient le verrou.** Un déclencheur sur `messages` refuse tout message entre les deux
  parties, dans les deux sens, quelle que soit la fonction qui l'écrit : texte, photo, document,
  vocal, créneaux, choix d'un créneau dans le fil. Sans message, il n'y a pas de notification.
- **Pas de contournement.** Si le particulier a bloqué l'entreprise, le texte libre du journal du
  chantier est refusé aussi. Aucune nouvelle demande ne passe entre deux parties bloquées, et
  l'artisan sort de la liste proposée (`match_artisans`).
- **Le chantier continue** : devis, paiements, documents, rendez-vous, photos du suivi, avis et
  litiges ne changent pas. Bloquer n'est pas un moyen d'échapper à un engagement signé.
- **La personne bloquée n'est pas prévenue.** Elle lit « Vous ne pouvez plus écrire dans cette
  conversation. » ; la RLS ne lui montre pas le blocage de l'autre.
- **Écrans**, identiques sur le site et dans l'application : menu « ⋯ » de l'en-tête et lien dans le
  signalement d'un message, confirmation qui dit ce qui change, « Débloquer » en bas de la
  conversation, étiquette « Bloqué » dans la liste.
- Ses propres blocages font partie de l'export des données personnelles.

## Limites

- Les appels téléphoniques ne passent pas par MENAO : ils ne sont pas bloqués, la confirmation le dit.
- Une demande envoyée avant le blocage reste traitable ; si elle devient un chantier, sa conversation
  est bloquée elle aussi.
- La fiche publique d'un artisan bloqué reste visible : elle est ouverte à tous.
- Un client sans compte MENAO (carnet de l'artisan) n'a pas de conversation : rien à bloquer.
