# ADR 0450 — Check-up de l'espace artisan : liens des notifications et libellés

- Statut : accepté le 07/12/2026 (« ok pour tout, code la PR »).
- Fonctionnalité : F-253. Suit l'ADR 0449 (lot 105).

## Contexte

Le check-up du 07/12/2026 (site et appli) n'a trouvé aucun lien cassé dans les écrans, mais :
des notifications qui ne s'ouvraient pas dans l'appli, des libellés d'avant le rangement
(« Mon profil », « Mon grade »), et quelques détails d'affichage.

## Décision

1. **Liens des notifications dans l'appli** (`appRouteForSitePath`)
   - Alertes de minutes de la secrétaire (`/pro/onboarding/formule#agents`) : écran « Ma formule »
     de l'appli, qui montre l'état et les minutes **sans prix ni achat** (règle 10, accord du
     07/12/2026). Les autres liens vers cette page viennent de notifications réservées au site.
   - `/contact` (réponse de l'équipe, compte suspendu ou radié) et `/finaliser-compte` : leurs
     écrans de l'appli.
2. **Libellés** : « Mon niveau » au lieu de « Mon grade » (notifications, appli) ;
   « Ma vitrine › Partager » au lieu de « Mon profil » (cartes de visite, FAQ pro) ; le bouton de
   l'assistant de l'appli dit « Ouvrir Mon entreprise » ; l'écran ouvert depuis Mon entreprise
   s'appelle « Entreprise et SIRET », comme la ligne qui y mène.
3. **Minutes de voix** : sous la jauge du forfait de « Mon entreprise » (site et appli), la
   recharge en plus (« + 100 min de recharge »), pour que le total de la page Secrétaire se
   comprenne.
4. **Appli** : « Donner des nouvelles » entier sur la fiche chantier ; la première heure de la
   journée de l'agenda a sa marque ; dans la liste des devis, le montant passe sur la ligne de
   l'état pour laisser la largeur au titre ; l'assistant ouvre Factures et Dépenses dans Argent,
   et les anciens écrans `pro-factures`, `pro-depenses` et `pro-demandes` sont retirés.

## Conséquences

- Aucune migration. Le texte des notifications change : redéployer sur staging les fonctions qui
  importent `packages/emails` après la fusion.
- Le site change (Mon entreprise, textes) : déploiement Cloudflare sur accord.
- L'appli publiée ne change qu'au prochain build, sur accord.
