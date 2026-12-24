import { skyMoment, type SkyMoment } from "@menao/core";
import { useEffect, useState } from "react";
import { AppState, StyleSheet, View, type ImageSourcePropType } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

/**
 * La ville de l'accueil du site (F-348), dans l'application (F-355) : le ciel et cinq plans calculés
 * d'avance, posés les uns devant les autres. Chaque plan se décale selon sa distance : la ville a la
 * même profondeur que sur le site, sans 3D. Lumière de Nice à l'heure qu'il est (`skyMoment`).
 */
type Light = "day" | "dusk" | "night";
type Sheet = { sky: ImageSourcePropType; boat: ImageSourcePropType; plates: ImageSourcePropType[] };

const LIGHT: Record<SkyMoment, Light> = {
  dawn: "dusk",
  day: "day",
  evening: "dusk",
  night: "night",
};

const SHEETS: Record<Light, Sheet> = {
  day: {
    sky: require("../../../assets/scene/city-day-sky.webp"),
    boat: require("../../../assets/scene/sloop-day.webp"),
    plates: [
      require("../../../assets/scene/city-day-hills.webp"),
      require("../../../assets/scene/city-day-old.webp"),
      require("../../../assets/scene/city-day-near.webp"),
      require("../../../assets/scene/city-day-front.webp"),
      require("../../../assets/scene/city-day-props.webp"),
    ],
  },
  dusk: {
    sky: require("../../../assets/scene/city-dusk-sky.webp"),
    boat: require("../../../assets/scene/sloop-dusk.webp"),
    plates: [
      require("../../../assets/scene/city-dusk-hills.webp"),
      require("../../../assets/scene/city-dusk-old.webp"),
      require("../../../assets/scene/city-dusk-near.webp"),
      require("../../../assets/scene/city-dusk-front.webp"),
      require("../../../assets/scene/city-dusk-props.webp"),
    ],
  },
  night: {
    sky: require("../../../assets/scene/city-night-sky.webp"),
    boat: require("../../../assets/scene/sloop-night.webp"),
    plates: [
      require("../../../assets/scene/city-night-hills.webp"),
      require("../../../assets/scene/city-night-old.webp"),
      require("../../../assets/scene/city-night-near.webp"),
      require("../../../assets/scene/city-night-front.webp"),
      require("../../../assets/scene/city-night-props.webp"),
    ],
  },
};

/** Couleur du haut du ciel, sous l'image le temps qu'elle arrive. */
const SKY_COLOR: Record<Light, string> = { day: "#1c50b4", dusk: "#24306e", night: "#050b28" };

/** Cadre du calcul : 1 140 × 945, horizon à 300 ; focale en pixels de ce cadre. */
const FRAME = { width: 1140, height: 945, focal: 3000 };
/** Largeur du cadre, et hauteur de la ville du sommet de la coupole à la mer (bas du cadre). */
export const SKYLINE = { frame: FRAME.width, height: 785 };
const SKY = { left: -260, top: -1120, width: 1660, height: 1480 };
/** Place de chaque plan dans le cadre, inverse de sa distance (en mètres), levée à l'arrivée. */
const PLATES = [
  { top: 71, height: 300, near: 0.0014, lift: 40 },
  { top: 101, height: 516, near: 0.0029, lift: 110 },
  { top: 83, height: 636, near: 0.0037, lift: 170 },
  { top: 129, height: 816, near: 0.005, lift: 260 },
  { top: 407, height: 432, near: 0.0056, lift: 330 },
] as const;
/** Entre le palace et la maison jaune : là où la caméra s'avance. */
const STREET = { x: 520, y: 600 };
/** Mètres parcourus vers la ville quand `forward` vaut 1. */
const WALK = 118;
/** Grand voilier : ligne de flottaison dans le cadre, taille, durée d'une traversée. */
const BOAT = { water: 884, width: 78, height: 103, seconds: 70 };

/** Lumière à l'heure de Nice, relue au retour dans l'application. */
export function useCityLight(): Light {
  const [light, setLight] = useState<Light>(() => LIGHT[skyMoment(new Date())]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setLight(LIGHT[skyMoment(new Date())]);
    });
    return () => sub.remove();
  }, []);
  return light;
}

