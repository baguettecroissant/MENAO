import { WELCOME_SEEN_KEY } from "@menao/core";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowRight, HardHat, ShieldCheck } from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Logo } from "@/components/logo";
import { FicheButton } from "@/components/pro/fiche-kit";
import { City } from "@/components/scene/city";
import { Doorway, RING } from "@/components/scene/doorway";
import { PencilTick } from "@/components/scene/pencil-tick";
import { useRoomStory } from "@/components/scene/room-story";
import { TapeSteps } from "@/components/scene/tape-steps";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { kv } from "@/lib/kv";
import { theme } from "@/ui/theme";

const w = fr.welcome;
const h = fr.home;
const { colors, font, spacing } = theme;
const PAGES = [0, 1, 2];
/** Arrondi du haut de la feuille : le décor passe derrière. */
const ROUND = 30;

/**
 * Pages de bienvenue (lot 100, F-244 ; décors de la nouvelle identité, F-355), montrées une seule
 * fois à la première ouverture. Un seul trajet sous le doigt : la ville à l'heure de Nice, la porte
 * dont l'œil s'ouvre sur l'artisan, puis chez soi, où la pièce se refait au fil des trois étapes.
 * En bas, le choix « Je cherche un artisan » ou « Je suis artisan », et la connexion.
 */
