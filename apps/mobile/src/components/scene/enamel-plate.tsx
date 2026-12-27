import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Polygon, Rect, Stop } from "react-native-svg";
import { theme } from "@/ui/theme";

/** Hauteur de la plaque, pour 100 de large. */
const RATIO = 0.7;

/** Plaque émaillée bleue aux initiales d'une entreprise, comme sur le site (F-354). Décor. */
export function EnamelPlate({
  text,
  width,
  style,
}: {
  text: string;
  width: number;
  style?: StyleProp<ViewStyle>;
}) {
  const height = width * RATIO;
  const size = width * (text.length > 2 ? 0.33 : 0.46);
  return (
    <View
      aria-hidden
      style={[
        styles.plate,
        { width, height, borderRadius: width * 0.07 },
        width > 80 && styles.raised,
        style,
      ]}
    >
      <Svg width={width} height={height} viewBox="0 0 100 70">
        <Defs>
          <LinearGradient id="email" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#2f55e0" />
            <Stop offset="0.55" stopColor="#2546c6" />
            <Stop offset="1" stopColor="#1c37a6" />
          </LinearGradient>
          <LinearGradient id="reflet" x1="0" y1="0" x2="0.3" y2="1">
            <Stop offset="0" stopColor="#ffffff" stopOpacity="0.32" />
            <Stop offset="1" stopColor="#ffffff" stopOpacity="0.05" />
          </LinearGradient>
        </Defs>
        <Rect width="100" height="70" rx="7" fill="#f4f6fb" />
        <Rect x="1.6" y="1.6" width="96.8" height="66.8" rx="5.6" fill="url(#email)" />
        <Polygon points="2,6 6,2 94,2 98,6 98,18 2,40" fill="url(#reflet)" />
        <Rect
          x="4.1"
          y="4.1"
          width="91.8"
          height="61.8"
          rx="3.6"
          fill="none"
          stroke="#f4f6fb"
          strokeWidth="1"
        />
        {[8.5, 61.5].map((cy) => (
          <Circle
            key={cy}
            cx="50"
            cy={cy}
            r="1.9"
            fill="#eef1f7"
            stroke="#7d879c"
            strokeWidth="0.7"
          />
        ))}
      </Svg>
      <View style={styles.center}>
        <Text
          allowFontScaling={false}
          style={[styles.text, { fontSize: size, lineHeight: size * 1.1 }]}
        >
          {text}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plate: { backgroundColor: "#2546c6", boxShadow: "0 3px 6px rgba(10, 14, 34, 0.35)" },
  raised: {
    boxShadow:
      "0 1px 0 #16287a, 0 3px 6px rgba(10, 14, 34, 0.45), 0 9px 18px rgba(10, 14, 34, 0.35)",
  },
  center: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { fontFamily: theme.font.display, letterSpacing: -0.4, color: "#ffffff" },
});
