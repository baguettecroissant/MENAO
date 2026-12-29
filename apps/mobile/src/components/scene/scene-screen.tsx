import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ChevronLeft } from "lucide-react-native";
import {
  createContext,
  use,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { Logo } from "@/components/logo";
import { fr } from "@/i18n/fr";
import { goBack } from "@/lib/navigation";
import { KeyboardShift } from "@/ui/keyboard";
import { FirstErrorContext, useRevealScroll } from "@/ui/reveal";
import { theme } from "@/ui/theme";

const { colors, radius, spacing } = theme;
/** Arrondi du haut de la feuille : la photo passe derrière. */
export const SHEET_ROUND = 30;
/** Voile sombre en haut de la photo : l'heure et le logo, en blanc, restent lisibles. */
const SHADE = 128;
/** Rangée du retour, sous l'heure. */
export const BAR = 48;
/** Fondu au-dessus du bouton du bas. */
const FADE = 26;

export type SceneBox = {
  width: number;
  /** Hauteur peinte, arrondi de la feuille compris. */
  height: number;
  /** Barre d'état du téléphone : rien d'important dessous. */
  inset: number;
};

/**
 * Champ de recherche touché : il remonte sous l'heure, ses résultats tiennent au-dessus du clavier.
 * `null` : le champ est quitté, la page revient en haut.
 */
const Raise = createContext<(field: RefObject<ViewInstance | null> | null) => void>(
  () => undefined,
);
export const useRaiseField = () => use(Raise);

/**
 * Écran d'entrée de la nouvelle identité (F-355), comme la connexion et l'inscription du site sur
 * téléphone : une photo bord à bord sous l'heure, le logo blanc, puis la feuille crème arrondie.
 * Tirée vers le bas, la photo s'agrandit ; en défilant, elle glisse un peu moins vite que la page.
 */
export function SceneScreen({
  art,
  hang,
  strip = 164,
  logo = true,
  sunny = false,
  live = false,
  tight = false,
  list: givenList,
  back = true,
  onBack = goBack,
  right,
  footer,
  page,
  children,
}: {
  art: (box: SceneBox) => ReactNode;
  /** Ce qui dépasse sur la feuille (porte-clés) : la photo défile alors avec la page. */
  hang?: (box: SceneBox) => ReactNode;
  /** Hauteur visible de la photo sous la barre d'état. */
  strip?: number;
  logo?: boolean;
  /** Photo claire : l'heure reste sombre, sans voile. */
  sunny?: boolean;
  /** Le décor se touche (interphone). */
  live?: boolean;
  /** Feuille remontée sous une photo qui porte déjà le titre. */
  tight?: boolean;
  /** La liste, pour la faire défiler depuis l'écran. */
  list?: RefObject<ScrollViewInstance | null>;
  back?: boolean;
  onBack?: () => void;
  /** En haut à droite (« Besoin d'aide ? »). */
  right?: ReactNode;
  /** Bouton principal, collé en bas. */
  footer?: ReactNode;
  /** Étape affichée : chacune s'ouvre en haut de l'écran. */
  page?: string;
  children: ReactNode;
}) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const edge = insets.top + strip;
  const box: SceneBox = { width: window.width, height: edge + SHEET_ROUND, inset: insets.top };
  const ownList = useRef<ScrollViewInstance | null>(null);
  const list = givenList ?? ownList;
  const y = useSharedValue(0);
  const [covered, setCovered] = useState(false);
  const focused = useIsFocused();
  useLayoutEffect(() => {
    if (page !== undefined) list.current?.scrollTo({ y: 0, animated: false });
  }, [page, list]);
  // Place laissée sous la page pendant une recherche, pour que le champ puisse monter.
  const [room, setRoom] = useState(0);
  const raise = useCallback(
    (field: RefObject<ViewInstance | null> | null) => {
      setRoom(field ? window.height * 0.6 : 0);
      if (!field) {
        list.current?.scrollTo({ y: 0, animated: true });
        return;
      }
      // Une fois le clavier monté : la page a alors sa hauteur définitive.
      setTimeout(() => {
        field.current?.measureInWindow((_x, top) => {
          const to = y.get() + top - insets.top - BAR - spacing(3);
          list.current?.scrollTo({ y: Math.max(0, to), animated: true });
        });
      }, 280);
    },
    [insets.top, window.height, y, list],
  );
  const onScroll = useAnimatedScrollHandler((event) => {
    y.set(event.contentOffset.y);
  });
  const { moved, revealError } = useRevealScroll(list, insets.top + BAR);
  useAnimatedReaction(
    () => y.get() > strip - BAR,
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(setCovered, now);
    },
  );
  const drift = hang ? 0 : 0.35;
  const photo = useAnimatedStyle(() => ({
    transform: [
      { translateY: y.get() < 0 ? y.get() : y.get() * drift },
      { scale: y.get() < 0 ? 1 - y.get() / box.height : 1 },
    ],
  }));
  return (
    <View style={styles.page}>
      {/* Un écran posé par-dessus reprend la barre d'état, en sombre. */}
      {focused ? <StatusBar style={covered || sunny ? "dark" : "light"} /> : null}
      <KeyboardShift active={Boolean(footer)}>
        <Animated.ScrollView
          ref={list}
          onScroll={onScroll}
          // La position se lit une fois le geste ou le défilement automatique terminé.
          onScrollEndDrag={(e) => moved({ y: e.nativeEvent.contentOffset.y })}
          onMomentumScrollEnd={(e) => moved({ y: e.nativeEvent.contentOffset.y })}
          onLayout={(e) => moved({ height: e.nativeEvent.layout.height })}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          // Sans pied, la page défile au-dessus du clavier ; avec un pied, tout l'écran remonte.
          automaticallyAdjustKeyboardInsets={!footer}
          contentContainerStyle={styles.content}
        >
          <Animated.View
            pointerEvents={live ? "box-none" : "none"}
            style={[styles.photo, { width: box.width, height: box.height }, photo]}
          >
            {art(box)}
            <Svg
              width={box.width}
              height={SHADE}
              pointerEvents="none"
              style={styles.top}
              opacity={sunny ? 0 : 1}
            >
              <Defs>
                <LinearGradient id="haut" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#04122e" stopOpacity="0.62" />
                  <Stop offset="0.6" stopColor="#04122e" stopOpacity="0.4" />
                  <Stop offset="1" stopColor="#04122e" stopOpacity="0" />
                </LinearGradient>
              </Defs>
              <Rect width={box.width} height={SHADE} fill="url(#haut)" />
            </Svg>
          </Animated.View>
          {/* L'ombre du haut de la feuille, à part : la feuille s'étire jusqu'en bas de l'écran. */}
          <View aria-hidden pointerEvents="none" style={[styles.lip, { top: edge }]} />
          <View
            style={[
              styles.sheet,
              tight && styles.sheetTight,
              {
                marginTop: edge,
                paddingBottom: (footer ? 0 : insets.bottom) + spacing(10) + room,
              },
            ]}
          >
            <Raise value={raise}>
              <FirstErrorContext value={revealError}>{children}</FirstErrorContext>
            </Raise>
          </View>
          {hang ? (
            <Animated.View
              pointerEvents="none"
              style={[styles.photo, { width: box.width, height: box.height }, photo]}
            >
              {hang(box)}
            </Animated.View>
          ) : null}
          {logo ? (
            <View
              style={[styles.logo, { top: insets.top + spacing(3) }, back && styles.logoBack]}
              pointerEvents="none"
            >
              <Logo size={26} tone="white" />
            </View>
          ) : null}
        </Animated.ScrollView>
        {footer ? <SceneFooter>{footer}</SceneFooter> : null}
      </KeyboardShift>
      {covered ? <SceneShade bar={back || Boolean(right)} /> : null}
      {back ? <SceneBack onPress={onBack} /> : null}
      {right ? <View style={[styles.right, { top: insets.top + spacing(1) }]}>{right}</View> : null}
    </View>
  );
}

