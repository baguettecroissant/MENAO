# ADR 0610 : accueil artisan sur fond uni, déconnexion limitée à l'appareil

- Statut : accepté
- Date : 2026-12-28
- Fonctionnalité : F-448

## Contexte

1. L'accueil de l'artisan s'ouvrait sur une vue 3D de la baie de Nice (F-354, F-376). À l'usage, elle
   charge l'écran avant la journée elle-même. L'espace pro doit rester simple, fluide et facile.
2. « Me déconnecter » dans l'application fermait toutes les sessions du compte. Sur l'ordinateur, les
   pages continuaient de s'afficher jusqu'à la fin du jeton, mais Manon répondait « Reconnectez-vous
   pour continuer » avec un bouton « Réessayer » sans effet.
3. Un conseiller connecté avec son vrai compte voyait la conseillère fictive si le lien de démo
   (cookie de sept jours, ADR 0344) avait été ouvert dans le même navigateur.

## Décision

- Accueil artisan et accueil ouvrier, site et application : date, « Bonjour », une phrase et les
  boutons sur le fond uni de la page. Les images de cette vue sont retirées du dépôt. L'accueil du
  particulier et la vue d'ensemble de l'équipe gardent la leur.
- `signOut` de l'application ne ferme que la session du téléphone (`scope: "local"`), comme le site.
  « Me déconnecter partout » reste dans « Mon compte ».
- Refus de session par `artisan-agent` : la session est renouvelée et la question reposée une fois
  (`askRenewed`, `packages/core`). Si elle ne se renouvelle pas, « Se reconnecter » remplace
  « Réessayer » et ramène à la page ouverte.
- Démo de l'espace commercial par lien : le compte d'un conseiller connecté passe avant le cookie.

## Conséquences

- Moins d'images à charger au premier écran de l'espace pro.
- L'application n'en profite qu'à sa prochaine version publiée.
