# 0521 — « Besoin d'aide ? » pendant l'inscription, et la page « À appeler » (F-338)

Date : 22/12/2026

## Contexte

L'inscription artisan se fait seul, de la même façon pour tous : avec un conseiller à côté, après une
publicité ou par bouche-à-oreille. Un artisan bloqué n'avait qu'un formulaire de rappel sur les pages
Pro, et personne au bureau ne voyait à quelle étape il s'arrêtait.

## Décision (maquette du lot 126)

- **Un bouton « Besoin d'aide ? » en haut de chaque écran de l'inscription**, sur le site et dans
  l'application. Les étapes et leur ordre ne changent pas. L'artisan choisit le téléphone ou la visio,
  dès que possible ou à une heure libre. Avant la création du compte, il laisse ses coordonnées.
- **Horaires de l'accueil** (`reception_settings`) : créneaux, délai annoncé et retour après la
  fermeture en découlent (`app.help_calendar`). Aucun horaire ni délai n'est écrit en dur.
- **Une seule demande ouverte par artisan** (`help_requests`, index unique). Elle se ferme seule quand
  l'étape est passée, sauf si une heure a été convenue. Une visio à la fois, trois appels au plus à la
  même heure.
- **Page « À appeler »** (`/admin/appels`, admin et support) : les demandes d'aide, les rappels
  demandés sans compte (tickets `rappel_pro`, sortis de la boîte de réception) et les inscriptions
  sans mouvement depuis N jours. Pour chacun : l'étape, où il en est, quoi lui dire.
- **Une personne par artisan** : « Je m'en occupe » met son nom sur la ligne. Appeler le fait aussi.
- **Pas de réponse** : l'artisan est prévenu et choisit une autre heure ; la ligne revient au prochain
  jour d'accueil.
- **Tout passe par des fonctions SQL** (`my_help`, `request_help`, `cancel_help`, `team_call_list`,
  `team_help_action`). Les tables n'ont pas d'écriture directe, sauf les notes de l'équipe.
- **Visio par Google Meet** : un lien permanent, saisi dans les réglages (`help_settings.meet_url`).
  Sans lien, seul l'appel est proposé.
- **Alertes** : notification à l'équipe, au conseiller de l'artisan, et dans le navigateur pour qui
  l'active sur la page. Pas de SMS.

## Conséquences

- Aucune donnée d'appel n'est enregistrée : ni son, ni transcription. Les notes de l'équipe ne sont pas
  visibles par l'artisan.
- L'équipe ne demande jamais un mot de passe, un code reçu ni un IBAN : la consigne est sur chaque
  fiche.
- L'application n'a pas d'étape « formule » (règle 10) ; le bouton y est le même, sans parler
  d'abonnement.

## À décider avec les associés (réglages, sans mise en ligne)

- Qui répond, sur quels horaires (aujourd'hui : du lundi au vendredi, de 9 h à 17 h).
- Le lien Google Meet de l'équipe.
