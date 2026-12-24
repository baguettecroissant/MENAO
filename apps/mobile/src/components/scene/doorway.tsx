import { StyleSheet, View, type ImageSourcePropType } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from "react-native-reanimated";
import { RoomPhoto } from "./room-story";

/**
 * La porte bleue du site et son œil (F-355) : on s'en approche, l'œil s'ouvre sur l'artisan qui
 * attend sur le palier, puis on passe au travers et on est chez soi, dans la salle de bain qui se
 * refait. Deux photos de la porte (entière, puis l'œil de près) se relaient en s'agrandissant.
 */
const DOOR: ImageSourcePropType = require("../../../assets/scene/door.webp");
const EYE: ImageSourcePropType = require("../../../assets/scene/peephole.webp");
const LANDING: ImageSourcePropType = require("../../../assets/scene/landing.webp");

/** Diamètre du trou de l'œil, en part de la largeur de chaque photo ; centre de l'œil de près. */
const HOLE = { door: 0.0857, eye: 0.516 };
const EYE_CENTER = { x: 0.4927, y: 0.4968 };
/** Diamètre de la bague de laiton, en part de celui du trou. */
export const RING = 1.53;
const DOOR_COLOR = "#02386a";

export function Doorway({
  width,
  height,
  depth,
  center,
  hole,
  progress,
  room,
}: {
  width: number;
  /** Hauteur visible au-dessus de la feuille du bas, une fois la page en place. */
  height: number;
  /** Hauteur peinte : la feuille est plus basse pendant le trajet. */
  depth: number;
  /** Centre de l'œil ouvert. */
  center: { x: number; y: number };
  /** Diamètre de l'œil ouvert. */
  hole: number;
  /** 0 : la ville ; 1 : l'œil ouvert ; 2 : passé de l'autre côté. */
  progress: SharedValue<number>;
  /** État de la salle de bain, de 0 (avant) à 3 (finie). */
  room: SharedValue<number>;
}) {
  // Agrandissement pour que l'œil dépasse les quatre coins de l'image.
  const corner = Math.hypot(
    Math.max(center.x, width - center.x),
    Math.max(center.y, height - center.y),
  );
  const through = (corner * 2.06) / hole;
  const near = hole / HOLE.eye;
  const far = hole / HOLE.door;
  // Au départ, la photo de la porte couvre juste l'écran.
  const start = Math.max(0.17, (Math.max(width, depth) * 1.04) / far);

  const zoom = useDerivedValue(() => {
    const p = progress.get();
    const log =
      p <= 1
        ? interpolate(
            p,
            [0.34, 0.56, 0.82, 1],
            [Math.log(start), Math.log(start) * 0.86, Math.log(start) * 0.2, 0],
            Extrapolation.CLAMP,
          )
        : interpolate(p, [1, 1.9], [0, Math.log(through)], Extrapolation.CLAMP);
    return Math.exp(log);
  });
  const stage = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.3, 0.52], [0, 1], Extrapolation.CLAMP),
  }));
  const door = useAnimatedStyle(() => ({ transform: [{ scale: zoom.get() }] }));
  const eye = useAnimatedStyle(() => ({
    opacity: interpolate(zoom.get(), [0.26, 0.5], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: zoom.get() }],
  }));
  // Le rond découpé est posé à sa taille finale puis réduit : agrandi, l'iPhone le rendrait flou.
  const lens = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.66, 0.94], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: zoom.get() / through }],
  }));
  const landing = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [1.14, 1.5], [1, 0], Extrapolation.CLAMP),
  }));
  // La pièce ne grossit pas avec l'œil : on la découvre à mesure qu'il s'ouvre.
  const still = useAnimatedStyle(() => ({
    transform: [
      {
        scale:
          (interpolate(progress.get(), [1, 2], [1.22, 1.012], Extrapolation.CLAMP) * through) /
          Math.max(0.05, zoom.get()),
      },
    ],
  }));
  const radius = (hole * through) / 2;

  return (
    <Animated.View
      aria-hidden
      pointerEvents="none"
      style={[styles.stage, { width, height: depth, backgroundColor: DOOR_COLOR }, stage]}
    >
      <Animated.Image
        source={DOOR}
        fadeDuration={0}
        style={[
          styles.layer,
          { left: center.x - far / 2, top: center.y - far / 2, width: far, height: far },
          door,
        ]}
      />
      <Animated.Image
        source={EYE}
        fadeDuration={0}
        style={[
          styles.layer,
          {
            left: center.x - near * EYE_CENTER.x,
            top: center.y - near * EYE_CENTER.y,
            width: near,
            height: near,
            transformOrigin: [near * EYE_CENTER.x, near * EYE_CENTER.y, 0],
          },
          eye,
        ]}
      />
      <Animated.View
        style={[
          styles.lens,
          {
            left: center.x - radius,
            top: center.y - radius,
            width: radius * 2,
            height: radius * 2,
            borderRadius: radius,
          },
          lens,
        ]}
      >
        <Animated.View
          style={[
            styles.layer,
            {
              left: radius - center.x,
              top: radius - center.y,
              transformOrigin: [center.x, center.y, 0],
            },
            still,
          ]}
        >
          <RoomPhoto room={room} width={width} height={height} />
        </Animated.View>
        <Animated.Image source={LANDING} fadeDuration={0} style={[styles.fill, landing]} />
      </Animated.View>
    </Animated.View>
  );
}

/** L'œil seul, détaché de la porte, posé comme un objet : la bague de laiton et l'artisan. */
export function Peephole({ size }: { size: number }) {
  const hole = size / RING;
  const photo = hole / HOLE.eye;
  return (
    <View
      aria-hidden
      style={[styles.object, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <View style={[styles.round, { borderRadius: size / 2 }]}>
        <Animated.Image
          source={EYE}
          fadeDuration={0}
          style={[
            styles.layer,
            {
              left: size / 2 - photo * EYE_CENTER.x,
              top: size / 2 - photo * EYE_CENTER.y,
              width: photo,
              height: photo,
            },
          ]}
        />
        <View
          style={[
            styles.lens,
            {
              left: (size - hole) / 2,
              top: (size - hole) / 2,
              width: hole,
              height: hole,
              borderRadius: hole / 2,
            },
          ]}
        >
          <Animated.Image source={LANDING} fadeDuration={0} style={styles.fill} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { position: "absolute", top: 0, left: 0, overflow: "hidden" },
  layer: { position: "absolute" },
  fill: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  lens: { position: "absolute", overflow: "hidden", backgroundColor: "#0a0d14" },
  object: { backgroundColor: "#8a6a24", boxShadow: "0 12px 22px -6px rgba(40, 26, 6, 0.5)" },
  round: { flex: 1, overflow: "hidden" },
});
