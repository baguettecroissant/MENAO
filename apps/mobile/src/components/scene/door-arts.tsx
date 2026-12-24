import { useEffect } from "react";
import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { SHEET_ROUND, type SceneBox } from "./scene-screen";

/**
 * La même porte bleue que sur le site, au-dessus de la feuille (F-355) : la clé qu'on tourne
 * (compte), la sacoche posée devant (artisans), la fente et sa lettre (e-mails), la cour (profil
 * créé). Les repères sont donnés en pixels de chaque photo.
 */
const KEY: ImageSourcePropType = require("../../../assets/scene/door-key.webp");
const FOB: ImageSourcePropType = require("../../../assets/scene/key-fob.webp");
const BAG: ImageSourcePropType = require("../../../assets/scene/door-bag.webp");
const SLOT: ImageSourcePropType = require("../../../assets/scene/door-slot.webp");
const FLAP: ImageSourcePropType = require("../../../assets/scene/slot-flap.webp");
const LETTER: ImageSourcePropType = require("../../../assets/scene/letter.webp");
const YARD: ImageSourcePropType = require("../../../assets/scene/yard.webp");

/** Rangée du bouton de retour et du logo, sous l'heure : le sujet de la photo commence dessous. */
const BAR = 48;

/** Photo de la clé : haut de la serrure et porte-clés (anneau compris). */
const KEY_PHOTO = { width: 1320, height: 1100, lock: 506, fob: { x: 521, y: 725, w: 234, h: 330 } };

function keyLayout(box: SceneBox) {
  const scale = box.width / (KEY_PHOTO.width * 0.985);
  return {
    scale,
    left: box.width - KEY_PHOTO.width * scale,
    top: Math.min(0, box.inset + BAR - KEY_PHOTO.lock * scale),
  };
}

/** La main et la clé dans la serrure. */
export function KeyArt({ box }: { box: SceneBox }) {
  const { scale, left, top } = keyLayout(box);
  return (
    <View style={[styles.door, { width: box.width, height: box.height }]}>
      <Image
        source={KEY}
        fadeDuration={0}
        style={[
          styles.layer,
          { left, top, width: KEY_PHOTO.width * scale, height: KEY_PHOTO.height * scale },
        ]}
      />
    </View>
  );
}

/** Le porte-clés MENAO : il se balance à l'arrivée, puis à chaque étape (`beat`). */
export function KeyFob({ box, beat }: { box: SceneBox; beat?: string }) {
  const reduced = useReducedMotion();
  const time = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    time.set(0);
    time.set(withDelay(120, withTiming(1, { duration: 3600, easing: Easing.linear })));
  }, [beat, reduced, time]);
  const swing = useAnimatedStyle(() => {
    const t = time.get();
    const angle = 17 * Math.exp(-3.4 * t) * Math.sin(t * 3.6 * 2 * Math.PI) * (1 - t);
    return { transform: [{ rotate: `${angle}deg` }] };
  });
  const { scale, left, top } = keyLayout(box);
  const { x, y, w, h } = KEY_PHOTO.fob;
  const tag = { width: w * scale, height: h * scale };
  // L'ombre est dans l'image, avec 30 pixels de marge autour des 300 du porte-clés.
  const rim = (tag.width * 30) / 300;
  return (
    <Animated.Image
      source={FOB}
      fadeDuration={0}
      style={[
        styles.layer,
        {
          left: left + x * scale - rim,
          top: top + y * scale - rim,
          width: tag.width + 2 * rim,
          height: tag.height + 2 * rim,
          transformOrigin: [rim + tag.width * 0.4269, rim + tag.height * 0.0337, 0],
        },
        swing,
      ]}
    />
  );
}

/** Photo de la sacoche : haut du marteau. */
const BAG_PHOTO = { width: 1200, height: 1024, tools: 408 };

/** La sacoche de l'artisan devant la porte. */
export function BagArt({ box }: { box: SceneBox }) {
  const scale = box.width / BAG_PHOTO.width;
  return (
    <View style={[styles.door, { width: box.width, height: box.height }]}>
      <Image
        source={BAG}
        fadeDuration={0}
        style={[
          styles.layer,
          {
            left: 0,
            top: Math.min(0, box.inset + BAR + 4 - BAG_PHOTO.tools * scale),
            width: box.width,
            height: BAG_PHOTO.height * scale,
          },
        ]}
      />
    </View>
  );
}

/** Photo de la fente : bas de la plaque de laiton et emplacement du volet. */
const SLOT_PHOTO = {
  width: 1200,
  height: 1066,
  plate: 765,
  flap: { x: 212, y: 598, w: 776, h: 120 },
};
/** Course de l'enveloppe, en parts de sa hauteur : cachée, arrivée à moitié, bien visible. */
const LETTER_AT = { inside: 1.04, waiting: 0.36, out: 0.24 } as const;

/**
 * La fente de laiton et une enveloppe : `waiting` (à moitié glissée), `inside` (tombée, le volet se
 * rabat) ou `out` (elle sort vers vous). Le passage d'un état à l'autre est animé.
 */
