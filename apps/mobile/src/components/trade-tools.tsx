import { useState } from "react";
import {
  Image,
  type ImageSourcePropType,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { emblemCell, toolsPlace, toolsTrade, type ToolsShow } from "@/lib/trade-tools";

/**
 * Outils et pièces de chaque métier (F-376), posés sur un enduit clair, comme sur le site (F-354,
 * ADR 0536) : ils tiennent la place de la photo tant que le chantier ou la demande n'en a pas.
 */
const SHEETS: Record<string, { large: ImageSourcePropType; small: ImageSourcePropType }> = {
  carreleur: {
    large: require("../../assets/tools/carreleur.webp"),
    small: require("../../assets/tools/carreleur-small.webp"),
  },
  climaticien: {
    large: require("../../assets/tools/climaticien.webp"),
    small: require("../../assets/tools/climaticien-small.webp"),
  },
  couvreur: {
    large: require("../../assets/tools/couvreur.webp"),
    small: require("../../assets/tools/couvreur-small.webp"),
  },
  electricien: {
    large: require("../../assets/tools/electricien.webp"),
    small: require("../../assets/tools/electricien-small.webp"),
  },
  etancheur: {
    large: require("../../assets/tools/etancheur.webp"),
    small: require("../../assets/tools/etancheur-small.webp"),
  },
  facadier: {
    large: require("../../assets/tools/facadier.webp"),
    small: require("../../assets/tools/facadier-small.webp"),
  },
  macon: {
    large: require("../../assets/tools/macon.webp"),
    small: require("../../assets/tools/macon-small.webp"),
  },
  menuisier: {
    large: require("../../assets/tools/menuisier.webp"),
    small: require("../../assets/tools/menuisier-small.webp"),
  },
  paysagiste: {
    large: require("../../assets/tools/paysagiste.webp"),
    small: require("../../assets/tools/paysagiste-small.webp"),
  },
  peintre: {
    large: require("../../assets/tools/peintre.webp"),
    small: require("../../assets/tools/peintre-small.webp"),
  },
  plaquiste: {
    large: require("../../assets/tools/plaquiste.webp"),
    small: require("../../assets/tools/plaquiste-small.webp"),
  },
  plombier: {
    large: require("../../assets/tools/plombier.webp"),
    small: require("../../assets/tools/plombier-small.webp"),
  },
  serrurier: {
    large: require("../../assets/tools/serrurier.webp"),
    small: require("../../assets/tools/serrurier-small.webp"),
  },
  terrassier: {
    large: require("../../assets/tools/terrassier.webp"),
    small: require("../../assets/tools/terrassier-small.webp"),
  },
};
const HELMET: ImageSourcePropType = require("../../assets/tools/casque.webp");

/** Au-delà de cette taille, la petite planche (cases de 160 px) manquerait de détail. */
const SMALL_MAX = 64;

/** Un outil dans une vignette, la rangée ou la planche entière dans une couverture. Décor seul. */
export function TradeTools({
  trade,
  seed,
  show = "one",
  emblem = false,
  size,
  style,
}: {
  /** Code ou libellé du métier ; inconnu ou absent : le casque de chantier. */
  trade: string | null | undefined;
  /** Identifiant du chantier ou de la demande. */
  seed: string;
  show?: ToolsShow;
  /** L'outil emblématique du métier, plutôt que celui du dossier. */
  emblem?: boolean;
  /** Vignette carrée ; sinon le cadre prend la taille donnée par `style`. */
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [box, setBox] = useState(size ? { width: size, height: size } : null);
  const code = toolsTrade(trade);
  const sheet = code ? SHEETS[code] : undefined;
  const place =
    box && sheet
      ? toolsPlace(box, seed, show, emblem && code ? emblemCell(code) : undefined)
      : null;
  return (
    <View
      aria-hidden
      style={[styles.box, size ? { width: size, height: size } : null, style]}
      onLayout={
        size
          ? undefined
          : (e) => {
              const { width, height } = e.nativeEvent.layout;
              setBox((b) => (b?.width === width && b.height === height ? b : { width, height }));
            }
      }
    >
      {sheet && place ? (
        <Image
          source={size && size <= SMALL_MAX ? sheet.small : sheet.large}
          accessibilityIgnoresInvertColors
          fadeDuration={0}
          style={[
            styles.sheet,
            { width: place.width, height: place.height, left: place.left, top: place.top },
            place.mirror && styles.mirror,
          ]}
        />
      ) : null}
      {sheet ? null : (
        <Image
          source={HELMET}
          accessibilityIgnoresInvertColors
          resizeMode="contain"
          fadeDuration={0}
          style={styles.helmet}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: "hidden", backgroundColor: "#efe3ce" },
  sheet: { position: "absolute" },
  mirror: { transform: [{ scaleX: -1 }] },
  helmet: { position: "absolute", top: "14%", left: "14%", width: "72%", height: "72%" },
});
