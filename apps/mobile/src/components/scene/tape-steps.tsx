import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;
const TAPE = 34;
/** Écart des graduations, en points. */
const NOTCH = 9;

/**
 * Étapes le long d'un mètre qui se déroule, comme sur le site (F-346). `reached` : dernière étape
 * atteinte (à partir de 0) ; le ruban s'arrête sous elle, les suivantes attendent en plus clair.
 */
export function TapeSteps({
  items,
  reached = items.length - 1,
  spoken,
}: {
  items: readonly { title: string; text: string }[];
  reached?: number;
  /** Repère lu avant chaque titre (« ÉTAPE 1 »). */
  spoken?: (n: number) => string;
}) {
  const reduced = useReducedMotion();
  const [ends, setEnds] = useState<number[]>([]);
  const length = useSharedValue(0);
  const target = reached < 0 ? 0 : (ends[reached] ?? 0);
  const full = ends[items.length - 1] ?? 0;
  useEffect(() => {
    length.set(
      reduced ? target : withTiming(target, { duration: 620, easing: Easing.out(Easing.cubic) }),
    );
  }, [target, reduced, length]);
  // Le ruban sort d'en haut : tout entier derrière la fente, il glisse.
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: length.get() - full }] }));
  return (
    <View>
      <View aria-hidden style={[styles.slot, { height: full + 14 }]}>
        <Animated.View style={[{ height: full }, slide]}>
          <Tape height={full} />
          <Hook />
        </Animated.View>
      </View>
      {items.map((item, i) => (
        <View
          key={item.title}
          accessible
          style={[styles.step, i > reached && styles.waiting]}
          onLayout={(event) => {
            const { y, height } = event.nativeEvent.layout;
            const end = Math.round(y + height - (i === items.length - 1 ? 2 : -4));
            setEnds((now) =>
              now[i] === end ? now : items.map((_, j) => (j === i ? end : (now[j] ?? 0))),
            );
          }}
        >
          <View aria-hidden style={styles.mark}>
            <Text style={styles.markText}>{i + 1}</Text>
          </View>
          <View style={styles.text}>
            <Text
              style={styles.title}
              aria-label={spoken ? `${spoken(i + 1)}. ${item.title}` : undefined}
            >
              {item.title}
            </Text>
            <Text style={styles.muted}>{item.text}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Le crochet d'acier au bout du ruban, avec ses deux rivets. */
function Hook() {
  const w = TAPE + 5;
  return (
    <Svg width={w} height={13} style={styles.hook}>
      <Defs>
        <LinearGradient id="hook" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#f0f2f5" />
          <Stop offset="0.55" stopColor="#aeb5bf" />
          <Stop offset="1" stopColor="#7d858f" />
        </LinearGradient>
      </Defs>
      <Rect width={w} height={13} rx={2.5} fill="url(#hook)" />
      <Circle cx={w * 0.27} cy={5.5} r={1.9} fill="#858c97" />
      <Circle cx={w * 0.73} cy={5.5} r={1.9} fill="#858c97" />
    </Svg>
  );
}

function Tape({ height }: { height: number }) {
  if (height <= 0) return null;
  const notches = Math.floor(height / NOTCH);
  return (
    <Svg width={TAPE} height={height} style={styles.tape}>
      <Defs>
        <LinearGradient id="steel" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#d99e00" />
          <Stop offset="0.24" stopColor="#ffd32f" />
          <Stop offset="0.62" stopColor="#ffdb45" />
          <Stop offset="1" stopColor="#d69a00" />
        </LinearGradient>
      </Defs>
      <Rect width={TAPE} height={height} fill="url(#steel)" />
      {Array.from({ length: notches }, (_, i) => {
        const wide = i % 5 === 0 ? 8.5 : 5.5;
        const y = (i + 1) * NOTCH;
        return [
          <Rect key={`g${i}`} x={0} y={y} width={wide} height={1.2} fill="#15181f" />,
          <Rect key={`d${i}`} x={TAPE - wide} y={y} width={wide} height={1.2} fill="#15181f" />,
        ];
      })}
    </Svg>
  );
}

const styles = StyleSheet.create({
  slot: { position: "absolute", left: 0, top: 0, width: TAPE + 6, overflow: "hidden" },
  tape: { marginLeft: 2.5 },
  hook: { position: "absolute", left: 0, bottom: -7 },
  step: { flexDirection: "row", alignItems: "center", minHeight: 58, gap: spacing(3.5) },
  waiting: { opacity: 0.46 },
  mark: {
    width: TAPE,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 2.5,
  },
  markText: { fontFamily: font.display, fontSize: 20, color: "#15181f" },
  text: { flex: 1, gap: 2, paddingVertical: spacing(1.5) },
  title: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  muted: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
});
