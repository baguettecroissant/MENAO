# ADR 0398 — Le coach de poche des conseillers

- Statut : accepté (lot 6 du plan de l'espace commercial du 28/11/2026, maquette lot 87 validée
  le 29/11/2026 : « Validé, code-le », plafonds proposés compris)
- Fonctionnalité : F-198. S'appuie sur le copilote (ADR 0223), le simulateur (ADR 0224), Manon
  (Vapi, ADR 0225) et l'e-mail du lundi (ADR 0381).

## Décision

- **Votre prochaine action**, en tête d'« Aujourd'hui » : une seule carte, puis la suite dans
  l'ordre. Calculée par des règles (`nextActions`, `@menao/core`), sans IA : fin d'essai proche,
  rendez-vous du jour, dossier bloqué, relance prévue, lien pas ouvert, puis la tournée. « C'est
  fait » la retire (et reporte de 2 jours une alerte d'artisan), « Autre chose d'abord » la remet
  en fin de liste ; ces choix restent sur le téléphone, pour la journée.
- **Une objection ?** (`/commercial/objection`) : dite au micro (dictée existante), choisie ou
  écrite ; deux lignes à dire et une question à poser, d'après le guide terrain, contrôlées par
  les mêmes règles que le copilote (pas de promesse, pas de « sans engagement », pas de concurrent).
  Rien n'est gardé.
- **Entraînement à voix haute** : dans « S'entraîner », choix « Par écrit » ou « À voix haute ».
  L'IA joue l'artisan par Vapi (assistante « Entraînement conseiller », créée par
  `scripts/vapi-training-assistant.mjs`, sans enregistrement ni outil) ; la consigne du personnage
  vient de la fonction. L'échange reste dans la page, puis le coach habituel note sur 20 ; seule la
  note est gardée. Minutes réservées au départ, ramenées à la durée réelle à la fin.
- **Bilan du lundi** (`/commercial/semaine` et e-mail de 8 h) : chaque lundi à partir de 6 h, la base
  demande à la fonction les conseils (même adresse de base et même secret que l'envoi des
  notifications) ; 3 conseils au plus, chacun avec sa source, tirés des comptes rendus de la
  semaine (résumé, intérêt, objections, jour ; ni nom ni coordonnées). Moins de 2 comptes rendus :
  seulement les chiffres. Avis « Utile » / « Pas pour moi ».
- **Trouver le numéro** (fiche prospect sans téléphone) : recherche web (3 au plus), puis MENAO
  ouvre la page source et vérifie qu'elle cite le numéro et le nom de l'entreprise ; sinon « Pas
  de numéro publié ». Le conseiller garde le numéro (il entre dans son suivi avec la page source)
  ou l'écarte.
- **Coûts et plafonds** : chaque appel payant passe par `coach_reserve` (10 recherches et
  10 minutes de voix par jour et par conseiller, 150 € par mois pour tous, réglables dans le
  back-office) ; journal `commercial_coach_usage` (outil, unités, coût estimé), sans texte ni
  donnée personnelle. Carte « Coach IA des conseillers » dans Apporteurs > Commerciaux.

## Conséquences

- Mise en service : `db push` (tâche `menao-conseils-lundi`), `functions deploy commercial-copilot
  notify` ; pour la voix, créer l'assistante avec le script (clé privée Vapi) puis poser
  `VAPI_TRAINING_ASSISTANT_ID` dans les secrets. Sans elle, le choix « À voix haute » répond
  « indisponible » et l'écrit reste.
- La limite de durée de l'appel est passée au navigateur : le plafond du jour reste tenu par la
  réservation des minutes au départ.
- La recherche web passe par l'API d'Anthropic (outil de recherche) ; en repli OpenRouter, elle
  peut être indisponible.
