# ADR 0423 — Mode démonstration de l'administration et demandes par artisan

- Statut : accepté le 02/12/2026 (« créer des données fictives pour voir l'admin en marche, une case
  démo à activer et désactiver », « voir le nombre de demandes pour chaque artisan »).
- Fonctionnalité : F-224.

## Contexte

MENAO n'est pas encore ouvert : la base ne contient presque ni artisans ni demandes, et la tour de
contrôle (ADR 0420) comme la vue d'ensemble sont vides. Il faut pouvoir montrer l'administration en
marche, à un associé ou à un investisseur, sans fabriquer de fausses lignes dans la base. Par
ailleurs, la tour montre les cases, mais pas d'un coup d'œil ce que chaque artisan a reçu.

## Décision

1. **Onglet « Artisans » de la tour de contrôle** : en tête, la répartition des artisans suivis par
   nombre de demandes reçues dans le mois (aucune, 1, 2, 3, 4 et plus) ; puis tous les artisans, le
   moins servi en premier (`Tower.artisans`), avec leur métier et leur secteur, les demandes reçues
   face à l'objectif et au rythme attendu, les 30 derniers jours, la dernière demande, la fin de
   l'essai et leur situation. Filtre par situation dans l'adresse (`?filtre=`).
2. **Mode démonstration, sans écriture en base** : un interrupteur « Démonstration », en bas à
   droite de chaque écran, pose un cookie de 12 heures (`menao_admin_demo`, chemin `/admin`) pour ce
   navigateur. Réservé aux admins en double authentification.
3. **Exemples servis à la place des lectures** : `loadAdminView` rend, pour chaque vue, des
   données fictives calculées par le serveur, sans lire la base (`ADMIN_DEMO_VIEWS`,
   `lib/admin/views/demo.ts`). Les 49 vues de l'administration ont leur exemple, à la forme exacte
   de la vraie lecture (`AdminDemoViews`) : un fichier par groupe dans `lib/admin/demo/` (suivi,
   artisans, argent, équipe, pilotage).
4. **Un monde fictif commun** (`lib/admin/demo/world.ts`) : 80 artisans validés répartis entre les
   métiers et les cinq secteurs, 60 particuliers, des identifiants au format UUID
   (`demoId`), une graine fixe. L'artisan vu dans la tour de contrôle est le même dans sa fiche, ses
   demandes, son abonnement et ses objectifs. Le jour montré est le jour réel, au plus tôt le 16 du
   mois, pour qu'il y ait toujours un demi-mois à voir.
5. **Rien n'est enregistré pendant la démonstration** : la garde `requireTeam` refuse toute action
   serveur et renvoie sur l'écran d'où elle vient avec `?demo=lecture` ; le bandeau le signale. Les
   deux actions partagées qui ne passent pas par cette garde (message dans un ticket, tâche de
   lancement cochée) refusent d'elles-mêmes. Le test de vente d'un candidat, qui appelle l'IA depuis
   le navigateur, n'est pas proposé (`useAdminDemo`). L'interrupteur lui-même ne passe pas par la
   garde.
6. **Pastilles du menu** : celles des listes fictives.

## Conséquences

- Aucune donnée fictive n'entre en base : rien à nettoyer avant l'ouverture, et le mode reste
  utilisable après, sur la production.
- Les entreprises des exemples portent « (démo) », les personnes sont inventées, les adresses sont
  en `example.test` ; aucune donnée personnelle réelle.
- Restent hors de la démonstration, parce qu'elles ne passent pas par les vues : la conversation
  d'un chantier depuis un ticket, le relevé imprimable d'un conseiller, les PDF (devis, factures,
  procès-verbaux) et les exports CSV. Avec un identifiant fictif, elles rendent une page
  introuvable ; les exports lisent la vraie base.
- La carte du marché charge toujours ses fonds de carte sur le réseau.
- Un nouvel écran de l'administration doit recevoir son exemple : sans entrée dans
  `ADMIN_DEMO_VIEWS`, il montre les vraies données.
