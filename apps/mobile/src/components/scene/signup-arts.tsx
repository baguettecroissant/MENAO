import type { ArtisanSignupDraft } from "@menao/core";
import { useEffect, useState, type ReactNode } from "react";
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { theme } from "@/ui/theme";
import { BagArt, KeyArt, KeyFob, MailArt } from "./door-arts";
import { SHEET_ROUND, type SceneBox } from "./scene-screen";

/**
 * L'arrivée de l'artisan, comme sur le site (F-348, F-444) : sa sacoche devant la porte bleue, ses
 * outils à la tringle, sa plaque de laiton, sa carte et le compas, la clé, le courrier. Une photo par
 * étape, qui se fond dans la suivante. Les repères sont en parts de la photo entière (2 × 3).
 */
export type SignupScene = "bag" | "tools" | "plate" | "map" | "key" | "letter";

/** Photo claire d'un bord à l'autre : l'heure et la batterie restent en sombre, sans voile. */
export const isSunny = (scene: SignupScene) => scene === "map";

/** Hauteur visible de la photo sous l'heure : la plaque entière tient, quel que soit l'écran. */
export const signupStrip = (width: number) => Math.round(Math.min(300, Math.max(148, width * 0.4)));

/** Rangée du retour et de « Besoin d'aide ? », sous l'heure. */
const BAR = 48;

const RACK: ImageSourcePropType = require("../../../assets/scene/door-rack.webp");
const PLATE: ImageSourcePropType = require("../../../assets/scene/door-plate.webp");
const MAP: ImageSourcePropType = require("../../../assets/scene/door-map.webp");

/** Part de la hauteur de la photo entière gardée dans l'appli. */
const CUT = { rack: 0.14, plate: 0.12, map: 0.08 } as const;
const KEPT = 0.6;

export function SignupArt({
  box,
  scene,
  draft,
}: {
  box: SceneBox;
  scene: SignupScene;
  /** Choix de l'artisan : ses outils, sa plaque et son cercle les reprennent. */
  draft: ArtisanSignupDraft;
}) {
  // La photo d'avant reste dessous le temps du fondu.
  const [stack, setStack] = useState([{ id: 0, scene }]);
  const top = stack[stack.length - 1];
  if (top && top.scene !== scene) setStack([top, { id: top.id + 1, scene }]);
  return (
    <View style={[styles.door, { width: box.width, height: box.height }]}>
      {stack.map((layer) => (
        <Layer key={layer.id} first={layer.id === 0}>
          <Scene box={box} scene={layer.scene} draft={draft} />
        </Layer>
      ))}
    </View>
  );
}

