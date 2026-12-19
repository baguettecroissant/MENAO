# 0513 — Messagerie fiable (F-330)

Date : 19/12/2026

## Contexte

L'audit de la messagerie (19/12/2026) relevait : pas d'affichage immédiat à l'envoi sur le site,
tout l'historique chargé d'un coup, saut forcé en bas du fil à chaque message, « Lu » commun à
toute l'équipe (un salarié qui lit efface le non-lu du patron), messages comptés deux fois (bulle
Messages et cloche), carte de conversation inutilisée dans le code.

## Décision

- **Lu par personne** : table `message_reads` (chantier, compte, moment de lecture), RLS (chacun
  lit ses lignes, écriture par `mark_conversation_read` seulement). La lecture vaut jusqu'au
  dernier message du fil à cet instant. `my_unread_messages` et `my_conversations` comptent les
  non-lus de chacun (`app.message_unread_for_me`). `messages.read_at` reste le « Lu » montré à
  l'autre partie. Messages antérieurs au 19/12/2026 15 h (Paris) sans lecture propre : ancien
  état commun, pour ne pas faire réapparaître d'anciens non-lus.
- **Historique par pages** : `chantier_messages(p_chantier_id, p_before, p_limit)` ; le site et
  l'appli chargent les 60 derniers messages, puis « Voir les messages précédents ». Sans
  paramètre, tout le fil (appli déjà installée).
- **Envoi instantané sur le site** (comme l'appli, ADR 0195) : la bulle s'affiche avec « Envoi… »,
  puis disparaît quand le message revient du serveur ; en cas d'échec « Non envoyé · Réessayer ».
  Action `postMessage` appelée directement.
- **Défilement** : le fil descend à l'ouverture, à l'envoi et quand on est déjà en bas ; sinon une
  pastille « Nouveau message » le signale. Une page ancienne ajoutée en haut garde le message lu
  à sa place.
- **Cloche** : `my_unread_notifications` ne compte plus les notifications de messages (la bulle
  Messages les compte) ; ouvrir la conversation les marque lues.
- `ConversationCard` (site), inutilisée, retirée.

## Hors de ce lot

- Conversation fermée après un refus de devis : décision d'associé, inchangée.
- Vocaux, modèles de réponse, recherche dans les messages, notes internes : lot « messagerie
  riche ».
