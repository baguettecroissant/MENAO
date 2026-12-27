import { type ReactNode, useEffect } from "react";
import {
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Easing, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Courbe du clavier d'iOS. */
const KEYBOARD_CURVE = Easing.bezier(0.38, 0.7, 0.125, 1);

/**
 * Hauteur du clavier d'iOS, qui monte et descend avec lui (F-377) : `KeyboardAvoidingView` déplace
 * d'un coup ce qui porte déjà une animation. Reste à 0 sur Android, où `KeyboardShift` suffit.
 */
export function useKeyboardHeight() {
  const height = useSharedValue(0);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const subscription = Keyboard.addListener("keyboardWillChangeFrame", (event) => {
      const next = Math.max(0, Dimensions.get("screen").height - event.endCoordinates.screenY);
      height.set(withTiming(next, { duration: event.duration || 250, easing: KEYBOARD_CURVE }));
    });
    return () => subscription.remove();
  }, [height]);
  return height;
}

/**
 * Contenu remonté au-dessus du clavier (F-347). Sur Android, l'écran va jusqu'aux bords et le
 * système ne le rétrécit plus à l'ouverture du clavier : sans cette marge, le champ touché reste
 * caché dessous. Elle s'y applique donc toujours. Sur iOS, `active={false}` laisse la page défiler
 * d'elle-même (`automaticallyAdjustKeyboardInsets`, qui n'existe que là). Le pied de l'écran garde
 * sa marge du bas du téléphone : elle passe sous le clavier d'iOS, sans bande vide entre les deux.
 */
export function KeyboardShift({
  active = true,
  style,
  children,
}: {
  active?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { bottom } = useSafeAreaInsets();
  if (!active && Platform.OS !== "android") return <>{children}</>;
  return (
    <KeyboardAvoidingView
      style={[styles.fill, style]}
      behavior="padding"
      keyboardVerticalOffset={Platform.OS === "ios" ? -bottom : 0}
    >
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
