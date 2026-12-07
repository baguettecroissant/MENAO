# ADR 0447 — Espace pro sur le site : une seule porte par pièce (lot B, lot 104)

- Statut : accepté le 07/12/2026 (maquette « lot 104 » validée : « c'est validé, code le lot B »).
- Fonctionnalité : F-249. Suit l'ADR 0446 (lot A).

## Contexte

L'audit de l'espace pro sur le site a montré des choses rangées à plusieurs endroits.

- « Mon profil » mélangeait la fiche publique (photo, réalisations, avis), l'entreprise, le
  dossier, l'argent et le compte.
- La carte de visite, le lien de la fiche et le parrainage étaient éparpillés entre « Mon profil »,
  « Ma fiche » et un onglet caché.
- Argent avait six onglets, dont « Suivi » qui répétait la vue d'ensemble, et trois réglages rangés
  à trois endroits : l'échéancier, les réglages de devis, le comptable.

## Décision

1. **Menu**
   - La section « Compte », qui n'avait qu'une ligne, disparaît.
   - En bas du menu : la visibilité (« Disponible · fiche visible »), « Mon entreprise » (pastille
     des documents à renouveler), les notifications et « Aide et support ».
   - Le compte de connexion reste dans le menu de la photo (lot A).
2. **« Mon entreprise »** (`/pro/entreprise`) remplace « Mon profil ».
   - En tête :
     - l'entreprise, pas la personne : logo, nom, forme juridique, ville, SIRET ;
     - trois badges : entreprise vérifiée, décennale et RC Pro à jour, formule.
   - Une seule alerte d'échéance à la fois, avec son bouton.
   - Les cartes :
     - Mon activité : entreprise, métiers, zone ;
     - Dossier et conformité : chaque document avec sa date de fin, puis la charte ;
     - Être payé : le compte Stripe, et un lien vers les réglages d'Argent ;
     - Ma formule : nom, état, prix, minutes de voix, ce qui est inclus ;
     - Mon équipe.
   - Chaque carte selon la place dans l'équipe (ADR 0241).
   - Rien de la fiche publique, rien du compte de connexion.
   - L'état de chaque document est calculé dans le cœur (`companyDocumentLines`,
     `insuranceUpToDate`, testés). L'état de l'abonnement est partagé avec la page Formule
     (`subscriptionStatus`).
   - `/pro/mon-profil` redirige vers « Mon entreprise » ; `?onglet=parrainage` et `#parrainage`
     (anciens e-mails) mènent à « Partager ».
3. **Ma vitrine › « Partager »** (`/pro/partager`), quatrième onglet. On y trouve :
   - la carte « Nuit » (QR de la fiche, Copier le lien, WhatsApp) ;
   - les cartes de visite à imprimer ;
   - « Votre fiche sur internet » (Google, badge), sortie de « Ma fiche » ;
   - le parrainage.
   Le bouton « Partager ma fiche » de « Ma fiche » disparaît. Le raccourci de l'accueil ouvre cet
   onglet. Les exemples n'ont pas cet onglet.
4. **Argent en quatre onglets** : Vue d'ensemble, Devis, Factures, Dépenses.
   - « Suivi » disparaît. Ce qui reste à encaisser, les relances automatiques et les paiements sans
     facture passent sous la vue d'ensemble (`MoneyFollowUp`), toujours pour les formules avec
     l'agent comptable avancé (ADR 0237). `/pro/suivi` redirige vers `/pro/argent`.
   - La bibliothèque quitte les onglets : bouton « Mes ouvrages » dans Devis, à la place du lien
     des réglages de devis. Son adresse ne change pas, et l'onglet Devis reste allumé dessus.
   - Un seul bouton « Réglages », un menu de trois lignes :
     - Échéancier (`/pro/paiements`) ;
     - Devis (`/pro/devis/reglages`) ;
     - Comptable (`/pro/comptable`), selon le droit « accounting ».
   - « Ajouter une dépense » dans l'en-tête.
5. **Aide** : « Voir des données d'exemple » en bas de la page, pour le patron.
6. **Liens** : tous les liens vers ces pages suivent :
   - e-mails (parrainage, récapitulatif du mois, fiche à compléter) ;
   - liens du site dans l'application ;
   - assistant (`SCREEN_HREF`, `guide.ts`) ;
   - retour des étapes d'inscription : « Mon entreprise », ou « Ma vitrine » pour la fiche ;
   - FAQ.

## Écarts avec la maquette

- La ligne « Devis et factures » du menu Réglages s'appelle « Devis ». Ces réglages ne touchent
  pas les factures : brouillon, prix, TVA et présentation.
- « Factures MENAO » n'est pas dans la carte « Ma formule » : le site n'a pas encore de page des
  factures d'abonnement.

## Conséquences

- L'application garde « Mon profil » ; le guide de l'assistant nomme les deux.
- Après la fusion : redéployer `artisan-assistant` sur staging, parce que `guide.ts` a changé.
