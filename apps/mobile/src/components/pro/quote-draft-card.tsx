import type { DraftSummary } from "@menao/core";
import { CircleAlert, CircleCheck, Square } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { formatCents } from "@/lib/format";
import { theme } from "@/ui/theme";

const t = fr.proQuoteDraft;
const { colors, font, spacing } = theme;

function Point({ ok, text }: { ok: boolean; text: string }) {
  const Icon = ok ? CircleCheck : CircleAlert;
  return (
    <View style={styles.point}>
      <Icon size={18} color={ok ? colors.success : colors.warning} />
      <Text style={styles.pointText}>{text}</Text>
    </View>
  );
}

/**
 * Brouillon de devis préparé par MENAO dès l'acceptation (F-235, ADR 0433), dans le bloc bleu de la
 * fiche (F-455) : ce qui est chiffré, ce qui reste à chiffrer ou à mesurer, le total provisoire.
 */
export function QuoteDraftPoints({ summary }: { summary: DraftSummary }) {
  return (
    <View style={styles.points}>
      {summary.priced > 0 ? <Point ok text={t.priced(summary.priced)} /> : null}
      {summary.toPrice > 0 ? <Point ok={false} text={t.toPrice(summary.toPrice)} /> : null}
      {summary.estimated > 0 ? <Point ok={false} text={t.estimated(summary.estimated)} /> : null}
      <View style={styles.total}>
        <Text style={styles.totalLabel}>{t.total}</Text>
        <Text style={styles.totalAmount}>{t.totalHt(formatCents(summary.totalHtCents))}</Text>
      </View>
    </View>
  );
}

/** « À vérifier pendant la visite » : ce que la demande ne dit pas et qui change le prix. */
export function QuoteDraftChecks({ checks }: { checks: readonly string[] }) {
  return (
    <>
      <Text style={styles.totalLabel}>{fr.proSheet.checksHint}</Text>
      {checks.map((check) => (
        <View key={check} style={styles.point}>
          <Square size={18} color={colors["border-strong"]} />
          <Text style={styles.pointText}>{check}</Text>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  points: { gap: spacing(2) },
  point: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2.5) },
  pointText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 21,
    color: colors.foreground,
  },
  total: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "baseline",
    columnGap: spacing(3),
    marginTop: spacing(1),
    borderTopWidth: 1,
    borderTopColor: "rgba(72, 105, 246, 0.18)",
    paddingTop: spacing(3),
  },
  totalLabel: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.label,
  },
  totalAmount: {
    fontFamily: font.display,
    fontSize: 21,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
});
