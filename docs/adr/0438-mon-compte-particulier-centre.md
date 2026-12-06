# ADR 0438 — « Mon compte » du particulier dans l'application : version « Centré »

Date : 6 décembre 2026 · Fonctionnalité : F-240 · Lot 99 (planche P99AppCompte, version 3) ·
Complète l'ADR 0437

## Contexte

Avec l'accueil « ancienne + bleu » (F-239), « Mon compte » s'ouvre depuis la photo de l'en-tête.
L'écran gardait l'allure d'une liste de réglages grise, sans « touche MENAO ». La planche P99
proposait trois versions. L'utilisateur a choisi la version 3, « Centré », avec quatre
ajustements que j'avais proposés (« ok code la directement avec tes ajustements »).

## Décision

Pour le particulier seulement. L'écran « Identité et connexion » de l'artisan ne change pas.

- **Lavis bleu** de l'accueil derrière le haut de l'écran : `BlueWash`, partagé avec l'accueil, et
  `FicheScreen wash`.
- **Pas de barre de titre** : elle prenait de la place pour rien (demande de l'utilisateur, le 6
  décembre). Le retour est un bouton rond posé sur le dégradé (`FicheScreen floatingBack`).
  VoiceOver annonce « Mon compte » sur le nom, qui sert de titre.
- **Photo de 84 points**, cerclée de blanc, devant le logo en verre du lot 97 (170 points, opacité
  0,55). Toucher la photo ouvre toujours le choix de la photo de profil.
- **Nom, e-mail et pastille « Particulier »** centrés, puis la phrase sur la confidentialité de la
  photo, inchangée.
- **Trois raccourcis ronds** dans une carte cerclée de bleu :
  - « Mes artisans » ;
  - « Mon logement », avec son avancement en pastille violette (« 0/4 ») tant qu'il n'est pas
    complet ;
  - « Aide ».
- **Rubriques titrées** : Mon profil, Préférences, Aide (« Mes échanges avec MENAO » seulement,
  l'aide étant en raccourci), Données et sécurité, Informations légales.
- **Lignes « Mes informations » et « Adresse e-mail »** : le nom et l'e-mail ne sont plus répétés à
  droite, puisqu'ils sont déjà en haut. Seul « Changement en attente » reste affiché.
- **Rien ne disparaît** : export des données, déconnexion de tous les appareils, suppression du
  compte, mentions légales, « Me déconnecter » et version restent à leur place.

## Conséquences

- La ligne « Sur MENAO depuis » de la version 2 n'est pas reprise.
- Aucune donnée nouvelle n'est lue. L'avancement de Mon logement était déjà chargé sur cet écran.
