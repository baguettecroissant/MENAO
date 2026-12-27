import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { haptic } from "@/lib/haptics";
import { theme } from "@/ui/theme";
import type { SceneBox } from "./scene-screen";

/**
 * Les murs du site (F-444) : la boîte aux lettres du contact, l'interphone des questions fréquentes,
 * le mur à rénover de la recherche. Mesures en parts de la largeur de la photo.
 */
const LETTERBOX: ImageSourcePropType = require("../../../assets/scene/wall-letterbox.webp");
const INTERCOM: ImageSourcePropType = require("../../../assets/scene/wall-intercom.webp");
const WALL: ImageSourcePropType = require("../../../assets/scene/wall-search.webp");

/** Rangée du retour, sous l'heure. */
const BAR = 48;

const size = ({ width, height }: SceneBox) => ({ width, height });

function Wall({
  source,
  width,
  ratio,
  top,
}: {
  source: ImageSourcePropType;
  width: number;
  ratio: number;
  top: number;
}) {
  return (
    <Image
      source={source}
      fadeDuration={0}
      style={[styles.photo, { top, width, height: width * ratio }]}
    />
  );
}

/** Le mur jaune et sa boîte aux lettres de laiton. */
export function LetterboxArt({ box }: { box: SceneBox }) {
  // Le milieu de la fente est à 0,609 de la largeur, dans la photo recadrée.
  const top = box.inset + BAR + 54 - 0.609 * box.width;
  return (
    <View style={[styles.wall, size(box), styles.yellow]}>
      <Wall source={LETTERBOX} width={box.width} ratio={1.005} top={top} />
    </View>
  );
}

/** Le mur abîmé, avant les travaux : le titre de la recherche est posé dessus. */
export function SearchWall({ box }: { box: SceneBox }) {
  return (
    <View style={[styles.wall, size(box), styles.plaster]}>
      <Wall source={WALL} width={box.width} ratio={0.8314} top={-0.1 * box.width} />
    </View>
  );
}

/* ---------- L'interphone ---------- */

/** Première étiquette et écart entre deux, dans la photo recadrée. */
const LABEL = { first: 0.5545, step: 0.1207, left: 0.306, width: 0.51, height: 0.0499 } as const;
/** Du haut de la photo visible à la première étiquette. */
const FIRST_AT = 0.31;

/** Hauteur de la photo sous l'heure : les quatre étiquettes, puis un doigt de laiton. */
export const intercomStrip = (width: number) =>
  Math.round((FIRST_AT + 3 * LABEL.step + 0.085) * width);

/**
 * L'interphone des questions fréquentes : un bouton par thème, son nom sur l'étiquette. Elles
 * s'éclairent l'une après l'autre à l'arrivée ; celle du thème choisi reste allumée.
 */
export function IntercomArt({
  box,
  label,
  items,
}: {
  box: SceneBox;
  label: string;
  items: readonly { title: string; on: boolean; onPress: () => void }[];
}) {
  const top = box.inset + (FIRST_AT - LABEL.first) * box.width;
  return (
    <View pointerEvents="box-none" style={[styles.wall, size(box), styles.orange]}>
      <View pointerEvents="none" style={styles.fill}>
        <Wall source={INTERCOM} width={box.width} ratio={1.1692} top={top} />
      </View>
      <View role="tablist" aria-label={label} pointerEvents="box-none" style={styles.fill}>
        {items.map((item, i) => (
          <Bell
            key={item.title}
            {...item}
            index={i}
            width={box.width}
            y={top + (LABEL.first + i * LABEL.step) * box.width}
          />
        ))}
      </View>
    </View>
  );
}

function Bell({
  title,
  on,
  onPress,
  index,
  width,
  y,
}: {
  title: string;
  on: boolean;
  onPress: () => void;
  index: number;
  width: number;
  y: number;
}) {
  const reduced = useReducedMotion();
  const [down, setDown] = useState(false);
  const flash = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    flash.set(
      withDelay(
        500 + index * 220,
        withSequence(withTiming(1, { duration: 240 }), withTiming(0, { duration: 460 })),
      ),
    );
  }, [flash, index, reduced]);
  const lit = useAnimatedStyle(() => ({ opacity: flash.get() }));
  const button = 0.086 * width;
  const row = 0.108 * width;
  return (
    <Pressable
      role="tab"
      aria-selected={on}
      aria-label={title}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={[
        styles.row,
        { left: 0.163 * width, top: y - row / 2, width: 0.653 * width, height: row },
      ]}
    >
      {/* Le bouton s'enfonce. */}
      {down ? (
        <View
          style={[
            styles.pushed,
            {
              left: 0.0474 * width - button / 2,
              top: (row - button) / 2,
              width: button,
              height: button,
              borderRadius: button / 2,
            },
          ]}
        />
      ) : null}
      <View
        style={[
          styles.label,
          {
            top: (row - LABEL.height * width) / 2,
            width: LABEL.width * width,
            height: LABEL.height * width,
          },
        ]}
      >
        <Animated.View style={[styles.lit, on || down ? styles.litOn : lit]} />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1}
          style={[styles.title, { fontSize: 0.038 * width }]}
        >
          {title}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wall: { overflow: "hidden" },
  yellow: { backgroundColor: "#e8bd5b" },
  orange: { backgroundColor: "#fdb445" },
  plaster: { backgroundColor: "#cdbca9" },
  photo: { position: "absolute", left: 0 },
  fill: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  row: { position: "absolute" },
  pushed: { position: "absolute", backgroundColor: "rgba(48, 29, 3, 0.46)" },
  label: { position: "absolute", right: 0, alignItems: "center", justifyContent: "center" },
  lit: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 1,
    backgroundColor: "#fffaec",
    boxShadow: "0 0 3px #fff3cf, 0 0 14px 3px rgba(255, 220, 130, 0.9)",
  },
  litOn: { opacity: 1 },
  title: { fontFamily: theme.font.semibold, color: "#241a0c", textAlign: "center" },
});
