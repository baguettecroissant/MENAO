# ADR 0470 — Secrétaire sur la ligne de l'artisan, lot 1 (F-274)

Date : 11/12/2026 · Statut : accepté

## Contexte

La secrétaire de l'artisan (ADR 0232, voix ADR 0469) ne répondait qu'à l'appel d'essai lancé
depuis son espace. Décision du 10/12/2026 : elle prend les appels que l'artisan ne décroche pas
sur sa propre ligne, dans tous les cas où il ne répond pas (occupé, absent, injoignable). Le lot 1
couvre le serveur et la base ; les écrans (réglage de la ligne, pause, numéro à composer) viendront
au lot 2, la maquette étant en cours de validation.

## Décisions

1. **Renvoi conditionnel.** L'artisan garde son numéro : il renvoie sa ligne vers un numéro MENAO
   avec le code de renvoi « sur non-réponse, occupation et injoignabilité »
   (`**004*numéro**15#`, délai de 15 s ; 20 s avant F-450, la messagerie passait devant). Ses clients composent toujours son numéro.
2. **Numéros Twilio importés dans Vapi, sans assistante.** Chaque numéro a la Server URL de l'Edge
   Function `voice-assistant` (même identifiant, en-tête `X-Vapi-Secret`). Vapi envoie alors un
   message `assistant-request` à chaque appel ; la réponse (en moins de 7,5 s, limite fixe de
   Vapi, pas de nouvel essai) donne l'assistante « Secrétaire artisan »
   (`VAPI_SECRETARY_ASSISTANT_ID`) avec la même voix, les mêmes variables et le même jeton signé
   que l'appel d'essai. La préparation est partagée (`supabase/functions/_shared/secretary.ts`).
   Le jeton d'un vrai appel vaut 60 minutes.
3. **Un numéro partagé, des numéros dédiés en secours.** Table `secretary_numbers` (E.164 unique,
   `twilio`, `partage` ou `dedie`, artisan pour un dédié, identifiant Vapi, actif). Un numéro
   partagé sert à tous les artisans : l'artisan est retrouvé par la ligne d'origine du renvoi.
   Un numéro dédié à un artisan sert quand l'origine n'arrive pas (opérateur qui ne la transmet
   pas). Lecture et écriture par l'équipe MENAO ; le patron ou le chef d'équipe lit son numéro
   dédié.
4. **Identification par la ligne d'origine.** Vapi expose, pour un numéro Twilio, le paramètre
   `ForwardedFrom` de Twilio dans `call.transport.forwardedFrom` (schéma `TwilioTransport` de
   l'API Vapi, `https://api.vapi.ai/api-json` : « the phone number from which the call was
   forwarded », absent si l'appel n'a pas été renvoyé). Repli lu sans planter si un jour il
   apparaît ailleurs : `ForwardedFrom` ou en-tête SIP `Diversion` dans
   `call.phoneCallProviderDetails` (non documenté). La ligne renvoyée de l'artisan est
   `secretary_settings.forward_line` (E.164, unique entre artisans). Ordre : ligne d'origine, puis
   numéro dédié ; sinon l'appel n'est pas attribué. Le numéro appelé doit être un numéro MENAO
   actif (`message.phoneNumber.number`, sinon l'identifiant Vapi `call.phoneNumberId`). Règle pure
   dans `@menao/core` (`resolveSecretaryLine`), appliquée par la base dans
   `voice_secretary_resolve`, qui rend aussi le contexte de l'appel (une seule requête).
5. **Conditions** : artisan validé, formule avec la secrétaire (`agents.secretaire`) et au moins
   une ligne (`agents.lignes` ≥ 1). Les minutes épuisées ne bloquent pas : mode « message »,
   comme pour l'essai. Minutes comptées à la fin de l'appel (`end-of-call-report`, agent
   `secretaire`), d'après le jeton ; vrai appel sans jeton lisible : l'artisan est retrouvé de la
   même façon depuis le message de Vapi.
6. **Pause** (`secretary_settings.paused`, réglage au lot 2) : l'appel n'est pas pris. Vapi lit
   une phrase courte (« L'entreprise que vous appelez n'est pas joignable pour le moment. Merci de
   rappeler un peu plus tard. Au revoir. ») puis raccroche. Écarté : laisser sonner vers le
   répondeur de l'opérateur, impossible une fois l'appel renvoyé et décroché par Vapi. L'artisan
   qui veut retrouver son répondeur annule son renvoi (`##004#`). Même phrase quand la formule ne
   comprend plus la secrétaire ; « Ce numéro n'est pas attribué » quand aucun artisan n'est
   trouvé. Jamais le nom de l'entreprise, ni MENAO, ni la raison. Phrases dans
   `SECRETARY_LINE_MESSAGES` (`@menao/core`).
7. **Numéro de l'appelant capté.** `call.customer.number` (message de Vapi, authentifié par le
   secret du serveur) est relu à voix haute dans la variable `{{appelant}}` (« zéro six,
   douze, … »), vide si le numéro est masqué. La consigne propose « Je vous rappelle bien au … ? »
   au lieu de le faire dicter. Les outils `secretaire_reserver` et `secretaire_message` reçoivent
   `numero_appelant: true` quand le client confirme : le serveur relit alors le numéro dans le
   message de Vapi, jamais dans les arguments ni dans les variables (non signées).
   `secretary_messages` gagne `channel` (`essai` ou `telephone`) et `caller_phone_captured`.
8. **Consigne versionnée** : `docs/vapi/consigne-secretaire-artisan.md`, publiée par
   `scripts/vapi-publier-secretaire.mjs` (premier message et message système ; `--outils` pour les
   définitions des outils). La clé privée Vapi est lue dans l'environnement.
9. **Annonce IA inchangée.** Pas de « Je suis une intelligence artificielle » dans le premier
   message (décision du 06/11/2026) ; elle le dit si on le lui demande.
   TODO(legal) : annonce IA (AI Act, article 50) et information de l'appelant, à faire valider
   par l'avocat, comme pour l'appel d'essai.

## Conséquences

- Les numéros sont enregistrés à la main par l'équipe (pas d'écran au lot 1), après achat chez
  Twilio sur accord (lot 0) et import dans Vapi sans assistante.
- Le lot 2 ajoutera les écrans : ligne renvoyée, pause, codes de renvoi à composer, numéro dédié.
- Un appelant qui compose directement le numéro partagé entend « Ce numéro n'est pas attribué ».
- À vérifier au premier vrai appel : présence de `call.transport.forwardedFrom` avec un renvoi
  d'un opérateur français, et présence du jeton dans `call.assistantOverrides` des messages
  suivants (sinon le repli par le message de Vapi s'applique).
