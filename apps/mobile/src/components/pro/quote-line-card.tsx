import {
  formatQuantity,
  formatRateBp,
  lineTotalHtCents,
  lineTtcCents,
  markupRateBp,
} from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { ChevronRight, Copy, Trash2 } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Swipe } from "@/components/list-kit";
import { FicheTag } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { formatCents, formatVatRate } from "@/lib/format";
import { theme } from "@/ui/theme";

const t = fr.proQuote;
const te = t.elite;
const { colors, font, spacing } = theme;

/** « 32 m² », « 1 forfait », « 2 le lot » : quantité et unité d'une ligne. */
export function quantityText(line: Pick<QuoteLineInput, "quantityMilli" | "unit" | "unitLabel">) {
  return `${formatQuantity(line.quantityMilli)} ${line.unitLabel || t.unitsShort[line.unit]}`;
}

/**
 * Ligne du devis (F-377) : toute la rangée se touche pour l'ouvrir. La désignation prend toute la
 * largeur, dessous « 32 m² × 22,00 € HT » et le total ; des pastilles seulement quand elles
 * demandent quelque chose (à vérifier, à chiffrer, option, autre taux, vendu à perte). Balayer la
 * rangée : « Dupliquer » et « Supprimer », aussi proposés aux lecteurs d'écran.
 */
export function LineRow({
  line,
  generated = false,
  source = null,
  sourceMissing = false,
  estimated = false,
  assujettiTva,
  otherVat = false,
  costCents,
  alertBp = null,
  onPress,
  onDuplicate,
  onDelete,
}: {
  line: QuoteLineInput;
  /** Proposée par la dictée ou préparée par MENAO, à vérifier. */
  generated?: boolean;
  /** D'où vient le prix (brouillon préparé par MENAO, ADR 0433). */
  source?: string | null;
  /** Prix inconnu : « À chiffrer ». */
  sourceMissing?: boolean;
  /** Quantité estimée d'après la demande. */
  estimated?: boolean;
  assujettiTva: boolean;
  /** Taux différent de la TVA du devis (F-236) : en violet. */
  otherVat?: boolean;
  /** Coût privé de la ligne (ADR 0294) ; absent ou nul : la ligne ne dit rien de la marge. */
  costCents?: number | null;
  /** Seuil d'alerte de marge de l'entreprise. */
  alertBp?: number | null;
  onPress: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const margin =
    costCents == null || line.unitPriceHtCents === 0
      ? null
      : markupRateBp(lineTotalHtCents(line.quantityMilli, line.unitPriceHtCents), costCents);
  const amount = t.lineAmount(
    `${quantityText(line)}${estimated ? ` · ${fr.proQuoteDraft.estimatedShort}` : ""}`,
    formatCents(line.unitPriceHtCents),
  );
  const tags = line.isOption || source || generated || otherVat || margin !== null;
  return (
    <Swipe
      actions={[
        { label: t.duplicate, icon: Copy, tone: "primary", onPress: onDuplicate },
        { label: t.removeConfirm, icon: Trash2, tone: "danger", onPress: onDelete },
      ]}
    >
      <Pressable
        role="button"
        aria-label={t.editAction(line.designation)}
        accessibilityActions={[
          { name: "duplicate", label: t.duplicate },
          { name: "delete", label: t.removeConfirm },
        ]}
        onAccessibilityAction={(event) =>
          event.nativeEvent.actionName === "delete" ? onDelete() : onDuplicate()
        }
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.main}>
          <Text style={styles.designation}>{line.designation}</Text>
          {line.description ? (
            <Text style={styles.description} numberOfLines={2}>
              {line.description}
            </Text>
          ) : null}
          <View style={styles.amounts}>
            <Text style={styles.amount}>{amount}</Text>
            <Text style={[styles.total, line.isOption && styles.optionTotal]}>
              {line.isOption
                ? `(${formatCents(lineTtcCents(line))})`
                : formatCents(lineTtcCents(line))}
              <Text style={styles.totalLabel}>{` ${assujettiTva ? t.ttc : t.ht}`}</Text>
            </Text>
          </View>
          {tags ? (
            <View style={styles.tags}>
              {line.isOption ? <FicheTag text={te.optionBadge} tone="dark" /> : null}
              {generated ? <FicheTag text={t.toReview} tone="warning" dot /> : null}
              {source ? (
                <FicheTag text={source} tone={sourceMissing ? "danger" : "primary"} />
              ) : null}
              {assujettiTva && otherVat ? (
                <Text style={styles.otherVat}>{t.vatLine(formatVatRate(line.vatRateBp))}</Text>
              ) : null}
              {margin === null ? null : (
                <Text
                  style={[
                    styles.margin,
                    margin < 0
                      ? styles.loss
                      : alertBp !== null && margin < alertBp
                        ? styles.low
                        : null,
                  ]}
                >
                  {margin < 0 ? t.library.loss : t.library.lineMargin(formatRateBp(margin))}
                </Text>
              )}
            </View>
          ) : null}
        </View>
        <ChevronRight size={18} color={colors["border-strong"]} />
      </Pressable>
    </Swipe>
  );
}

const styles = StyleSheet.create({
  // Fond plein : la rangée glisse par-dessus ses boutons.
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    minHeight: 64,
    paddingLeft: spacing(4),
    paddingRight: spacing(3),
    paddingVertical: spacing(3.5),
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors["primary-softer"] },
  main: { flex: 1, minWidth: 0, gap: spacing(1) },
  designation: {
    fontFamily: font.semibold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.foreground,
  },
  description: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  amounts: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    columnGap: spacing(3),
  },
  amount: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ["tabular-nums"],
    color: colors.label,
  },
  total: {
    fontFamily: font.semibold,
    fontSize: 16,
    lineHeight: 21,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  totalLabel: { fontFamily: font.regular, fontSize: 12, color: colors["muted-foreground"] },
  optionTotal: { color: colors["muted-foreground"] },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing(1.5),
    marginTop: spacing(0.5),
  },
  otherVat: { fontFamily: font.semibold, fontSize: 12, color: colors.violet },
  margin: { fontFamily: font.medium, fontSize: 12, color: colors.success },
  low: { color: colors.warning },
  loss: { fontFamily: font.semibold, color: colors.danger },
});
