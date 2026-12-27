const { withProjectBuildGradle } = require("expo/config-plugins");

/**
 * Compilation Android du flou (`expo-blur`). Son composant `com.github.Dimezis:BlurView` n'existe
 * que sur JitPack, mais Gradle le demandait d'abord à Maven Central. Quand ce dernier répond « 429,
 * trop de requêtes » aux machines d'Expo, la construction s'arrête au lieu de passer au dépôt
 * suivant (27/12/2026, versions 8 et 9). Le composant est donc demandé à JitPack, et à lui seul.
 */
const MARQUE = "MENAO : flou depuis JitPack";
const GRADLE = `
// ${MARQUE}
allprojects {
  repositories {
    exclusiveContent {
      forRepository {
        maven { url = uri("https://www.jitpack.io") }
      }
      filter {
        includeGroup "com.github.Dimezis"
      }
    }
  }
}
`;

module.exports = function withDepotJitpack(config) {
  return withProjectBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes(MARQUE)) mod.modResults.contents += GRADLE;
    return mod;
  });
};
