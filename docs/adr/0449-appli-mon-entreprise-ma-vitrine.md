# ADR 0449 — Appli de l'artisan : page de la photo, Ma vitrine, Mon entreprise (lot 105)

- Statut : accepté le 07/12/2026 (maquette du lot 105 validée : « c'est validé, code le lot 105 »).
- Fonctionnalité : F-252. Suit l'ADR 0448 (lots 1 à 3) et l'ADR 0447 (rangement du site).

## Contexte

Sur le site, « Mon profil » a laissé la place à « Mon entreprise » et à « Ma vitrine » en quatre
onglets (Ma fiche · Avis · Mon niveau · Partager). L'appli gardait une longue page « Mon profil »
qui mélangeait la fiche publique, l'entreprise, l'argent, l'équipe et les réglages personnels.

Le voile bleu du haut des écrans (lot 101) n'apparaissait que sur quelques écrans : ceux qui le
demandaient un par un. Sur l'accueil de l'artisan, il commençait sous l'heure avec une coupure nette.

## Décision

1. **La photo ouvre une page courte, « Moi »**
   - Sur cette page : la disponibilité (fiche visible ou non, lien vers l'agenda), une porte
     « Ma vitrine » (force de la fiche, avis à répondre) et une porte « Mon entreprise » (document
     à renouveler).
   - Puis les réglages personnels : Secrétaire, Notifications, Aide et support, Identité et
     connexion, données d'exemple, déconnexion.
2. **Ma vitrine** en quatre onglets, comme sur le site. Chaque onglet reste un écran qu'on peut
   ouvrir seul (`/pro-vitrine`, `/pro-avis`, `/pro-grade`, `/pro-partager`). Changer d'onglet
   remplace l'écran, sans empiler les retours.
   - Ma fiche : aperçu de la fiche, prochaine étape, photo, réalisations, métiers, et « Voir ma
     fiche comme un client ».
   - Partager : le code QR de la fiche, la carte de visite et le parrainage, en trois cartes.
3. **Mon entreprise** (`/pro-mon-entreprise`) reprend les blocs du site.
   - Les blocs : identité et logo, alerte d'échéance, Mon activité, Être payé, Dossier et
     conformité, Mon équipe, Ma formule.
   - L'état du dossier (lignes, badge des assurances, alerte) vient de `companyCompliance` dans
     `@menao/core`, mêmes règles que le site.
   - Ma formule montre le nom de la formule, la jauge de voix et les avantages, **sans prix ni
     achat** (CLAUDE.md règle 10).
4. **Voile partout**
   - `Screen` et `FicheScreen` posent le voile par défaut, sauf sous un bandeau ou avec le lavis
     qui défile. Option `voile={false}` pour s'en passer.
   - Les écrans à conteneur propre l'ajoutent aussi : Demandes, Chantiers, Messages, conversation,
     chantiers et documents du particulier.
   - Sur l'accueil de l'artisan, le voile passe sous l'heure, avec un flou bleu, comme l'accueil du
     particulier.
   - L'écran « Paiement reçu » garde son dégradé vert.
5. **Liens.** Les anciennes adresses du site mènent aux nouveaux écrans : `/pro/entreprise`,
   `/pro/partager` et `/pro/profil` vers Mon entreprise, Partager et Ma vitrine ;
   `/pro/mon-profil` vers le compte. L'assistant de l'espace artisan (guide et liens) parle de la
   page de la photo, de Ma vitrine et de Mon entreprise.

## Hors de ce lot

- L'échéancier et les réglages de devis restent sur l'ordinateur ; l'appli n'en a pas d'écran.

## Conséquences

- Aucune migration. Après la fusion : redéployer `artisan-assistant` sur staging (guide). Le site
  n'est pas touché (seul `@menao/core` gagne une fonction) : pas de déploiement Cloudflare.
- L'appli publiée ne change qu'au prochain build, sur accord.
