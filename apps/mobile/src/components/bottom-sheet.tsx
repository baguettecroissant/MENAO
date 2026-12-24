import type { ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardShift } from "@/ui/keyboard";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;

/**
 * Feuille qui monte du bas de l'écran (maquettes : « Ajouter à mon agenda », « Ce chantier est-il
 * terminé ? ») : fond assombri qui la ferme, poignée, titre et lien « Fermer ».
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  closeLabel,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* Le clavier remonte la feuille (texte de la dictée, par exemple). */}
      <KeyboardShift>
        <Pressable
          role="button"
          aria-label={closeLabel}
          style={[styles.backdrop, { minHeight: insets.top + spacing(2) }]}
          onPress={onClose}
        />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing(4) }]}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <Text role="heading" style={styles.title}>
              {title}
            </Text>
            <Pressable role="button" hitSlop={8} onPress={onClose}>
              <Text style={styles.close}>{closeLabel}</Text>
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardShift>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: `${colors.foreground}66` },
  // Clavier ouvert, c'est le contenu qui rétrécit : le titre ne passe jamais sous l'heure.
  sheet: {
    flexShrink: 1,
    gap: spacing(3),
    borderTopLeftRadius: radius.hero,
    borderTopRightRadius: radius.hero,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(5),
    paddingTop: spacing(3),
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors["border-strong"],
    marginBottom: spacing(1),
  },
  head: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  title: { flex: 1, fontFamily: font.display, fontSize: 18, color: colors.foreground },
  close: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
});
