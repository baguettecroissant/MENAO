# 0526 — Préparer l'application pour Google Play et l'App Store (F-343)

Date : 23/12/2026

## Contexte

L'application n'a jamais été construite pour Android et n'est sur aucun store. Un contrôle avant
publication a relevé quatre points :

- la version de production construite par EAS lisait encore la base de staging, alors que menao.fr
  est passé sur la base de production ;
- Google Play demande une adresse web où faire supprimer son compte sans l'application ;
- le modèle Android d'Expo ajoute l'autorisation « affichage par-dessus les autres applications »,
  que MENAO n'utilise pas ;
- la version affichée était toujours 0.1.0.

## Décision

- **Base de production** : l'environnement EAS « production » vise la même base que menao.fr.
  « preview » et le `.env` local restent sur staging, pour les essais.
- **Page publique `/supprimer-mon-compte`** : étapes, données supprimées et conservées (reprises de
  la politique de confidentialité et de `admin_erase_account`). Son bouton ouvre la demande qui
  existe déjà dans « Mon compte » (`/compte?supprimer=1`), après connexion s'il le faut. Aucune
  nouvelle façon de supprimer un compte, aucun changement en base. Page non indexée, hors du menu.
- **`SYSTEM_ALERT_WINDOW` bloquée** dans `app.config.ts`. `READ_EXTERNAL_STORAGE` et
  `WRITE_EXTERNAL_STORAGE` restent : les modules d'Expo les limitent à Android 12 et avant, et la
  prise de photo en a besoin jusqu'à Android 9.
- **Version 1.0.0**. Le numéro de build reste géré par EAS (`appVersionSource: remote`).
- **Identifiant Android** : `fr.menao.app`, définitif dès le premier envoi à Google.
- **Notifications Android** : projet Firebase MENAO, sans Google Analytics. Son fichier
  `google-services.json` est une variable EAS de type fichier (`GOOGLE_SERVICES_JSON`), lue par
  `app.config.ts` au moment du build : il ne contient pas de clé secrète, mais reste hors du dépôt
  public. Les notifications passent par le canal « MENAO » que crée l'application
  (`defaultChannel`). iPhone : rien ne change.
- **Module Stripe sans Google Wallet** : son bouton « Ajouter à Google Wallet », réservé aux
  émetteurs de cartes, cite des bibliothèques absentes des dépôts publics, et le build s'arrête.
  `plugins/with-stripe-sans-google-wallet.js` les écarte du build Android. MENAO n'affiche pas ce
  bouton, seul à les appeler : les paiements ne changent pas.
- **Logo officiel** (ADR 0493) dans l'application, l'icône, l'écran de démarrage et la notification.
  Les images viennent d'un seul script, `store/outils/icones.mjs`. L'icône Android a son propre fond.
- **Premiers essais sur Android** (Pixel 8 virtuel, Android 16) : `plugins/with-theme-menao.js` fixe
  le thème clair et l'accent bleu, sinon les boîtes de dialogue et le curseur de saisie sont verts,
  et ces boîtes gris foncé sur un téléphone en mode sombre. Les vidéos d'aide se lisent dans
  l'application (`react-native-webview`, déjà présent), plus dans le navigateur. Chaque étape d'un
  parcours s'ouvre en haut de l'écran. Les libellés de la barre d'onglets gardent leur taille.
- **Fiche Google Play** : textes et réponses dans `store/fiche-google-play.md`, huit captures des
  écrans actuels avec des données fictives (`store/outils/generer.mjs`).

## Conséquences

- Les prochaines versions iPhone lisent aussi la base de production : un compte créé seulement sur
  staging n'y existe pas. Les versions TestFlight déjà envoyées ne changent pas.
- Google exige de pouvoir bloquer une personne dans toute messagerie privée : fait (ADR 0527).
- Restent à faire : clé d'envoi à Google Play, déposée dans EAS seulement ; essais sur un vrai
  téléphone, comptes de démonstration, identifiant iPhone `fr.menao.mobile` avec le nouveau compte Apple.
- `TODO(legal)` : durées de conservation, et sort de l'abonnement d'un artisan qui demande la
  suppression de son compte.
