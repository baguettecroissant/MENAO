import { useEffect, useState } from "react";
import { StyleSheet, View, type ImageSourcePropType } from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

/** La salle de bain du site (F-343) : avant, la visite, les travaux, finie. */
const STATES: ImageSourcePropType[] = [
  require("../../../assets/scene/bath-before.webp"),
  require("../../../assets/scene/bath-visit.webp"),
  require("../../../assets/scene/bath-works.webp"),
  require("../../../assets/scene/bath-done.webp"),
];
/** Largeur ÷ hauteur des photos. */
const RATIO = 1080 / 1318;
/** Quand chaque étape arrive, et la durée d'un fondu (millisecondes). */
const BEAT = { start: 300, visit: 1900, works: 3900, done: 5700, fade: 700 };

/**
 * La pièce se refait au fil des trois étapes (F-355) : l'état de la photo (0 à 3) et la dernière
 * étape atteinte, à donner à `RoomPhoto` et à `TapeSteps`. Repart de zéro quand `playing` s'arrête.
 */
export function useRoomStory(playing: boolean): { room: SharedValue<number>; reached: number } {
  const reduced = useReducedMotion();
  const room = useSharedValue(0);
  const [reached, setReached] = useState(-1);
  useEffect(() => {
    if (!playing) {
      room.set(0);
      return;
    }
    const show = (state: number) =>
      room.set(
        reduced
          ? state
          : withTiming(state, { duration: BEAT.fade, easing: Easing.inOut(Easing.quad) }),
      );
    const beats: [number, number | null, number][] = reduced
      ? [[0, 2, 3]]
      : [
          [BEAT.start, 0, 0],
          [BEAT.visit, 1, 1],
          [BEAT.works, 2, 2],
          [BEAT.done, null, 3],
        ];
    const timers = beats.map(([at, step, state]) =>
      setTimeout(() => {
        if (step !== null) setReached(step);
        show(state);
      }, at),
    );
    return () => {
      timers.forEach(clearTimeout);
      setReached(-1);
    };
  }, [playing, reduced, room]);
  return { room, reached };
}

/** Les quatre états superposés, calés en bas : chacun se fond par-dessus le précédent. */
export function RoomPhoto({
  room,
  width,
  height,
}: {
  room: SharedValue<number>;
  width: number;
  height: number;
}) {
  const w = Math.max(width, height * RATIO);
  const h = w / RATIO;
  return (
    <View style={[styles.frame, { width, height }]}>
      {STATES.map((source, index) => (
        <State
          key={index}
          source={source}
          index={index}
          room={room}
          style={{ left: (width - w) / 2, top: height - h, width: w, height: h }}
        />
      ))}
    </View>
  );
}

function State({
  source,
  index,
  room,
  style,
}: {
  source: ImageSourcePropType;
  index: number;
  room: SharedValue<number>;
  style: { left: number; top: number; width: number; height: number };
}) {
  const shown = useAnimatedStyle(() => ({
    opacity:
      index === 0 ? 1 : interpolate(room.get(), [index - 1, index], [0, 1], Extrapolation.CLAMP),
  }));
  return <Animated.Image source={source} fadeDuration={0} style={[styles.layer, style, shown]} />;
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden" },
  layer: { position: "absolute" },
});
