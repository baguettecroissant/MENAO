# ADR 0451 — Check-up de l'espace commercial : noms des rubriques, démo et détails

- Statut : accepté le 08/12/2026 (« ok pour tout, code la PR »).
- Fonctionnalité : F-254. Suit l'ADR 0450 (check-up de l'espace artisan).

## Contexte

Le check-up de l'espace des conseillers (24 pages, 49 liens, montants et tâches planifiées) n'a
trouvé ni page cassée ni lien mort, mais :

- des entrées menaient encore à l'ancienne page `/commercial` (écran posé sur l'accueil du
  téléphone, bouton « Mes inscriptions », retours des cartes, du mémo et des annonces) ;
- d'anciens noms restaient affichés depuis le rangement en cinq rubriques (ADR 0427) :
  « Aujourd'hui », « Ma journée », « Mes résultats », « Mon code » ;
- dans la démo, la cloche flottante couvrait « Quitter la démo », le coach d'objections, la
  recherche de prospects et « Mon compte » ne répondaient pas comme attendu, et le QR code des
  pages à montrer ou imprimer portait le code fictif de la conseillère de démo ;
- quelques détails techniques et de finition.

## Décision

1. **Entrées et noms**
   - L'écran posé sur l'accueil du téléphone s'ouvre sur l'Accueil (`/commercial/journee`).
   - Les retours des pages rangées dans Outils (cartes, mémo, annonces, objections, facturation)
     disent « Outils » et y mènent ; « Mes inscriptions » mène à « Inscrire un artisan ».
   - Partout (écrans, démo, e-mails, guide lu par le copilote) : Accueil, Terrain, Gains, Outils,
     « Inscrire un artisan ». Les liens des e-mails ne changent pas d'adresse ; les relances de fin
     d'essai mènent à la section « Vos artisans » de l'Accueil.
   - « Ma facturation » est rangée dans Outils pour le menu (onglet actif).
2. **Démo**
   - Le bandeau laisse à droite la place de la cloche sur téléphone.
   - Le coach d'objections est arrêté avec son propre message ; une recherche (formulaire GET)
     marche en démo ; « Mon compte » affiche un message au lieu de la page de connexion.
   - Le QR code (montrer, cartes, mémo) mène à la page des artisans sans code : un artisan qui le
     scanne n'est rattaché à personne.
3. **Technique**
   - Toucher une notification : une fenêtre déjà dans l'espace des conseillers d'abord, sinon une
     nouvelle fenêtre si la navigation est refusée.
   - La prime d'un artisan venu des publicités est réglée par l'équipe et n'est pas lisible par
     le conseiller : plus de « 50 € » écrit en dur (écran et e-mail), « prime publicité » à la
     place.
4. **Finition** : messages d'erreur rangés dans `fr.ts`, grilles en une colonne sur téléphone
   (`grid-cols-1`), clés de traduction et commentaires morts retirés.

## Conséquences

- Aucune migration.
- Texte des e-mails changé : redéployer sur staging `notify` ; le guide change : redéployer
  `commercial-copilot`.
- Le site change : déploiement Cloudflare sur accord.
