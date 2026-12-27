import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;
const TAPE = 13;
const HOOK = 7;
/** Écart des petites graduations, en points ; une grande toutes les cinq. */
const NOTCH = 8;

/** Avancement d'un parcours : le mètre se déroule jusqu'à l'étape en cours, comme sur le site. */
export function TapeBar({
  label,
  step,
  total,
  text,
}: {
  label: string;
  step: number;
  total: number;
  /** « Étape 2 sur 5 ». */
  text: string;
}) {
  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <Text style={styles.text}>{label}</Text>
        <Text style={styles.text}>{text}</Text>
      </View>
      <View
        role="progressbar"
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={step}
      >
        <Tape share={step / total} />
      </View>
    </View>
  );
}

/** Le mètre ruban, déroulé jusqu'à `share` (0 à 1) de sa longueur. Décor : la valeur est écrite. */
export function Tape({
  share,
  deep = false,
}: {
  share: number;
  /** Creusé dans la chemise bleue du dossier. */ deep?: boolean;
}) {
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const length = useSharedValue(0);
  const target = width * share;
  useEffect(() => {
    length.set(
      reduced
        ? target
        : withTiming(target, { duration: 900, easing: Easing.bezier(0.3, 1.25, 0.5, 1) }),
    );
  }, [target, reduced, length]);
  const ribbon = useAnimatedStyle(() => ({ width: Math.max(0, length.get()) }));
  const hook = useAnimatedStyle(() => ({ transform: [{ translateX: length.get() - 3 }] }));
  return (
    <View
      aria-hidden
      style={[styles.track, deep && styles.deep]}
      onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}
    >
      {width > 0 ? (
        <>
          <Animated.View style={[styles.ribbon, ribbon]}>
            <Ribbon width={width} />
          </Animated.View>
          <Animated.View style={[styles.hook, share <= 0 && styles.hidden, hook]}>
            <Svg width={HOOK} height={TAPE + 6}>
              <Defs>
                <LinearGradient id="crochet" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#f0f2f5" />
                  <Stop offset="0.55" stopColor="#aeb5bf" />
                  <Stop offset="1" stopColor="#7d858f" />
                </LinearGradient>
              </Defs>
              <Rect width={HOOK} height={TAPE + 6} rx={1.6} fill="url(#crochet)" />
            </Svg>
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

export function Ribbon({ width }: { width: number }) {
  return (
    <Svg width={width} height={TAPE}>
      <Defs>
        <LinearGradient id="ruban" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#d49d04" />
          <Stop offset="0.3" stopColor="#ffd93b" />
          <Stop offset="0.64" stopColor="#ffd93b" />
          <Stop offset="1" stopColor="#c08a00" />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={TAPE} fill="url(#ruban)" />
      {Array.from({ length: Math.floor(width / NOTCH) + 1 }, (_, i) => (
        <Rect
          key={i}
          x={i * NOTCH}
          width={i % 5 === 0 ? 1.4 : 1}
          height={TAPE * (i % 5 === 0 ? 0.68 : 0.38)}
          fill="#15181f"
        />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing(3) },
  row: { flexDirection: "row", justifyContent: "space-between", gap: spacing(3) },
  text: { fontFamily: font.semibold, fontSize: 14, color: colors.label },
  track: { height: TAPE, borderRadius: 3, backgroundColor: "rgba(17, 23, 40, 0.08)" },
  deep: {
    backgroundColor: "rgba(12, 22, 74, 0.42)",
    boxShadow: "inset 0 1px 2px rgba(8, 14, 50, 0.5)",
  },
  ribbon: {
    height: TAPE,
    overflow: "hidden",
    borderTopLeftRadius: 3,
    borderBottomLeftRadius: 3,
  },
  hidden: { opacity: 0 },
  hook: {
    position: "absolute",
    left: 0,
    top: -3,
    borderRadius: 2,
    boxShadow: "1px 2px 4px rgba(40, 24, 6, 0.4)",
  },
});
