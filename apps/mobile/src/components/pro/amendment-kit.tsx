import { amendmentLineHtCents, canAmend, formatQuantity, type AmendmentLine } from "@menao/core";
import { router } from "expo-router";
import { ChevronRight, FilePlus2, Trash2 } from "lucide-react-native";
import { useCallback } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Swipe } from "@/components/list-kit";
import { FicheButton, FicheTag, type FicheTone } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import {
  loadChantierAmendments,
  type AmendmentStatus,
  type AmendmentSummary,
} from "@/lib/amendments";
import { formatCents, formatDayMonth, formatSignedCents } from "@/lib/format";
import { useFocusData } from "@/lib/use-focus-data";
import { theme } from "@/ui/theme";

const t = fr.proAmendment;
const { colors, font, spacing } = theme;
const unitsShort = fr.proQuote.unitsShort as Record<string, string>;

export const AMENDMENT_STATUS_TONE: Record<AmendmentStatus, FicheTone> = {
  brouillon: "neutral",
  envoye: "primary",
  signe: "success",
  refuse: "danger",
  annule: "neutral",
};

/** Pastille du sens de la ligne : Plus-value en vert, Moins-value en rouge. */
export function DirectionPill({ direction }: { direction: AmendmentLine["direction"] }) {
  return (
    <FicheTag
      text={direction === "moins" ? t.moins : t.plus}
      tone={direction === "moins" ? "danger" : "success"}
    />
  );
}

/**
 * Ligne d'avenant (maquette P112Avenant) : pastille du sens, désignation, « quantité × prix HT »,
 * total HT signé à droite (calcul de @menao/core). Dans un brouillon, toute la rangée se touche
 * pour l'ouvrir et se balaie pour la supprimer, comme une ligne de devis (F-377).
 */
