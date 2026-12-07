# ADR 0442 — Découverte de l'appli sans compte (lot 100)

- Statut : accepté le 07/12/2026 (maquette lot 100 validée : « go pour le lot 100, code-le »).
- Fonctionnalité : F-244. S'appuie sur l'ADR 0387 (demandes fermées avant l'ouverture), l'ADR
  0435-0439 (espace particulier de l'appli) et F-228 (connexion en deux temps sur le site).

## Contexte

Un visiteur qui ouvre l'appli pour la première fois arrivait directement sur l'accueil, sans
savoir ce que fait MENAO ni comment les artisans sont vérifiés. Avant l'ouverture des demandes,
la saisie d'un projet menait à un écran « bientôt » qui perdait ce qu'il avait écrit. La
connexion demandait l'adresse et le mot de passe d'un bloc, l'inscription réclamait nom,
téléphone et préférences avant même la première demande, et les onglets réservés aux comptes
n'affichaient qu'une invitation sans rien montrer.

## Décision

1. **Bienvenue en trois pages**, montrée une seule fois à la première ouverture sans compte
   (`menao.bienvenue.v1` dans le stockage du téléphone) : la promesse, la vérification des
   artisans, le fonctionnement. Boutons « Je cherche un artisan », « Je suis artisan » et
   « Déjà un compte ? Me connecter ». Un compte déjà connecté ne la voit jamais.
2. **Avant l'ouverture des demandes** :
   - une pastille « Ouverture des demandes au printemps 2027 » sur l'accueil ;
   - la saisie reste possible ; le projet (texte, nombre de photos, urgence) est **gardé sur le
     téléphone** (`menao.projet-garde.v1`) et rien n'est envoyé aux artisans ;
   - le visiteur peut demander à être prévenu à l'ouverture, par une notification et/ou un
     e-mail (accord explicite pour l'e-mail), puis « C'est noté ! » ;
   - à l'ouverture, la saisie est pré-remplie avec le projet gardé, puis il est oublié.
3. **Alertes d'ouverture** : table `launch_alerts` (e-mail ou jeton de notification, au moins un
   des deux, accord daté pour l'e-mail), écrite seulement par la fonction
   `subscribe_launch_alert` (anonymes et comptes), lisible par l'équipe seule. **L'envoi des
   alertes à l'ouverture est un lot suivant.**
4. **Connexion en deux temps**, comme le site : Apple (en premier sur iOS) et Google, puis
   l'adresse seule ; ensuite le mot de passe (avec l'œil et le rappel du trousseau iOS) ou un
   **code à 6 chiffres reçu par e-mail**. On ne dit jamais si un compte existe pour l'adresse.
   Le mail de connexion (`magic_link.html`) contient désormais le code **et** le lien : le lien
   du site continue de fonctionner.
5. **Inscription allégée** : prénom, e-mail, mot de passe avec jauge de robustesse
   (`passwordStrength`, dans `packages/core`), conditions. Le **nom** est demandé à la première
   demande de devis (appli et site), car il figure sur les devis des artisans ; le téléphone
   l'était déjà à cet endroit.
6. **Onglets sans compte** (chantiers, messages, documents, notifications, mes artisans) : un
   aperçu **fictif** de l'écran, flouté, et par-dessus une feuille « Créer mon compte » / « Me
   connecter ». Aucune donnée réelle dans ces aperçus.
7. Un voile flouté couvre la barre d'état de l'accueil, pour que le contenu qui défile dessous
   reste lisible.

## Conséquences

- Migration `20261207140000_alertes_ouverture.sql` et test pgTAP `203_alertes_ouverture`.
- Nouvelle dépendance `expo-blur` (module Expo maintenu, déjà dans Expo Go) pour les voiles
  flous : pas d'équivalent natif léger en React Native.
- Le modèle `magic_link` doit être reporté sur Supabase (staging puis production) après la
  fusion ; sans lui, le code n'apparaît pas dans le mail.
- TODO(legal) : base légale, texte du consentement et durée de conservation des adresses et des
  jetons de `launch_alerts` (suppression après l'envoi de l'alerte ?), à faire valider.
- Le projet gardé reste sur le téléphone : effacer l'appli l'efface.
