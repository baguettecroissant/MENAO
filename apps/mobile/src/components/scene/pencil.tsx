import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { theme } from "@/ui/theme";
import { INK, PENCIL, RULE } from "./desk";

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** Longueur du tracé de la coche, un peu arrondie au-dessus. */
const TICK = 31;

/** Coche tracée au crayon, qui déborde de sa case. */
export function PencilCheck({ width = 38, delay = 250 }: { width?: number; delay?: number }) {
  const reduced = useReducedMotion();
  const rest = useSharedValue(reduced ? 0 : TICK);
  useEffect(() => {
    if (reduced) return;
    rest.set(withDelay(delay, withTiming(0, { duration: 400, easing: Easing.out(Easing.quad) })));
  }, [reduced, delay, rest]);
  const drawn = useAnimatedProps(() => ({ strokeDashoffset: rest.get() }));
  return (
    <Svg aria-hidden width={width} height={(width * 22) / 24} viewBox="0 0 24 22" fill="none">
      <AnimatedPath
        animatedProps={drawn}
        d="M3 12.4c2 1.8 3.7 3.8 5.1 6.1C11.3 11.8 15.5 6.6 21 3.2"
        stroke={PENCIL}
        strokeWidth={2.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={[TICK, TICK]}
      />
    </Svg>
  );
}

/** Points du cadre, en centièmes de sa largeur et de sa hauteur. */
const FRAME = [
  ["M", 2.2, 7],
  ["C", 24, 3.4, 72, 2.6, 98.2, 5.4],
  ["C", 99.4, 34, 99, 68, 97.8, 95],
  ["C", 70, 97.6, 28, 97.4, 2, 94.6],
  ["C", 0.9, 66, 1, 34, 3, 4.6],
] as const;

/** Cadre tracé au crayon autour de ce qu'il faut faire maintenant. */
export function PencilFrame() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const d = FRAME.map(([command, ...points]) =>
    [
      command,
      ...points.map((n, i) => ((n / 100) * (i % 2 ? size.height : size.width)).toFixed(1)),
    ].join(" "),
  ).join(" ");
  return (
    <View
      aria-hidden
      pointerEvents="none"
      style={styles.frame}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
      }}
    >
      {size.width > 0 ? (
        <Svg width={size.width} height={size.height} style={styles.ink}>
          <Path
            d={d}
            fill="none"
            stroke={PENCIL}
            strokeWidth={2.25}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ) : null}
    </View>
  );
}

/** Case d'une liste, posée un peu de travers : son numéro, une icône, ou une coche au crayon. */
export function PencilBox({
  index,
  done = false,
  now = false,
  children,
}: {
  /** Rang dans la liste : une case sur deux penche de l'autre côté. */
  index: number;
  done?: boolean;
  /** Étape à faire maintenant : la case est au crayon bleu. */
  now?: boolean;
  /** Numéro ou icône. */
  children?: ReactNode;
}) {
  return (
    <View
      aria-hidden
      style={[
        styles.box,
        now && styles.boxNow,
        { transform: [{ rotate: index % 2 ? "2deg" : "-2.5deg" }] },
      ]}
    >
      {done ? (
        <View style={styles.tick}>
          <PencilCheck />
        </View>
      ) : typeof children === "string" || typeof children === "number" ? (
        <Text allowFontScaling={false} style={[styles.number, now && styles.numberNow]}>
          {children}
        </Text>
      ) : (
        children
      )}
    </View>
  );
}

/** Filet en tirets entre deux lignes d'une feuille. */
export function DashRule() {
  return <View aria-hidden style={styles.rule} />;
}

const styles = StyleSheet.create({
  frame: { position: "absolute", top: -4, left: -4, right: -4, bottom: -4 },
  ink: { overflow: "visible" },
  box: {
    width: 26,
    height: 26,
    borderWidth: 1.5,
    borderColor: "#8b826b",
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.6)",
  },
  boxNow: { borderColor: PENCIL },
  number: { fontFamily: theme.font.bold, fontSize: 13, color: INK.muted },
  numberNow: { color: PENCIL },
  tick: { position: "absolute", right: -9.5, bottom: 1.5 },
  // Trait entier d'un côté masqué : iOS ne sait tireter qu'un cadre complet.
  rule: {
    height: 1,
    overflow: "hidden",
    borderWidth: 0.75,
    borderStyle: "dashed",
    borderColor: RULE,
  },
});
