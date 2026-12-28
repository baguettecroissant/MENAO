const {
  AndroidConfig,
  withAndroidColors,
  withAndroidStyles,
  withMainApplication,
} = require("expo/config-plugins");

/**
 * Apparence d'Android (ADR 0526). Le modèle d'Expo laisse le thème du système : boutons des boîtes
 * de dialogue et curseur de saisie en vert, boîtes gris foncé quand le téléphone est en mode sombre.
 * MENAO est toujours claire (`userInterfaceStyle: "light"`) : thème clair, accent bleu, et mode
 * sombre du téléphone ignoré (sinon React Native pose une bande grise sous les trois boutons du bas).
 */
const ACCENT = "menaoAccent";
const THEME_CLAIR = "Theme.AppCompat.Light.NoActionBar";
const DEMARRAGE = "    super.onCreate()\n";
const TOUJOURS_CLAIRE =
  "    androidx.appcompat.app.AppCompatDelegate.setDefaultNightMode(" +
  "androidx.appcompat.app.AppCompatDelegate.MODE_NIGHT_NO)\n";

module.exports = function withThemeMenao(config, { accent }) {
  const avecCouleur = withAndroidColors(config, (mod) => {
    mod.modResults = AndroidConfig.Colors.assignColorValue(mod.modResults, {
      name: ACCENT,
      value: accent,
    });
    return mod;
  });
  const toujoursClaire = withMainApplication(avecCouleur, (mod) => {
    const { contents } = mod.modResults;
    if (contents.includes(TOUJOURS_CLAIRE)) return mod;
    if (!contents.includes(DEMARRAGE)) {
      throw new Error("Démarrage Android introuvable : modèle d'Expo modifié.");
    }
    mod.modResults.contents = contents.replace(DEMARRAGE, DEMARRAGE + TOUJOURS_CLAIRE);
    return mod;
  });
  return withAndroidStyles(toujoursClaire, (mod) => {
    const theme = mod.modResults.resources.style?.find((style) => style.$.name === "AppTheme");
    if (!theme) throw new Error("Thème Android « AppTheme » introuvable : modèle d'Expo modifié.");
    theme.$.parent = THEME_CLAIR;
    theme.item = (theme.item ?? []).filter((item) => item.$.name !== "colorAccent");
    theme.item.push({ $: { name: "colorAccent" }, _: `@color/${ACCENT}` });
    return mod;
  });
};
