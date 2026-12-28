import { skyMoment, type SkyMoment } from "@menao/core";
import { BlurView } from "expo-blur";
import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import {
  AppState,
  StyleSheet,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
} from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { LinearFill } from "@/components/client-space-kit";

/**
 * Couverture des deux accueils connectés (F-376, ADR 0546) : la baie de Nice vue des toits, comme sur
 * le site (F-353), à l'heure qu'il est là-bas. Le large (ciel, mer, caps), trois bateaux, puis la
 * ville découpée. Rien que des images et des déplacements.
 */
type Boat = "ferry" | "pointu" | "sloop";
type Sheet = {
  /** Haut du ciel, au-dessus de l'image et sous elle le temps qu'elle arrive. */
  color: string;
  far: ImageSourcePropType;
  town: ImageSourcePropType;
  boats: Record<Boat, ImageSourcePropType>;
};

const SHEETS: Record<SkyMoment, Sheet> = {
  dawn: {
    color: "#4d6db9",
    far: require("../../../assets/bay/roofs-dawn-far.webp"),
    town: require("../../../assets/bay/roofs-dawn-town.webp"),
    boats: {
      ferry: require("../../../assets/bay/ferry-dawn.webp"),
      pointu: require("../../../assets/bay/pointu-dawn.webp"),
      sloop: require("../../../assets/bay/sloop-dawn.webp"),
    },
  },
  day: {
    color: "#194daf",
    far: require("../../../assets/bay/roofs-day-far.webp"),
    town: require("../../../assets/bay/roofs-day-town.webp"),
    boats: {
      ferry: require("../../../assets/bay/ferry-day.webp"),
      pointu: require("../../../assets/bay/pointu-day.webp"),
      sloop: require("../../../assets/bay/sloop-day.webp"),
    },
  },
  evening: {
    color: "#2c3471",
    far: require("../../../assets/bay/roofs-evening-far.webp"),
    town: require("../../../assets/bay/roofs-evening-town.webp"),
    boats: {
      ferry: require("../../../assets/bay/ferry-evening.webp"),
      pointu: require("../../../assets/bay/pointu-evening.webp"),
      sloop: require("../../../assets/bay/sloop-evening.webp"),
    },
  },
  night: {
    color: "#061137",
    far: require("../../../assets/bay/roofs-night-far.webp"),
    town: require("../../../assets/bay/roofs-night-town.webp"),
    boats: {
      ferry: require("../../../assets/bay/ferry-night.webp"),
      pointu: require("../../../assets/bay/pointu-night.webp"),
      sloop: require("../../../assets/bay/sloop-night.webp"),
    },
  },
};

/** Mesures dans l'image, large de 1 170 : horizon, haut de la ville, bas. */
const FRAME = { width: 1170, horizon: 452, town: 330, height: 1260 };
/** Lignes de flottaison sous l'horizon, largeurs, durées d'une traversée et place au départ. */
const BOATS: Record<
  Boat,
  { water: number; width: number; ratio: number; seconds: number; from: number; back?: boolean }
> = {
  ferry: { water: 33, width: 94, ratio: 0.25, seconds: 240, from: 0.42 },
  pointu: { water: 157, width: 42, ratio: 1.117, seconds: 150, from: 0.79, back: true },
  sloop: { water: 222, width: 82, ratio: 1.317, seconds: 120, from: 0.43 },
};

/** Moment du jour à Nice, relu au retour dans l'application. */
function useSkyMoment(): SkyMoment {
  const [moment, setMoment] = useState(() => skyMoment(new Date()));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setMoment(skyMoment(new Date()));
    });
    return () => sub.remove();
  }, []);
  return moment;
}

/** Hauteur de ville au plus : sur un écran large, l'image s'arrête encore derrière la première carte. */
const DEEPEST = 300;

/** Bas de l'image, en points depuis le haut de la page. */
function useBayBottom(horizon: number): number {
  const { width } = useWindowDimensions();
  return horizon + Math.min(DEEPEST, ((FRAME.height - FRAME.horizon) * width) / FRAME.width);
}

/**
 * Le décor, à poser en premier dans la page qui défile. `horizon` : où tombe la ligne de la mer, en
 * points depuis le haut ; le texte tient dessous, sur l'eau. `end` : la ville s'arrête là au plus
 * tard, derrière la première carte, pour qu'aucun titre de la page ne tombe sur l'image.
 */
