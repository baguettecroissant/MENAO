import { useNavigation } from "expo-router";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";
import { InView } from "./scene/in-view";

const t = fr.showcase;
const { colors, font, radius } = theme;
const STEP = 10;
const SWING = { duration: 560, easing: Easing.bezier(0.45, 0, 0.3, 1) };

/**
 * L'avant et l'après sur la même image (F-490), comme sur le site : on tire la poignée, la photo
 * change. Elle bouge d'elle-même une fois à l'écran. Sans photo d'avant, l'après seul.
 */
export function BeforeAfter({
  before,
  after,
  title,
}: {
  before: string | null;
  after: string;
  title: string;
}) {
  if (!before) {
    return (
      <View style={styles.box}>
        <Image source={{ uri: after }} style={styles.photo} alt={t.afterAlt(title)} />
      </View>
    );
  }
  return (
    <InView>{(seen) => <Slider before={before} after={after} title={title} seen={seen} />}</InView>
  );
}

function Slider({
  before,
  after,
  title,
  seen,
}: {
  before: string;
  after: string;
  title: string;
  seen: boolean;
}) {
  const [width, setWidth] = useState(0);
  const [value, setValue] = useState(50);
  const reduced = useReducedMotion();
  /** Part de la photo d'avant, de 0 à 1. */
  const cut = useSharedValue(0.5);
  // Le geste « retour » de l'iPhone se déclenche de n'importe où : coupé pendant qu'on tire.
  const navigation = useNavigation();
  const holdBack = useCallback(
    (held: boolean) => navigation.setOptions({ gestureEnabled: !held }),
    [navigation],
  );
  useEffect(() => () => holdBack(false), [holdBack]);

  useEffect(() => {
    if (!seen || reduced) return;
    cut.set(
      withDelay(
        350,
        withSequence(withTiming(0.28, SWING), withTiming(0.72, SWING), withTiming(0.5, SWING)),
      ),
    );
  }, [cut, reduced, seen]);

  const shutter = useAnimatedStyle(() => ({ width: cut.value * width }));
  const line = useAnimatedStyle(() => ({ transform: [{ translateX: cut.value * width }] }));
  const beforeTag = useAnimatedStyle(() => ({ opacity: cut.value < 0.18 ? 0 : 1 }));
  const afterTag = useAnimatedStyle(() => ({ opacity: cut.value > 0.82 ? 0 : 1 }));

  const move = (next: number) => {
    cut.set(next / 100);
    setValue(next);
  };
  const gesture = useMemo(() => {
    const follow = (x: number) => {
      "worklet";
      if (width > 0) cut.set(Math.min(1, Math.max(0, x / width)));
    };
    const settle = () => {
      "worklet";
      scheduleOnRN(setValue, Math.round(cut.get() * 100));
    };
    // De côté, la poignée suit le doigt ; vers le haut ou le bas, la page défile.
    return Gesture.Race(
      Gesture.Pan()
        .activeOffsetX([-3, 3])
        .failOffsetY([-12, 12])
        .onUpdate((event) => follow(event.x))
        .onEnd(settle),
      Gesture.Tap().onEnd((event) => {
        follow(event.x);
        settle();
      }),
    );
  }, [cut, width]);

  return (
    <GestureDetector gesture={gesture}>
      <View
        role="slider"
        aria-label={t.slider(title)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={t.sliderValue(value)}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === "increment") move(Math.min(100, value + STEP));
          if (event.nativeEvent.actionName === "decrement") move(Math.max(0, value - STEP));
        }}
        style={styles.box}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onTouchStart={() => holdBack(true)}
        onTouchEnd={() => holdBack(false)}
        onTouchCancel={() => holdBack(false)}
      >
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Image source={{ uri: after }} style={styles.photo} alt="" />
          <Animated.View style={[styles.shutter, shutter]}>
            <Image source={{ uri: before }} style={[styles.photo, { width }]} alt="" />
          </Animated.View>
          <Animated.View style={[styles.tag, styles.left, beforeTag]}>
            <Text style={styles.tagText}>{t.before}</Text>
          </Animated.View>
          <Animated.View style={[styles.tag, styles.right, afterTag]}>
            <Text style={styles.tagText}>{t.after}</Text>
          </Animated.View>
          <Animated.View style={[styles.line, line]}>
            <View style={styles.knob}>
              <ChevronLeft size={20} color={colors["primary-strong"]} strokeWidth={2.4} />
              <ChevronRight size={20} color={colors["primary-strong"]} strokeWidth={2.4} />
            </View>
          </Animated.View>
        </View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  box: {
    width: "100%",
    aspectRatio: 4 / 3,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: colors.border,
  },
  photo: { width: "100%", height: "100%" },
  shutter: { position: "absolute", top: 0, bottom: 0, left: 0, overflow: "hidden" },
  tag: {
    position: "absolute",
    bottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: "rgba(11, 18, 48, 0.72)",
  },
  left: { left: 12 },
  right: { right: 12 },
  tagText: { fontFamily: font.semibold, fontSize: 13, color: "#ffffff" },
  line: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: -1.5,
    width: 3,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
  },
  knob: {
    width: 48,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: -4,
    borderRadius: 24,
    backgroundColor: "#ffffff",
    boxShadow: "0 6px 18px rgba(11, 18, 48, 0.32)",
  },
});
