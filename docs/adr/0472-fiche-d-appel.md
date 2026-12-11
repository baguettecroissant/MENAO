# ADR 0472 — Fiche d'appel de la secrétaire, lot 3 de la secrétaire sur la ligne (F-276)

Date : 11/12/2026 · Statut : accepté

## Contexte

Après les lots 1 et 2 (F-274, F-275 ; ADR 0470 et 0471), la secrétaire décroche sur la ligne de
l'artisan. Mais seuls les appels avec un message ou un rendez-vous laissaient une trace
(`secretary_messages`). L'artisan ne voyait ni les appels sans suite, ni les démarchages écartés,
ni ce que l'appelant avait dit. Maquettes validées : « Ma secrétaire » (chiffres de la semaine,
« À traiter » / « Tous les appels ») et « Fiche d'un appel ».

## Décisions

1. **Un appel = une ligne** dans `secretary_calls`, même sans message. `call_id` (l'appel Vapi)
   est unique : la fin d'appel se traite de façon idempotente. Champs : canal (`essai` |
   `telephone`), numéro E.164 et s'il a été relevé par l'opérateur, nom, commune, début, durée,
   issue (`urgent` > `rendez_vous` > `message` > `demarchage` > `sans_suite`, la plus forte
   l'emporte), résumé (1000 caractères au plus), `details` (métier, adresse, souhait), transcription
   écrite (200 tours de 1000 caractères au plus), `done_at`. **Aucun audio n'est stocké.**
2. **Droits** : RLS activée ; lecture par le patron et le chef d'équipe
   (`app.my_manager_artisan_id()`) ; écriture réservée à `service_role`
   (`voice_secretary_call_report`) ou passant par des fonctions vérifiées
   (`voice_secretary_record`, `secretary_call_done`). Purge à 12 mois (cron
   `menao-purge-appels-secretaire`), comme les messages. Les messages sont liés à l'appel
   (`secretary_messages.call_id` → `secretary_calls.call_id`, suppression en cascade). Les messages
   existants ont été repris (une ligne par appel).
3. **Fin d'appel** (`end-of-call-report`) : la fonction `voice-assistant` enregistre l'appel. Le
   résumé vient de l'analyse Vapi (`analysis.structuredData`) si elle suit le schéma MENAO ; sinon
   Claude (`claude-haiku-5-5`, sortie structurée : 2 ou 3 phrases en français, issue, nom, commune,
   métier, adresse, souhait) ; en dernier recours, le résumé brut de Vapi. Pas d'analyse si
   l'appelant n'a rien dit. Aucune donnée personnelle dans les journaux. L'enregistrement ne fait
   jamais échouer la fin d'appel.
4. **Chiffres de la semaine** : `my_secretary_week()` (appels pris, rendez-vous posés, démarchages
   écartés depuis lundi, heure de Paris). Seuls les vrais appels comptent, pas les essais.
   `secretary_call_done(id, bool)` marque l'appel et ses messages comme traités (ou les remet à
   traiter).
5. **Écrans** (site `/pro/secretaire` et `/pro/secretaire/appels/[id]`, appli `pro-secretaire` et
   `pro-secretaire-appel`) : numéro masqué dans la liste (`06 71 •• •• 42`), complet sur la fiche ;
   « Rappeler » (`tel:`), « Envoyer un SMS » (`sms:`), « Voir le RDV » (agenda), « Traité » ;
   conversation dépliable. Règles d'affichage pures dans `@menao/core` (`secretary-calls.ts`,
   autonome pour être importé par Deno).
6. **« Créer la demande »** : il n'existe pas de création de demande par l'artisan. Le bouton ouvre
   un SMS au client avec le lien de la demande directe à l'artisan déjà décrite
   (`/recherche?fiche=…&nom=…&q=…`, ADR 0173). Le client vérifie et envoie lui-même. Un vrai flux
   côté artisan reste à décider.
7. **Hors de ce lot** : « Écouter le résumé » (pas d'audio, pas de synthèse vocale ici), lignes
   « Transfert vers vous » et « SMS à la cliente » de la maquette, « Préparer un devis ». « Poser
   un rendez-vous » ouvre simplement l'agenda.

## Conséquences

- Réglage Vapi facultatif mais conseillé : `analysisPlan` avec un `summaryPrompt` en français et un
  `structuredDataPlan` au schéma `SECRETARY_CALL_ANALYSIS_JSON_SCHEMA`. Cela évite l'appel à Claude.
- Un script qui insère directement dans `secretary_messages` doit d'abord créer l'appel (clé
  étrangère). `voice_secretary_record` le fait déjà.
