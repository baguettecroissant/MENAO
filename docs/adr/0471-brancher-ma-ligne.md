# ADR 0471 — « Brancher ma ligne », lot 2 de la secrétaire sur la ligne (F-275)

Date : 11/12/2026 · Statut : accepté

## Contexte

Le lot 1 (F-274, ADR 0470) a posé le serveur : numéros MENAO, ligne renvoyée
(`secretary_settings.forward_line`), pause, résolution de l'artisan à chaque appel. Il manquait
les écrans : l'artisan doit pouvoir brancher sa ligne seul, en quelques touchers, vérifier que
le renvoi marche, mettre sa secrétaire en pause et la débrancher. Maquette validée : « Brancher »
(parcours en 3 étapes) et « Main » (en-tête avec pause, carte sombre « Votre ligne »).

## Décisions

1. **Deux modes de renvoi** (`secretary_settings.forward_mode`, vide tant que la ligne n'est pas
   branchée) :
   - `sans_reponse` (conseillé) : renvoi sur non-réponse en 20 s, occupation et injoignabilité,
     code `**004*<numéro national>**20#`, annulé par `##004#` ;
   - `toujours` : renvoi inconditionnel, `**21*<numéro national>#`, annulé par `##21#`.
     Codes GSM communs à Orange, SFR, Bouygues et Free. Calcul pur dans `@menao/core`
     (`forwardingCodes`), lien `tel:` avec « # » encodé `%23` (RFC 3966), « \* » gardé.
2. **Numéro MENAO à composer** : le numéro dédié actif de l'artisan s'il en a un, sinon le premier
   numéro partagé actif (ordre d'enregistrement). Même règle en base
   (`app.secretary_target_number`) et dans le cœur (`pickSecretaryTarget`).
3. **Fonctions de la base** (patron ou chef d'équipe, `app.my_manager_artisan_id()`) :
   `my_secretary_line()` (ligne, mode, numéro à composer, vérifiée le, en pause),
   `secretary_line_setup(p_line, p_mode)` (E.164, formule avec la secrétaire et au moins une
   ligne, pas un numéro MENAO, unique entre artisans avec un message lisible, vérification remise
   à vide, renvoie le numéro à composer), `secretary_line_disconnect()`,
   `secretary_set_paused(p_paused)`.
4. **Vérification par un vrai appel.** Une ligne est « vérifiée » (`line_verified_at`) dès qu'un
   appel arrive par le renvoi depuis cette ligne : `voice_secretary_resolve` (désormais
   `volatile`) la marque au passage, même en pause ou hors formule (le renvoi, lui, marche).
   Pour vérifier tout de suite, l'écran lance l'Edge Function `secretary-line-check` : appel
   sortant Vapi (`POST https://api.vapi.ai/call`, champs vérifiés dans `CreateCallDTO` de
   `https://api.vapi.ai/api-json` : `phoneNumberId`, `customer.number`, `assistant` transitoire)
   depuis le numéro MENAO vers la ligne de l'artisan. L'assistante transitoire dit une phrase et
   raccroche (`endCallPhrases`), `maxDurationSeconds` 45 (le renvoi « sans réponse » attend
   20 s), aucune messagerie détectée, `serverMessages` vide (ni minutes comptées, ni journal).
   Si le renvoi marche, l'appel revient sur le numéro MENAO : l'appelant présenté est alors un
   numéro MENAO, `voice_secretary_resolve` (nouvel argument `p_caller`) rend `verification`,
   voice-assistant lit « Votre ligne est bien branchée. Au revoir. » et l'appel n'est pas pris.
   L'écran relit `my_secretary_line()` toutes les 2,5 s pendant 60 s, puis « C'est branché » ou
   une aide (réessayer, conseiller).
5. **Limite** : 3 vérifications par heure et par artisan, tenue par la base
   (`voice_secretary_line_check`, table `secretary_line_checks`, RLS : lecture par l'équipe MENAO,
   écriture par le serveur seulement). La vérification n'est comptée que si elle peut partir.
   Sans `VAPI_PRIVATE_KEY`, sans numéro MENAO ou sans identifiant Vapi du numéro : réponse
   « vérification indisponible », rien n'est compté, rien ne plante.
6. **Écrans** (site `/pro/secretaire` et `/pro/secretaire/brancher`, appli `pro-secretaire` et
   `pro-secretaire-brancher`) : en-tête « {voix} répond pour vous » avec l'avatar de la voix et
   la pastille (rouge en pause ou sans minutes), état sur la ligne, « Mettre en pause » /
   « Reprendre » ; carte sombre « Votre ligne » (vérifiée le…, en attente, pas encore branchée).
   Parcours : 1. quand décrocher (deux cartes, « Conseillé »), 2. la ligne (préremplie avec le
   numéro du compte), 3. le code, « Activer sur mon téléphone » (lien `tel:`) sur un téléphone,
   code en grand et « Tapez ce code sur votre portable puis appuyez sur Appeler » sur ordinateur,
   aide « Ligne fixe ou standard ? » vers le contact du site (l'écran Contact dans l'appli), puis
   la vérification et « C'est branché ». Seul l'artisan dont la formule comprend la secrétaire y
   accède ; sinon la présentation « non incluse » existante. Aucun achat dans l'appli (règle 10).
7. **Débrancher** : le code d'annulation est montré d'abord (lien `tel:` sur téléphone), puis
   « C'est fait, débrancher » oublie la ligne. Une ligne oubliée mais encore renvoyée ferait
   entendre « Ce numéro n'est pas attribué » aux clients : d'où l'ordre code puis confirmation.
8. **Pause expliquée simplement** : en pause, la secrétaire répond une phrase courte puis
   raccroche (ADR 0470) ; pour que le téléphone sonne normalement, il faut débrancher. La phrase
   de la maquette (« vos appels sonnent normalement ») est corrigée en ce sens.

## Conséquences

- À configurer hors code : `VAPI_PRIVATE_KEY` dans les secrets des Edge Functions (déjà utilisée
  par les scripts de publication), au moins un numéro MENAO actif dans `secretary_numbers` avec
  son `vapi_phone_number_id`, déploiement de la fonction `secretary-line-check`.
- À vérifier au premier essai réel : qu'un opérateur français présente bien le numéro MENAO comme
  appelant sur l'appel revenu par le renvoi (sinon la secrétaire décroche l'appel de vérification
  jusqu'à la fin des 45 s, et la ligne est quand même marquée vérifiée), et que Twilio accepte
  l'appel sortant puis entrant sur le même numéro.
- Les lots 3 et 4 (appels résumés, fiche d'appel, nouveaux réglages) restent à faire.
