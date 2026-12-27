import { highlightParts } from "@menao/core";
import { StatusBar } from "expo-status-bar";
import { Siren } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type TextProps,
  type ViewInstance,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { LinearFill } from "@/components/client-space-kit";
import { Logo } from "@/components/logo";
import { fr } from "@/i18n/fr";
import { PencilHand, type Box } from "@/lib/pencil-hand";
import { SCRIBBLE, TICK, UNDERLINE, type Stroke } from "@/lib/pencil-strokes";
import { useReduceMotion } from "@/lib/reduce-motion";
import { theme } from "@/ui/theme";

const { font } = theme;
const t = fr.search;
const a = fr.search.analysis;

const WOOD = require("../../assets/scene/analysis-wood.webp");
const HAND = require("../../assets/scene/analysis-hand.webp");
const HAND_SHADE = require("../../assets/scene/analysis-hand-shade.webp");
const PENCIL = "#2746c9";

/** Rythme des étapes (sans animation) et des « Le saviez-vous ? » (millisecondes). */
const STEP_MS = 1500;
const FACT_MS = 4500;
/** Lignes de la description visibles sur la feuille. */
const LINES = 4;
const VIEWS = { underline: [100, 10], tick: [24, 22], scribble: [150, 26] } as const;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Ce qui a déjà été compris pendant la saisie (ADR 0179), repris sans attendre l'analyse. */
export type AnalysisUnderstanding = {
  trade: string | null;
  city: string | null;
  timing: string | null;
  /** Pièce et surface : soulignées dans la description quand elles y sont. */
  room?: string | null;
  surface?: string | null;
};

/** Un endroit où la main travaille : sa place, et ce qui y est déjà tracé (0 à 1). */
type Spot = { view: RefObject<ViewInstance | null>; done: SharedValue<number> };
/** Tout ce que la main trouvera sur la table ; chaque élément s'y inscrit en se posant. */
type Desk = {
  words: Map<number, Box>;
  marks: Map<number, Spot & { urgent: boolean }>;
  values: Map<string, Spot & { stamp: boolean }>;
  ticks: Map<number, Spot>;
  scribble: Map<number, Spot>;
};
const emptyDesk = (): Desk => ({
  words: new Map(),
  marks: new Map(),
  values: new Map(),
  ticks: new Map(),
  scribble: new Map(),
});

const boxOf = (view: RefObject<ViewInstance | null>) =>
  new Promise<Box | null>((resolve) => {
    if (!view.current) return resolve(null);
    view.current.measureInWindow((left, top, width, height) =>
      resolve(width > 0 ? { left, top, width, height } : null),
    );
  });

/** Inscrit un élément sur la table tant qu'il est affiché. */
function useSpot<K, S extends Spot>(list: Map<K, S>, key: K, spot: S) {
  useEffect(() => {
    list.set(key, spot);
    return () => {
      list.delete(key);
    };
  });
}

/** Texte de la table : il suit la taille de l'écran, l'agrandissement du téléphone reste mesuré. */
function T(props: TextProps) {
  return <Text maxFontSizeMultiplier={1.15} {...props} />;
}

