import { router } from "expo-router";
import { CircleAlert, CircleCheck, Sparkles } from "lucide-react-native";
import { useCallback } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FicheButton, FicheCard } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { formatCents } from "@/lib/format";
import { loadQuoteDraftCard } from "@/lib/quote-draft";
import { useFocusData } from "@/lib/use-focus-data";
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
 * « Votre devis est prêt » (F-235, ADR 0433, maquette du lot 94, écran de l'application) : résumé
 * du brouillon préparé par MENAO et « Relire le brouillon ». Sans lien vers les formules.
 */
export function QuoteDraftCard({
  requestId,
  chantierId,
  action = true,
}: {
  requestId: string;
  chantierId: string;
  /**
   * « Relire le brouillon » sur la carte ; sans devis enregistré, c'est le bouton de « Prochaine
   * étape » qui y mène (F-265, P2-18) : un seul bouton.
   */
  action?: boolean;
}) {
  const load = useCallback(() => loadQuoteDraftCard(requestId), [requestId]);
  const [card] = useFocusData(load);
  if (!card) return null;
  if (card.kind === "preparing") {
    return (
      <FicheCard>
        <View style={styles.point}>
          <Sparkles size={18} color={colors["primary-strong"]} />
          <Text style={styles.pointText}>{t.preparing}</Text>
        </View>
      </FicheCard>
    );
  }
  const { summary } = card;
  return (
    <FicheCard>
      <Text role="heading" style={styles.title}>
        {t.readyTitle}
      </Text>
      {summary.priced > 0 ? <Point ok text={t.priced(summary.priced)} /> : null}
      {summary.toPrice > 0 ? <Point ok={false} text={t.toPrice(summary.toPrice)} /> : null}
      {summary.estimated > 0 ? <Point ok={false} text={t.estimated(summary.estimated)} /> : null}
      <View style={styles.total}>
        <Text style={styles.totalLabel}>{t.total}</Text>
        <Text style={styles.totalAmount}>{t.totalHt(formatCents(summary.totalHtCents))}</Text>
      </View>
      {action ? (
        <FicheButton
          label={t.review}
          tall
          onPress={() => router.push(`/pro-chantier/${chantierId}/devis`)}
        />
      ) : null}
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: font.display, fontSize: 20, color: colors.foreground },
  point: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2.5) },
  pointText: { flex: 1, fontFamily: font.regular, fontSize: 15, color: colors.foreground },
  total: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing(3),
  },
  totalLabel: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  totalAmount: { fontFamily: font.display, fontSize: 20, color: colors.foreground },
});
