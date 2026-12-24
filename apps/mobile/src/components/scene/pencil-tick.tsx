import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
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

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** Longueur du trait, un peu au-dessus du réel. */
const LENGTH = 32;

/**
 * Case cochée au crayon, comme sur le site (F-346) : le trait déborde de sa case. `shown` : il se
 * trace, après `delay` millisecondes ; sinon la case attend.
 */
export function PencilTick({
  shown = true,
  delay = 0,
  size = 28,
}: {
  shown?: boolean;
  delay?: number;
  size?: number;
}) {
  const reduced = useReducedMotion();
  const drawn = useSharedValue(reduced && shown ? 1 : 0);
  useEffect(() => {
    if (!shown) {
      drawn.set(0);
      return;
    }
    drawn.set(
      reduced
        ? 1
        : withDelay(delay, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) })),
    );
  }, [shown, delay, reduced, drawn]);
  const line = useAnimatedProps(() => ({
    strokeDashoffset: LENGTH * (1 - drawn.get()),
    opacity: drawn.get() > 0.01 ? 1 : 0,
  }));
  return (
    <View aria-hidden style={{ width: size, height: size }}>
      <View style={[styles.box, { borderRadius: size * 0.2, inset: size * 0.12 }]} />
      <Svg width={size * 1.16} height={size * 1.16} viewBox="0 0 24 24" style={styles.tick}>
        <AnimatedPath
          d="M3.4 13.2c2 1.8 3.7 3.8 5.1 6.1C11.7 12.6 15.9 6.4 21.8 2.4"
          fill="none"
          stroke={theme.colors["primary-strong"]}
          strokeWidth={2.7}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={[LENGTH, LENGTH]}
          animatedProps={line}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: "absolute",
    borderWidth: 1.5,
    borderColor: theme.colors["border-strong"],
    backgroundColor: theme.colors.surface,
  },
  tick: { position: "absolute", left: 0, top: -2 },
});
