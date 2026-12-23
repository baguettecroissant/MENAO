const { appendFileSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const { withDangerousMod, withProjectBuildGradle } = require("expo/config-plugins");

/**
 * Compilation Android du module Stripe (ADR 0526). Son bouton « Ajouter à Google Wallet », réservé
 * aux émetteurs de cartes, cite deux bibliothèques absentes de l'application :
 * `play-services-tapandpay`, un SDK privé de Google introuvable dans les dépôts publics, et
 * `stripe-android-issuing-push-provisioning`. MENAO n'affiche pas ce bouton, seul à les appeler : la
 * première est exclue, et l'allègement du code (R8) ne réclame plus leurs classes.
 */
const MARQUE = "MENAO : Stripe sans Google Wallet";
const GRADLE = `
// ${MARQUE}
subprojects { projet ->
  if (projet.name == "stripe_stripe-react-native") {
    projet.configurations.configureEach {
      exclude group: "com.google.android.gms", module: "play-services-tapandpay"
    }
  }
}
`;
const REGLES_R8 = `
# ${MARQUE}
-dontwarn com.stripe.android.pushProvisioning.**
-dontwarn com.google.android.gms.tapandpay.**
`;

module.exports = function withStripeSansGoogleWallet(config) {
  const avecGradle = withProjectBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes(MARQUE)) mod.modResults.contents += GRADLE;
    return mod;
  });
  return withDangerousMod(avecGradle, [
    "android",
    (mod) => {
      const regles = join(mod.modRequest.platformProjectRoot, "app", "proguard-rules.pro");
      if (!readFileSync(regles, "utf8").includes(MARQUE)) appendFileSync(regles, REGLES_R8);
      return mod;
    },
  ]);
};
