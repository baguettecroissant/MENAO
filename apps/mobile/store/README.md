# Visuels des stores (App Store et Google Play)

Visuels à déposer lors de la publication de l'application (ADR 0097 et 0526). Ils sont générés à partir des vrais écrans de l'application, avec des données fictives : aucune donnée réelle, aucun avis client.

## Contenu

| Fichier                                          | Store       | Format                          | Usage                                                                       |
| ------------------------------------------------ | ----------- | ------------------------------- | --------------------------------------------------------------------------- |
| `fiche-google-play.md`                           | Google Play |                                 | Textes de la fiche, sécurité des données, classification, consignes d'accès |
| `android/1-accueil.jpg` … `android/8-argent.jpg` | Google Play | 1080 × 1920 (téléphone, 9:16)   | Captures d'écran                                                            |
| `android/presentation-1024x500.jpg`              | Google Play | 1024 × 500                      | Image de présentation                                                       |
| `android/icone-512.png`                          | Google Play | 512 × 512                       | Icône haute résolution de la fiche                                          |
| `ios/1-accueil.jpg` … `ios/8-argent.jpg`         | App Store   | 1320 × 2868 (iPhone 6,9 pouces) | Captures d'écran (Apple les réduit pour les autres tailles d'iPhone)        |

L'icône de l'application (`../assets/icon.png`, 1024 × 1024) sert déjà pour l'App Store.

Les huit captures, dans l'ordre : accueil du particulier, description du projet, choix des artisans, suivi du chantier, accueil de l'artisan, demandes reçues, devis, argent. Les accroches reprennent des textes déjà publiés sur le site, sans chiffre ni promesse nouvelle.

## Régénérer

**Captures et image de présentation**, quand les écrans changent :

1. Lancer le serveur Expo : `pnpm --filter mobile start` (port 8081 ; `EXPO_URL` pour une autre adresse).
2. Depuis la racine du dépôt : `node apps/mobile/store/outils/generer.mjs`.
   - Un ou plusieurs noms (`6-demandes 7-devis`) ne refont que ces captures.
   - `--decouvrir` affiche les requêtes qu'un écran fait sans recevoir de données fictives (à ajouter dans `outils/donnees.mjs`).
   - `CHROMIUM_PATH` indique un Chromium précis si celui de Playwright n'est pas trouvé.

Le générateur ouvre la version web de l'application dans Chromium et intercepte toutes les requêtes vers Supabase : aucune ne quitte la machine. Une session fictive (jeton non signé) donne le rôle voulu (particulier ou artisan) et l'heure affichée est fixe. Le texte et le téléphone sont ensuite mis en page aux formats des stores. Provenance des photos : `outils/photos/SOURCES.md`.

**Icônes** (application, icône adaptative Android, notification, démarrage, Google Play), si le logo change : `node apps/mobile/store/outils/icones.mjs`. Elles viennent des tracés officiels de `src/lib/logo-paths.ts`.
