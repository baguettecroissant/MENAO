# ADR 0473 — Urgences, SMS et démarchage, lot 4 de la secrétaire (F-277)

Date : 11/12/2026 · Statut : accepté

## Contexte

Les lots 1 à 3 (ADR 0470, 0471, F-276) mettent la secrétaire sur la ligne de l'artisan. Il
manquait les réglages de la maquette « Réglages » (sa première phrase, cinq interrupteurs) et ce
qu'ils commandent au téléphone : passer les urgences, confirmer par SMS, écarter le démarchage,
annoncer la fermeture. L'encart « Ce qu'elle fait pour vous » de la maquette « Main » reflète ces
réglages.

## Décisions

1. **Réglages** (`secretary_settings`) : `greeting` (200 caractères, null = phrase par défaut
   calculée par `defaultSecretaryGreeting`, qui suit le nom et la voix), `transfer_urgent`,
   `urgent_phone` (E.164, null = ligne branchée), `sms_caller`, `screen_spam`, `announce_closed`.
   `save_secretary_settings` prend six arguments de plus, facultatifs (null = garder ; « » remet
   la phrase ou le portable par défaut) : les anciens appels restent valides. Règles pures dans
   `@menao/core` (`secretary-rules.ts`, sans import pour Deno) ; variables d'appel `accueil`,
   `transfert`, `sms`, `filtre`, `ouvert`, `ouvert_texte`.
2. **Transfert des urgences** : outil `secretaire_urgence` (enregistre le message urgent et
   prépare le transfert), puis outil natif Vapi **Transfer Call sans destination** : Vapi demande
   la destination au serveur (`transfer-destination-request`). Réponse :
   `warm-transfer-experimental` avec un résumé lu à l'artisan, `callerId` = numéro MENAO appelé,
   et `fallbackPlan` (`endCallEnabled: false`) : si l'artisan ne décroche pas, la secrétaire
   reprend le client avec « Il n'a pas pu décrocher… ». L'issue est relue au compte rendu de fin
   d'appel (`voice_secretary_transfer_finish`) ; en cas d'échec, SMS immédiat à l'artisan. Sans
   portable joignable (ou réglage coupé), pas de transfert : outil `secretaire_prevenir`, SMS
   immédiat.
3. **Anti-boucle de 90 s** : la ligne de l'artisan renvoie vers MENAO quand il ne répond pas ; le
   transfert pourrait donc revenir à la secrétaire. Dans `voice_secretary_resolve`, un appel qui
   arrive moins de 90 s après un transfert lancé pour cet artisan, depuis le numéro de l'appelant
   ou depuis le numéro MENAO, est reconnu (`transfert_retour`) : le serveur répond une phrase de
   messagerie et une erreur, le transfert échoue et le plan de repli joue. Chaque tentative est
   gardée dans `secretary_transfers` (lecture équipe MENAO seulement, purge à 30 jours ; journal des SMS gardé 13 mois).
4. **SMS** directs depuis la fonction `voice-assistant` par `smsProvider()` (Brevo, derrière la
   même interface que `NotificationProvider`), envoyés après la réponse à Vapi. Un seul SMS par
   appel et par destinataire (`secretary_sms`, unique `call_id, recipient`, réservé avant
   l'envoi : idempotent si Vapi rejoue). SMS au client seulement vers un mobile français (06/07),
   160 caractères GSM. Plafond de 300 SMS de la secrétaire par mois et par artisan, et décompte dans les SMS inclus
   de la formule (`plans.limites.agents.sms_mois`, partagés avec les rappels aux clients) :
   décidés le 11/12/2026. Le SMS au client ne part plus quand les SMS du mois sont épuisés ; le
   SMS d'urgence à l'artisan part toujours (sauf au-delà de 300) mais il est décompté.
5. **Démarchage** : outil `secretaire_demarchage` ; aucun message créé, appel marqué
   (`secretary_spam_calls`, lu au décompte des minutes) et `voice_record_usage` facture 0 s
   (`voice_usage.screened`). La fiche de l'appel (`secretary_calls`, F-276) passe en
   « démarchage » dès l'outil : le compteur « écartés cette semaine » de l'encart reprend
   `my_secretary_week`.
6. **Fiche d'un appel** (F-276) : lignes « Transfert vers vous » et « SMS au client », lues par
   `secretary_call_relay(call_id)` (patron et chef d'équipe, états seulement : ni numéro ni
   résumé ; le détail des transferts reste lu par l'équipe MENAO).
7. **Fermeture** : `artisanOpening` (horaires + absences, heure de Paris) et `closedUntilSpoken`
   (« fermé jusqu'à demain huit heures ») ; si fermé et `announce_closed`, la secrétaire l'annonce,
   prend le message et peut proposer un rendez-vous.

## Points ouverts

- `TODO(legal)` : SMS transactionnels sans mention STOP, expéditeur alphanumérique « MENAO » au
  nom de l'artisan, envoi la nuit, sous-traitance Brevo (DPA) ; transfert d'un appel avec résumé
  lu à l'artisan.
- Vapi : `warm-transfer-experimental` est expérimental ; la détection du répondeur de l'artisan
  par l'assistant de transfert et la valeur exacte de `endedReason` sont à vérifier en essai réel.

## Conséquences

Déployer la migration, les fonctions `voice-assistant` et `voice-session`, poser `BREVO_API_KEY`
et `SMS_SENDER`, créer dans Vapi les outils `secretaire_urgence`, `secretaire_prevenir`,
`secretaire_demarchage`, Transfer Call sans destination et End Call, puis republier la consigne
(`scripts/vapi-publier-secretaire.mjs`).