export default function Welcome() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [page, setPage] = useState(0);
  // Hauteurs mesurées : bloc d'actions, puis textes des pages 2 et 3.
  const [actions, setActions] = useState(232 + insets.bottom);
  const [texts, setTexts] = useState([0, 268, 262]);
  const scroller = useAnimatedRef<Animated.ScrollView>();
  const progress = useSharedValue(0);
  // Page 3 : la pièce se refait, une étape du mètre à la fois.
  const { room, reached } = useRoomStory(page === 2);
  const shownPage = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler((event) => {
    progress.set(event.contentOffset.x / width);
  });

  async function leave(next?: "/pro-inscription" | "/connexion") {
    await kv.set(WELCOME_SEEN_KEY, "1");
    router.replace("/accueil");
    if (next) router.push(next);
  }

  function goTo(index: number) {
    scheduleOnUI(() => {
      "worklet";
      scrollTo(scroller, index * width, 0, true);
    });
  }

  const settle = useCallback((index: number) => {
    setPage(index);
    haptic.select();
  }, []);
  // La page compte dès qu'elle est presque en place : les coches se tracent pendant que ça s'arrête.
  useAnimatedReaction(
    () => {
      const near = Math.round(progress.get());
      return Math.abs(progress.get() - near) < 0.07 ? near : null;
    },
    (now, before) => {
      if (now !== null && before !== undefined && now !== shownPage.get()) {
        shownPage.set(now);
        scheduleOnRN(settle, now);
      }
    },
  );

  const measure = (index: number) => (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.height);
    setTexts((now) => (now[index] === next ? now : now.map((v, i) => (i === index ? next : v))));
  };
  const tops = PAGES.map((i) => height - actions - (i === 0 ? spacing(4) : texts[i]!));

  // Décor des pages 2 et 3 : il s'arrête sous l'arrondi de la feuille.
  const stage = Math.max(tops[1]!, tops[2]!) + ROUND;
  const hole = Math.min(width * 0.62, (tops[1]! - insets.top) * 0.7);
  // La bague sort juste sous la découpe de l'écran ; son bas passe derrière la feuille.
  const center = { x: width / 2, y: Math.max(insets.top - 6, 8) + (hole * RING) / 2 };

  const side = useDerivedValue(() =>
    reduced ? 0 : interpolate(progress.get(), [-0.4, 0, 1], [-3, 0, 5]),
  );
  const forward = useDerivedValue(() =>
    reduced ? 0 : interpolate(progress.get(), [0, 0.82], [0, 1], Extrapolation.CLAMP),
  );
  const sheet = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: interpolate(
          progress.get(),
          [0, 0.72, 1, 2],
          [tops[0]!, tops[1]! + (tops[0]! - tops[1]!) * 0.12, tops[1]!, tops[2]!],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));
  // Chaque texte s'efface avant que le décor ne change derrière lui.
  const first = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.05, 0.42], [1, 0], Extrapolation.CLAMP),
  }));
  const second = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.62, 0.9, 1.1, 1.45], [0, 1, 1, 0], Extrapolation.CLAMP),
  }));
  const third = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [1.55, 1.88], [0, 1], Extrapolation.CLAMP),
  }));

  return (
    <View style={styles.page}>
      <StatusBar style={page === 2 ? "dark" : "light"} />
      <City
        width={width}
        height={tops[0]! + ROUND + 40}
        bottom={tops[0]! + ROUND + 12}
        // Petit téléphone : la ville un peu plus loin, pour laisser le ciel au texte.
        zoom={height < 740 ? 1.07 : 1.24}
        side={side}
        forward={forward}
      />
      <Doorway
        width={width}
        height={stage}
        depth={tops[0]! + ROUND}
        center={center}
        hole={hole}
        progress={progress}
        room={room}
      />
      <Animated.View style={[styles.sheet, { height }, sheet]} pointerEvents="none" />

      <Animated.ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        scrollEventThrottle={16}
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        style={styles.pager}
      >
        <Animated.View
          aria-label={w.page(1)}
          style={[
            styles.slide,
            styles.cover,
            { width, paddingTop: insets.top + spacing(18) },
            first,
          ]}
        >
          <Text
            role="heading"
            aria-level={1}
            style={[styles.title, height < 720 && styles.titleTight]}
          >
            {h.title}
          </Text>
          <Text style={styles.lead}>{h.subtitle}</Text>
          <View style={styles.badge}>
            <ShieldCheck size={15} color="#ffffff" />
            <Text style={styles.badgeText}>{w.verifyBadge}</Text>
          </View>
        </Animated.View>

        <View
          aria-label={w.page(2)}
          style={[styles.slide, styles.low, { width, paddingBottom: actions }]}
        >
          <Animated.View style={[styles.text, second]} onLayout={measure(1)}>
            <Text role="heading" aria-level={1} style={styles.heading}>
              {w.verifyTitle}
            </Text>
            <View>
              {h.verify.map((item, index) => (
                <View key={item.title} accessible style={[styles.proof, index > 0 && styles.line]}>
                  <PencilTick shown={page === 1} delay={260 + index * 420} />
                  <View style={styles.proofText}>
                    <Text style={styles.proofTitle}>{item.title}</Text>
                    <Text style={styles.muted}>{item.text}</Text>
                  </View>
                </View>
              ))}
            </View>
          </Animated.View>
        </View>

        <View
          aria-label={w.page(3)}
          style={[styles.slide, styles.low, { width, paddingBottom: actions }]}
        >
          <Animated.View style={[styles.text, third]} onLayout={measure(2)}>
            <Text role="heading" aria-level={1} style={styles.heading}>
              {w.stepsTitle}
            </Text>
            <TapeSteps items={h.illustratedSteps} reached={reached} spoken={h.stepLabel} />
          </Animated.View>
        </View>
      </Animated.ScrollView>

      <Animated.View
        pointerEvents="none"
        style={[styles.brand, { top: insets.top + spacing(2.5) }, first]}
      >
        <Logo size={28} tone="white" />
      </Animated.View>
      <Pressable
        role="button"
        onPress={() => leave()}
        hitSlop={10}
        style={[styles.skip, { top: insets.top + spacing(2) }]}
      >
        <Text style={styles.skipText}>{w.skip}</Text>
      </Pressable>

      <View
        style={[styles.actions, { paddingBottom: insets.bottom + spacing(4) }]}
        onLayout={(event) => setActions(Math.round(event.nativeEvent.layout.height))}
      >
        <View style={styles.dots}>
          {PAGES.map((index) => (
            <Dot
              key={index}
              index={index}
              progress={progress}
              selected={index === page}
              onPress={() => goTo(index)}
            />
          ))}
        </View>
        <FicheButton label={w.client} icon={ArrowRight} tall onPress={() => leave()} />
        <FicheButton
          label={w.artisan}
          icon={HardHat}
          variant="secondary"
          tall
          onPress={() => leave("/pro-inscription")}
        />
        <Pressable role="link" hitSlop={8} onPress={() => leave("/connexion")}>
          <Text style={styles.signIn}>
            {w.haveAccount} <Text style={styles.signInLink}>{w.signIn}</Text>
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Point de page : il s'allonge à mesure que le doigt glisse. */
function Dot({
  index,
  progress,
  selected,
  onPress,
}: {
  index: number;
  progress: SharedValue<number>;
  selected: boolean;
  onPress: () => void;
}) {
  const style = useAnimatedStyle(() => {
    const near = interpolate(
      progress.get(),
      [index - 1, index, index + 1],
      [0, 1, 0],
      Extrapolation.CLAMP,
    );
    return {
      width: 7 + 15 * near,
      backgroundColor: interpolateColor(near, [0, 1], [colors["border-strong"], colors.primary]),
    };
  });
  return (
    <Pressable
      role="button"
      aria-label={w.page(index + 1)}
      aria-selected={selected}
      hitSlop={8}
      onPress={onPress}
    >
      <Animated.View style={[styles.dot, style]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  pager: { flex: 1 },
  slide: { flex: 1 },
  low: { justifyContent: "flex-end" },
  cover: { alignItems: "center", gap: spacing(3), paddingHorizontal: spacing(6) },
  title: {
    fontFamily: font.display,
    fontSize: 38,
    lineHeight: 41,
    letterSpacing: -1.3,
    color: "#ffffff",
    textAlign: "center",
  },
  titleTight: { fontSize: 32, lineHeight: 35 },
  lead: {
    maxWidth: 330,
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 23,
    color: "#ffffff",
    textAlign: "center",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    paddingVertical: spacing(1.75),
    paddingHorizontal: spacing(3.5),
    borderRadius: 999,
    backgroundColor: "rgba(9, 19, 58, 0.44)",
  },
  badgeText: { fontFamily: font.semibold, fontSize: 13.5, color: "#ffffff" },
  sheet: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: ROUND,
    borderTopRightRadius: ROUND,
    backgroundColor: colors.background,
    boxShadow: "0 -14px 34px rgba(12, 18, 38, 0.16)",
  },
  text: {
    gap: spacing(2.5),
    paddingHorizontal: spacing(6),
    paddingTop: spacing(6),
    paddingBottom: spacing(2),
  },
  heading: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 30,
    letterSpacing: -0.9,
    color: colors.foreground,
  },
  proof: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3.5),
    paddingVertical: spacing(2.5),
  },
  line: { borderTopWidth: 1, borderTopColor: colors.border },
  proofText: { flex: 1, gap: 1 },
  proofTitle: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  muted: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  brand: { position: "absolute", left: spacing(5) },
  skip: {
    position: "absolute",
    right: spacing(5),
    paddingVertical: spacing(1.75),
    paddingHorizontal: spacing(3.5),
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.92)",
  },
  skipText: { fontFamily: font.semibold, fontSize: 13.5, color: colors.foreground },
  actions: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    gap: spacing(3),
    paddingHorizontal: spacing(6),
    paddingTop: spacing(3),
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: spacing(1.5),
    marginBottom: spacing(1),
  },
  dot: { height: 7, borderRadius: 4 },
  signIn: {
    paddingTop: spacing(1),
    fontFamily: font.regular,
    fontSize: 14.5,
    color: colors.label,
    textAlign: "center",
  },
  signInLink: { fontFamily: font.semibold, color: colors["primary-strong"] },
});
