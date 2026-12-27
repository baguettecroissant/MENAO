import { useEffect } from "react";
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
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
import { theme } from "@/ui/theme";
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
/** Panneau du haut de la porte, en trois formes : ses moulures gardent leur largeur. */
const PANELS: Record<"low" | "square" | "tall", ImageSourcePropType> = {
  low: require("../../../assets/scene/door-panel-low.webp"),
  square: require("../../../assets/scene/door-panel-square.webp"),
  tall: require("../../../assets/scene/door-panel-tall.webp"),
};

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
  /** Haut de la traverse qui porte la fente. */
  rail: 419,
  flap: { x: 212, y: 598, w: 776, h: 120 },
};
/** Course de l'enveloppe, en parts de sa hauteur : cachée, arrivée à moitié, bien visible. */
const LETTER_AT = { inside: 1.04, waiting: 0.36, out: 0.24 } as const;
type LetterAt = keyof typeof LETTER_AT;
/** Porte pas encore atteinte en défilant : la fente est fermée. */
type DoorLetter = LetterAt | "hidden";

/**
 * Le volet de la fente et l'enveloppe, posés sur la photo : `waiting` (à moitié glissée), `inside`
 * (tombée, le volet se rabat) ou `out` (bien visible). Le passage d'un état à l'autre est animé ;
 * `wait` retarde le tout (une porte après l'autre).
 */
function SlotLetter({
  scale,
  top,
  letter,
  wait = 0,
}: {
  scale: number;
  /** Haut de la photo de la fente dans son cadre. */
  top: number;
  letter: LetterAt;
  wait?: number;
}) {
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
        withDelay(
          wait,
          withSequence(
            withTiming(LETTER_AT.waiting - 0.16, {
              duration: 320,
              easing: Easing.out(Easing.quad),
            }),
            withTiming(at, { duration: 380, easing: Easing.in(Easing.quad) }),
          ),
        ),
      );
      flap.set(
        withDelay(
          wait + 640,
          withSequence(
            withTiming(0, { duration: 170, easing: Easing.in(Easing.quad) }),
            withTiming(0.34, { duration: 130, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 150, easing: Easing.in(Easing.quad) }),
          ),
        ),
      );
      return;
    }
    flap.set(
      withDelay(wait + 420, withTiming(1, { duration: 260, easing: Easing.out(Easing.quad) })),
    );
    drop.set(
      withDelay(
        wait + 560,
        withTiming(at, { duration: 900, easing: Easing.out(Easing.back(1.1)) }),
      ),
    );
  }, [letter, wait, reduced, drop, flap]);

  const hatch = { width: SLOT_PHOTO.flap.w * scale, height: SLOT_PHOTO.flap.h * scale };
  const envelope = { width: hatch.width * 0.88, height: (hatch.width * 0.88 * 378) / 760 };
  // Marge de l'image, pour l'ombre.
  const rim = (envelope.width * 30) / 760;
  const depth = hatch.height * 0.3;
  // L'ombre du fond monte un peu devant l'enveloppe, à la taille de la fente.
  const haze = 48 * scale;
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: drop.get() * envelope.height }],
  }));
  const swing = useAnimatedStyle(() => ({
    transform: [{ perspective: 420 }, { rotateX: `${-68 * flap.get()}deg` }],
  }));
  const dark = useAnimatedStyle(() => ({ opacity: 0.5 * flap.get() }));
  const inside = useAnimatedStyle(() => ({ opacity: Math.min(1, 2 * flap.get()) }));
  return (
    <View
      style={[
        styles.layer,
        styles.hole,
        { left: SLOT_PHOTO.flap.x * scale, top: top + SLOT_PHOTO.flap.y * scale, ...hatch },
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
            { bottom: -rim, width: envelope.width + 2 * rim, height: envelope.height + 2 * rim },
            slide,
          ]}
        />
      </View>
      <Animated.View style={[styles.shade, inside]}>
        <Svg width={hatch.width} height={depth + haze}>
          <Defs>
            <LinearGradient id="fond" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#150d07" stopOpacity="0" />
              <Stop offset={haze / (depth + haze)} stopColor="#150d07" stopOpacity="0.92" />
              <Stop offset="1" stopColor="#2a1b0e" stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect width={hatch.width} height={depth + haze} fill="url(#fond)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** La fente de laiton et une enveloppe, au-dessus de la feuille. */
export function MailArt({ box, letter }: { box: SceneBox; letter: LetterAt }) {
  const scale = box.width / SLOT_PHOTO.width;
  // La plaque se pose juste au-dessus de la feuille.
  const top = Math.min(0, box.height - SHEET_ROUND - 10 - SLOT_PHOTO.plate * scale);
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
      <SlotLetter scale={scale} top={top} letter={letter} />
    </View>
  );
}

