# ADR 0475 — Secrétaire : corrections après les premiers vrais appels (F-279)

Date : 12/12/2026 · Statut : accepté

## Contexte

Quatre vrais appels de test sur staging (12/12/2026, artisan de démonstration en formule
Entreprise, un samedi) ont montré quatre défauts :

1. **SMS promis mais jamais envoyé** : les réponses de `secretaire_message` et `secretaire_urgence`
   faisaient dire « Vous allez recevoir un SMS de confirmation » et « l'artisan est prévenu par
   SMS » dès que le réglage était actif, avant tout envoi ; or le fournisseur de SMS n'est pas
   configuré sur staging (`secretary_sms` vide).
2. **Nom de l'entreprise mal prononcé** : « Marchetti Plâtrerie & Clim » lu « Marché type
   loterie en clim ».
3. **Numéro relu faux** : `{{appelant}}` était en toutes lettres ; le modèle le reconvertissait en
   chiffres et s'est trompé une fois (« 07 422 42 19 75 02 » pour 07 82 99 75 02).
4. **Règle interne dite à voix haute, pas de créneaux** : pour un devis sur place, « je ne peux pas
   prendre de rendez-vous directement, car l'agenda n'est pas ouvert à la réservation », sans
   appeler `secretaire_creneaux`. Les variables de l'appel étaient pourtant justes
   (`rendez_vous` « oui », `mode` « complet », lues dans l'historique Vapi) et les outils bien
   attachés. Cause : l'appel avait lieu un samedi (`ouvert` « non ») ; la consigne imposait au
   modèle de commencer sa première réponse par « Nous sommes fermé…, mais je prends votre
   demande », ce qui le poussait à prendre un message et à se justifier. Le banc d'essai a
   reproduit le défaut (cas `devis-ferme-samedi`, un appel sur deux en échec).

## Décisions

1. **SMS annoncé seulement s'il est parti** : la réponse de l'outil attend l'envoi (au plus 3 s,
   puis l'envoi se termine après la réponse sans être annoncé) et n'annonce le SMS que s'il est
   réservé en base, que le fournisseur est configuré et que l'envoi est accepté ; sinon elle dit
   « Ne parle pas de SMS. ». L'artisan « reçoit le message dans son application » (notification
   `secretaire_message`), « et par SMS » seulement si le SMS d'urgence est parti. Textes dans
   `secretarySavedResult` et `secretaryUrgentResult` (`@menao/core`, testés), repris par le banc.
2. **Nom dit par la voix** : `{{entreprise}}` et la phrase d'accueil par défaut utilisent
   `spokenCompanyName` (« & » → « et », « + » → « plus », « / » et signes lus de travers retirés) ;
   les SMS, la fiche et les pages gardent le nom affiché. Nouveau réglage facultatif **« Nom
   prononcé »** (`secretary_settings.spoken_name`, 80 caractères, migration
   `20261212130000_secretaire_nom_prononce`, argument `p_spoken_name` de
   `save_secretary_settings`, `nom_prononce` dans `voice_secretary_context`) : s'il est rempli,
   il remplace le nom pour la voix seulement. Champ dans les réglages de la secrétaire (site et
   application). La table garde sa RLS ; test pgTAP `225_secretaire_nom_prononce`.
3. **Numéro relu en paires** : nouvelle variable `{{appelant_paires}}` (« 07 82 99 75 02 »,
   `callerPhonePairs`) ; la consigne demande de la recopier telle quelle, sans la convertir ni la
   recomposer. `{{appelant}}` reste envoyée pour la version publiée précédente.
4. **Fermeture annoncée dès la première phrase** : fermé et annoncé, `{{accueil}}` contient
   « Nous sommes fermés jusqu'à …, mais je peux quand même vous aider. » avant la question finale
   (`secretaryGreetingWhenClosed`) ; la consigne ne l'impose plus au modèle et précise que la
   fermeture ne change rien aux rendez-vous. `{{rendez_vous}}` vaut aussi « non » quand il ne
   reste plus de minutes : la consigne n'a plus qu'une variable à lire (`{{mode}}` reste envoyée).
   Interdiction explicite de justifier par un réglage (« agenda pas ouvert », « mode message »…) :
   elle dit qu'elle transmet la demande et que l'artisan rappellera pour convenir d'un passage.
   La description de `secretaire_creneaux` dit qu'il s'appelle aussi quand c'est fermé.
5. **Banc d'essai** : quatre cas « vrais-appels » (`sms-non-parti`, `urgence-sms-non-parti`,
   `relecture-numero-affiche`, `devis-ferme-samedi`) ; option `sms_envoye` par cas ; les attendus
   comptent la première phrase. Réponse des outils de rendez-vous quand elle n'en prend pas :
   `SECRETARY_NO_BOOKING_RESULT`, sans raison à répéter. Passe complète : 39/44 (« vrais-appels »
   4/4) ; `devis-ferme-samedi` 4/4 en passes répétées (1 sur 2 avant). Reste instable (déjà sur
   main) : avec la prise de rendez-vous coupée ou sans minutes, le modèle appelle parfois
   `secretaire_creneaux` pour rien (sans effet pour l'appelant : l'outil répond de prendre un
   message, sans raison à dire).

## Conséquences

- À publier dans Vapi par le responsable : consigne et premier message
  (`node scripts/vapi-publier-secretaire.mjs`) et outils (`--outils`). Tant que la nouvelle
  consigne n'est pas publiée, la fermeture peut être annoncée deux fois (phrase d'accueil puis
  ancienne règle).
- Réponse de `secretaire_message` jusqu'à 3 s plus lente quand un SMS part (envoi attendu).
- Restent dans les réglages de l'assistante Vapi (hors dépôt) : le message de fin « à bientôt sur
  MENAO » et la messagerie « ici Manon, l'assistante de MENAO », hérités de Manon.
