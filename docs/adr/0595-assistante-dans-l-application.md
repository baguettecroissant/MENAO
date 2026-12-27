# ADR 0595 : l'assistante dans l'application, une seule discussion (F-427)

- Statut : accepté
- Date : 2026-12-27

## Contexte

L'assistante personnelle de l'artisan (F-422, ADR 0590) ne vivait que sur le site. Or l'artisan est
sur ses chantiers, le téléphone en main : c'est là qu'elle doit être « sous la main, à tout moment ».
L'application gardait l'ancien assistant de la page Aide, qui répond mais ne fait rien.

La logique de la discussion (réponse au fil de l'eau, reprise après une coupure, gestes faits ou à
confirmer, texte corrigé avant l'envoi, échecs) était écrite dans des composants React du site : la
recopier dans l'application aurait donné deux assistantes qui finissent par diverger.

## Décision

- **Une seule discussion, dans `packages/core`** : `createAgentChat(backend)` tient l'état et
  l'ordre des opérations, sans interface ni réseau ; `AgentBackend` est ce que chaque côté fournit
  (lire le fil, demander, confirmer, annuler, oublier). Le site, l'application et l'espace
  d'exemples (`exampleAgentBackend`) sont trois branchements du même magasin. La lecture de la
  réponse au fil de l'eau (`readEvents`) rejoint aussi `packages/core`.
- **La sonnette sur chaque écran de l'espace artisan de l'application** : posée au-dessus de la
  barre d'onglets, en haut à droite des écrans ouverts par-dessus, en rond blanc sur les photos.
  Elle tinte pendant que l'assistante travaille et porte le nombre de gestes à confirmer.
- **Garder le doigt sur la sonnette** ouvre la discussion et écoute aussitôt : une demande se dicte
  sans rien toucher d'autre.
- **Un écran plein** plutôt qu'une feuille : le clavier, les textes à corriger et les longues
  réponses y tiennent. Un écran ouvert depuis une réponse se pose par-dessus ; Retour ramène à la
  discussion. L'appel depuis un chantier transmet ce chantier.
- **La réponse arrive même discussion fermée** : un message bref avec « Voir ». Un geste passé fait
  relire l'écran affiché (`emitLiveChange`).
- **Page Aide** : l'assistante remplace l'ancien assistant dès qu'elle est en service ; tant que la
  base ne la connaît pas, la sonnette reste cachée et l'ancien assistant demeure.
- **Règle 10** : l'application n'ouvre jamais la page des formules ; un lien de ce type, ou vers les
  appels d'offres (sur le site seulement), n'est pas montré.

## Conséquences

- Un défaut corrigé dans la discussion l'est des deux côtés, avec les mêmes essais
  (`packages/core/test/space-agent-chat.test.ts`).
- Visible dans l'application à la prochaine version envoyée aux magasins ; l'ancienne fonction
  `artisan-assistant` reste en service pour les versions déjà installées.
- En passant : la bande vide entre le clavier de l'iPhone et le pied des écrans disparaît, le bandeau
  « Données d'exemple » n'est plus recouvert par le fond bleu, et l'accueil se relit à l'entrée et à
  la sortie des exemples. Dans une conversation, le dernier message reste visible quand le clavier
  s'ouvre.
