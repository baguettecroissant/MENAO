import {
  artisanStageIndex,
  referenceCode,
  type ChantierPayments,
  type ChantierStatus,
  type ScheduleTrancheStatus,
} from "@menao/core";
import type { ArtisanChantierDetail } from "@menao/validation";
import { router } from "expo-router";
import { Check, Lock } from "lucide-react-native";
import type { ReactNode } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { ExampleLock } from "@/components/examples";
import { ChantierBanner, StageStepper } from "@/components/pro/chantier-live";
import { CardHeading, FicheCard, FicheRow, FicheScreen } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { paymentLineDetail } from "@/lib/chantier-payments";
import { formatCents, formatDayAndTime, formatDayMonth, formatSignedCents } from "@/lib/format";
import type { DepositPayment } from "@/lib/pro-chantiers";
import { callRequestClient } from "@/lib/pro-requests";
import { hasDetailedPayments } from "@/lib/retention-view";
import { TrancheBars } from "@/components/pro/payment-schedule";
import { LinkText } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proChantierFiche;
const { colors, font, spacing } = theme;

/**
 * Cadre de la fiche d'un chantier côté artisan, commun aux états avant l'acompte (rendez-vous,
 * devis) et au suivi (F-22). Espace artisan « vivant » (lot 101, ADR 0443) : bandeau photo (dernière
 * photo, sinon la tuile du métier) avec retour, message et appel, « Ville · Client · Devis » et le
 * titre ; frise des six étapes en couleurs ; carte « Prochaine étape » ; puis le contenu de l'état.
 * Les pastilles d'état ne s'affichent que hors des six étapes (annulé, refusé, litige).
 */
export function ChantierFrame({
  detail: c,
  tags,
  photoUrl,
  reference = null,
  unread = 0,
  nextStep,
  footer,
  onRefresh,
  children,
}: {
  detail: ArtisanChantierDetail;
  tags: ReactNode;
  /** Dernière photo du chantier (journal, sinon photo de la demande). */
  photoUrl: string | null;
  /** Numéro du devis envoyé ou signé. */
  reference?: string | null;
  /** Messages non lus de la conversation du chantier. */
  unread?: number;
  nextStep?: ReactNode;
  footer?: ReactNode;
  onRefresh?: () => Promise<unknown>;
  children: ReactNode;
}) {
  const id = c.chantier.id;
  const clientName = [c.client.first_name, c.client.last_name].filter(Boolean).join(" ");
  const meta = [c.ville_nom || c.code_postal, clientName, reference].filter(Boolean).join(" · ");
  const phone = c.client.phone;
  const route = c.lat !== null && c.lon !== null ? { lat: c.lat, lon: c.lon } : null;
  const stage = artisanStageIndex(c.chantier.status);

  return (
    <FicheScreen
      title={t.title}
      // Le bandeau photo défile avec la fiche et passe sous la barre d'état.
      band={<View />}
      // Passé le bandeau, l'heure et la batterie ne se lisent plus sur le texte (F-268, P2-15).
      underStatusBar
      footer={footer}
      onRefresh={onRefresh}
    >
      <ChantierBanner
        photoUrl={photoUrl}
        tradeCode={c.trade ? referenceCode(c.trade) : null}
        meta={meta}
        title={c.chantier.title}
        tags={stage === null ? tags : null}
        unread={unread}
        onMessage={c.origin === "client" ? null : () => router.push(`/conversation/${id}`)}
        onCall={
          phone
            ? () =>
                // Chantier venu d'une demande MENAO : appel tracé comme essai de contact (ADR 0501).
                c.origin === "client"
                  ? void Linking.openURL(`tel:${phone}`)
                  : callRequestClient(c.id, phone)
            : null
        }
        onRoute={
          route
            ? () =>
                WebBrowser.openBrowserAsync(
                  `https://www.openstreetmap.org/?mlat=${route.lat}&mlon=${route.lon}#map=17/${route.lat}/${route.lon}`,
                )
            : null
        }
      />
      {stage !== null ? (
        <StageStepper index={stage} nowLabel={fr.proLive.stageNow[c.chantier.status] ?? null} />
      ) : null}
      {nextStep}
      {children}
    </FicheScreen>
  );
}

/**
 * « Argent du chantier » (droits argent, ADR 0241) : devis signé en grand, barre de ce qui est
 * payé, acompte reçu et solde, toujours recalculés à partir des paiements (règle 5) ; liens vers
 * l'aperçu du devis et de la facture d'acompte (inactifs en exemple).
 */
