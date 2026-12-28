import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import {
  Image,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, { Easing, Keyframe } from "react-native-reanimated";
import Svg, { Defs, Line, LinearGradient, Rect, Stop } from "react-native-svg";
import { theme } from "@/ui/theme";

const CLIP: ImageSourcePropType = require("../../../assets/scene/paper-clip.webp");
/** Le tampon tombe sur la feuille, un peu de travers. */
const STAMPED = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 1.9 }, { rotate: "-7deg" }] },
  100: {
    opacity: 1,
    transform: [{ scale: 1 }, { rotate: "-7deg" }],
    easing: Easing.bezier(0.3, 1.4, 0.5, 1),
  },
});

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

/**
 * Feuille blanche tenue par un trombone (F-353 sur le site) : la feuille de contrôle de l'équipe.
 * Celle du dessous dépasse un peu.
 */
export function PaperSheet({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View style={styles.pile}>
      <View aria-hidden style={styles.under} />
      <View style={[styles.sheet, style]}>{children}</View>
      <Image source={CLIP} fadeDuration={0} aria-hidden style={styles.clip} />
    </View>
  );
}

/** Coup de tampon vert : « Active », « Assuré et vérifié ». */
export function PaperStamp({
  text,
  icon: Icon,
  delay = 250,
  style,
}: {
  text: string;
  icon?: LucideIcon;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View entering={STAMPED.duration(400).delay(delay)} style={[styles.stamp, style]}>
      {Icon ? <Icon size={16} color={theme.colors.success} strokeWidth={2.5} /> : null}
      <Text style={styles.stampText}>{text}</Text>
    </Animated.View>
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
  pile: { marginTop: 10 },
  under: {
    position: "absolute",
    top: 4,
    left: 2,
    right: 2,
    bottom: -3,
    borderRadius: 2,
    backgroundColor: "#f8f3e6",
    boxShadow: "0 0 0 0.5px rgba(70, 52, 20, 0.18), 0 3px 8px rgba(60, 42, 10, 0.18)",
    transform: [{ rotate: "0.55deg" }],
  },
  sheet: {
    borderRadius: 2,
    backgroundColor: "#fffefa",
    boxShadow:
      "0 0 0 0.5px rgba(70, 52, 20, 0.18), 0 1px 2px rgba(60, 42, 10, 0.16), 0 14px 28px -12px rgba(60, 42, 10, 0.3)",
  },
  clip: { position: "absolute", top: -14, left: 7, width: 12, height: 49.6 },
  stamp: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderWidth: 2,
    borderRadius: 6,
    borderColor: theme.colors.success,
    transform: [{ rotate: "-7deg" }],
  },
  stampText: {
    fontFamily: theme.font.display,
    fontSize: 15,
    color: theme.colors.success,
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
