# ADR 0437 — Accueil de l'application : l'ancienne structure avec une touche de bleu

Date : 6 décembre 2026 · Fonctionnalité : F-239 · Lot 98 (version 3 « Ancienne + bleu ») ·
Revient en partie sur l'ADR 0435 pour l'application seulement

## Contexte

Le lot 96 (F-237, ADR 0435) a refait l'espace du particulier, sur le site comme dans
l'application. Dans l'application, il a mis un bandeau bleu en tête de l'accueil et une nouvelle
barre d'onglets : Accueil, Messages, Documents, Artisans, Compte.

Après l'avoir essayé dans Expo Go, l'utilisateur préfère l'ancien accueil de l'application, celui
du build TestFlight 13 du 17 novembre, auquel il ne manquait qu'une touche de bleu. Sur le site, il
garde la nouvelle version.

La planche P98AppAccueil montrait trois versions côte à côte. La version 3, « Ancienne + bleu », a
été validée le 6 décembre 2026 (« ok la 3, code-la avec les anciens onglets »).

## Décision

### Application seulement

Le site ne change pas : il garde le bandeau bleu et le logo en verre des lots 96 et 97.

### Accueil du particulier connecté

La structure d'avant le lot 96 revient :

- en-tête avec la marque, la cloche et la photo du compte ;
- titre « Bonjour {prénom} ! », puis ce qui attend le particulier, ou « Un nouveau projet ? » ;
- carte de saisie avec Photo, Dicter et Urgent, suivie des exemples ;
- invitation d'un artisan ;
- « Par métier » ;
- « Comment ça marche », tant que le particulier n'a encore rien fait.

S'y ajoutent les touches de bleu de la planche (jetons `CLIENT_HOME_BLUE`) :

- un lavis bleu sur les 430 premiers points de la page (#dbe3ff → #e9edfb → transparent), avec une
  lueur ronde en haut à droite ;
- la carte de saisie cerclée de bleu, avec une ombre bleutée ;
- la carte d'invitation dans le dégradé MENAO, avec le logo en verre en haut à droite, une pastille
  d'icône blanche et un bouton blanc ;
- les tuiles des métiers sur fond bleu clair.

Quand le particulier a des chantiers, l'accueil montre aussi, sous la saisie :

- la chose à faire, en carte jaune ;
- les trois chiffres ;
- les rendez-vous proposés, à accepter en un toucher ;
- les chantiers en cours.

Les demandes en attente et les chantiers terminés quittent l'accueil : ils retournent dans
l'onglet « Chantiers ».

Plus bas dans la page viennent « Idées pour {mois} », « Mon logement » (tant qu'il n'est pas
complet) et la dernière recherche non envoyée.

### Onglets

L'ancienne barre revient : Accueil, Chantiers, la loupe centrale (vers la saisie), Documents et
Messages.

« Mon compte » s'ouvre à nouveau depuis la photo de l'en-tête, sur l'accueil comme dans les autres
onglets. Les onglets Artisans et Compte disparaissent :

- « Mes artisans » devient un écran avec bouton de retour (`/artisans`), ouvert depuis
  « Mon compte » ;
- « Mon logement » reste dans « Mon compte ».

### Accueil du visiteur

Il ne change pas, sauf que la photo du compte revient dans son en-tête : c'est par là qu'on se
connecte, puisque l'onglet « Compte » a disparu.

## Conséquences

- Le site et l'application n'ont plus le même accueil. C'est voulu : le site joue la vitrine, avec
  un grand bandeau ; l'application va droit à la saisie.
- Les pièces communes aux deux accueils de l'application sont rassemblées dans `home-kit.tsx` :
  cadre, en-tête, saisie, métiers, étapes et invitation.
- Pas de logo en verre à côté de « Bonjour », contrairement à la planche : il faisait doublon avec
  celui de la carte d'invitation, juste en dessous (retiré à la demande de l'utilisateur, le 6
  décembre). L'application ne calcule donc plus `clientHeroMood`, ce qui supprime aussi la requête
  sur l'urgence des projets. Le site, lui, la calcule toujours.
- `LinearFill` et `HeroFill` remplissent maintenant leur zone aussi sur le web
  (`width`/`height` à 100 %). Sans cela, l'aperçu web les affichait en 300 × 150.
- Rien ne change dans la base ni dans `@menao/core`.
