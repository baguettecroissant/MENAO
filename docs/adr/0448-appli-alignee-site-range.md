# ADR 0448 — Appli de l'artisan alignée sur le site rangé (lots 1 à 3)

- Statut : accepté le 07/12/2026 (audit de l'appli présenté, « go pour les lots 1 à 3 »).
- Fonctionnalité : F-251. Suit les ADR 0446 (lot A) et 0447 (lot B, lot 104) du site.

## Contexte

Le site a été rangé : une seule porte par pièce, « Mon entreprise » à la place de « Mon profil »,
Argent en quatre onglets, « Message » en haut de la fiche chantier. L'appli native de l'artisan
gardait l'ancien rangement :

- des textes et des liens qui renvoyaient encore vers « Mon profil », « Mon grade » ou des pages
  du site sans équivalent dans l'appli ;
- dans la fiche chantier, un onglet « Messages » en plus du bouton « Message » en haut ;
- dans Argent, six onglets dont « Suivi » (qui répétait la vue d'ensemble) et « Mes ouvrages » ;
  le comptable accessible depuis Factures et depuis Dépenses.

## Décision

1. **Textes et liens** (lot 1)
   - Les textes de l'appli, des e-mails, du site et de l'assistant de l'espace artisan parlent de
     « Mon entreprise », « Mon niveau » et « Aide et support », comme le menu du site.
   - `appRouteForSitePath` sait ouvrir dans l'appli les nouvelles adresses du site (échanges,
     attestations, argent, suivi, bibliothèque, comptable, secrétaire, équipe) au lieu de les
     laisser hors de l'appli (règle 10 inchangée : aucun renvoi vers le site pour payer).
   - L'e-mail de la secrétaire mène à `/pro/secretaire`.
2. **Fiche chantier** (lot 2)
   - L'onglet « Messages » disparaît : la conversation s'ouvre par le bouton « Message » en haut,
     qui porte les non-lus avant comme après l'acompte (comme l'ADR 0446 sur le site).
   - Restent deux onglets : Suivi et Dossier.
3. **Argent en quatre onglets** (lot 3)
   - Vue d'ensemble, Devis, Factures, Dépenses, comme sur le site.
   - Le suivi (à encaisser, relances, paiements sans facture) passe sous la vue d'ensemble quand la
     formule comprend l'agent comptable avancé (ADR 0237) ; ses tuiles du mois, qui répétaient la
     vue d'ensemble, disparaissent.
   - « Mes ouvrages » s'ouvre par un bouton dans Devis, qui reste allumé.
   - Le comptable n'a plus qu'une porte : le bouton de Factures.
   - Les anciens liens `?vue=suivi` mènent à la vue d'ensemble, `?vue=bibliotheque` reste valide.

## Hors de ce lot

- « Mon profil » → « Mon entreprise » et « Ma vitrine › Partager » dans l'appli (lot 4) : maquette
  d'abord.
- L'échéancier et les réglages de devis restent sur l'ordinateur ; l'appli n'en a pas d'écran.

## Conséquences

- Aucune migration. Après la fusion : redéployer sur staging `artisan-assistant` (guide) et les
  fonctions qui importent les e-mails (`notify`, `voice-assistant`, `accountant-export`) ; le site
  sur Cloudflare (deux libellés et un lien).
- L'appli publiée ne change qu'au prochain build, sur accord.
