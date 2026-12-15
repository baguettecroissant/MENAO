import type { ChantierPayments } from "@menao/core";
import { useLocalSearchParams } from "expo-router";
import { CalendarDays, Check, Clock } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { FicheCard, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { loadChantierPayments, paymentLineDetail, paymentLineLabel } from "@/lib/chantier-payments";
import { formatCents } from "@/lib/format";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proChantierPayments;
const { colors, font, spacing } = theme;

/**
 * « Paiements du chantier » de l'artisan (F-297, maquette P112F2Acompte, téléphone du milieu) :
 * total avec les avenants et ce qui est encaissé, puis une ligne par paiement — acompte du devis,
 * démarrage, situations, acomptes d'avenant, solde avec les avenants compris —, payé, demandé ou
 * à venir, avec le numéro de facture. Données de la base (chantier_money_summary).
 */
function ChantierPaymentsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, reload] = useFocusData(
    () => loadChantierPayments(id ?? ""),
    undefined,
    `paiements-chantier-${id}`,
  );
  if (data === undefined) return <FicheSkeleton />;
  if (data === null) {
    return (
      <FicheScreen>
        <Notice tone="error">{fr.errors.generic}</Notice>
      </FicheScreen>
    );
  }
  return (
    <FicheScreen title={data.title} onRefresh={reload}>
      <Text role="heading" aria-level={1} style={styles.title}>
        {t.title}
      </Text>
      <Summary payments={data.payments} />
      <FicheCard padding={3.5} gap={0}>
        {data.payments.lines.map((line, index) => {
          const label = paymentLineLabel(line);
          const detail = paymentLineDetail(line);
          const amount = formatCents(line.amountCents);
          const Icon =
            line.state === "paye" ? Check : line.state === "demande" ? Clock : CalendarDays;
          const tone =
            line.state === "paye"
              ? { fg: colors.success, bg: colors["success-soft"] }
              : line.state === "demande"
                ? { fg: colors.warning, bg: colors["warning-soft"] }
                : { fg: colors.label, bg: "#f1f2f5" };
          return (
            <View
              key={line.key}
              accessible
              accessibilityLabel={t.spoken(label, amount, detail)}
              style={[styles.line, index > 0 ? styles.lineBorder : null]}
            >
              <View style={[styles.icon, { backgroundColor: tone.bg }]}>
                <Icon size={15} color={tone.fg} strokeWidth={2.4} />
              </View>
              <View style={styles.lineText}>
                <Text style={styles.lineLabel}>{label}</Text>
                <Text style={styles.lineDetail}>{detail}</Text>
              </View>
              <Text style={styles.lineAmount}>{amount}</Text>
            </View>
          );
        })}
      </FicheCard>
    </FicheScreen>
  );
}

/** Carte du haut : « Total avec N avenants », le total, « X encaissés ». */
function Summary({ payments }: { payments: ChantierPayments }) {
  return (
    <FicheCard padding={4} gap={1}>
      <Text style={styles.summaryLabel}>{t.total(payments.amendmentCount)}</Text>
      <Text style={styles.summaryAmount}>{formatCents(payments.totalCents)}</Text>
      <Text style={styles.collected}>{t.collected(formatCents(payments.collectedCents))}</Text>
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    color: colors.foreground,
    marginBottom: spacing(1),
  },
  summaryLabel: { fontFamily: font.regular, fontSize: 13, color: colors.label },
  summaryAmount: { fontFamily: font.display, fontSize: 26, color: colors.foreground },
  collected: { fontFamily: font.semibold, fontSize: 12.5, color: colors.success },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingVertical: spacing(2.5),
  },
  lineBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  lineText: { flex: 1, gap: 1 },
  lineLabel: { fontFamily: font.bold, fontSize: 13.5, color: colors.foreground },
  lineDetail: { fontFamily: font.regular, fontSize: 11.5, color: colors["muted-foreground"] },
  lineAmount: { fontFamily: font.bold, fontSize: 13.5, color: colors.foreground },
});

// Réservé selon la place dans l'entreprise (ADR 0241) : droit « argent ».
export default withTeamPermission("money", ChantierPaymentsScreen);
