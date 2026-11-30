# ADR 0408 — Chantiers et Messages en mode appli (lot R3)

- Statut : accepté le 30/11/2026 (« go pour R3 »). Suite des ADR 0405 (agenda) et 0406 (accueil,
  demandes).
- Fonctionnalité : F-209.

## Décision

1. **Chantiers** : la page n'attend plus la liste. Le serveur envoie la promesse des demandes et
   chantiers. Le navigateur l'affiche depuis le cache, qu'elle partage avec l'agenda, l'accueil et
   les demandes (`proActivityKey`), puis la remplace par les données fraîches. Exemples et état
   vide sont décidés comme avant (ADR 0184, 0241).
2. **Messages** : la liste des conversations (`my_conversations`, photos des interlocuteurs) a sa
   propre entrée de cache (`conversationsKey`), lue au serveur comme au navigateur
   (`conversations-data.ts`). Elle s'affiche aussitôt sur /pro/messages et à gauche d'une
   conversation ouverte. La conversation elle-même reste préparée par le serveur et était déjà
   en direct.
3. **En direct** (`useLiveRefresh`) :
   - une étape de chantier, une visite ou une nouvelle demande relit l'espace pro en cache ;
   - un nouveau message relit la liste des conversations.

   Toutes ces tables sont déjà diffusées (`chantier_events`, `appointments`, `requests`,
   `messages`) : aucune migration.

## Conséquences

- La fiche d'un chantier (/pro/chantiers/[id]) reste préparée par le serveur. Ce sera une suite
  possible, avec R4 (argent).
- Les pages d'exemple restent préparées par le serveur.
