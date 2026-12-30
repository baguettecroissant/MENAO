# 0639 — Comptes de démonstration des commerciaux (F-478)

Date : 30/12/2026

## Contexte

Les commerciaux montrent MENAO à des artisans, en rendez-vous et à distance. Une vidéo ne suffit pas :
il faut un espace artisan rempli, à manipuler, pour chaque formule. L'inscription de démonstration
(ADR 0522) et l'espace commercial rempli (ADR 0544) ne couvrent pas ce besoin.

## Décision

- **Trois comptes fictifs sur la production** : Nadia (Base), Karim (Premium), Marc (Ultimate).
  Les commerciaux s'y connectent comme un vrai artisan, sur le site ou dans l'application.
- **Marqueur `demo_vente` dans `app_metadata`**, distinct de `demo` (ADR 0456) : ces comptes et ceux
  des examinateurs des magasins ne se voient pas. Fiches `masque_public`, non indexées,
  `compte_essai` (hors des chiffres de lancement). Dans son propre espace, l'artisan fictif se voit
  « en ligne » : pas de bandeau « Fiche masquée » en plein rendez-vous.
- **Rien ne part vraiment.** Un déclencheur classe « ignorée » toute notification d'un compte de
  démonstration ou d'un client saisi en rendez-vous (e-mail, SMS, push) ; elle reste visible dans
  MENAO. Les fonctions qui écrivent à l'extérieur sans passer par là (invitation d'équipe, envoi au
  comptable, appel de vérification, facture électronique) refusent ces comptes. Les identifiants
  Stripe sont fictifs : aucun paiement ne peut aboutir.
- **Remise à neuf chaque nuit** (`app.reset_sales_demo`, 4 h 40 UTC) depuis une copie de référence
  rangée dans deux tables du schéma `app`, sans aucun droit pour l'API. Les dates sont recalées en
  **jours ouvrés** : aujourd'hui garde toujours le même programme, jamais un chantier le week-end.
  Les comptes ne sont pas recréés : personne n'est déconnecté. Adresse et mot de passe sont remis.
- **La copie n'est pas dans le dépôt**, le mot de passe non plus : seule son empreinte est en base.
- Une colonne ajoutée par une migration garde sa valeur par défaut ; une colonne retirée est
  ignorée. Si la remise à neuf échoue, tout est annulé et les comptes restent dans l'état de la veille.

## Dans la même PR

« Terrain » (espace commercial) : terrassiers ajoutés ; climaticiens, serruriers et plaquistes
nommés avec les métiers qui partagent leur code APE. Les façadiers n'ont pas de code APE à eux.

## Tests

`300_comptes_demo_commerciaux.test.sql`, `commercial-tour.test.ts`.
