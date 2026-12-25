import { Image } from "react-native";
import { fr } from "@/i18n/fr";

/** Largeur sur hauteur de la photo détourée (293 × 520). */
const RATIO = 293 / 520;

/** Ensemble de chantier MENAO (récompense du niveau 5) : veste et pantalon, logo brodé (F-354). */
export function OutfitIllustration({ height = 96 }: { height?: number }) {
  return (
    <Image
      source={require("../../../assets/objects/tenue.webp")}
      role="img"
      aria-label={fr.grade.outfitAlt}
      accessibilityIgnoresInvertColors
      resizeMode="contain"
      style={{ width: height * RATIO, height }}
    />
  );
}
