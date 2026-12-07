# ADR 0446 — Espace pro sur le site : textes justes et une seule porte par geste (lot A)

- Statut : accepté le 07/12/2026 (« go pour le lot A », après l'audit de l'espace pro web).
- Fonctionnalité : F-248. Suit les ADR 0444 (lot 102) et 0445 (lot 103).

## Contexte

L'audit de l'espace pro sur le site (07/12/2026) a relevé des textes faux et plusieurs boutons qui
mènent au même endroit. Un artisan peu à l'aise avec internet s'y perd : il voit deux fois
« Appeler », un bouton « Message » et un onglet « Messages », des préférences d'e-mails à deux
endroits, un menu du compte qui répète le menu de gauche.

## Décision

1. **Textes justes**
   - La fiche d'un chantier s'appelle « Fiche du chantier » dans l'onglet du navigateur. Avant, elle
     affichait « Informations du rendez-vous » même en pleins travaux. Le titre du rendez-vous
     reste dans la page.
   - La fiche d'une demande dit « Refuser la demande ».
   - Le signalement d'un autre corps de métier porte un seul nom, « Il faut un autre métier ? ».
   - Dans Argent, « Mes paiements » devient « Mon échéancier » (page : « Mon échéancier de
     paiement »). C'est le réglage de l'échéancier par défaut, pas l'argent reçu. La FAQ et le
     guide de l'assistant (`artisan-assistant/guide.ts`) suivent.
2. **Fiche chantier**
   - La conversation s'ouvre seulement par le bouton « Message » de l'en-tête, qui porte les
     non-lus. Les onglets restent Suivi et Dossier.
   - « Appeler » n'est plus que dans l'en-tête ; la carte du client montre le numéro
     (`RequestClientCard`, `callInHeader`). La fiche d'une demande garde son lien « Appeler ».
   - Le fil du suivi, visible par le client, propose « Donner des nouvelles du chantier » au lieu
     de « Ajouter un message », pour ne pas le confondre avec la conversation.
3. **Menu du compte** (avatar) de l'artisan : « Mon compte » et « Mes échanges avec MENAO », plus
   la déconnexion. Mon profil, Ma fiche, Notifications et Aide sont déjà dans le menu de gauche.
4. **E-mails au même endroit**
   - Pour le particulier et l'artisan, le choix des actualités de MENAO rejoint les préférences
     d'e-mails dans Notifications (carte « Actualités de MENAO »).
   - « Mon compte › Communications » ne garde qu'un lien « Choisir mes e-mails ».
   - Le conseiller garde le formulaire dans son compte, car il a sa propre page de notifications.
5. **Aide** : les « Guides pas à pas » ne menaient qu'à des listes. Leurs sujets deviennent des
   questions proposées à Clara (premier devis, paiement en ligne, agenda, secrétaire), qui répond
   étape par étape.
6. **Pages de l'inscription pour un artisan validé** : elles s'ouvrent depuis « Mon profil ».
   - L'onglet s'appelle « Mon profil » et non plus « Mon inscription ».
   - Le retour mène à « Mon profil » au lieu de « Mon dossier ».

## Conséquences

- Aucune migration ni nouvelle dépendance.
- Après la fusion, la fonction `artisan-assistant` est redéployée sur staging pour son guide.
- Les tests de bout en bout suivent les nouveaux noms (`demande.spec.ts`, `compte.spec.ts`,
  `artisan.spec.ts`).
- L'appli garde ses textes (« Ajouter un message » au journal) : un alignement est à faire avec la
  prochaine retouche de l'appli.
- Le rangement de « Mon profil », « Ma vitrine » et Argent fait l'objet du lot B, sur maquette.
