import { useEffect, useState } from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";

/**
 * `levels` : haut de chaque étage, du trottoir au toit, en % de la hauteur de l'image. `rooms` :
 * planche des fenêtres allumées, une rangée par étage (`rows`, en pixels) et une case par travée.
 */
const HOMES = {
  appartement: {
    off: require("../../assets/home-front/building.webp"),
    rooms: require("../../assets/home-front/building-rooms.webp"),
    levels: [97.88, 82.12, 67.45, 54.1, 40.76, 27.42, 15.14],
    rows: [189, 176, 160, 160, 160, 147],
    cell: 187,
    bays: 5,
    x: 10.63,
  },
  maison: {
    off: require("../../assets/home-front/villa.webp"),
    rooms: require("../../assets/home-front/villa-rooms.webp"),
    levels: [81.35, 64.48, 50.33],
    rows: [202, 170],
    cell: 233,
    bays: 4,
    x: 10.92,
  },
} as const;
/** Largeur de l'image de la façade, en pixels : échelle de la planche des fenêtres. */
const IMAGE_WIDTH = 960;
/** Débord d'une fenêtre sur ses voisines, en part de sa largeur (bords fondus dans le crépi). */
const BLEED = 0.12;

/**
 * « Mon logement » (F-444), comme sur le site (F-353) : un immeuble niçois, ou une maison, à la
 * tombée du jour. Les volets de l'étage du client s'ouvrent et ses fenêtres s'allument une à une, à
 * mesure que la fiche se remplit. Décor seul : la barre et les rubriques disent la même chose.
 */
export function HomeFacade({
  type,
  floor,
  done,
  total,
  style,
}: {
  /** « appartement » ou « maison » ; un immeuble tant que rien n'est dit. */
  type: string | null;
  /** Étage du client : 0 pour le rez-de-chaussée, au-delà du cinquième on reste sous le toit. */
  floor: number | null;
  done: number;
  total: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const house = type === "maison";
  const home = HOMES[house ? "maison" : "appartement"];
  const top = home.levels.length - 2;
  // Une maison s'allume à l'étage, puis partout quand la fiche est complète.
  const level = house ? top : Math.max(0, Math.min(floor ?? 0, top));
  const lit = done === 0 ? 0 : Math.max(1, Math.round((done / total) * home.bays));
  const rooms = Array.from({ length: lit }, (_, bay) => ({ bay, level }));
  if (house && done === total)
    for (let bay = 0; bay < home.bays; bay++) rooms.push({ bay, level: 0 });

  const width = box ? Math.max(box.width, box.height * 0.8) : 0;
  const height = width * 1.25;
  const at = ((home.levels[level] ?? 0) + (home.levels[level + 1] ?? 0)) / 200;
  const offset = box ? Math.min(0, Math.max(box.height - height, box.height / 2 - at * height)) : 0;
  const bay = ((100 - 2 * home.x) / home.bays / 100) * width;
  const scale = width / IMAGE_WIDTH;
  return (
    <View
      aria-hidden
      style={[styles.frame, style]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setBox((b) => (b && b.width === w && b.height === h ? b : { width: w, height: h }));
      }}
    >
      {box ? (
        <View style={[styles.wall, { left: (box.width - width) / 2, top: offset, width, height }]}>
          <Image source={home.off} fadeDuration={0} style={{ width, height }} />
          {rooms.map((room, i) => (
            <Room
              key={`${room.level}-${room.bay}`}
              index={i}
              sheet={home.rooms}
              sheetWidth={home.cell * home.bays * scale}
              sheetHeight={home.rows.reduce((sum, row) => sum + row, 0) * scale}
              shiftX={room.bay * home.cell * scale}
              shiftY={
                home.rows.slice(0, room.level).reduce<number>((sum, row) => sum + row, 0) * scale
              }
              style={{
                left: (home.x / 100) * width + (room.bay - BLEED) * bay,
                top: ((home.levels[room.level + 1] ?? 0) / 100) * height,
                width: home.cell * scale,
                height: (home.rows[room.level] ?? 0) * scale,
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Une fenêtre qui s'allume : la lampe hésite une fois, puis tient. */
function Room({
  index,
  sheet,
  sheetWidth,
  sheetHeight,
  shiftX,
  shiftY,
  style,
}: {
  index: number;
  sheet: number;
  sheetWidth: number;
  sheetHeight: number;
  shiftX: number;
  shiftY: number;
  style: ViewStyle;
}) {
  const reduced = useReducedMotion();
  const light = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    const ease = Easing.out(Easing.quad);
    light.set(
      withDelay(
        500 + index * 260,
        withSequence(
          withTiming(0.75, { duration: 245, easing: ease }),
          withTiming(0.45, { duration: 70, easing: ease }),
          withTiming(1, { duration: 385, easing: ease }),
        ),
      ),
    );
  }, [index, light, reduced]);
  const glow = useAnimatedStyle(() => ({ opacity: light.get() }));
  return (
    <Animated.View style={[styles.room, style, glow]}>
      <Image
        source={sheet}
        fadeDuration={0}
        style={{
          position: "absolute",
          left: -shiftX,
          top: -shiftY,
          width: sheetWidth,
          height: sheetHeight,
        }}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden", backgroundColor: "#3d58ad" },
  wall: { position: "absolute" },
  room: { position: "absolute", overflow: "hidden" },
});