export function Bay({
  horizon,
  y,
  end,
}: {
  horizon: number;
  y: SharedValue<number>;
  end?: number;
}) {
  const { width } = useWindowDimensions();
  const bottom = useBayBottom(horizon);
  const sheet = SHEETS[useSkyMoment()];
  const reduced = useReducedMotion();
  const k = width / FRAME.width;
  const top = horizon - FRAME.horizon * k;
  const rise = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) rise.set(withTiming(1, { duration: 1100, easing: Easing.out(Easing.exp) }));
  }, [reduced, rise]);
  // Le large glisse moins vite que la ville : le décor a de la profondeur.
  const far = useAnimatedStyle(() => ({
    transform: [{ translateY: reduced ? 0 : Math.max(0, y.get()) * 0.18 }],
  }));
  const town = useAnimatedStyle(() => ({
    transform: [{ translateY: reduced ? 0 : Math.max(0, y.get()) * 0.05 + (1 - rise.get()) * 26 }],
  }));
  return (
    <View style={styles.wrap} pointerEvents="none" aria-hidden>
      <View style={[styles.above, { backgroundColor: sheet.color }]} />
      <View
        style={[
          styles.stage,
          { height: end ? Math.min(bottom, end) : bottom, backgroundColor: sheet.color },
        ]}
      >
        <Animated.View style={[styles.plane, { top, width }, far]}>
          <Animated.Image
            source={sheet.far}
            fadeDuration={0}
            accessibilityIgnoresInvertColors
            style={{ width, height: FRAME.height * k }}
          />
          {(Object.keys(BOATS) as Boat[]).map((boat) => (
            <Sailing key={boat} boat={boat} source={sheet.boats[boat]} k={k} still={reduced} />
          ))}
        </Animated.View>
        {/* Voile de la mer, sous le texte ; la ville garde sa lumière. */}
        <LinearFill
          horizontal
          stops={[
            [0, "#081848", 0.6],
            [0.5, "#081848", 0.38],
            [0.88, "#081848", 0],
          ]}
        />
        <Animated.Image
          source={sheet.town}
          fadeDuration={0}
          accessibilityIgnoresInvertColors
          style={[
            styles.plane,
            { top: top + FRAME.town * k, width, height: (FRAME.height - FRAME.town) * k },
            town,
          ]}
        />
      </View>
    </View>
  );
}

function Sailing({
  boat,
  source,
  k,
  still,
}: {
  boat: Boat;
  source: ImageSourcePropType;
  k: number;
  still: boolean;
}) {
  const b = BOATS[boat];
  const at = useSharedValue(b.from);
  useEffect(() => {
    if (still) return;
    const sail = (part: number) =>
      withTiming(1, { duration: b.seconds * 1000 * part, easing: Easing.linear });
    at.set(
      withSequence(
        sail(1 - b.from),
        withRepeat(withSequence(withTiming(0, { duration: 0 }), sail(1)), -1),
      ),
    );
  }, [still, at, b]);
  const style = useAnimatedStyle(() => {
    const t = b.back ? 1 - at.get() : at.get();
    return {
      transform: [
        { translateX: (-0.08 + 1.12 * t) * FRAME.width * k },
        { scaleX: b.back ? -1 : 1 },
        { rotate: `${still ? 0 : Math.sin(at.get() * b.seconds * 1.4) * 0.9}deg` },
      ],
    };
  });
  const height = b.width * b.ratio * k;
  return (
    <Animated.Image
      source={source}
      fadeDuration={0}
      accessibilityIgnoresInvertColors
      style={[
        styles.boat,
        { top: (FRAME.horizon + b.water) * k - height, width: b.width * k, height },
        style,
      ]}
    />
  );
}

/**
 * Défilement d'une page à couverture : `covered` dès que la page est passée sous l'heure, à `limit`
 * points. `look` : tous les 50 points, les blocs animés regardent s'ils sont à l'écran.
 */
export function useBayScroll(limit: number, look?: () => void) {
  const y = useSharedValue(0);
  const [covered, setCovered] = useState(false);
  const onScroll = useAnimatedScrollHandler((event) => {
    y.set(event.contentOffset.y);
  });
  useAnimatedReaction(
    () => y.get() > limit,
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(setCovered, now);
    },
  );
  useAnimatedReaction(
    () => Math.round(y.get() / 50),
    (now, before) => {
      if (look && before !== null && now !== before) scheduleOnRN(look);
    },
  );
  return { y, covered, onScroll };
}

/**
 * L'heure et la batterie : blanches sur le ciel, puis sombres sur un voile clair flouté une fois le
 * ciel passé. Posé comme un composant, et non par un ordre : à l'ouverture, la fin de l'animation du
 * logo les remettait en noir sur le ciel (F-443).
 */
export function StatusVeil({ shown }: { shown: boolean }) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  // Sous le bandeau des exemples (ADR 0184), la barre d'état reste la sienne.
  if (insets.top === 0) return null;
  return (
    <>
      {focused ? <StatusBar style={shown ? "dark" : "light"} /> : null}
      {shown ? (
        <Animated.View
          entering={FadeIn.duration(160)}
          exiting={FadeOut.duration(160)}
          pointerEvents="none"
          aria-hidden
          style={[styles.veil, { height: insets.top }]}
        >
          <BlurView intensity={24} tint="light" style={styles.veilBlur} />
        </Animated.View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", top: 0, left: 0, right: 0 },
  above: { position: "absolute", top: -1000, left: 0, right: 0, height: 1000 },
  stage: { overflow: "hidden" },
  plane: { position: "absolute", left: 0 },
  boat: { position: "absolute", left: 0, transformOrigin: "bottom" },
  veil: { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden" },
  veilBlur: { flex: 1, backgroundColor: "rgba(249, 247, 240, 0.82)" },
});
