import { Search } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;
const t = fr.proLibrary.catalogue;

/** Sous les réponses d'une recherche : la même, dans les métiers que l'entreprise ne suit pas. */
export function WidenSearch({
  widen,
  widening,
}: {
  widen: (() => void) | null;
  widening: boolean;
}) {
  if (!widen && !widening) return null;
  return (
    <Pressable
      role="button"
      aria-busy={widening}
      disabled={widening}
      onPress={() => widen?.()}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      {widening ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <Search size={16} color={colors["primary-strong"]} />
      )}
      <Text aria-live="polite" style={styles.label}>
        {widening ? t.widening : t.widen}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2),
    minHeight: 48,
  },
  pressed: { opacity: 0.7 },
  label: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
});