/** Hauteur de la traverse qui porte la fente, pour une porte de cette largeur. */
const railHeight = (width: number) =>
  ((SLOT_PHOTO.height - SLOT_PHOTO.rail) * width) / SLOT_PHOTO.width;

/**
 * La porte d'un artisan, à son nom sur une plaque de laiton (F-444, F-356 sur le site) : la demande
 * se glisse dans sa fente. Décor : le nom est écrit dans la page.
 */
export function NamedDoor({
  name,
  width,
  height,
  letter,
  wait = 0,
  inset = 0,
}: {
  name: string;
  width: number;
  height: number;
  /** Barre d'état du téléphone : la plaque se pose dessous. */
  inset?: number;
  letter: DoorLetter;
  wait?: number;
}) {
  const scale = width / SLOT_PHOTO.width;
  const rail = railHeight(width);
  const panel = Math.max(0, height - rail);
  // Le panneau photographié le plus proche de cette forme : ses moulures ne s'étirent pas.
  const shape = panel / width;
  const source = shape < 0.68 ? PANELS.low : shape < 1.3 ? PANELS.square : PANELS.tall;
  const size = Math.min(24, Math.max(11, width * 0.08));
  return (
    <View aria-hidden style={[styles.door, { width, height }]}>
      <Image
        source={source}
        fadeDuration={0}
        resizeMode="stretch"
        style={{ width, height: panel }}
      />
      <View style={[styles.plateBox, { width, height: panel, paddingTop: inset }]}>
        <View
          style={[
            styles.plate,
            {
              maxWidth: width * 0.8,
              paddingHorizontal: size * 0.95,
              paddingVertical: size * 0.36,
              borderRadius: size * 0.24,
            },
          ]}
        >
          <View style={[styles.brass, { borderRadius: size * 0.24 }]}>
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id="laiton" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#d9ab54" />
                  <Stop offset="0.3" stopColor="#b98333" />
                  <Stop offset="0.66" stopColor="#9a6a22" />
                  <Stop offset="1" stopColor="#c39443" />
                </LinearGradient>
                <LinearGradient id="eclat" x1="0" y1="0" x2="1" y2="0.12">
                  <Stop offset="0.3" stopColor="#ffe296" stopOpacity="0" />
                  <Stop offset="0.46" stopColor="#ffe296" stopOpacity="0.55" />
                  <Stop offset="0.64" stopColor="#ffe296" stopOpacity="0" />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#laiton)" />
              <Rect width="100%" height="100%" fill="url(#eclat)" />
            </Svg>
          </View>
          {[styles.screwLeft, styles.screwRight].map((side, i) => (
            <View
              key={i}
              style={[
                styles.screw,
                side,
                { width: size * 0.3, height: size * 0.3, marginTop: -size * 0.15 },
              ]}
            />
          ))}
          <Text
            numberOfLines={1}
            allowFontScaling={false}
            style={[styles.plateText, { fontSize: size, lineHeight: size * 1.18 }]}
          >
            {name}
          </Text>
        </View>
      </View>
      <View style={[styles.rail, { top: panel - 1, width, height: rail + 1 }]}>
        <Image
          source={SLOT}
          fadeDuration={0}
          style={[
            styles.layer,
            {
              left: 0,
              top: -SLOT_PHOTO.rail * scale,
              width,
              height: SLOT_PHOTO.height * scale,
            },
          ]}
        />
      </View>
      {letter === "hidden" ? null : (
        <SlotLetter
          scale={scale}
          top={panel - 1 - SLOT_PHOTO.rail * scale}
          letter={letter}
          wait={wait}
        />
      )}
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
  rail: { position: "absolute", left: 0, overflow: "hidden" },
  plateBox: {
    position: "absolute",
    top: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  plate: { boxShadow: "0 1px 0 #6a4a14, 0 5px 10px rgba(3, 12, 34, 0.55)", overflow: "visible" },
  brass: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden" },
  plateText: {
    fontFamily: theme.font.display,
    letterSpacing: -0.2,
    color: "#221403",
    textAlign: "center",
  },
  screw: {
    position: "absolute",
    top: "50%",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#54370c",
    backgroundColor: "#f0cf86",
  },
  screwLeft: { left: 5 },
  screwRight: { right: 5 },
});
