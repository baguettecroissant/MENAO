# ADR 0544 — Démo commerciale remplie et compte de démonstration (F-373)

- Statut : accepté (25/12/2026)
- Fonctionnalité : F-65 ; demandé pour la formation des conseillers des 4 et 5 janvier 2027
- Complète les ADR 0344 (démo par lien), 0428 (entrée de l'équipe) et 0522 (inscription de
  démonstration)

## Contexte

La formation montre l'espace d'un conseiller en activité. Deux manques :

- la démo par lien n'avait qu'une poignée d'exemples écrits à la main : 14 inscrits, une vingtaine
  de prospects, des listes vides (tournées, relevés, planning) et des montants figés ; quelques noms
  étaient ceux de vraies entreprises du 06 ;
- l'équipe veut entrer avec un e-mail et un mot de passe, comme un conseiller, pas avec un lien.

Un vrai commercial rempli de fausses données est toujours exclu (ADR 0344) : il fausserait les
primes, le classement, les prospects et l'administration.

## Décision

**Un portefeuille calculé, pas écrit** (`apps/web/src/lib/commercial/demo-space/`). À partir du jour
de Paris, `portfolio.ts` déroule six mois d'activité d'une conseillère fictive : visites, dossiers,
validations, essais, abonnements, primes au barème réel (110 € puis 30, 100 ou 200 €), relevés
arrêtés le 25, tournées, relances du jour. Tout se recoupe : l'inscrit d'une tournée est dans
« Mes artisans », sa prime dans le relevé, le relevé dans les gains.

- **Toujours à jour** : la démo du 5 janvier montre le 5 janvier. Le hasard est fixe : deux
  ouvertures le même jour donnent les mêmes chiffres.
- **Les mêmes réponses que la base** : le faux client (`client.ts`) sert les 24 fonctions et les
  8 tables que lisent les écrans, avec leurs filtres, tris et limites. Une lecture inconnue ou une
  écriture est refusée.
- **Aucune vraie entreprise** : les 1 638 noms ont été comparés aux 30 425 entreprises du registre
  du 06 importé dans `prospects` (sans accents, forme juridique ni ordre des mots ; neuf noms
  calculés qui existaient sont sautés, `TAKEN`), les SIRET commencent par « 0000 », les téléphones
  sont dans les plages réservées par l'Arcep à la fiction. À recomparer si une liste change.
- L'accueil de la démo et « Inscrire un artisan » montrent les douze derniers inscrits ; tous sont
  dans « Mes artisans ».

**Un compte de démonstration**, vrai compte de connexion :

- rôle `commercial` et marque `commercial_demo` dans `app_metadata`, posés avec la clé serveur par
  l'Edge Function `commercial-demo-account` (admin en session aal2). L'équipe choisit l'e-mail et le
  mot de passe dans Apporteurs › Commerciaux ; le même formulaire change le mot de passe ;
- **sans fiche dans `commercials`** : toutes les règles d'accès des commerciaux passent par
  `app.my_commercial_id()`, donc la base ne lui montre rien et il n'entre dans aucun chiffre ;
- le site le reconnaît à sa marque (`isCommercialDemoAccount`, `packages/core`) et ouvre le même
  espace que la démo par lien, sur « Aujourd'hui », bandeau compris ; il ouvre aussi l'inscription
  de démonstration ;
- il est partagé : son adresse et son mot de passe ne se changent pas depuis « Mon compte »
  (pages fermées dans le proxy et dans `requireAccount`).

**Écrans corrigés en les voyant remplis**, pour tous les conseillers :

- carte des prospects : vus de loin, les points se recouvraient. `groupMapPoints` (`packages/core`)
  réunit en pastilles ceux qui se toucheraient, au zoom courant et sans dépendre du cadre ; la
  pastille porte le nombre d'entreprises et, en bleu plein, celles du conseiller. Remplace, à
  l'écran seulement, « mes prospects restent un par un » de l'ADR 0510 : à partir du zoom 15,
  chaque entreprise a de nouveau son point ;
- relevé et facture : sur téléphone, la prime et sa date passent sous le nom de l'artisan ; à
  l'impression, le fond de toute page du site est blanc ;
- cartes de visite des conseillers et des artisans : entières sur téléphone ; « 1er » du mois écrit
  partout en lettres.

La marque `demo` des comptes de contrôle d'Apple et de Google (ADR 0456) n'est pas réutilisée : elle
ouvre des paiements.

## Conséquences

- Aucune migration. À déployer : le site et la fonction `commercial-demo-account`.
- Pour fermer l'accès : suspendre le compte depuis sa fiche dans l'administration, ou changer son
  mot de passe.
- Le portefeuille est calculé à la demande (≈ 60 ms la première fois, puis gardé en mémoire).
- Une nouvelle lecture d'un écran commercial doit être ajoutée au faux client, sinon l'écran montre
  son message d'erreur dans la démo.