/** Un trait de crayon qui s'allonge avec la main. */
function PencilLine({
  stroke,
  view,
  width,
  done,
}: {
  stroke: Stroke;
  view: readonly [number, number];
  width: number;
  done: SharedValue<number>;
}) {
  const props = useAnimatedProps(() => ({
    strokeDashoffset: stroke.length * 1.02 * (1 - done.get()),
    strokeOpacity: done.get() > 0 ? 1 : 0,
  }));
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${view[0]} ${view[1]}`}
      preserveAspectRatio="none"
      style={styles.overflow}
    >
      <AnimatedPath
        d={stroke.d}
        fill="none"
        stroke={PENCIL}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={[stroke.length * 1.02, stroke.length * 2]}
        animatedProps={props}
      />
    </Svg>
  );
}

/** Un mot reconnu : souligné au crayon ; ceux qui disent l'urgence, passés au feutre rouge. */
function Mark({
  desk,
  id,
  text,
  urgent,
  moving,
  s,
}: {
  desk: Desk;
  id: number;
  text: string;
  urgent: boolean;
  moving: boolean;
  s: Sheet;
}) {
  const view = useRef<ViewInstance>(null);
  const done = useSharedValue(moving ? 0 : 1);
  useSpot(desk.marks, id, { view, done, urgent });
  const felt = useAnimatedStyle(() => ({ width: `${done.get() * 100}%` }));
  return (
    <View ref={view} collapsable={false} style={styles.shrink}>
      {urgent ? <Animated.View style={[styles.felt, felt]} /> : null}
      <T style={[s.word, styles.bold, urgent && styles.urgentWord]}>{text}</T>
      {urgent ? null : (
        <View style={s.underline}>
          <PencilLine stroke={UNDERLINE} view={VIEWS.underline} width={2.4} done={done} />
        </View>
      )}
    </View>
  );
}

/** Une valeur de la fiche, écrite au crayon ; « Urgent » est un coup de tampon rouge. */
function Value({
  desk,
  id,
  text,
  stamp,
  moving,
  s,
}: {
  desk: Desk;
  id: string;
  text: string;
  stamp: boolean;
  moving: boolean;
  s: Sheet;
}) {
  const view = useRef<ViewInstance>(null);
  const done = useSharedValue(moving ? 0 : 1);
  const [width, setWidth] = useState(0);
  useSpot(desk.values, id, { view, done, stamp });
  const written = useAnimatedStyle(() => ({ width: done.get() > 0 ? width * done.get() + 1 : 0 }));
  const stamped = useAnimatedStyle(() => ({
    opacity: Math.min(1, done.get() * 2),
    transform: [
      { scale: interpolate(done.get(), [0, 1], [1.9, 1]) },
      { rotate: `${interpolate(done.get(), [0, 1], [-12, -3])}deg` },
    ],
  }));
  if (stamp)
    return (
      <View ref={view} collapsable={false}>
        <Animated.View style={[s.stamp, stamped]}>
          <T style={s.stampText}>{text}</T>
        </Animated.View>
      </View>
    );
  return (
    <View
      ref={view}
      collapsable={false}
      style={styles.shrink}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {/* Le texte entier garde la place ; celui qui s'écrit se découvre par-dessus. */}
      <T numberOfLines={1} style={[s.value, styles.hidden]}>
        {text}
      </T>
      <Animated.View aria-hidden style={[styles.writing, written]}>
        <T numberOfLines={1} style={[s.value, { width: width + 1 }]}>
          {text}
        </T>
      </Animated.View>
    </View>
  );
}

/** Case d'une étape : cochée au crayon ; celle en cours attend. */
function Tick({
  desk,
  id,
  state,
  moving,
  s,
}: {
  desk: Desk;
  id: number;
  state: "done" | "active" | "todo";
  moving: boolean;
  s: Sheet;
}) {
  const view = useRef<ViewInstance>(null);
  const done = useSharedValue(0);
  const wait = useSharedValue(0.25);
  useSpot(desk.ticks, id, { view, done });
  useEffect(() => {
    if (!moving && state === "done") done.set(1);
  }, [done, moving, state]);
  useEffect(() => {
    if (moving) wait.set(withRepeat(withTiming(0.75, { duration: 1200 }), -1, true));
  }, [moving, wait]);
  const waiting = useAnimatedStyle(() => ({ opacity: wait.get() }));
  return (
    <View aria-hidden style={s.box}>
      {state === "active" ? <Animated.View style={[s.boxWait, waiting]} /> : null}
      <View ref={view} collapsable={false} style={s.tick}>
        <PencilLine stroke={TICK} view={VIEWS.tick} width={3.1} done={done} />
      </View>
    </View>
  );
}

/** Un mot de l'écriture illisible, tant que la réponse n'est pas là. */
function Scribble({ desk, id, stroke }: { desk: Desk; id: number; stroke: Stroke }) {
  const view = useRef<ViewInstance>(null);
  const done = useSharedValue(0);
  useSpot(desk.scribble, id, { view, done });
  return (
    <View ref={view} collapsable={false} style={StyleSheet.absoluteFill}>
      <PencilLine stroke={stroke} view={VIEWS.scribble} width={1.15} done={done} />
    </View>
  );
}

/** Une feuille posée sur la table, un peu de travers. */
function Paper({
  angle,
  delay,
  kraft = false,
  moving,
  style,
  children,
}: {
  angle: string;
  delay: number;
  /** Carton brun du « Le saviez-vous ? ». */
  kraft?: boolean;
  moving: boolean;
  style: object;
  children: ReactNode;
}) {
  return (
    <Animated.View entering={moving ? FadeInDown.duration(600).delay(delay) : undefined}>
      <View style={[styles.paper, { transform: [{ rotate: angle }] }]}>
        <LinearFill
          diagonal
          style={styles.paperFill}
          stops={
            kraft
              ? [
                  [0, "#e2bd8a"],
                  [1, "#d3a769"],
                ]
              : [
                  [0, "#fffdf5"],
                  [0.55, "#fbf5e6"],
                  [1, "#f4ebd6"],
                ]
          }
        />
        <View style={style}>{children}</View>
      </View>
    </Animated.View>
  );
}

/** Mots de la description, regroupés pour passer à la ligne sans détacher la ponctuation. */
type Segment = { text: string; tone: "urgent" | "info" | null };
function chunksOf(parts: readonly Segment[]): Segment[][] {
  const chunks: Segment[][] = [[]];
  for (const part of parts) {
    if (part.tone) {
      chunks.at(-1)?.push(part);
      continue;
    }
    part.text.split(/\s+/).forEach((word, i) => {
      if (i > 0) chunks.push([]);
      if (word) chunks.at(-1)?.push({ text: word, tone: null });
    });
  }
  return chunks.filter((chunk) => chunk.length > 0);
}

/**
 * Écran « Analyse de votre projet en cours » (F-05), le même que sur le site (F-348, F-444) : la
 * table d'un artisan vue de dessus. Une main relit la description, souligne ce qu'elle reconnaît,
 * remplit la fiche et coche les étapes ; elle écrit encore quand la réponse arrive. Quand le
 * téléphone demande moins de mouvement : la fiche est remplie, les étapes se cochent seules.
 */
export function AnalysisScreen({
  photos = false,
  text = "",
  understood = null,
  urgent = false,
  urgencyExcerpt = null,
  shots = [],
}: {
  /** L'analyse est terminée, les photos du projet partent. */
  photos?: boolean;
  /** Description saisie, relue à l'écran avec les mots repérés. */
  text?: string;
  understood?: AnalysisUnderstanding | null;
  urgent?: boolean;
  /** Mots de la description qui disent l'urgence. */
  urgencyExcerpt?: string | null;
  /** Photos jointes à la demande, posées sur la table. */
  shots?: readonly string[];
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const moving = !useReduceMotion();
  const em = Math.max(13, Math.min(17, width * 0.041, height * 0.0202));
  const s = useMemo(() => sheet(em), [em]);
  const [desk] = useState(emptyDesk);
  const [step, setStep] = useState(0);
  const [fact, setFact] = useState(0);
  const wordsView = useRef<ViewInstance>(null);
  const x = useSharedValue(width * 1.25);
  const y = useSharedValue(height * 1.3);
  const lift = useSharedValue(1);
  const tilt = useSharedValue(0);
  const page = useSharedValue(1);

  useEffect(() => {
    const facts = setInterval(() => setFact((i) => (i + 1) % a.facts.length), FACT_MS);
    return () => clearInterval(facts);
  }, []);
  useEffect(() => {
    if (moving) return;
    const steps = setInterval(() => setStep((i) => Math.min(i + 1, a.steps.length - 1)), STEP_MS);
    return () => clearInterval(steps);
  }, [moving]);

  // La main : lecture, fiche, étapes, puis elle écrit jusqu'à la réponse.
  useEffect(() => {
    if (!moving) return;
    const hand = new PencilHand({ x, y, lift, tilt }, width, height);
    const check = async (n: number) => {
      const tick = desk.ticks.get(n);
      const box = tick && tick.done.get() < 1 ? await boxOf(tick.view) : null;
      if (tick && box) await hand.trace(TICK, box, VIEWS.tick, tick.done, 210);
      setStep(n + 1);
    };
    const fill = async (row: string) => {
      const value = desk.values.get(row);
      const box = value ? await boxOf(value.view) : null;
      if (!value || !box) return;
      if (!value.stamp) return hand.write(box, value.done);
      await hand.go({ x: box.left + box.width + 6, y: box.top + box.height * 0.6 });
      value.done.set(withSpring(1, { damping: 14, stiffness: 220 }));
    };
    const read = async () => {
      const sheetBox = await boxOf(wordsView);
      if (!sheetBox || desk.words.size === 0) return hand.wait(600);
      const lines: { left: number; right: number; y: number; middle: number }[] = [];
      for (const word of desk.words.values()) {
        if (word.top + word.height > sheetBox.height + 2) continue;
        const middle = sheetBox.top + word.top + word.height / 2;
        const left = sheetBox.left + word.left;
        const line = lines.find((l) => Math.abs(l.middle - middle) < word.height * 0.45);
        if (line) {
          line.left = Math.min(line.left, left);
          line.right = Math.max(line.right, left + word.width);
        } else {
          lines.push({
            left,
            right: left + word.width,
            y: middle + word.height * 0.36,
            middle,
          });
        }
      }
      lines.sort((p, q) => p.y - q.y);
      const marks = await Promise.all(
        [...desk.marks.values()].map(async (mark) => ({ mark, box: await boxOf(mark.view) })),
      );
      // Texte court ou long, la lecture dure à peu près autant.
      const pace = Math.min(0.7, 850 / lines.reduce((sum, l) => sum + l.right - l.left, 1));
      for (const line of lines) {
        let from = line.left;
        await hand.go({ x: from, y: line.y }, line === lines[0] ? undefined : 130);
        for (const { mark, box } of marks) {
          if (!box || Math.abs(box.top + box.height / 2 - line.middle) > box.height / 2) continue;
          await hand.follow({ x: from, y: line.y }, { x: box.left, y: line.y }, pace);
          if (mark.urgent) mark.done.set(withTiming(1, { duration: 350 }));
          else {
            const under = { ...box, top: box.top + box.height * 0.8, height: em * 0.5 };
            await hand.trace(UNDERLINE, under, VIEWS.underline, mark.done, 170);
          }
          from = box.left + box.width;
        }
        await hand.follow({ x: from, y: line.y }, { x: line.right, y: line.y }, pace);
      }
    };
    const work = async () => {
      hand.hide();
      await hand.wait(650);
      await read();
      await check(0);
      await fill("trade");
      await check(1);
      await fill("place");
      await fill("timing");
      await check(2);
      for (;;) {
        for (const [n, word] of desk.scribble) {
          const box = await boxOf(word.view);
          const stroke = SCRIBBLE[n];
          if (!box || !stroke) return;
          await hand.trace(stroke, box, VIEWS.scribble, word.done, 90 + stroke.length * 4.6);
        }
        await hand.wait(300);
        page.set(withTiming(0, { duration: 280 }));
        await hand.wait(320);
        for (const word of desk.scribble.values()) word.done.set(0);
        page.set(1);
        if (desk.scribble.size === 0) return;
      }
    };
    // Analyse terminée, les photos partent : la fiche est complète, la main finit de cocher.
    const finish = async () => {
      for (const { done } of [...desk.values.values(), ...desk.marks.values()]) done.set(1);
      for (let n = 0; n < a.steps.length; n++) await check(n);
      await hand.leave();
    };
    void (photos ? finish() : work());
    return () => hand.stop();
  }, [desk, em, height, lift, moving, page, photos, tilt, width, x, y]);

  const labels = photos ? [...a.steps, a.photosStep] : a.steps;
  const current = photos ? labels.length - 1 : step;
  const quote = text.trim();
  const chunks = useMemo(
    () =>
      chunksOf(
        highlightParts(quote, [
          { term: urgent ? urgencyExcerpt : null, tone: "urgent" as const },
          ...[
            understood?.trade,
            ...(understood?.trade?.split("/") ?? []),
            understood?.city,
            understood?.room,
            understood?.surface,
          ].map((term) => ({ term, tone: "info" as const })),
        ]),
      ),
    [
      quote,
      understood?.city,
      understood?.room,
      understood?.surface,
      understood?.trade,
      urgencyExcerpt,
      urgent,
    ],
  );
  const timing = urgent ? t.urgency.button : (understood?.timing ?? null);
  const rows = [
    { key: "trade", label: a.understood.trade, value: understood?.trade },
    { key: "place", label: a.understood.place, value: understood?.city },
    { key: "timing", label: a.understood.timing, value: timing },
  ].filter((row): row is typeof row & { value: string } => Boolean(row.value));

  const handWidth = Math.max(20 * em, 0.56 * height);
  const handStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() - handWidth * 0.0259 },
      { translateY: y.get() - handWidth * 0.0415 },
      { rotate: `${tilt.get()}deg` },
      { scale: 1 + lift.get() * 0.03 },
    ],
  }));
  const shadeStyle = useAnimatedStyle(() => ({
    opacity: 1 - lift.get() * 0.4,
    transform: [
      { translateX: lift.get() * 0.026 * handWidth },
      { translateY: lift.get() * 0.036 * handWidth },
    ],
  }));
  const pageStyle = useAnimatedStyle(() => ({ opacity: page.get() }));

  return (
    <View style={styles.scene}>
      <StatusBar style="light" />
      <Image source={WOOD} fadeDuration={0} resizeMode="cover" style={styles.wood} />
      {/* Le haut de la table reste dans l'ombre : le titre s'y lit. */}
      <LinearFill
        style={StyleSheet.absoluteFill}
        stops={[
          [0, "#260f02", 0.72],
          [0.22, "#260f02", 0.4],
          [0.44, "#260f02", 0],
        ]}
      />
      <ScrollView
        contentContainerStyle={[
          s.table,
          { paddingTop: insets.top + em * 0.75, paddingBottom: insets.bottom + em * 0.75 },
        ]}
      >
        <View style={[s.head, shots.length > 0 && { paddingRight: em * 5.5 }]}>
          <T aria-live="polite" role="heading" style={s.title}>
            {photos ? t.uploadingPhotos : t.analyzing}
          </T>
          {urgent ? (
            <View style={s.urgent}>
              <Siren size={em * 1.2} color="#ffffff" />
              <T style={s.urgentText}>{t.urgency.searching}</T>
            </View>
          ) : null}
          <View aria-hidden style={s.shots}>
            {shots.slice(0, 3).map((uri, i) => (
              <Image
                key={uri}
                source={{ uri }}
                style={[
                  s.shot,
                  i > 0 && { marginLeft: em * -2.75 },
                  { transform: [{ rotate: ["5deg", "-6deg", "11deg"][i] ?? "0deg" }] },
                ]}
              />
            ))}
          </View>
        </View>

        <Paper angle="-0.7deg" delay={0} moving={moving} style={s.sheet}>
          <View aria-hidden style={s.brand}>
            <Logo size={em * 1.1} />
          </View>
          {quote ? (
            <>
              <T style={s.label}>{a.yourText.toUpperCase()}</T>
              <View ref={wordsView} accessible aria-label={quote} style={s.words}>
                {chunks.map((chunk, i) => (
                  <View
                    key={i}
                    style={styles.chunk}
                    onLayout={(e) => {
                      const box = e.nativeEvent.layout;
                      desk.words.set(i, {
                        left: box.x,
                        top: box.y,
                        width: box.width,
                        height: box.height,
                      });
                    }}
                  >
                    {chunk.map((part, j) =>
                      part.tone ? (
                        <Mark
                          key={j}
                          desk={desk}
                          id={i * 10 + j}
                          text={part.text}
                          urgent={part.tone === "urgent"}
                          moving={moving}
                          s={s}
                        />
                      ) : (
                        <T key={j} style={s.word}>
                          {part.text}
                        </T>
                      ),
                    )}
                  </View>
                ))}
              </View>
            </>
          ) : null}
          <T style={s.label}>{a.understoodTitle.toUpperCase()}</T>
          {rows.map(({ key, label, value }) => (
            <View key={key} style={s.row}>
              <T style={s.rowLabel}>{label}</T>
              <Value
                desk={desk}
                id={key}
                text={value}
                stamp={key === "timing" && urgent}
                moving={moving}
                s={s}
              />
            </View>
          ))}
          <View aria-hidden style={[s.row, s.pending, photos && styles.hidden]}>
            <T style={s.rowLabel}>{a.pending}</T>
            {moving && !photos ? (
              <Animated.View style={[s.scribble, pageStyle]}>
                {SCRIBBLE.map((stroke, n) => (
                  <Scribble key={n} desk={desk} id={n} stroke={stroke} />
                ))}
              </Animated.View>
            ) : null}
          </View>
        </Paper>

        <Paper angle="0.6deg" delay={100} moving={moving} style={s.list}>
          {labels.map((label, i) => {
            const state = i < current ? "done" : i === current ? "active" : "todo";
            return (
              <View key={label} style={[s.step, i > 0 && styles.stepLine]}>
                <Tick desk={desk} id={i} state={state} moving={moving} s={s} />
                <T
                  style={[
                    s.stepLabel,
                    state !== "todo" && styles.ink,
                    state === "active" && styles.bold,
                  ]}
                >
                  {label}
                </T>
              </View>
            );
          })}
        </Paper>

        <Paper kraft angle="-0.5deg" delay={200} moving={moving} style={s.fact}>
          <T style={[s.label, styles.kraftLabel]}>{a.factsTitle.toUpperCase()}</T>
          <Animated.View key={fact} entering={moving ? FadeIn.duration(400) : undefined}>
            <T style={s.factText}>{a.facts[fact]}</T>
          </Animated.View>
        </Paper>
      </ScrollView>
      {moving ? (
        <Animated.View
          aria-hidden
          pointerEvents="none"
          style={[
            styles.hand,
            {
              width: handWidth,
              height: handWidth * 1.5,
              transformOrigin: [handWidth * 0.0259, handWidth * 0.0415, 0],
            },
            handStyle,
          ]}
        >
          <Animated.Image source={HAND_SHADE} fadeDuration={0} style={[styles.shade, shadeStyle]} />
          <Image source={HAND} fadeDuration={0} style={styles.photo} />
        </Animated.View>
      ) : null}
    </View>
  );
}

type Sheet = ReturnType<typeof sheet>;
/** Tout suit `em` : la table entière grandit avec l'écran, comme sur le site. */
function sheet(em: number) {
  return StyleSheet.create({
    table: { flexGrow: 1, justifyContent: "center", gap: em * 1.125, paddingHorizontal: em },
    head: { gap: em * 0.625 },
    title: {
      fontFamily: font.display,
      fontSize: em * 2.125,
      lineHeight: em * 2.25,
      letterSpacing: em * -0.085,
      color: "#ffffff",
    },
    urgent: { flexDirection: "row", gap: em * 0.5 },
    urgentText: {
      flex: 1,
      fontFamily: font.semibold,
      fontSize: em * 0.9375,
      lineHeight: em * 1.27,
      color: "#ffffff",
    },
    shots: { position: "absolute", top: 0, right: 0, flexDirection: "row" },
    shot: {
      width: em * 4.5,
      height: em * 4.5,
      borderWidth: em * 0.3,
      borderColor: "#fffdf6",
      boxShadow: "2px 4px 10px rgba(52, 22, 2, 0.55)",
    },
    sheet: { paddingHorizontal: em * 1.125, paddingTop: em * 1.125, paddingBottom: em },
    brand: { position: "absolute", top: em * 0.8, right: em },
    label: {
      fontFamily: font.bold,
      fontSize: em * 0.75,
      lineHeight: em * 1.1,
      letterSpacing: em * 0.0525,
      color: "#6b6350",
    },
    words: {
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: em * 0.28,
      maxHeight: em * 1.7 * LINES,
      marginTop: em * 0.3,
      marginBottom: em * 1.125,
      overflow: "hidden",
    },
    word: {
      fontFamily: font.regular,
      fontSize: em * 1.0625,
      lineHeight: em * 1.7,
      color: "#1b2233",
    },
    underline: {
      position: "absolute",
      left: "-2%",
      bottom: em * -0.15,
      width: "104%",
      height: em * 0.5,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: em * 0.75,
      minHeight: em * 2.25,
      borderBottomWidth: 1,
      borderBottomColor: "rgba(120, 98, 52, 0.28)",
    },
    rowLabel: {
      width: em * 4.2,
      fontFamily: font.regular,
      fontSize: em * 0.875,
      color: "#6b6350",
    },
    value: { fontFamily: font.bold, fontSize: em, lineHeight: em * 1.5, color: PENCIL },
    stamp: {
      paddingHorizontal: em * 0.5,
      paddingVertical: em * 0.05,
      borderWidth: em * 0.14,
      borderRadius: em * 0.3,
      borderColor: "#b3281b",
    },
    stampText: { fontFamily: font.bold, fontSize: em, lineHeight: em * 1.35, color: "#b3281b" },
    pending: { alignItems: "flex-start", borderBottomWidth: 0, paddingTop: em * 0.5 },
    scribble: { width: em * 14, height: em * 2.43, marginTop: em * -0.25 },
    list: { paddingHorizontal: em * 1.125, paddingVertical: em * 0.6 },
    step: { flexDirection: "row", alignItems: "center", gap: em * 0.75, minHeight: em * 2.05 },
    stepLabel: {
      flex: 1,
      fontFamily: font.regular,
      fontSize: em * 0.9375,
      lineHeight: em * 1.22,
      color: "#6b6350",
    },
    box: {
      width: em * 1.05,
      height: em * 1.05,
      borderWidth: 1.5,
      borderColor: "#8a8069",
      borderRadius: em * 0.2,
    },
    boxWait: {
      position: "absolute",
      top: em * 0.17,
      right: em * 0.17,
      bottom: em * 0.17,
      left: em * 0.17,
      borderRadius: em * 0.1,
      backgroundColor: PENCIL,
    },
    tick: {
      position: "absolute",
      left: 0,
      bottom: 0,
      width: em * 1.4,
      height: em * 1.28,
    },
    fact: {
      minHeight: em * 6.5,
      paddingHorizontal: em,
      paddingTop: em * 0.75,
      paddingBottom: em * 0.875,
    },
    factText: {
      marginTop: em * 0.25,
      fontFamily: font.regular,
      fontSize: em * 0.875,
      lineHeight: em * 1.225,
      color: "#2c1c07",
    },
  });
}

const styles = StyleSheet.create({
  scene: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 10,
    overflow: "hidden",
    backgroundColor: "#7d4319",
  },
  wood: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  paper: {
    borderRadius: 3,
    boxShadow: "0 1px 1px rgba(52, 22, 2, 0.45), 4px 8px 18px -2px rgba(52, 22, 2, 0.5)",
  },
  paperFill: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
    borderRadius: 3,
  },
  chunk: { maxWidth: "100%", flexDirection: "row" },
  shrink: { flexShrink: 1 },
  bold: { fontFamily: font.bold },
  ink: { color: "#1b2233" },
  urgentWord: { color: "#a02418" },
  felt: {
    position: "absolute",
    left: -2,
    top: "14%",
    height: "74%",
    borderRadius: 3,
    backgroundColor: "#f9cfc6",
  },
  hidden: { opacity: 0 },
  writing: { position: "absolute", top: 0, bottom: 0, left: 0, overflow: "hidden" },
  overflow: { overflow: "visible" },
  stepLine: { borderTopWidth: 1, borderTopColor: "rgba(72, 105, 246, 0.16)" },
  kraftLabel: { color: "#4f3410" },
  hand: { position: "absolute", top: 0, left: 0 },
  shade: { position: "absolute", top: "1.1%", left: "2.4%", width: "100%", height: "100%" },
  photo: { width: "100%", height: "100%" },
});
