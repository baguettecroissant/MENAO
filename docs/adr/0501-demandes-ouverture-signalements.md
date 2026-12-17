# ADR 0501 — Ouverture des demandes, numéro vérifié et demandes signalées (F-309, lot 117)

Date : 17/12/2026 · Statut : accepté

## Contexte

Le chapitre « demandes » (comparatif et audit du 17/12/2026, maquette lot 117) a relevé plusieurs
manques :
- les demandes étaient fermées par une constante de code (`REQUESTS_OPEN`), contournable en
  appelant la base directement ;
- l'alerte « Me prévenir » ne gardait pas le projet ;
- rien ne protégeait l'artisan d'une demande fausse, en double ou d'un client injoignable ;
- quand l'artisan annulait après avoir accepté, le particulier restait sans solution.

Les 9 décisions de la maquette ont été validées, le code SMS avec un interrupteur allumé.

## Décision

1. **Ouverture en base.**
   - La date est le réglage `platform_settings.ouverture_demandes` (1er avril 2027, minuit à Paris).
   - Le déclencheur `requests_guard` refuse toute demande avant cette date (code 22023, indice
     `demandes_fermees`). Les scripts, le cron et le service passent (`auth.uid()` nul).
   - `requests_opening()` est lisible de tous. Le site la lit en cache (5 min, étiquette
     `requests-opening`, vidée à l'enregistrement).
   - Un admin la change dans Réglages › Demandes avec `admin_save_request_settings`, journalisé
     `demandes.ouverture`.
   - Manon (secrétaire des particuliers) note le projet par `voice_keep_for_opening`, sans annoncer
     d'artisans disponibles.
2. **Un seul e-mail « C'est ouvert ».**
   - `launch_alerts` garde le projet, le prénom et le téléphone.
   - Le jour J, `claim_launch_alerts` prépare le lien :
     - un projet sans compte reçoit une demande préparée de 30 jours (`via_ouverture`) ;
     - un projet avec compte mène au choix des artisans ;
     - sinon, le lien mène à l'accueil.
   - `notify` envoie l'e-mail et le push, puis efface l'alerte.
3. **Numéro vérifié par SMS** avant le premier envoi, une fois par numéro, derrière l'interrupteur
   `verification_sms_particulier` (allumé).
   - La fonction `phone-verify` envoie le code par Brevo. La base ne garde que l'empreinte du code,
     valable 10 minutes.
   - Limites : 60 s entre deux codes, 3 par numéro et 5 par compte par jour, 5 essais par code.
   - Un numéro dicté à Manon et identique au numéro appelant compte comme vérifié.
   - L'artisan voit « Numéro vérifié » sur la demande. Aucun captcha.
4. **Demande signalée** (`request_reports`) avec 4 motifs : injoignable, faux particulier, doublon,
   pas sérieuse.
   - « Injoignable » exige 3 essais tracés dans MENAO sur 48 h, sans réponse du client. Les essais
     comptés sont les messages et les appels lancés depuis MENAO (`request_call_attempts`).
   - Un ticket `demande_signalee` est dû sous 48 h. L'équipe le retient ou non
     (`staff_decide_request_report`).
   - Sans décision, le cron `menao-signalements-demandes` le retient d'office.
   - Une demande retenue ne compte ni dans le plafond de la formule, ni dans l'objectif, ni dans la
     priorité des nouveaux. Elle est remplacée, jamais remboursée.
5. **Filet après une annulation.**
   - Si l'artisan annule après avoir accepté et qu'aucun autre ne suit le projet, un ticket
     `demande_sans_reponse` s'ouvre.
   - Le particulier reçoit le bouton « Choisir d'autres artisans ».
   - L'équipe peut lui envoyer une nouvelle sélection (`staff_send_selection`, notification
     `nouvelle_selection`) ; c'est lui qui choisit.
6. **Plus de mois offert de démarrage** : `stripe-webhook` n'appelle plus `grant_starter_month`.

Pour les tests locaux et la CI, le seed ouvre les demandes dans le passé et coupe le code SMS.

## Conséquences

- `BREVO_API_KEY` doit être posée sur staging et en production avant l'ouverture. Sinon
  `phone-verify` répond `sms_indisponible` et aucun particulier ne peut envoyer de demande tant que
  l'interrupteur est allumé.
- La description de l'outil `preparer_demande_travaux` est à recopier dans l'assistante Vapi
  « Manon particuliers ». Le script de publication ne couvre que les outils `secretaire_*`.
- Dans l'appli, le lien `/demande-preparee/{jeton}` d'une notification « C'est ouvert » ouvre le
  centre de notifications : aucun écran ne correspond encore.
- `TODO(legal)` : l'e-mail d'ouverture envoyé après un accord donné à l'oral à Manon reste à faire
  valider.