export function City({
  width,
  height,
  bottom,
  zoom = 1.24,
  side,
  forward,
}: {
  width: number;
  height: number;
  /** Où tombe le bas du cadre (la mer), en points depuis le haut. */
  bottom: number;
  zoom?: number;
  /** Pas de côté de la caméra, en mètres. */
  side?: SharedValue<number>;
  /** Avancée dans la rue, de 0 à 1. */
  forward?: SharedValue<number>;
}) {
  const light = useCityLight();
  const reduced = useReducedMotion();
  const sheet = SHEETS[light];
  const k = (width * zoom) / FRAME.width;
  const left = width / 2 - (FRAME.width / 2) * k;
  const top = bottom - FRAME.height * k;
  const rise = useSharedValue(reduced ? 1 : 0);
  const sway = useSharedValue(0);
  const sail = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    rise.set(withDelay(150, withTiming(1, { duration: 1900, easing: Easing.out(Easing.exp) })));
    sway.set(
      withRepeat(withTiming(1, { duration: 11000, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
    sail.set(
      withRepeat(withTiming(1, { duration: BOAT.seconds * 1000, easing: Easing.linear }), -1),
    );
  }, [reduced, rise, sway, sail]);

  const eye = useDerivedValue(() => (sway.get() - 0.5) * 3.4 + (side ? side.get() : 0));
  const sky = useAnimatedStyle(() => ({
    transform: [{ translateX: -eye.get() * 0.9 }, { scale: 1 + 0.05 * (forward?.get() ?? 0) }],
  }));
  const boat = useAnimatedStyle(() => {
    const t = sail.get();
    const near = 0.0062;
    return {
      transform: [
        {
          translateX:
            (FRAME.width + 140 - (FRAME.width + 300) * t - eye.get() * FRAME.focal * near) * k,
        },
        { translateY: (1 - rise.get()) * 330 * k + Math.sin(t * 190) * 0.7 },
        { rotate: `${Math.sin(t * 150) * 1.4}deg` },
      ],
      opacity: 1 - Math.min(1, (forward?.get() ?? 0) * 3),
    };
  });

  return (
    <View
      aria-hidden
      style={[styles.stage, { width, height, backgroundColor: SKY_COLOR[light] }]}
      pointerEvents="none"
    >
      <Animated.Image
        source={sheet.sky}
        fadeDuration={0}
        style={[
          styles.layer,
          {
            left: left + SKY.left * k,
            top: top + SKY.top * k,
            width: SKY.width * k,
            height: SKY.height * k,
          },
          sky,
        ]}
      />
      {PLATES.map((plate, i) => (
        <Plate
          key={plate.top}
          source={sheet.plates[i]!}
          plate={plate}
          k={k}
          left={left}
          top={top}
          eye={eye}
          rise={rise}
          forward={forward}
        />
      ))}
      {reduced ? null : (
        <Animated.Image
          source={sheet.boat}
          fadeDuration={0}
          style={[
            styles.layer,
            {
              left,
              top: top + (BOAT.water - BOAT.height) * k,
              width: BOAT.width * k,
              height: BOAT.height * k,
            },
            boat,
          ]}
        />
      )}
    </View>
  );
}

function Plate({
  source,
  plate,
  k,
  left,
  top,
  eye,
  rise,
  forward,
}: {
  source: ImageSourcePropType;
  plate: (typeof PLATES)[number];
  k: number;
  left: number;
  top: number;
  eye: SharedValue<number>;
  rise: SharedValue<number>;
  forward?: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: -eye.get() * FRAME.focal * plate.near * k },
      { translateY: (1 - rise.get()) * plate.lift * k },
      { scale: 1 / (1 - WALK * (forward?.get() ?? 0) * plate.near) },
    ],
  }));
  return (
    <Animated.Image
      source={source}
      fadeDuration={0}
      style={[
        styles.layer,
        {
          left,
          top: top + plate.top * k,
          width: FRAME.width * k,
          height: plate.height * k,
          transformOrigin: [STREET.x * k, (STREET.y - plate.top) * k, 0],
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  stage: { position: "absolute", top: 0, left: 0, overflow: "hidden" },
  layer: { position: "absolute" },
});
