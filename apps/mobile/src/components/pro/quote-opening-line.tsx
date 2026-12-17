import type { QuoteOpeningState } from "@menao/core";
import { Eye } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { formatDay, formatTime } from "@/lib/format";
import { theme } from "@/ui/theme";

const t = fr.proClients.card;
const { colors, font, spacing } = theme;

/** Texte du suivi d'ouverture d'un devis (F-285, F-306), comme sur la carte « Mon client ». */
export function quoteOpeningText(state: NonNullable<QuoteOpeningState>): string {
  return state.kind === "opened"
    ? t.opened(state.count, `${formatDay(state.lastOpenedAt)} à ${formatTime(state.lastOpenedAt)}`)
    : t.notOpened;
}

/** Ligne « Ouvert … » ou « Devis pas encore ouvert » de la fiche du chantier ; rien sans suivi. */
export function QuoteOpeningLine({ state }: { state: QuoteOpeningState }) {
  if (!state) return null;
  return (
    <View style={styles.row}>
      <Eye size={16} color={colors["muted-foreground"]} />
      <Text style={[styles.meta, state.kind === "opened" && styles.strong]}>
        {quoteOpeningText(state)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  meta: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 14,
    color: colors["muted-foreground"],
  },
  strong: { fontFamily: font.semibold, color: colors.foreground },
});