/** Bouton principal, sous le pouce : la page s'estompe derrière lui. */
export function SceneFooter({
  color = colors.background,
  children,
}: {
  color?: string;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.footer, { paddingBottom: insets.bottom + spacing(3), backgroundColor: color }]}
    >
      <Svg width={width} height={FADE} pointerEvents="none" style={styles.fade}>
        <Defs>
          <LinearGradient id="bas" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity="0" />
            <Stop offset="1" stopColor={color} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={FADE} fill="url(#bas)" />
      </Svg>
      {children}
    </View>
  );
}

/** Bandeau sous l'heure et le retour, dès que la page passe dessous. */
export function SceneShade({ color, bar = true }: { color?: string; bar?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <Animated.View
      entering={FadeIn.duration(160)}
      exiting={FadeOut.duration(160)}
      pointerEvents="none"
      style={[
        styles.shade,
        { height: insets.top + (bar ? BAR + spacing(1) : 0) },
        color ? { backgroundColor: color, borderBottomWidth: 0 } : null,
      ]}
    />
  );
}

/** Retour, en bouton rond posé sur la photo. */
export function SceneBack({ onPress = goBack }: { onPress?: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      role="button"
      aria-label={fr.nav.back}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.back,
        { top: insets.top + spacing(1) },
        pressed && styles.pressed,
      ]}
    >
      <ChevronLeft size={24} color={colors.foreground} strokeWidth={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1 },
  top: { position: "absolute", top: 0, left: 0 },
  photo: { position: "absolute", top: 0, left: 0, overflow: "visible", transformOrigin: "top" },
  lip: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 90,
    borderTopLeftRadius: SHEET_ROUND,
    borderTopRightRadius: SHEET_ROUND,
    backgroundColor: colors.background,
    boxShadow: "0 -14px 34px rgba(12, 18, 38, 0.18)",
  },
  sheet: {
    flexGrow: 1,
    gap: spacing(4),
    paddingHorizontal: spacing(5),
    paddingTop: spacing(7),
    borderTopLeftRadius: SHEET_ROUND,
    borderTopRightRadius: SHEET_ROUND,
    backgroundColor: colors.background,
  },
  sheetTight: { paddingTop: spacing(4), paddingHorizontal: spacing(4) },
  logo: { position: "absolute", left: spacing(5) },
  logoBack: { left: spacing(4) + 40 + spacing(3) },
  footer: {
    gap: spacing(2.5),
    paddingHorizontal: spacing(5),
    paddingTop: spacing(2),
  },
  fade: { position: "absolute", top: -FADE, left: 0 },
  shade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  back: {
    position: "absolute",
    left: spacing(4),
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    boxShadow: "0 6px 16px -4px rgba(17, 23, 40, 0.28)",
  },
  pressed: { backgroundColor: colors["primary-soft"] },
  right: { position: "absolute", right: spacing(4) },
});
