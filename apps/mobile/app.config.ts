import type { ExpoConfig } from "expo/config";

/**
 * Application native MENAO (phase 6, ADR 0054) : une seule app pour les particuliers et les
 * artisans, l'espace dépend du rôle. Identifiants des stores : `fr.menao.mobile` sur iPhone,
 * `fr.menao.app` sur Android (ADR 0054).
 */
/**
 * Projet Expo (expo.dev) de l'application : Expo Go n'ouvre que les projets rattachés à un compte.
 * L'identifiant est lu dans le fichier .env, hors du dépôt public.
 */
const easProjectId = process.env.EAS_PROJECT_ID;

/**
 * Fichier google-services.json du projet Firebase (notifications Android, ADR 0526) : chemin donné
 * par EAS au moment du build, le fichier lui-même reste hors du dépôt public.
 */
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;

/** Demande d'accès au micro sur iPhone : dictées (projet, devis, Manon) et vocaux. */
const MICROPHONE_PERMISSION =
  "MENAO utilise le micro quand vous dictez un projet, un devis ou une demande, transcrits en texte, et pour vos messages vocaux.";

/** Mémoire commune à l'application et à son widget iPhone (F-510, ADR 0669). */
const APP_GROUP = "group.fr.menao.mobile";

const config: ExpoConfig = {
  name: "MENAO",
  slug: "menao",
  scheme: "menao",
  // Première version publiée sur les stores (ADR 0526) ; le numéro de build est géré par EAS.
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  ios: {
    // `fr.menao.app` reste lié à l'ancien compte Apple personnel, sans transfert possible.
    bundleIdentifier: "fr.menao.mobile",
    supportsTablet: false,
    entitlements: {
      // « Se connecter avec Apple » (ADR 0108) : identifiant principal du Services ID du site, à
      // recréer sur le compte Apple de MENAO FRANCE. Déclaré ici, EAS garde la fonction activée chez
      // Apple au lieu de tenter de la retirer (refusé par Apple, et le bouton cesserait de
      // fonctionner). Droit écrit directement : `usesAppleSignIn` n'agit qu'avec le module
      // expo-apple-authentication, inutile ici.
      "com.apple.developer.applesignin": ["Default"],
      // L'assistante appelle (F-510, ADR 0669) : sa notification passe en mode Concentration, si
      // l'artisan le permet dans son iPhone.
      "com.apple.developer.usernotifications.time-sensitive": true,
      // Le prénom de l'assistante et le nombre de choses prêtes, lus par le widget (F-510).
      "com.apple.security.application-groups": [APP_GROUP],
    },
    infoPlist: {
      // Chiffrement standard seulement (HTTPS, trousseau de l'iPhone) : exempté des règles
      // d'exportation, aucune déclaration à chaque build ni à la soumission.
      ITSAppUsesNonExemptEncryption: false,
      // Application en français : sans cela, iOS affiche ses propres menus (« Coller », « Partager »)
      // en anglais, et Siri ne comprend pas les phrases de l'assistante.
      CFBundleDevelopmentRegion: "fr",
      CFBundleLocalizations: ["fr"],
    },
  },
  android: {
    package: "fr.menao.app",
    ...(googleServicesFile ? { googleServicesFile } : {}),
    // Affichage par-dessus les autres applications : ajouté par le modèle d'Expo pour le
    // développement, jamais utilisé par MENAO (ADR 0526). Les accès aux fichiers restent : limités à
    // Android 12 et avant, et nécessaires à la prise de photo jusqu'à Android 9.
    blockedPermissions: ["android.permission.SYSTEM_ALERT_WINDOW"],
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundImage: "./assets/adaptive-icon-fond.png",
      backgroundColor: "#4869f6",
      // Icône à la couleur du fond d'écran (Android 13 et suivants, F-376) : le logo blanc seul.
      monochromeImage: "./assets/adaptive-icon.png",
    },
  },
  web: {
    bundler: "metro",
    output: "single",
    favicon: "./assets/favicon.png",
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-font",
    [
      // Photos du journal, des messages et des signalements (ADR 0069) : textes des demandes
      // d'accès sur iPhone (le micro sert à la dictée, jamais aux vidéos).
      "expo-image-picker",
      {
        photosPermission:
          "MENAO accède à vos photos pour les joindre au suivi de vos chantiers, à vos messages et à vos signalements.",
        cameraPermission:
          "MENAO utilise l'appareil photo pour photographier vos chantiers et joindre ces photos au suivi, à vos messages ou à vos signalements.",
        // Même texte que la dictée : le micro ne sert jamais aux vidéos.
        microphonePermission: MICROPHONE_PERMISSION,
      },
    ],
    [
      // Calendrier du téléphone (ADR 0203) : rendez-vous MENAO écrits, plages occupées lues
      // (début et fin seulement). Ni rappels ni contacts.
      "expo-calendar",
      {
        calendarPermission:
          "MENAO ajoute vos rendez-vous MENAO à votre calendrier et repère les moments où vous êtes déjà pris (heures seulement, jamais le détail).",
        remindersPermission: false,
      },
    ],
    [
      // Dictée du projet (F-05, ADR 0081) : capture du micro en PCM, iPhone et Android.
      "expo-audio",
      // Ni lecture ni enregistrement en arrière-plan : pas de mode audio permanent sur iPhone ni de
      // service au premier plan sur Android.
      {
        microphonePermission: MICROPHONE_PERMISSION,
        recordAudioAndroid: true,
        enableBackgroundPlayback: false,
        enableBackgroundRecording: false,
      },
    ],
    [
      // Notifications push (F-41, ADR 0079) : couleur sur Android ; environnement APNs de
      // production pour les versions distribuées (preview, production), de test sinon.
      "expo-notifications",
      {
        // Icône de la barre d'état Android : logo blanc sur fond transparent (96 × 96, ADR 0097).
        icon: "./assets/notification-icon.png",
        color: "#4869f6",
        // Canal Android créé par l'application (src/lib/push.ts) : sans lui, les notifications
        // tombent dans « Divers », moins prioritaires.
        defaultChannel: "default",
        // Sonnerie de l'assistante qui appelle (F-510).
        sounds: ["./assets/audio/appel_manon.wav"],
        mode:
          process.env.EAS_BUILD_PROFILE && process.env.EAS_BUILD_PROFILE !== "development"
            ? "production"
            : "development",
      },
    ],
    [
      // Formulaire Stripe Connect dans l'application (ADR 0215) : SDK iOS par CocoaPods. Le passage
      // par Swift Package Manager (défaut du SDK depuis 0.78) imposerait de compiler toute l'app en
      // frameworks dynamiques. Option retirée en 0.84 : à revoir à la prochaine montée de version.
      "@stripe/stripe-react-native",
      { disableSPM: true },
    ],
    // Android : retire le SDK privé de Google Wallet, inutile ici et introuvable au build (ADR 0526).
    "./plugins/with-stripe-sans-google-wallet",
    // Android : le composant de flou est demandé à JitPack, son seul dépôt (jamais à Maven Central).
    "./plugins/with-depot-jitpack",
    // Android : thème clair et accent bleu (« primary-strong ») des boîtes de dialogue et du curseur.
    ["./plugins/with-theme-menao", { accent: "#3451d1" }],
    // iPhone : Manon sur l'écran verrouillé, dans le centre de contrôle et avec Siri (F-510).
    ["./plugins/with-raccourcis", { groupe: APP_GROUP }],
    [
      "expo-splash-screen",
      {
        // Démarrage animé (ADR 0192) : « menao » seul, le logo se trace au-dessus dans l'app.
        image: "./assets/splash-logo.png",
        imageWidth: 220,
        resizeMode: "contain",
        backgroundColor: "#4869f6",
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  ...(easProjectId ? { extra: { eas: { projectId: easProjectId } } } : {}),
};

export default config;
