import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, Line, Path, Pattern, Rect } from "react-native-svg";

/** Hauteur d'une ligne : à reprendre en `lineHeight` pour que le texte tombe sur les lignes. */
export const NOTE_LINE = 26;

/** Feuille de bloc-notes à grandes lignes, tenue par un trombone, comme sur le site (F-349). */
export function PaperNote({ children }: { children: ReactNode }) {
  return (
    <View style={styles.sheet}>
      <View aria-hidden pointerEvents="none" style={styles.rules}>
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="lignes" width="40" height={NOTE_LINE} patternUnits="userSpaceOnUse" y={13}>
              <Rect width="40" height="1" fill="#c9d6ee" />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#lignes)" />
          <Line x1="30" y1="0" x2="30" y2="100%" stroke="#e9a6a0" strokeWidth="1" />
        </Svg>
      </View>
      {children}
      <View aria-hidden pointerEvents="none" style={styles.clip}>
        <Svg width={20} height={48} viewBox="0 0 20 48" fill="none">
          <Path
            d="M15.5 13v22a5.5 5.5 0 0 1-11 0V9.5a4 4 0 0 1 8 0V32a2.4 2.4 0 0 1-4.8 0V14"
            stroke="#8f98a6"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <Path
            d="M15 13v22a5 5 0 0 1-10 0"
            stroke="#e6e9ee"
            strokeWidth="0.7"
            strokeLinecap="round"
          />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    marginTop: 14,
    paddingTop: 18,
    paddingBottom: 16,
    paddingLeft: 42,
    paddingRight: 20,
    borderRadius: 3,
    backgroundColor: "#fffefa",
    boxShadow: "0 1px 2px rgba(17, 23, 40, 0.16), 0 16px 28px -14px rgba(17, 23, 40, 0.36)",
    transform: [{ rotate: "-0.6deg" }],
  },
  rules: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden" },
  clip: { position: "absolute", top: -16, right: 26, transform: [{ rotate: "4deg" }] },
});
