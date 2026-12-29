import { useEffect, useState, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useDismissable } from "@/lib/dismiss-sheets";
import { theme } from "@/ui/theme";

/** Mêmes courbes que les feuilles du bas (`BottomSheet`). */
const OPEN = { duration: 300, easing: Easing.bezier(0.22, 1, 0.36, 1) };
const CLOSE = { duration: 210, easing: Easing.bezier(0.4, 0, 1, 1) };
/** Poussé d'autant vers la gauche, ou lancé d'un geste, le tiroir se ferme. */
const PUSH = 80;
const FLICK = 700;
const WIDTH = 320;

/**
 * Tiroir qui glisse depuis la gauche (menu ☰ de l'artisan, F-455), comme sur le site au téléphone :
 * le fond s'assombrit et le ferme, le doigt le repousse vers la gauche. Animations coupées si le
 * téléphone les réduit.
 */
export function SideDrawer({
  visible,
  onClose,
  label,
  closeLabel,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  label: string;
  closeLabel: string;
  children: ReactNode;
}) {
  useDismissable(visible, onClose);
  const { width: screen } = useWindowDimensions();
  const width = Math.min(WIDTH, screen * 0.86);
  /** Reste monté le temps de repartir. */
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  /** 0 : hors de l'écran ; 1 : posé. */
  const progress = useSharedValue(0);
  /** Points dont le doigt l'a repoussé. */
  const pushed = useSharedValue(0);

  useEffect(() => {
    if (!mounted) return;
    progress.set(
      withTiming(visible ? 1 : 0, visible ? OPEN : CLOSE, (finished) => {
        if (finished && !visible) scheduleOnRN(setMounted, false);
      }),
    );
  }, [mounted, visible, progress]);

  const shade = useAnimatedStyle(() => ({
    opacity: progress.get() * (1 - Math.min(0.7, pushed.get() / width)),
  }));
  const slide = useAnimatedStyle(() => ({
    // L'ombre dépasse à droite : le tiroir part un peu plus loin que sa largeur.
    transform: [{ translateX: (progress.get() - 1) * (width + 40) - pushed.get() }],
  }));
  const push = Gesture.Pan()
    .activeOffsetX(-10)
    .failOffsetX(10)
    .failOffsetY([-14, 14])
    .onChange((event) => {
      pushed.set(Math.max(0, pushed.get() - event.changeX));
    })
    .onFinalize((event) => {
      if (pushed.get() > PUSH || (pushed.get() > 12 && -event.velocityX > FLICK)) {
        scheduleOnRN(onClose);
      }
      pushed.set(withTiming(0, OPEN));
    });

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      {/* Android : les gestes ne passent pas dans une fenêtre à part sans cette racine. */}
      <GestureHandlerRootView pointerEvents={visible ? "auto" : "none"} style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.shade, shade]}>
          <Pressable
            role="button"
            aria-label={closeLabel}
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <GestureDetector gesture={push}>
          <Animated.View
            aria-label={label}
            accessibilityViewIsModal
            style={[styles.panel, { width }, slide]}
          >
            {children}
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shade: { backgroundColor: `${theme.colors.foreground}80` },
  panel: {
    flex: 1,
    backgroundColor: theme.colors.paper,
    boxShadow: "0 0 40px rgba(10, 14, 34, 0.35)",
  },
});
