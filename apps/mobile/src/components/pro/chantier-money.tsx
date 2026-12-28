import type { ChantierPayments, ChantierStatus, ScheduleTrancheStatus } from "@menao/core";
import { router } from "expo-router";
import { Check, ChevronRight, FileText } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { documentInfo, openChantierDocument } from "@/components/chantier/dossier";
import { TrancheBars } from "@/components/pro/payment-schedule";
import { fr } from "@/i18n/fr";
import { paymentLineDetail } from "@/lib/chantier-payments";
import type { ChantierDocument } from "@/lib/chantiers";
import { formatCents, formatDayMonth, formatSignedCents } from "@/lib/format";
import type { DepositPayment } from "@/lib/pro-chantiers";
import { hasDetailedPayments } from "@/lib/retention-view";
import { Notice, Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proChantierFiche;
const tp = fr.proChantierPayments;
const { colors, font, spacing } = theme;

/**
 * « Argent » de la fiche d'un chantier (droits argent, ADR 0241), à l'intérieur de sa ligne
 * (F-455) : devis signé, ce qui est reçu et ce qui reste, toujours recalculés à partir des
 * paiements (règle 5), et l'accès aux « Paiements du chantier ». Les documents ont leur ligne.
 */
export function ChantierMoney({
  totalCents,
  progress,
  deposit,
  balance,
  start = null,
  schedule,
  status,
  money = null,
  chantierId,
}: {
  totalCents: number;
  progress: { paidCents: number; remainingCents: number } | null;
  deposit: DepositPayment | null;
  /** Solde reçu (chantier clôturé). */
  balance: { paidAt: string; cents: number } | null;
  /** Paiement au démarrage des travaux (F-146), s'il est prévu. */
  start?: { cents: number; paidAt: string | null } | null;
  /** Échéancier du devis signé, tranche par tranche (lot 101). */
  schedule?: readonly ScheduleTrancheStatus[];
  /** État du chantier : tranche due marquée « à encaisser » (F-268). */
  status: ChantierStatus;
  /** Argent du chantier lu en base (chantier_money_summary, F-297). */
  money?: ChantierPayments | null;
  chantierId: string;
}) {
  const payments = money ? (
    <Tappable
      role="link"
      onPress={() => router.push(`/pro-chantier/${chantierId}/paiements`)}
      scaleTo={0.985}
      style={styles.more}
    >
      <Text style={styles.moreText}>{tp.title}</Text>
      <ChevronRight size={18} color={colors.ink} />
    </Tappable>
  ) : null;
  // Avenants, situations ou retenue de garantie (F-297, lot 114) : devis signé, avenants signés,
  // total du chantier et ce qui est encaissé, lus en base ; le détail ligne par ligne dans
  // « Paiements du chantier ».
  if (hasDetailedPayments(money)) {
    const solde = money.lines.find((l) => l.kind === "solde");
    const retenue = money.lines.find((l) => l.kind === "retenue");
    return (
      <>
        <View>
          <MoneyRow label={tp.signedQuote} amount={formatCents(money.quoteTotalCents)} />
          {money.amendmentCount > 0 ? (
            <>
              <MoneyRow
                label={tp.amendmentsSigned}
                amount={formatSignedCents(money.amendmentsTotalCents)}
              />
              <MoneyRow label={tp.chantierTotal} amount={formatCents(money.totalCents)} strong />
            </>
          ) : null}
          {solde ? (
            <MoneyLine
              done={solde.state === "paye"}
              label={solde.state === "paye" ? t.money.balanceReceived : t.money.balance}
              detail={solde.state === "paye" ? null : t.money.balanceWhen}
              amount={solde.amountCents}
            />
          ) : null}
          {retenue ? (
            <MoneyLine
              done={retenue.state === "paye"}
              label={tp.retenue}
              detail={paymentLineDetail(retenue)}
              amount={retenue.amountCents}
            />
          ) : null}
        </View>
        {payments}
      </>
    );
  }
  // L'échéancier en barres, vert quand c'est reçu (lot 101).
  if (schedule && schedule.length > 0) {
    return (
      <>
        <MoneyRow label={t.money.signedQuote} amount={formatCents(totalCents)} strong />
        <TrancheBars tranches={schedule} status={status} />
        {payments}
      </>
    );
  }
  const depositPaid = deposit?.status === "paye" ? deposit : null;
  return (
    <>
      <View>
        <MoneyRow label={t.money.signedQuote} amount={formatCents(totalCents)} strong />
        {depositPaid ? (
          <MoneyLine
            done
            label={t.money.depositReceived}
            detail={depositPaid.paid_at ? t.money.on(formatDayMonth(depositPaid.paid_at)) : null}
            amount={depositPaid.amount_cents}
          />
        ) : progress ? (
          <MoneyLine done label={t.money.alreadyPaid} detail={null} amount={progress.paidCents} />
        ) : null}
        {start ? (
          <MoneyLine
            done={start.paidAt !== null}
            label={start.paidAt ? t.money.startReceived : t.money.start}
            detail={start.paidAt ? t.money.on(formatDayMonth(start.paidAt)) : t.money.startWhen}
            amount={start.cents}
          />
        ) : null}
        {balance ? (
          <MoneyLine
            done
            label={t.money.balanceReceived}
            detail={t.money.on(formatDayMonth(balance.paidAt))}
            amount={balance.cents}
          />
        ) : progress ? (
          <MoneyLine
            done={false}
            label={t.money.balance}
            detail={t.money.balanceWhen}
            amount={progress.remainingCents}
          />
        ) : null}
      </View>
      {payments}
    </>
  );
}

/** Ligne « Devis signé », « Avenants signés », « Total du chantier » (F-297). */
function MoneyRow({
  label,
  amount,
  strong = false,
}: {
  label: string;
  amount: string;
  strong?: boolean;
}) {
  return (
    <View style={styles.moneyRow}>
      <Text style={styles.meta}>{label}</Text>
      <Text style={strong ? styles.total : styles.rowAmount}>{amount}</Text>
    </View>
  );
}

function MoneyLine({
  done,
  label,
  detail,
  amount,
}: {
  done: boolean;
  label: string;
  detail: string | null;
  amount: number;
}) {
  return (
    <View style={styles.moneyLine}>
      {done ? (
        <View style={styles.checkDone}>
          <Check size={13} color={colors.success} strokeWidth={3} />
        </View>
      ) : (
        <View style={styles.checkTodo} />
      )}
      <View style={styles.flex}>
        <Text style={styles.lineLabel}>{label}</Text>
        {detail ? <Text style={styles.meta}>{detail}</Text> : null}
      </View>
      <Text style={styles.lineAmount}>{formatCents(amount)}</Text>
    </View>
  );
}

/** Devis, avenants, factures et procès-verbal : une ligne par document, un toucher l'ouvre. */
export function DocumentLines({ documents }: { documents: readonly ChantierDocument[] }) {
  const [failed, setFailed] = useState(false);
  if (documents.length === 0)
    return <Text style={styles.meta}>{fr.chantier.dossier.noDocuments}</Text>;
  return (
    <View>
      {documents.map((d, i) => {
        const { title, meta } = documentInfo(d);
        return (
          <Tappable
            key={`${d.kind}-${d.id}`}
            role="link"
            aria-label={fr.documentPreview.open(title, meta)}
            onPress={async () => {
              setFailed(false);
              setFailed(!(await openChantierDocument(d)));
            }}
            scaleTo={0.985}
            style={[styles.document, i > 0 && styles.separator]}
          >
            <FileText size={20} color={colors.ink} />
            <View style={styles.flex}>
              <Text style={styles.lineLabel}>{title}</Text>
              <Text style={styles.meta}>{meta}</Text>
            </View>
            <ChevronRight size={18} color={colors["subtle-foreground"]} />
          </Tappable>
        );
      })}
      {failed ? <Notice tone="error">{fr.pdf.failed}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  meta: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  moneyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: spacing(3),
    paddingVertical: spacing(1),
  },
  rowAmount: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  total: { fontFamily: font.display, fontSize: 20, letterSpacing: -0.5, color: colors.foreground },
  moneyLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(2.75),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  checkDone: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["success-soft"],
  },
  checkTodo: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors["border-strong"],
  },
  lineLabel: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  lineAmount: { fontFamily: font.display, fontSize: 16, color: colors.foreground },
  more: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: spacing(1) },
  moreText: { fontFamily: font.semibold, fontSize: 15, color: colors.ink },
  document: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: spacing(3) },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
});
