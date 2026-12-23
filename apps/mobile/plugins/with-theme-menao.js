const { AndroidConfig, withAndroidColors, withAndroidStyles } = require("expo/config-plugins");

/**
 * Apparence d'Android (ADR 0526). Le modèle d'Expo laisse le thème du système : boutons des boîtes
 * de dialogue et curseur de saisie en vert, boîtes gris foncé quand le téléphone est en mode sombre.
 * MENAO est toujours claire (`userInterfaceStyle: "light"`) : thème clair, accent bleu.
 */
const ACCENT = "menaoAccent";
const THEME_CLAIR = "Theme.AppCompat.Light.NoActionBar";

module.exports = function withThemeMenao(config, { accent }) {
  const avecCouleur = withAndroidColors(config, (mod) => {
    mod.modResults = AndroidConfig.Colors.assignColorValue(mod.modResults, {
      name: ACCENT,
      value: accent,
    });
    return mod;
  });
  return withAndroidStyles(avecCouleur, (mod) => {
    const theme = mod.modResults.resources.style?.find((style) => style.$.name === "AppTheme");
    if (!theme) throw new Error("Thème Android « AppTheme » introuvable : modèle d'Expo modifié.");
    theme.$.parent = THEME_CLAIR;
    theme.item = (theme.item ?? []).filter((item) => item.$.name !== "colorAccent");
    theme.item.push({ $: { name: "colorAccent" }, _: `@color/${ACCENT}` });
    return mod;
  });
};
