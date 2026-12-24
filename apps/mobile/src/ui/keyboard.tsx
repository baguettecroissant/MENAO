import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";

/**
 * Contenu remonté au-dessus du clavier (F-347). Sur Android, l'écran va jusqu'aux bords et le
 * système ne le rétrécit plus à l'ouverture du clavier : sans cette marge, le champ touché reste
 * caché dessous. Elle s'y applique donc toujours. Sur iOS, `active={false}` laisse la page défiler
 * d'elle-même (`automaticallyAdjustKeyboardInsets`, qui n'existe que là).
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
  if (!active && Platform.OS !== "android") return <>{children}</>;
  return (
    <KeyboardAvoidingView style={[styles.fill, style]} behavior="padding">
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