export function MoneyCard({
  totalCents,
  progress,
  deposit,
  depositInvoiceId,
  startInvoiceId = null,
  quoteId,
  balance,
  start = null,
  schedule,
  status = null,
  money = null,
  chantierId = null,
  example,
}: {
  totalCents: number;
  progress: { paidCents: number; remainingCents: number } | null;
  deposit: DepositPayment | null;
  depositInvoiceId: string | null;
  /** Facture de l'acompte du démarrage, lien à part (F-262). */
  startInvoiceId?: string | null;
  quoteId: string | null;
  /** Solde reçu (chantier clôturé). */
  balance: { paidAt: string; cents: number } | null;
  /** Paiement au démarrage des travaux (F-146), s'il est prévu. */
  start?: { cents: number; paidAt: string | null } | null;
  /** Échéancier du devis signé, tranche par tranche (lot 101) : barres de l'échéancier. */
  schedule?: readonly ScheduleTrancheStatus[];
  /** État du chantier : tranche due marquée « à encaisser » (F-268). */
  status?: ChantierStatus | null;
  /** Argent du chantier lu en base (chantier_money_summary, F-297). */
  money?: ChantierPayments | null;
  /** Lien « Paiements du chantier » (F-297). */
  chantierId?: string | null;
  example: boolean;
}) {
  const tp = fr.proChantierPayments;
  const links = (
    <>
      {chantierId && money ? (
        <ExampleLock locked={example}>
          <LinkText
            label={tp.title}
            onPress={() => router.push(`/pro-chantier/${chantierId}/paiements`)}
          />
        </ExampleLock>
      ) : null}
      {quoteId ? (
        <ExampleLock locked={example}>
          <LinkText
            label={t.money.viewQuote}
            onPress={() => router.push(`/document/devis/${quoteId}`)}
          />
        </ExampleLock>
      ) : null}
      {depositInvoiceId ? (
        <ExampleLock locked={example}>
          <LinkText
            label={t.money.depositInvoice}
            onPress={() => router.push(`/document/facture/${depositInvoiceId}`)}
          />
        </ExampleLock>
      ) : null}
      {startInvoiceId ? (
        <ExampleLock locked={example}>
          <LinkText
            label={t.money.startInvoice}
            onPress={() => router.push(`/document/facture/${startInvoiceId}`)}
          />
        </ExampleLock>
      ) : null}
    </>
  );
  // Avenants, situations ou retenue de garantie (F-297, lot 114) : devis signé, avenants signés,
  // total du chantier et ce qui est encaissé, lus en base ; le détail ligne par ligne dans
  // « Paiements du chantier ».
  if (hasDetailedPayments(money)) {
    const solde = money.lines.find((l) => l.kind === "solde");
    const retenue = money.lines.find((l) => l.kind === "retenue");
    return (
      <FicheCard gap={3}>
        <View style={styles.scheduleHead}>
          <Text role="heading" style={styles.scheduleTitle}>
            {t.money.title}
          </Text>
          <Text style={styles.scheduleTotal}>{formatCents(money.totalCents)}</Text>
        </View>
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
        <Text style={styles.collected}>{tp.collected(formatCents(money.collectedCents))}</Text>
        <View style={styles.links}>{links}</View>
      </FicheCard>
    );
  }
  // Espace artisan « vivant » (lot 101) : l'échéancier en barres, vert quand c'est reçu, sous le
  // titre « Argent du chantier » comme sur le site (F-268, point 66).
  if (schedule && schedule.length > 0) {
    return (
      <FicheCard gap={3}>
        <View style={styles.scheduleHead}>
          <Text role="heading" style={styles.scheduleTitle}>
            {t.money.title}
          </Text>
          <Text style={styles.scheduleTotal}>{formatCents(totalCents)}</Text>
        </View>
        <TrancheBars tranches={schedule} status={status} />
        <View style={styles.links}>{links}</View>
      </FicheCard>
    );
  }
  const paid = progress?.paidCents ?? 0;
  const share = totalCents > 0 ? Math.min(1, Math.max(0, paid / totalCents)) : 0;
  const depositPaid = deposit?.status === "paye" ? deposit : null;
  return (
    <FicheCard gap={3}>
      <CardHeading
        title={t.money.title}
        right={
          quoteId ? (
            <ExampleLock locked={example}>
              <LinkText
                label={t.money.viewQuote}
                onPress={() => router.push(`/document/devis/${quoteId}`)}
              />
            </ExampleLock>
          ) : null
        }
      />
      <View style={styles.tight}>
        <Text style={styles.meta}>{t.money.signedQuote}</Text>
        <Text style={styles.amount}>{formatCents(totalCents)}</Text>
      </View>
      <View
        style={styles.bar}
        role="progressbar"
        aria-label={t.money.progress(formatCents(paid), formatCents(totalCents))}
      >
        <View style={[styles.barFill, { width: `${share * 100}%` }]} />
      </View>
      <View>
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
      {depositInvoiceId ? (
        <ExampleLock locked={example}>
          <LinkText
            label={t.money.depositInvoice}
            onPress={() => router.push(`/document/facture/${depositInvoiceId}`)}
          />
        </ExampleLock>
      ) : null}
      {startInvoiceId ? (
        <ExampleLock locked={example}>
          <LinkText
            label={t.money.startInvoice}
            onPress={() => router.push(`/document/facture/${startInvoiceId}`)}
          />
        </ExampleLock>
      ) : null}
      {chantierId && money ? (
        <ExampleLock locked={example}>
          <LinkText
            label={tp.title}
            onPress={() => router.push(`/pro-chantier/${chantierId}/paiements`)}
          />
        </ExampleLock>
      ) : null}
    </FicheCard>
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
      <Text style={strong ? styles.lineAmount : styles.rowAmount}>{amount}</Text>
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

/**
 * « Planning » : date de démarrage (à confirmer tant qu'elle ne l'est pas), lien vers l'agenda et,
 * chantier planifié, « Modifier la date de démarrage ».
 */
export function PlanningCard({
  startAt,
  onEdit,
}: {
  startAt: string | null;
  onEdit: (() => void) | null;
}) {
  const start = startAt ? formatDayAndTime(startAt) : null;
  return (
    <FicheCard gap={2}>
      <CardHeading
        title={t.planning.title}
        link={{ label: t.planning.agenda, onPress: () => router.push("/pro-agenda") }}
      />
      <View>
        <FicheRow
          label={t.planning.start}
          value={start ? t.planning.startValue(start.day, start.time) : t.planning.toConfirm}
        />
      </View>
      {onEdit ? <LinkText label={t.planning.edit} onPress={onEdit} /> : null}
    </FicheCard>
  );
}

/** « Notes privées » du rendez-vous : texte, « Modifier » ou « Ajouter », mention de visibilité. */
export function NotesCard({
  chantierId,
  notes,
  example,
}: {
  chantierId: string;
  notes: string | null;
  example: boolean;
}) {
  return (
    <FicheCard gap={2}>
      <CardHeading
        title={fr.proAppointment.notes}
        link={
          example
            ? null
            : {
                label: notes ? t.notes.edit : t.notes.add,
                onPress: () =>
                  router.push({
                    pathname: "/pro-chantier/[id]/notes",
                    params: { id: chantierId, notes: notes ?? "" },
                  }),
              }
        }
      />
      {notes ? <Text style={styles.notes}>{notes}</Text> : null}
      <View style={styles.lockRow}>
        <Lock size={13} color={colors["muted-foreground"]} />
        <Text style={[styles.meta, styles.flex]}>{fr.proAppointment.notesHint}</Text>
      </View>
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  tight: { gap: spacing(1) },
  flex: { flex: 1 },
  meta: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  amount: {
    fontFamily: font.display,
    fontSize: 30,
    lineHeight: 33,
    letterSpacing: -0.9,
    color: colors.foreground,
  },
  bar: { height: 8, overflow: "hidden", borderRadius: 4, backgroundColor: colors.border },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  moneyLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingVertical: spacing(2.5),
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
  lineLabel: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  lineAmount: { fontFamily: font.display, fontSize: 16, color: colors.foreground },
  scheduleHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  scheduleTitle: { fontFamily: font.bold, fontSize: 17, color: colors.foreground },
  scheduleTotal: { fontFamily: font.display, fontSize: 18, color: colors.foreground },
  links: { flexDirection: "row", flexWrap: "wrap", gap: spacing(4) },
  moneyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: spacing(3),
    paddingVertical: spacing(1),
  },
  rowAmount: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  collected: { fontFamily: font.semibold, fontSize: 13, color: colors.success },
  notes: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  lockRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing(1.5) },
});
