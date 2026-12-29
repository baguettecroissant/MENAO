import { type ReactNode, memo, useEffect, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  type AnimatedStyle,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { useDismissable } from "@/lib/dismiss-sheets";
import { OffDesk } from "./scene/desk";
import { KeyboardShift, useKeyboardHeight } from "@/ui/keyboard";
import { OffPage } from "@/ui/reveal-off";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;

/** Montée vive qui se pose en douceur ; descente plus courte, on a déjà décidé de partir. */
const OPEN = { duration: 300, easing: Easing.bezier(0.22, 1, 0.36, 1) };
const CLOSE = { duration: 210, easing: Easing.bezier(0.4, 0, 1, 1) };
/** Temps que met la feuille (ou le clavier) à se poser avant de viser un champ. */
export const SHEET_OPENED_MS = 320;
/** Une confirmation attend que la feuille soit redescendue : elle passerait dessous. */
export const SHEET_CLOSED_MS = 380;
/** Tirée d'autant vers le bas, ou lancée d'un geste, la feuille se ferme. */
const PULL = 110;
const FLICK = 900;
/** Marge sous le contenu, en plus de la barre du bas de l'iPhone. */
const GAP = spacing(4);

/** Android a sa propre marge (`KeyboardShift`) ; sur iOS, la feuille suit le clavier image par image. */
function Lift({ style, children }: { style: AnimatedStyle<ViewStyle>; children: ReactNode }) {
  if (Platform.OS === "android") return <KeyboardShift>{children}</KeyboardShift>;
  return <Animated.View style={[styles.fill, style]}>{children}</Animated.View>;
}

/** Contenu gardé tel quel pendant que la feuille redescend : il ne se vide pas sous les yeux. */
const Held = memo(
  function Held({ children }: { visible: boolean; children: ReactNode }) {
    return <>{children}</>;
  },
  (_previous, next) => !next.visible,
);

/**
 * Feuille qui monte du bas de l'écran (maquettes : « Ajouter à mon agenda », « Ce chantier est-il
 * terminé ? ») : le fond s'assombrit en fondu et la ferme, la poignée se tire vers le bas, titre et
 * lien « Fermer » (F-377). Animations coupées si le téléphone les réduit.
 */
export function BottomSheet({
  visible,
  onClose,
  onBackdrop = onClose,
  title,
  closeLabel,
  large = false,
  heading,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  /** À côté de la feuille ou poignée tirée : la ferme, sauf si une saisie en cours s'y perdrait. */
  onBackdrop?: () => void;
  title: string;
  closeLabel: string;
  /** Menu « + » (F-455) : grand titre sur papier clair. */
  large?: boolean;
  /** À la place du titre écrit (plaque de l'entreprise). */
  heading?: ReactNode;
  children: ReactNode;
}) {
  // Comme un appui à côté : une saisie en cours n'est pas perdue.
  useDismissable(visible, onBackdrop);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  /** Reste montée le temps de redescendre. */
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  /** 0 : sous l'écran ; 1 : posée. */
  const progress = useSharedValue(0);
  /** Points dont le doigt l'a tirée vers le bas. */
  const pulled = useSharedValue(0);
  const keyboard = useKeyboardHeight();

  useEffect(() => {
    if (!mounted) return;
    progress.set(
      withTiming(visible ? 1 : 0, visible ? OPEN : CLOSE, (finished) => {
        if (finished && !visible) scheduleOnRN(setMounted, false);
      }),
    );
  }, [mounted, visible, progress]);

  const shade = useAnimatedStyle(() => ({
    opacity: progress.get() * (1 - Math.min(0.6, pulled.get() / height)),
  }));
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.get()) * height + pulled.get() }],
    // Le clavier couvre déjà la barre du bas de l'iPhone : pas de vide au-dessus de lui.
    paddingBottom: Math.max(GAP, insets.bottom + GAP - keyboard.get()),
  }));
  /** Le clavier remonte la feuille avec lui (texte de la dictée, par exemple). */
  const raise = useAnimatedStyle(() => ({ paddingBottom: keyboard.get() }));

  const pull = Gesture.Pan()
    .activeOffsetY(6)
    .failOffsetY(-6)
    .onChange((event) => {
      pulled.set(Math.max(0, pulled.get() + event.changeY));
    })
    .onFinalize((event) => {
      if (pulled.get() > PULL || (pulled.get() > 12 && event.velocityY > FLICK)) {
        scheduleOnRN(onBackdrop);
      }
      pulled.set(withTiming(0, OPEN));
    });

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      {/* Android : les gestes ne passent pas dans une fenêtre à part sans cette racine. */}
      <GestureHandlerRootView
        // Elle redescend : un second appui ne refait pas ce que le premier a déjà fait (F-377).
        pointerEvents={visible ? "auto" : "none"}
        style={styles.fill}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.shade, shade]} />
        <Lift style={raise}>
          <Pressable
            role="button"
            aria-label={closeLabel}
            style={[styles.outside, { minHeight: insets.top + spacing(2) }]}
            onPress={onBackdrop}
          />
          <Animated.View style={[styles.sheet, large && styles.paper, slide]}>
            <Held visible={visible}>
              <GestureDetector gesture={pull}>
                <View style={styles.top}>
                  <View style={styles.handle} />
                  <View style={styles.head}>
                    {heading ? (
                      <View style={styles.heading}>{heading}</View>
                    ) : (
                      <Text role="heading" style={[styles.title, large && styles.largeTitle]}>
                        {title}
                      </Text>
                    )}
                    <Pressable role="button" hitSlop={12} onPress={onClose}>
                      <Text style={styles.close}>{closeLabel}</Text>
                    </Pressable>
                  </View>
                </View>
              </GestureDetector>
              <OffDesk>
                <OffPage>{children}</OffPage>
              </OffDesk>
            </Held>
          </Animated.View>
        </Lift>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shade: { backgroundColor: `${colors.foreground}66` },
  outside: { flex: 1 },
  // Clavier ouvert, c'est le contenu qui rétrécit : le titre ne passe jamais sous l'heure.
  sheet: {
    flexShrink: 1,
    gap: spacing(3),
    borderTopLeftRadius: radius.hero,
    borderTopRightRadius: radius.hero,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(5),
  },
  paper: { borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.paper },
  // Toute la largeur du haut se tire, pas seulement la poignée.
  top: { marginHorizontal: -spacing(5), paddingHorizontal: spacing(5), paddingTop: spacing(3) },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors["border-strong"],
    marginBottom: spacing(4),
  },
  head: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  title: { flex: 1, fontFamily: font.display, fontSize: 18, color: colors.foreground },
  heading: { flex: 1 },
  largeTitle: { fontSize: 23, lineHeight: 28, letterSpacing: -0.6 },
  close: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
});
