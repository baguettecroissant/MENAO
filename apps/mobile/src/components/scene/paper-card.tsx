import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, Line, LinearGradient, Rect, Stop } from "react-native-svg";

/** Fiche de papier épais, pliée en son milieu, comme celle de l'inscription du site (F-348). */
export function PaperCard({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View style={[styles.card, style]}>
      <View aria-hidden pointerEvents="none" style={styles.paper}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="papier" x1="0" y1="0" x2="1" y2="0.3">
              <Stop offset="0" stopColor="#fffdf6" />
              <Stop offset="0.6" stopColor="#fbf5e6" />
              <Stop offset="1" stopColor="#f6eedb" />
            </LinearGradient>
            <LinearGradient id="pli" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#5e481e" stopOpacity="0.1" />
              <Stop offset="1" stopColor="#5e481e" stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#papier)" />
          {/* Le pli : une ombre douce, sans trait sous le texte. */}
          <Rect y="50%" width="100%" height={16} fill="url(#pli)" />
        </Svg>
      </View>
      {children}
    </View>
  );
}

/** Filet en tirets entre deux lignes d'une fiche. */
export function PaperRule() {
  return (
    <Svg aria-hidden width="100%" height={1}>
      <Line
        x1="0"
        y1="0.5"
        x2="100%"
        y2="0.5"
        stroke="#5e481e"
        strokeOpacity={0.34}
        strokeDasharray={[4, 3]}
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 20,
    borderRadius: 4,
    backgroundColor: "#fbf5e6",
    boxShadow: "0 1px 2px rgba(60, 44, 14, 0.28), 0 18px 34px -18px rgba(60, 44, 14, 0.55)",
  },
  paper: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
    borderRadius: 4,
  },
});