/** La photo arrive en fondu et se pose, un rien plus grande au départ. */
function Layer({ first, children }: { first: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const settled = useSharedValue(reduced || first ? 1 : 0);
  useEffect(() => {
    settled.set(withTiming(1, { duration: 1800, easing: Easing.out(Easing.exp) }));
  }, [settled]);
  const settle = useAnimatedStyle(() => ({ transform: [{ scale: 1.07 - 0.07 * settled.get() }] }));
  return (
    <Animated.View entering={first ? undefined : FadeIn.duration(560)} style={styles.fill}>
      <Animated.View style={[styles.fill, settle]}>{children}</Animated.View>
    </Animated.View>
  );
}

function Scene({
  box,
  scene,
  draft,
}: {
  box: SceneBox;
  scene: SignupScene;
  draft: ArtisanSignupDraft;
}) {
  switch (scene) {
    case "bag":
      return <BagArt box={box} />;
    case "tools":
      return <ToolsArt box={box} codes={draft.tradeCodes} />;
    case "plate":
      return <PlateArt box={box} name={draft.company?.name ?? null} />;
    case "map":
      return <MapArt box={box} beat={`${draft.zoneMode} ${draft.radiusKm}`} />;
    case "key":
      return (
        <>
          <KeyArt box={box} />
          <KeyFob box={box} />
        </>
      );
    case "letter":
      return <MailArt box={box} letter="out" />;
  }
}

/** Haut de la photo entière pour que sa ligne `line` tombe à la hauteur `at` de l'écran. */
const photoTop = (box: SceneBox, line: number, at: number) => at - line * 1.5 * box.width;

function Photo({
  box,
  source,
  top,
  cut,
}: {
  box: SceneBox;
  source: ImageSourcePropType;
  top: number;
  cut: number;
}) {
  const full = 1.5 * box.width;
  return (
    <Image
      source={source}
      fadeDuration={0}
      style={[
        styles.layer,
        { left: 0, top: top + cut * full, width: box.width, height: KEPT * full },
      ]}
    />
  );
}

/* ---------- La tringle à outils ---------- */

/** Place de chaque outil, en parts de la largeur ; `pivot` : son crochet, en parts de l'outil. */
const TOOLS: { source: ImageSourcePropType; left: number; width: number; pivot: number }[] = [
  {
    source: require("../../../assets/scene/rack-tool-1.webp"),
    left: 0.0654,
    width: 0.1362,
    pivot: 0.523,
  },
  {
    source: require("../../../assets/scene/rack-tool-2.webp"),
    left: 0.1606,
    width: 0.1455,
    pivot: 0.661,
  },
  {
    source: require("../../../assets/scene/rack-tool-3.webp"),
    left: 0.2725,
    width: 0.1724,
    pivot: 0.612,
  },
  {
    source: require("../../../assets/scene/rack-tool-4.webp"),
    left: 0.4092,
    width: 0.1416,
    pivot: 0.655,
  },
  {
    source: require("../../../assets/scene/rack-tool-5.webp"),
    left: 0.5176,
    width: 0.166,
    pivot: 0.659,
  },
  {
    source: require("../../../assets/scene/rack-tool-6.webp"),
    left: 0.6387,
    width: 0.1709,
    pivot: 0.646,
  },
  {
    source: require("../../../assets/scene/rack-tool-7.webp"),
    left: 0.7549,
    width: 0.2104,
    pivot: 0.561,
  },
];

/** L'outil de chaque métier, puis un autre si le premier est déjà pris. */
const TOOL_OF: Record<string, readonly number[]> = {
  electricien: [3, 1],
  plombier: [1, 3],
  macon: [0, 6],
  climaticien: [1, 3],
  peintre: [2, 5],
  plaquiste: [4, 0],
  carreleur: [5, 0],
  menuisier: [4, 6],
  couvreur: [6, 4],
  etancheur: [2, 0],
  facadier: [0, 5],
  serrurier: [3, 1],
  terrassier: [6, 0],
  paysagiste: [4, 6],
};

/** Un métier choisi prend son outil : il se balance, les autres passent dans l'ombre. */
function ToolsArt({ box, codes }: { box: SceneBox; codes: readonly string[] }) {
  const taken = new Set<number>();
  for (const code of codes) {
    const free = [...(TOOL_OF[code] ?? []), 0, 1, 2, 3, 4, 5, 6].find((tool) => !taken.has(tool));
    if (free !== undefined) taken.add(free);
  }
  const top = photoTop(box, 0.385, box.inset + BAR + 4);
  return (
    <>
      <Photo box={box} source={RACK} top={top} cut={CUT.rack} />
      {TOOLS.map((tool, i) => (
        <Tool
          key={i}
          index={i}
          source={tool.source}
          left={tool.left * box.width}
          top={top + 0.4401 * 1.5 * box.width}
          width={tool.width * box.width}
          height={0.25111 * 1.5 * box.width}
          pivot={tool.pivot}
          taken={taken.has(i)}
          dimmed={taken.size > 0 && !taken.has(i)}
        />
      ))}
    </>
  );
}

function Tool({
  index,
  source,
  left,
  top,
  width,
  height,
  pivot,
  taken,
  dimmed,
}: {
  index: number;
  source: ImageSourcePropType;
  left: number;
  top: number;
  width: number;
  height: number;
  pivot: number;
  taken: boolean;
  dimmed: boolean;
}) {
  const reduced = useReducedMotion();
  const time = useSharedValue(1);
  const shade = useSharedValue(0);
  const far = (taken ? 11 : 6) * (index % 2 ? -1 : 1);
  useEffect(() => {
    if (reduced) return;
    time.set(0);
    time.set(
      withDelay(
        taken ? 0 : 70 * index,
        withTiming(1, { duration: taken ? 3200 : 3600, easing: Easing.linear }),
      ),
    );
  }, [index, taken, reduced, time]);
  useEffect(() => {
    shade.set(withTiming(dimmed ? 0.42 : 0, { duration: 360 }));
  }, [dimmed, shade]);
  const swing = useAnimatedStyle(() => {
    const t = time.get();
    const angle = far * Math.exp(-2.6 * t) * Math.sin(t * 2.9 * 2 * Math.PI) * (1 - t);
    return { transform: [{ rotate: `${angle}deg` }] };
  });
  const dark = useAnimatedStyle(() => ({ opacity: shade.get() }));
  return (
    <Animated.View
      style={[
        styles.layer,
        // Le crochet, un peu au-dessus du haut de l'image.
        { left, top, width, height, transformOrigin: [pivot * width, -0.067 * height, 0] },
        swing,
      ]}
    >
      <Image source={source} fadeDuration={0} style={styles.whole} />
      <Animated.Image
        source={source}
        fadeDuration={0}
        tintColor="#04122e"
        style={[styles.whole, dark]}
      />
    </Animated.View>
  );
}

/* ---------- La plaque ---------- */

/** Le nom de l'entreprise, gravé dans le laiton : sur deux lignes s'il est long. */
function PlateArt({ box, name }: { box: SceneBox; name: string | null }) {
  const top = photoTop(box, 0.385, box.inset + BAR + 6);
  const width = 0.653 * box.width;
  const height = 0.162 * 1.5 * box.width;
  return (
    <>
      <Photo box={box} source={PLATE} top={top} cut={CUT.plate} />
      <View
        style={[
          styles.layer,
          styles.plate,
          { left: 0.101 * box.width, top: top + 0.3895 * 1.5 * box.width, width, height },
        ]}
      >
        {name ? <Engraving key={name} name={name} width={width} height={height} /> : null}
      </View>
    </>
  );
}

function Engraving({ name, width, height }: { name: string; width: number; height: number }) {
  const reduced = useReducedMotion();
  const cut = useSharedValue(reduced ? 1 : 0);
  const glint = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    cut.set(withDelay(200, withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.quad) })));
    glint.set(withDelay(950, withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) })));
  }, [cut, glint, reduced]);
  const wipe = useAnimatedStyle(() => ({ width: width * cut.get() }));
  const shine = useAnimatedStyle(() => ({
    transform: [{ translateX: width * (1.5 * glint.get() - 0.4) }, { skewX: "-22deg" }],
  }));
  const long = name.length > 19;
  const words = Math.max(...name.split(/\s+/).map((word) => word.length));
  const signs = long ? Math.max(words, Math.ceil(name.length / 2) + 3) : name.length;
  const size = Math.min((long ? 0.25 : 0.31) * height, (0.86 * width) / (signs * 0.72));
  return (
    <>
      <Animated.View style={[styles.wipe, wipe]}>
        <View style={[styles.engraved, { width, height, paddingHorizontal: 0.06 * width }]}>
          <Text
            numberOfLines={long ? 2 : 1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            maxFontSizeMultiplier={1}
            style={[
              styles.name,
              {
                fontSize: size,
                lineHeight: size * 1.14,
                textShadowOffset: { width: 0, height: Math.max(0.6, size * 0.035) },
              },
            ]}
          >
            {name}
          </Text>
        </View>
      </Animated.View>
      <Animated.View style={[styles.layer, { top: 0, left: 0 }, shine]}>
        <Svg width={0.3 * width} height={height}>
          <Defs>
            <LinearGradient id="reflet" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#fff6d6" stopOpacity="0" />
              <Stop offset="0.5" stopColor="#fff6d6" stopOpacity="0.55" />
              <Stop offset="1" stopColor="#fff6d6" stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect width={0.3 * width} height={height} fill="url(#reflet)" />
        </Svg>
      </Animated.View>
    </>
  );
}

