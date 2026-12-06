import type { ClientHeroMood } from "@menao/core";
import { Image, type ImageSourcePropType, type ViewStyle } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

/**
 * Le logo MENAO en verre, lumière chaude entre le toit et le sourire (lot 97, ADR 0436), détouré
 * en fondu pour se poser sur le bandeau bleu. Même visuel que le site : lumière douce (accueil et
 * chantiers en cours), lueur orangée (demande urgente), éclats dorés (chantier terminé).
 */
const SOURCES: Record<ClientHeroMood, ImageSourcePropType> = {
  accueil: require("../../assets/espace/lumiere-accueil.png"),
  en_cours: require("../../assets/espace/lumiere-accueil.png"),
  urgent: require("../../assets/espace/lumiere-urgent.png"),
  termine: require("../../assets/espace/lumiere-termine.png"),
};

/** Proportions du visuel (420 × 381). */
const RATIO = 381 / 420;

export function LightMark({
  mood,
  width,
  style,
}: {
  mood: ClientHeroMood;
  width: number;
  style?: ViewStyle;
}) {
  return (
    // Fondu d'ouverture, rien si le téléphone demande moins d'animations (réglage système).
    <Animated.View entering={FadeIn.duration(900)} style={style} aria-hidden>
      <Image
        source={SOURCES[mood]}
        style={{ width, height: Math.round(width * RATIO) }}
        accessibilityIgnoresInvertColors
        alt=""
      />
    </Animated.View>
  );
}
