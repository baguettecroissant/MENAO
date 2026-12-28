import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ChevronLeft } from "lucide-react-native";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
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
import { theme } from "@/ui/theme";

const { colors, radius, spacing } = theme;
/** Arrondi du haut de la feuille : la photo passe derrière. */
export const SHEET_ROUND = 30;
/** Voile sombre en haut de la photo : l'heure et le logo, en blanc, restent lisibles. */
const SHADE = 128;

export type SceneBox = {
  width: number;
  /** Hauteur peinte, arrondi de la feuille compris. */
  height: number;
  /** Barre d'état du téléphone : rien d'important dessous. */
  inset: number;
};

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
  const list = useRef<ScrollViewInstance | null>(null);
  const y = useSharedValue(0);
  const [covered, setCovered] = useState(false);
  const focused = useIsFocused();
  useLayoutEffect(() => {
    if (page !== undefined) list.current?.scrollTo({ y: 0, animated: false });
  }, [page]);
  const onScroll = useAnimatedScrollHandler((event) => {
    y.set(event.contentOffset.y);
  });
  useAnimatedReaction(
    () => y.get() > strip,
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
      {focused ? <StatusBar style={covered ? "dark" : "light"} /> : null}
      <KeyboardShift active={Boolean(footer)}>
        <Animated.ScrollView
          ref={list}
          onScroll={onScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          // Sans pied, la page défile au-dessus du clavier ; avec un pied, tout l'écran remonte.
          automaticallyAdjustKeyboardInsets={!footer}
          contentContainerStyle={styles.content}
        >
          <Animated.View
            pointerEvents="none"
            style={[styles.photo, { width: box.width, height: box.height }, photo]}
          >
            {art(box)}
            <Svg width={box.width} height={SHADE} style={styles.top}>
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
              {
                marginTop: edge,
                paddingBottom: (footer ? 0 : insets.bottom) + spacing(10),
              },
            ]}
          >
            {children}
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
        {footer ? (
          <View style={[styles.footer, { paddingBottom: insets.bottom + spacing(3) }]}>
            {footer}
          </View>
        ) : null}
      </KeyboardShift>
      {covered ? (
        <Animated.View
          entering={FadeIn.duration(160)}
          exiting={FadeOut.duration(160)}
          pointerEvents="none"
          style={[styles.shade, { height: insets.top }]}
        />
      ) : null}
      {back ? (
        <Pressable
          role="button"
          aria-label={fr.nav.back}
          onPress={onBack}
          hitSlop={8}
          style={({ pressed }) => [
            styles.back,
            { top: insets.top + spacing(1) },
            pressed && styles.pressed,
          ]}
        >
          <ChevronLeft size={24} color={colors.foreground} strokeWidth={2.2} />
        </Pressable>
      ) : null}
      {right ? <View style={[styles.right, { top: insets.top + spacing(1) }]}>{right}</View> : null}
    </View>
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
  logo: { position: "absolute", left: spacing(5) },
  logoBack: { left: spacing(4) + 40 + spacing(3) },
  footer: {
    gap: spacing(2.5),
    paddingHorizontal: spacing(5),
    paddingTop: spacing(3),
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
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