export function AmendmentLineCard({
  line,
  onEdit,
  onDelete,
}: {
  line: AmendmentLine;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const ht = amendmentLineHtCents(line);
  const signed = line.direction === "moins" ? -ht : ht;
  const content = (
    <>
      <View style={styles.lineMain}>
        <DirectionPill direction={line.direction} />
        <Text style={styles.designation}>{line.designation}</Text>
        {line.description ? <Text style={styles.small}>{line.description}</Text> : null}
        <Text style={styles.small}>
          {fr.proQuote.lineAmount(
            `${formatQuantity(line.quantityMilli)} ${unitsShort[line.unit] ?? line.unit}`,
            formatCents(line.unitPriceHtCents),
          )}
        </Text>
      </View>
      <Text style={[styles.amount, signed < 0 && styles.negative]}>
        {formatSignedCents(signed)}
      </Text>
    </>
  );
  if (!onEdit || !onDelete) return <View style={styles.line}>{content}</View>;
  return (
    <Swipe
      actions={[
        { label: fr.proQuote.removeConfirm, icon: Trash2, tone: "danger", onPress: onDelete },
      ]}
    >
      <Pressable
        role="button"
        aria-label={t.edit(line.designation)}
        accessibilityActions={[{ name: "delete", label: fr.proQuote.removeConfirm }]}
        onAccessibilityAction={onDelete}
        onPress={onEdit}
        style={({ pressed }) => [styles.line, styles.lineOpen, pressed && styles.linePressed]}
      >
        {content}
        <ChevronRight size={18} color={colors["border-strong"]} style={styles.chevron} />
      </Pressable>
    </Swipe>
  );
}

/**
 * Avenants du chantier pour le patron et le chef d'équipe (le chef ne voit que ses brouillons, la
 * base filtre) ; `enabled` faux : rien n'est lu (exemple, ouvrier).
 */
export function useChantierAmendments(chantierId: string, enabled: boolean): AmendmentSummary[] {
  const [list] = useFocusData(
    useCallback(
      () => (enabled ? loadChantierAmendments(chantierId) : Promise.resolve([])),
      [chantierId, enabled],
    ),
    undefined,
    `avenants:${chantierId}`,
  );
  return list ?? NO_AMENDMENTS;
}
const NO_AMENDMENTS: AmendmentSummary[] = [];

/**
 * « 2 avenants · refusé, acompte à payer » : ce que la ligne fermée doit dire, comme sur le site.
 * Un avenant signé sans suite ne dit rien de plus.
 */
export function amendmentsSummary(amendments: readonly AmendmentSummary[]): string | null {
  if (amendments.length === 0) return null;
  const l = fr.proSheet.lines;
  const states = new Set<string>();
  for (const a of amendments) {
    if (a.status === "brouillon" || a.status === "envoye" || a.status === "refuse")
      states.add((t.status[a.status] ?? a.status).toLocaleLowerCase("fr"));
    const deposit = a.state?.deposit?.status;
    if (deposit === "a_payer" || deposit === "en_cours") states.add(l.depositDue);
    if (a.state?.refund?.status === "a_rembourser") states.add(l.refund);
  }
  return [l.amendments(amendments.length), [...states].join(", ")].filter(Boolean).join(" · ");
}

/** Une ligne par avenant, puis « Avenant » entre la signature du devis et la réception. */
export function AmendmentLines({
  chantierId,
  status,
  list,
}: {
  chantierId: string;
  status: string;
  list: readonly AmendmentSummary[];
}) {
  return (
    <>
      {list.map((a) => (
        <Pressable
          key={a.id}
          role="link"
          onPress={() =>
            router.push({
              pathname: "/pro-chantier/[id]/avenant",
              params: { id: chantierId, avenant: a.id },
            })
          }
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <View style={styles.rowMain}>
            <Text style={styles.rowTitle}>{a.number ? t.number(a.number) : t.newTitle}</Text>
            <FicheTag
              text={t.status[a.status] ?? a.status}
              tone={AMENDMENT_STATUS_TONE[a.status]}
            />
            {/* Lot 112 F2 : acompte de l'avenant et trop-perçu à rembourser. */}
            {a.state?.deposit ? (
              <Text style={styles.small}>
                {[
                  fr.moneyOverview.amendmentDeposit(a.number),
                  formatCents(a.state.deposit.amountCents),
                  a.state.deposit.status === "paye" && a.state.deposit.paidOn
                    ? t.depositPaidOn(formatDayMonth(a.state.deposit.paidOn))
                    : t.depositStatus[a.state.deposit.status],
                ].join(" · ")}
              </Text>
            ) : null}
            {a.state?.refund ? (
              <Text style={styles.small}>
                {[
                  t.overpaid,
                  formatCents(a.state.refund.amountCents),
                  a.state.refund.status === "rembourse"
                    ? fr.amendmentRefund.refunded(
                        a.state.refund.refundedOn
                          ? formatDayMonth(a.state.refund.refundedOn)
                          : null,
                      )
                    : fr.amendmentRefund.todo,
                ].join(" · ")}
              </Text>
            ) : null}
          </View>
          <Text style={[styles.amount, a.totalTtcCents < 0 && styles.negative]}>
            {formatSignedCents(a.totalTtcCents)}
          </Text>
          <ChevronRight size={16} color={colors["muted-foreground"]} />
        </Pressable>
      ))}
      {canAmend(status) ? <AmendmentButton chantierId={chantierId} /> : null}
    </>
  );
}

/** Action « Avenant » : nouvel avenant au devis signé. */
export function AmendmentButton({ chantierId }: { chantierId: string }) {
  return (
    <FicheButton
      label={t.open}
      icon={FilePlus2}
      variant="secondary"
      onPress={() =>
        router.push({ pathname: "/pro-chantier/[id]/avenant", params: { id: chantierId } })
      }
    />
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  lineMain: { flex: 1, minWidth: 0, gap: spacing(1), alignItems: "flex-start" },
  lineOpen: { paddingVertical: spacing(3), backgroundColor: colors.surface },
  linePressed: { backgroundColor: colors.background },
  chevron: { alignSelf: "center" },
  designation: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  small: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  amount: {
    fontFamily: font.semibold,
    fontSize: 15,
    color: colors.foreground,
    fontVariant: ["tabular-nums"],
  },
  negative: { color: colors.danger },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowMain: { flex: 1, minWidth: 0, gap: spacing(1), alignItems: "flex-start" },
  rowTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  pressed: { opacity: 0.7 },
});
