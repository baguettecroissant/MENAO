# ADR 0607 : l'application reprend les décors du site, écran par écran (F-444)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Le site a changé de dessin entre le 24 et le 27 décembre 2026 : murs d'enduit, porte bleue, chemise du dossier, feuilles posées sur la table, main qui écrit au crayon. L'application gardait des écrans d'avant (inscription, dossier, recherche, espace client). La version 17 envoyée à TestFlight a été annoncée « à jour » sans avoir été comparée au site.

## Décision

- **Une seule mise en scène, deux rendus.** `src/components/scene/` porte les décors de l'application : `SceneScreen` (mur, porte, ciel), `Desk` (bureau clair, chemise bleue, table de bois) et leurs feuilles. Les écrans choisissent un décor, ils ne redessinent rien.
- **La table de bois est celle du visiteur.** Critères, artisans, envoi et dossier à l'équipe y sont posés (`withTable`). Un client connecté garde l'allure de son espace, comme sur le site.
- **L'écriture au crayon est précalculée** (`src/lib/pencil-strokes.ts`) : `getPointAtLength` et `pathLength` n'existent pas en react-native-svg. La main suit les tracés par deux valeurs partagées (`PencilHand`).
- **Les images sont embarquées** en WebP, à la taille du téléphone. Aucune ne dépasse 4 096 points de côté (limite des iPhone).
- **Aucune dépendance native ajoutée.**
- **Construction Android** : le composant de flou (`com.github.Dimezis:BlurView`) est demandé à JitPack seul (`plugins/with-depot-jitpack.js`). Maven Central, qui ne l'a pas, répondait « 429 » aux machines d'Expo et arrêtait la construction.
- **Archive envoyée à Expo** : `.easignore` écarte le site compilé et ses sources (101 Mo au lieu de 250).

## Conséquences

- Avant d'annoncer que l'application est à jour, chaque écran est comparé au site, côte à côte, y compris après la création du compte.
- Un nouveau décor du site se reporte dans `scene/`, pas dans les écrans.
- Les images ajoutent environ 4 Mo à l'application.