/* ---------- Le cercle au compas ---------- */

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** Le trait part de la mine rouge et y revient ; la main en cache un bout. Degrés, depuis le haut. */
const ARCS = [
  { from: 123, sweep: 268, start: 0, end: 0.8 },
  { from: 57, sweep: 66, start: 0.8, end: 1 },
] as const;

function MapArt({ box, beat }: { box: SceneBox; beat: string }) {
  const visible = box.height - SHEET_ROUND - box.inset;
  const top = photoTop(box, 0.4414, box.inset + visible * 0.64);
  const radius = 0.335 * box.width;
  const size = radius * 2 + 8;
  return (
    <>
      <Photo box={box} source={MAP} top={top} cut={CUT.map} />
      <Svg
        key={beat}
        width={size}
        height={size}
        style={[
          styles.layer,
          { left: 0.4136 * box.width - size / 2, top: top + 0.6625 * box.width - size / 2 },
        ]}
      >
        {ARCS.map((arc) => (
          <Arc key={arc.from} arc={arc} radius={radius} center={size / 2} />
        ))}
      </Svg>
    </>
  );
}

function Arc({
  arc,
  radius,
  center,
}: {
  arc: (typeof ARCS)[number];
  radius: number;
  center: number;
}) {
  const reduced = useReducedMotion();
  const drawn = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced)
      drawn.set(
        withDelay(350, withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) })),
      );
  }, [drawn, reduced]);
  const length = (arc.sweep * Math.PI * radius) / 180;
  const { start, end } = arc;
  const line = useAnimatedProps(() => {
    const part = Math.min(1, Math.max(0, (drawn.get() - start) / (end - start)));
    return { strokeDashoffset: length * (1 - part), opacity: part > 0.001 ? 0.82 : 0 };
  });
  const point = (degrees: number) => {
    const angle = (degrees * Math.PI) / 180;
    return `${center + radius * Math.sin(angle)} ${center - radius * Math.cos(angle)}`;
  };
  return (
    <AnimatedPath
      d={`M${point(arc.from)}A${radius} ${radius} 0 ${arc.sweep > 180 ? 1 : 0} 1 ${point(arc.from + arc.sweep)}`}
      fill="none"
      stroke="#c63421"
      strokeWidth={1.5}
      strokeDasharray={[length, length]}
      animatedProps={line}
    />
  );
}

const styles = StyleSheet.create({
  door: { overflow: "hidden", backgroundColor: "#0a305c" },
  layer: { position: "absolute" },
  fill: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  whole: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  plate: { overflow: "hidden", borderRadius: 4 },
  wipe: { position: "absolute", top: 0, left: 0, bottom: 0, overflow: "hidden" },
  engraved: { alignItems: "center", justifyContent: "center" },
  name: {
    fontFamily: theme.font.display,
    letterSpacing: 0.3,
    textAlign: "center",
    color: "#452c05",
    textShadowColor: "rgba(255, 236, 178, 0.85)",
    textShadowRadius: 0.1,
  },
});
