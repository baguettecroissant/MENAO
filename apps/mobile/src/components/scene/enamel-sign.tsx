import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from "react-native-svg";
import { theme } from "@/ui/theme";

/**
 * L'enseigne émaillée bleue du site (F-348) : fond bombé, reflet, double filet blanc et quatre vis.
 * Pour l'entreprise de l'artisan et l'invitation à rejoindre MENAO.
 */
export function EnamelSign({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sign, style]}>
      <View aria-hidden pointerEvents="none" style={styles.plate}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="enamel" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#2f55e0" />
              <Stop offset="0.55" stopColor="#2546c6" />
              <Stop offset="1" stopColor="#1c37a6" />
            </LinearGradient>
            <LinearGradient id="shine" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
              <Stop offset="1" stopColor="#ffffff" stopOpacity="0.04" />
            </LinearGradient>
          </Defs>
          <Rect width="100" height="100" fill="url(#enamel)" />
          <Polygon points="0,0 100,0 100,24 0,44" fill="url(#shine)" />
        </Svg>
      </View>
      <View aria-hidden pointerEvents="none" style={styles.rim} />
      {[styles.nw, styles.ne, styles.sw, styles.se].map((corner, i) => (
        <View key={i} aria-hidden pointerEvents="none" style={[styles.screw, corner]}>
          <View style={[styles.notch, { transform: [{ rotate: `${[32, -18, 64, 8][i]}deg` }] }]} />
        </View>
      ))}
      {children}
    </View>
  );
}

/** L'étiquette de kraft accrochée à l'enseigne, tant que l'entreprise n'est pas vérifiée. */
export function KraftTag({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <View style={styles.kraft}>
      <View aria-hidden style={styles.eyelet} />
      <Icon size={14} color="#2a2012" strokeWidth={2.3} />
      <Text style={styles.kraftText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sign: {
    padding: 22,
    borderRadius: 10,
    backgroundColor: "#2546c6",
    boxShadow: "0 2px 0 #16287a, 0 18px 28px -12px rgba(30, 18, 8, 0.5)",
  },
  plate: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
    borderRadius: 10,
    borderWidth: 3,
    borderColor: "#f4f6fb",
  },
  rim: {
    position: "absolute",
    top: 6,
    left: 6,
    right: 6,
    bottom: 6,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "rgba(244, 246, 251, 0.9)",
  },
  screw: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#d3d8e2",
    boxShadow: "0 1px 1px rgba(8, 14, 50, 0.6)",
  },
  kraft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 7,
    paddingLeft: 9,
    paddingRight: 13,
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 12,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: "#f3e4bf",
    boxShadow: "0 6px 12px -4px rgba(30, 18, 8, 0.5)",
    transform: [{ rotate: "-1.5deg" }],
  },
  eyelet: {
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: "#b98d4a",
    backgroundColor: "#2546c6",
  },
  kraftText: { fontFamily: theme.font.bold, fontSize: 14, color: "#2a2012" },
  notch: { width: 6, height: 1.2, backgroundColor: "#5d6677" },
  nw: { top: 11, left: 11 },
  ne: { top: 11, right: 11 },
  sw: { bottom: 11, left: 11 },
  se: { bottom: 11, right: 11 },
});
