import type { ReactNode } from "react";
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { theme } from "@/ui/theme";

const CLIP = require("../../assets/scene/paper-clip.webp");

/**
 * Une feuille de papier tenue par un trombone, comme sur le site (F-353, F-444) : le devis en
 * entier, son rappel au moment de signer. `stamp` : mot du tampon posé dessus une fois le document
 * signé (décor, le statut est écrit ailleurs).
 */
export function PaperSheet({
  stamp = null,
  style,
  children,
}: {
  stamp?: string | null;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View style={styles.pile}>
      <View aria-hidden style={styles.under} />
      <View style={[styles.sheet, style]}>{children}</View>
      <Image source={CLIP} fadeDuration={0} aria-hidden resizeMode="contain" style={styles.clip} />
      {stamp ? (
        <View aria-hidden pointerEvents="none" style={styles.stamp}>
          <Text allowFontScaling={false} style={styles.stampText}>
            {stamp.toUpperCase()}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pile: { marginTop: 12 },
  // La feuille du dessous dépasse un peu ; celle du dessus porte le texte.
  under: {
    position: "absolute",
    top: 4,
    bottom: -3,
    left: 2,
    right: 2,
    borderRadius: 2,
    backgroundColor: "#f8f3e6",
    transform: [{ rotate: "0.55deg" }],
    boxShadow: "0 0 0 0.5px rgba(70, 52, 20, 0.18), 0 3px 8px rgba(60, 42, 10, 0.18)",
  },
  sheet: {
    borderRadius: 2,
    backgroundColor: "#fffefb",
    boxShadow:
      "0 0 0 0.5px rgba(70, 52, 20, 0.18), 0 1px 2px rgba(60, 42, 10, 0.16), 0 14px 28px -12px rgba(60, 42, 10, 0.3)",
  },
  clip: { position: "absolute", top: -14, left: 6, width: 12, height: 48 },
  stamp: {
    position: "absolute",
    top: 112,
    right: 20,
    paddingHorizontal: 13,
    paddingTop: 3,
    paddingBottom: 4,
    borderWidth: 3,
    borderRadius: 6,
    borderColor: "#17784e",
    opacity: 0.82,
    transform: [{ rotate: "-8deg" }],
  },
  stampText: {
    includeFontPadding: false,
    fontFamily: theme.font.bold,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 1.2,
    color: "#17784e",
  },
});