export function MailArt({ box, letter }: { box: SceneBox; letter: keyof typeof LETTER_AT }) {
  const reduced = useReducedMotion();
  const drop = useSharedValue<number>(reduced ? LETTER_AT[letter] : LETTER_AT.inside);
  const flap = useSharedValue(reduced && letter !== "inside" ? 1 : 0);
  useEffect(() => {
    const at = LETTER_AT[letter];
    if (reduced) {
      drop.set(at);
      flap.set(letter === "inside" ? 0 : 1);
      return;
    }
    if (letter === "inside") {
      // Un petit élan vers le haut, puis elle tombe ; le volet claque et rebondit.
      drop.set(
        withSequence(
          withTiming(LETTER_AT.waiting - 0.16, { duration: 320, easing: Easing.out(Easing.quad) }),
          withTiming(at, { duration: 380, easing: Easing.in(Easing.quad) }),
        ),
      );
      flap.set(
        withDelay(
          640,
          withSequence(
            withTiming(0, { duration: 170, easing: Easing.in(Easing.quad) }),
            withTiming(0.34, { duration: 130, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 150, easing: Easing.in(Easing.quad) }),
          ),
        ),
      );
      return;
    }
    flap.set(withDelay(420, withTiming(1, { duration: 260, easing: Easing.out(Easing.quad) })));
    drop.set(
      withDelay(560, withTiming(at, { duration: 900, easing: Easing.out(Easing.back(1.1)) })),
    );
  }, [letter, reduced, drop, flap]);

  const scale = box.width / SLOT_PHOTO.width;
  // La plaque se pose juste au-dessus de la feuille.
  const top = Math.min(0, box.height - SHEET_ROUND - 10 - SLOT_PHOTO.plate * scale);
  const hatch = { width: SLOT_PHOTO.flap.w * scale, height: SLOT_PHOTO.flap.h * scale };
  const envelope = { width: hatch.width * 0.88, height: (hatch.width * 0.88 * 378) / 760 };
  // Marge de l'image, pour l'ombre.
  const rim = (envelope.width * 30) / 760;
  const depth = hatch.height * 0.3;
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: drop.get() * envelope.height }],
  }));
  const swing = useAnimatedStyle(() => ({
    transform: [{ perspective: 420 }, { rotateX: `${-68 * flap.get()}deg` }],
  }));
  const dark = useAnimatedStyle(() => ({ opacity: 0.5 * flap.get() }));
  const inside = useAnimatedStyle(() => ({ opacity: Math.min(1, 2 * flap.get()) }));
  return (
    <View style={[styles.door, { width: box.width, height: box.height }]}>
      <Image
        source={SLOT}
        fadeDuration={0}
        style={[
          styles.layer,
          { left: 0, top, width: box.width, height: SLOT_PHOTO.height * scale },
        ]}
      />
      <View
        style={[
          styles.layer,
          styles.hole,
          {
            left: SLOT_PHOTO.flap.x * scale,
            top: top + SLOT_PHOTO.flap.y * scale,
            ...hatch,
          },
        ]}
      >
        <Animated.View style={[styles.flap, swing]}>
          <Image source={FLAP} fadeDuration={0} style={styles.fill} />
          <Animated.View style={[styles.fill, styles.shadow, dark]} />
        </Animated.View>
        {/* L'enveloppe disparaît au fond de la fente, dans l'ombre. */}
        <View
          style={[
            styles.drop,
            {
              left: hatch.width * 0.06 - rim,
              bottom: depth,
              width: envelope.width + 2 * rim,
              height: envelope.height * 1.6,
            },
          ]}
        >
          <Animated.Image
            source={LETTER}
            fadeDuration={0}
            style={[
              styles.layer,
              {
                bottom: -rim,
                width: envelope.width + 2 * rim,
                height: envelope.height + 2 * rim,
              },
              slide,
            ]}
          />
        </View>
        <Animated.View style={[styles.shade, inside]}>
          <Svg width={hatch.width} height={depth + 16}>
            <Defs>
              <LinearGradient id="fond" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#150d07" stopOpacity="0" />
                <Stop offset={16 / (depth + 16)} stopColor="#150d07" stopOpacity="0.92" />
                <Stop offset="1" stopColor="#2a1b0e" stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect width={hatch.width} height={depth + 16} fill="url(#fond)" />
          </Svg>
        </Animated.View>
      </View>
    </View>
  );
}

/** La porte ouverte sur la cour : on avance d'un pas. */
export function YardArt({ box }: { box: SceneBox }) {
  const reduced = useReducedMotion();
  const step = useSharedValue(0);
  useEffect(() => {
    if (!reduced) step.set(withTiming(1, { duration: 7000, easing: Easing.out(Easing.cubic) }));
  }, [reduced, step]);
  const walk = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.14 * step.get() }] }));
  const w = Math.max(box.width, (box.height * 1200) / 756);
  const h = (w * 756) / 1200;
  return (
    <View style={[styles.door, { width: box.width, height: box.height }]}>
      <Animated.Image
        source={YARD}
        fadeDuration={0}
        style={[
          styles.layer,
          { left: (box.width - w) / 2, top: (box.height - h) / 2, width: w, height: h },
          walk,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  door: { overflow: "hidden", backgroundColor: "#0a305c" },
  layer: { position: "absolute" },
  fill: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  hole: { backgroundColor: "#150d07" },
  flap: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, transformOrigin: "top" },
  shadow: { backgroundColor: "#0c0703" },
  drop: { position: "absolute", overflow: "hidden" },
  shade: { position: "absolute", left: 0, bottom: 0 },
});
