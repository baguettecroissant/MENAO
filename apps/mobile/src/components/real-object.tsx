import type { ClientTodoKind } from "@menao/core";
import type { IllustrationName } from "@menao/ui-tokens";
import {
  Image,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type ImageStyle,
  type StyleProp,
} from "react-native";
import { formatLeafDay } from "@/lib/format";
import { theme } from "@/ui/theme";

/**
 * Objets réels, les mêmes que sur le site (F-353, ADR 0535) : chacun dit une action ou une liste
 * encore vide. Décor seul, le texte à côté porte le sens (F-376, ADR 0546).
 */
const OBJECTS = {
  attestation: require("../../assets/objects/attestation.webp"),
  cafe: require("../../assets/objects/cafe.webp"),
  carnet: require("../../assets/objects/carnet.webp"),
  carte: require("../../assets/objects/carte.webp"),
  casque: require("../../assets/objects/casque.webp"),
  chemise: require("../../assets/objects/chemise.webp"),
  cles: require("../../assets/objects/cles.webp"),
  cocarde: require("../../assets/objects/cocarde.webp"),
  colis: require("../../assets/objects/colis.webp"),
  combine: require("../../assets/objects/combine-claire.webp"),
  ephemeride: require("../../assets/objects/ephemeride.webp"),
  etoile: require("../../assets/objects/etoile.webp"),
  lettre: require("../../assets/objects/lettre.webp"),
  manon: require("../../assets/objects/manon.webp"),
  planchette: require("../../assets/objects/planchette.webp"),
  plume: require("../../assets/objects/plume.webp"),
  recu: require("../../assets/objects/recu.webp"),
  signature: require("../../assets/objects/signature.webp"),
  sonnette: require("../../assets/objects/sonnette.webp"),
  terminal: require("../../assets/objects/terminal.webp"),
} as const satisfies Record<string, ImageSourcePropType>;

export type ObjectName = keyof typeof OBJECTS;

/** Objet de chaque action « À faire » du particulier : terminal pour payer, stylo pour signer… */
export const TODO_OBJECTS: Record<ClientTodoKind, ObjectName> = {
  payer_acompte: "terminal",
  payer_demarrage: "terminal",
  payer_solde: "terminal",
  signer_devis: "signature",
  devis_expire: "lettre",
  signer_avenant: "signature",
  valider_reception: "cles",
  confirmer_levee: "cles",
  donner_avis: "etoile",
};

/** L'objet posé sur chaque liste vide : il dit ce qu'on y trouvera. */
export const EMPTY_OBJECTS: Record<IllustrationName, ObjectName> = {
  chantiers: "casque",
  demandes: "planchette",
  messages: "lettre",
  documents: "chemise",
  agenda: "ephemeride",
  avis: "etoile",
  devis: "signature",
  notifications: "sonnette",
};

export function RealObject({
  name,
  width = 48,
  height = 48,
  style,
}: {
  name: ObjectName;
  width?: number;
  height?: number;
  style?: StyleProp<ImageStyle>;
}) {
  return (
    <Image
      source={OBJECTS[name]}
      aria-hidden
      accessibilityIgnoresInvertColors
      resizeMode="contain"
      style={[{ width, height }, style]}
    />
  );
}

/** Feuille d'éphéméride au jour du rendez-vous. */
export function DayLeaf({ iso, width = 46 }: { iso: string; width?: number }) {
  const [day, month] = formatLeafDay(iso);
  const height = (width * 414) / 360;
  return (
    <View aria-hidden style={{ width, height }}>
      <RealObject name="ephemeride" width={width} height={height} style={StyleSheet.absoluteFill} />
      <View style={styles.leaf}>
        <Text
          allowFontScaling={false}
          style={[styles.day, { fontSize: width * 0.44, lineHeight: width * 0.46 }]}
        >
          {day}
        </Text>
        <Text
          allowFontScaling={false}
          style={[styles.month, { fontSize: width * 0.19, lineHeight: width * 0.23 }]}
        >
          {month}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  leaf: {
    position: "absolute",
    top: "23%",
    bottom: "7%",
    left: "1%",
    right: "3%",
    alignItems: "center",
    justifyContent: "center",
  },
  // Android ajoute une marge au-dessus des lettres : sans elle, la date reste au milieu de la feuille.
  day: {
    includeFontPadding: false,
    fontFamily: theme.font.display,
    letterSpacing: -0.8,
    color: "#14226b",
  },
  month: { includeFontPadding: false, fontFamily: theme.font.bold, color: "#14226b" },
});
