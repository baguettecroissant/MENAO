import { Sparkles } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import type { RequestSizeView } from "@/lib/job-range";
import { theme } from "@/ui/theme";

const t = fr.proRequests.size;
const { colors, font, radius, spacing } = theme;

// Bordure et puce neutre de la maquette validée (« Demande vue par l'artisan »).
const BORDER = "#c9d3fb";
const CHIP_NEUTRAL = "#f3f1ec";

/**
 * Taille d'une demande reçue (F-334, ADR 0517), jamais montrée au particulier : budget donné par
 * le client (il passe toujours avant l'estimation), sinon « Taille estimée par MENAO » avec la
 * classe, la fourchette, ce sur quoi elle repose, « Ce n'est pas un devis » et deux puces.
 */
export function RequestSizeCard({ view }: { view: RequestSizeView }) {
  if (view.kind === "budget") {
    return (
      <View style={[styles.card, styles.budgetCard]}>
        <Text style={styles.budget}>{view.text}</Text>
        <Text style={styles.note}>{t.budgetFirst}</Text>
      </View>
    );
  }
  return (
    <View style={[styles.card, styles.estimate]}>
      <View style={styles.titleRow}>
        <Sparkles size={15} color={colors["primary-strong"]} />
        <Text role="heading" style={styles.title}>
          {t.title}
        </Text>
      </View>
      <Text style={styles.headline}>{view.headline}</Text>
      <Text style={styles.note}>{view.basedOn ? `${view.basedOn} ${t.notQuote}` : t.notQuote}</Text>
      <View style={styles.chips}>
        {view.inRange ? <Text style={[styles.chip, styles.chipIn]}>{t.inRange}</Text> : null}
        <Text style={[styles.chip, styles.chipNeutral]}>{view.confidence}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card + 2,
    padding: spacing(3.5),
  },
  budgetCard: { gap: spacing(1.5), borderWidth: 1, borderColor: colors.border },
  estimate: { gap: spacing(2), borderWidth: 2, borderColor: BORDER },
  titleRow: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  title: { fontFamily: font.bold, fontSize: 13, color: colors["primary-strong"] },
  headline: {
    fontFamily: font.display,
    fontSize: 22,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  budget: { fontFamily: font.bold, fontSize: 17, color: colors.foreground },
  note: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5) },
  chip: {
    overflow: "hidden",
    borderRadius: radius.pill,
    paddingHorizontal: spacing(2.25),
    paddingVertical: 4,
    fontFamily: font.bold,
    fontSize: 12,
  },
  chipIn: { backgroundColor: colors["primary-softer"], color: colors["primary-strong"] },
  chipNeutral: { backgroundColor: CHIP_NEUTRAL, color: colors["muted-foreground"] },
});
