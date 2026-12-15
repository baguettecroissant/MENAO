import { amendmentPayment, type AmendmentPaymentMode, type MoneyOverview } from "@menao/core";
import { router, type Href } from "expo-router";
import { HandCoins, Lock, Wallet } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { CompactDatePicker } from "@/components/date-time-fields";
import { ExampleLock } from "@/components/examples";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheRow,
  FicheTag,
  type FicheTone,
} from "@/components/pro/fiche-kit";
import { SettlementSheet } from "@/components/pro/settlement-sheet";
import { fr } from "@/i18n/fr";
import {
  REFUND_METHODS,
  balanceBeforeAmendmentCents,
  pendingRefunds,
  recordRefund,
  refundByCard,
  type AmendmentDeposit,
  type AmendmentState,
  type RefundMethod,
} from "@/lib/amendments";
import { toIsoDate } from "@/lib/dates";
import { formatCents, formatCivilDay, formatDayMonth, formatSignedCents } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { sharePdf } from "@/lib/pdf";
import { recordSettlement } from "@/lib/pro-settlements";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

/**
 * Argent d'un avenant côté entreprise (lot 112 F2, F-296, maquettes P112F2Acompte et
 * P112F2Avoir) : choix du paiement dans le brouillon (ajouté au solde ou acompte à la signature),
 * état de l'acompte une fois signé avec « J'ai reçu le règlement », trop-perçu (avoir émis par
 * MENAO) et remboursement par carte (Stripe, depuis le compte de l'artisan, règle 12) ou noté.
 * Calculs dans @menao/core et la base (règle 4).
 */
const t = fr.proAmendment;
const tr = fr.amendmentRefund;
const { colors, font, radius, spacing } = theme;
const today = () => toIsoDate(new Date());
const yearAgo = () => toIsoDate(new Date(Date.now() - 366 * 86_400_000));

const DEPOSIT_TONES: Record<AmendmentDeposit["status"], FicheTone> = {
  a_payer: "warning",
  en_cours: "primary",
  paye: "success",
  au_solde: "neutral",
};

/** Choix en carte : rond, titre, précision, et ce qui suit le choix (champ du pourcentage). */
function ChoiceCard({
  title,
  hint,
  selected,
  onPress,
  children,
}: {
  title: string;
  hint: string;
  selected: boolean;
  onPress: () => void;
  children?: ReactNode;
}) {
  return (
    <Pressable
      role="radio"
      aria-checked={selected}
      aria-label={title}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={[styles.choice, selected && styles.choiceOn]}
    >
      <View style={styles.choiceHead}>
        <View style={[styles.radio, selected && styles.radioOn]} />
        <View style={styles.grow}>
          <Text style={styles.choiceTitle}>{title}</Text>
          <Text style={styles.choiceHint}>{hint}</Text>
        </View>
      </View>
      {children}
    </Pressable>
  );
}

/**
 * « Paiement de l'avenant » d'un avenant envoyé ou signé (F-297) : lecture seule, « Acompte 30 % »
 * (ou « Ajouté au solde ») et les deux montants, sans champ à modifier.
 */
export function AmendmentPaymentSummary({
  totalTtcCents,
  mode,
  depositPercent,
}: {
  totalTtcCents: number;
  mode: AmendmentPaymentMode;
  depositPercent: number;
}) {
  if (totalTtcCents <= 0) return null;
  const preview = amendmentPayment(totalTtcCents, { mode, depositPercent });
  const deposit = mode === "acompte" && depositPercent > 0;
  return (
    <FicheCard padding={4} gap={2.5}>
      <CardHeading title={t.paymentTitle} size={17} />
      <Text style={styles.choiceTitle}>
        {deposit ? t.depositLine(depositPercent) : t.paymentModes.solde.title}
      </Text>
      <View style={styles.split}>
        <FicheRow label={t.atSignature} value={formatCents(preview.depositCents)} />
        <FicheRow label={t.addedToBalance} value={formatSignedCents(preview.toBalanceCents)} />
      </View>
    </FicheCard>
  );
}

/**
 * « Paiement de l'avenant » (brouillon) : ajouté au solde, ou acompte à la signature avec son
 * pourcentage (proposé : celui du devis) ; aperçu « À la signature » / « Ajouté au solde »
 * (amendmentPayment). Rien pour un avenant qui ne fait pas monter le total.
 */
export function AmendmentPaymentCard({
  totalTtcCents,
  mode,
  percentText,
  proposed,
  error,
  onMode,
  onPercent,
}: {
  totalTtcCents: number;
  mode: AmendmentPaymentMode;
  percentText: string;
  /** Le pourcentage proposé vient de l'acompte du devis. */
  proposed: boolean;
  error: string | null;
  onMode: (mode: AmendmentPaymentMode) => void;
  onPercent: (text: string) => void;
}) {
  if (totalTtcCents <= 0) return null;
  const percent = Number(percentText) || 0;
  const preview = amendmentPayment(totalTtcCents, { mode, depositPercent: percent });
  return (
    <FicheCard padding={4} gap={2.5}>
      <CardHeading title={t.paymentTitle} size={17} />
      <View role="radiogroup" aria-label={t.paymentTitle} style={styles.choices}>
        <ChoiceCard
          title={t.paymentModes.solde.title}
          hint={t.paymentModes.solde.hint}
          selected={mode === "solde"}
          onPress={() => onMode("solde")}
        />
        <ChoiceCard
          title={t.paymentModes.acompte.title}
          hint={t.paymentModes.acompte.hint}
          selected={mode === "acompte"}
          onPress={() => onMode("acompte")}
        >
          {mode === "acompte" ? (
            <View style={styles.percentRow}>
              <View style={[styles.percentField, error !== null && styles.percentInvalid]}>
                <TextInput
                  value={percentText}
                  onChangeText={(text) => onPercent(text.replace(/\D/g, ""))}
                  keyboardType="number-pad"
                  maxLength={2}
                  accessibilityLabel={t.depositPercentLabel}
                  style={styles.percentInput}
                />
                <Text style={styles.percentSign}>%</Text>
              </View>
              {proposed ? (
                <Text style={[styles.choiceHint, styles.grow]}>{t.depositProposed}</Text>
              ) : null}
            </View>
          ) : null}
        </ChoiceCard>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.split}>
        <FicheRow label={t.atSignature} value={formatCents(preview.depositCents)} />
        <FicheRow label={t.addedToBalance} value={formatSignedCents(preview.toBalanceCents)} />
      </View>
    </FicheCard>
  );
}

/**
 * Acompte d'un avenant signé : montant, état (demandé, payé le…, compris dans le solde), facture
 * d'acompte, délai de 7 jours si signé sur place, et « J'ai reçu le règlement » (patron).
 */
export function AmendmentDepositCard({
  state,
  deposit,
  number,
  chantierId,
  amendmentId,
  clientName,
  onsiteUntil,
  patron,
  onChanged,
}: {
  state: AmendmentState;
  deposit: AmendmentDeposit;
  number: number | null;
  chantierId: string;
  amendmentId: string;
  clientName: string | null;
  onsiteUntil: string | null;
  patron: boolean;
  onChanged: () => void;
}) {
  const [settling, setSettling] = useState(false);
  const status =
    deposit.status === "paye" && deposit.paidOn
      ? t.depositPaidOn(formatDayMonth(deposit.paidOn))
      : (t.depositStatus[deposit.status] ?? deposit.status);
  return (
    <FicheCard padding={4} gap={2.5}>
      <CardHeading
        title={t.depositTitle}
        size={17}
        right={<FicheTag text={status} tone={DEPOSIT_TONES[deposit.status]} dot />}
      />
      <FicheRow
        label={t.depositLine(state.depositPercent)}
        value={formatCents(deposit.amountCents)}
      />
      <FicheRow label={t.withBalance} value={formatSignedCents(state.toBalanceCents)} />
      {deposit.status === "a_payer" && onsiteUntil ? (
        <Notice tone="info">{t.onsiteWait(formatCivilDay(onsiteUntil))}</Notice>
      ) : null}
      {deposit.invoiceId && deposit.invoiceNumero ? (
        <Pressable
          role="link"
          hitSlop={6}
          onPress={() =>
            void sharePdf({ invoiceId: deposit.invoiceId ?? "" }, deposit.invoiceNumero ?? "")
          }
        >
          <Text style={styles.link}>{t.depositInvoice(deposit.invoiceNumero)}</Text>
        </Pressable>
      ) : null}
      {patron && deposit.status === "a_payer" ? (
        <>
          <FicheButton
            label={fr.proSettlement.open}
            icon={HandCoins}
            variant="secondary"
            onPress={() => setSettling(true)}
          />
          <SettlementSheet
            visible={settling}
            heading={fr.moneyOverview.amendmentDeposit(number)}
            amountCents={deposit.amountCents}
            clientName={clientName}
            onRecord={(input) =>
              recordSettlement({ ...input, chantierId, kind: "acompte_avenant", amendmentId })
            }
            onClose={() => setSettling(false)}
            onDone={() => {
              setSettling(false);
              onChanged();
            }}
          />
        </>
      ) : null}
    </FicheCard>
  );
}

/**
 * Trop-perçu après un avenant (maquette P112F2Avoir) : « Ce que fait MENAO » (reste avant
 * l'avenant, avenant, solde à zéro, avoir émis) puis « Rembourser <client> » (À faire) avec le
 * choix par carte ou noté, et « Remboursé le … » une fois fait.
 */
export function AmendmentRefundCards({
  state,
  number,
  totalTtcCents,
  clientName,
  patron,
  onChanged,
}: {
  state: AmendmentState;
  number: number | null;
  totalTtcCents: number;
  clientName: string | null;
  patron: boolean;
  onChanged: () => void;
}) {
  const refund = state.refund;
  if (!refund) return null;
  const notes = state.creditNotes.filter((n) => n.refundStatus !== null);
  const pending = pendingRefunds(state);
  const numeros = notes.map((n) => n.numero).join(", ");
  return (
    <>
      <FicheCard padding={4} gap={2}>
        <CardHeading title={t.menaoTitle} size={17} />
        <FicheRow
          label={t.balanceBefore}
          value={formatCents(balanceBeforeAmendmentCents(refund.amountCents, totalTtcCents))}
        />
        <FicheRow label={t.amendmentTtc(number)} value={formatSignedCents(totalTtcCents)} />
        <FicheRow label={t.balanceAfter} value={formatCents(0)} />
        <View style={styles.overpaid}>
          <View style={styles.grow}>
            <Text style={styles.overpaidTitle}>{t.overpaid}</Text>
            {numeros ? <Text style={styles.choiceHint}>{t.creditAtSignature(numeros)}</Text> : null}
          </View>
          <Text style={styles.overpaidAmount}>{formatCents(refund.amountCents)}</Text>
        </View>
      </FicheCard>
      {patron ? (
        <RefundCard
          title={tr.title(clientName)}
          invoiceIds={pending.map((n) => n.invoiceId)}
          amountCents={refund.amountCents}
          refundedOn={refund.status === "rembourse" ? refund.refundedOn : null}
          canRefundByCard={refund.canRefundByCard}
          onDone={onChanged}
        />
      ) : null}
    </>
  );
}

/** « Rembourser <client> » : choix par carte (si un paiement carte existe) ou noté, puis le bouton. */
function RefundCard({
  title,
  invoiceIds,
  amountCents,
  refundedOn,
  canRefundByCard,
  onDone,
}: {
  title: string;
  invoiceIds: readonly string[];
  amountCents: number;
  refundedOn: string | null;
  canRefundByCard: boolean;
  onDone: () => void;
}) {
  const done = invoiceIds.length === 0;
  return (
    <FicheCard padding={4} gap={2.5}>
      <CardHeading
        title={title}
        size={17}
        right={
          done ? (
            <FicheTag
              text={tr.refunded(refundedOn ? formatDayMonth(refundedOn) : null)}
              tone="success"
              dot
            />
          ) : (
            <FicheTag text={tr.todo} tone="warning" dot />
          )
        }
      />
      {done ? null : (
        <RefundForm
          invoiceIds={invoiceIds}
          amountCents={amountCents}
          canRefundByCard={canRefundByCard}
          onDone={onDone}
        />
      )}
    </FicheCard>
  );
}

/**
 * Formulaire du remboursement : par carte (confirmation, puis refund-create) ou noté (moyen et
 * date, artisan_record_refund). Partagé par l'avenant et « À rembourser » dans Argent.
 */
function RefundForm({
  invoiceIds,
  amountCents,
  canRefundByCard,
  onDone,
}: {
  invoiceIds: readonly string[];
  amountCents: number;
  canRefundByCard: boolean;
  onDone: () => void;
}) {
  const [way, setWay] = useState<"carte" | "note">(canRefundByCard ? "carte" : "note");
  const [method, setMethod] = useState<RefundMethod>("virement");
  const [refundedOn, setRefundedOn] = useState(today);
  const [busy, setBusy] = useState(false);
  const amount = formatCents(amountCents);

  async function byCard() {
    setBusy(true);
    const failed = await refundByCard(invoiceIds);
    setBusy(false);
    if (failed) return toast.error(failed);
    toast.success(tr.cardDone);
    onDone();
  }

  async function submit() {
    if (way === "carte") {
      Alert.alert(tr.confirmTitle, tr.confirmText(amount), [
        { text: tr.keep, style: "cancel" },
        { text: tr.confirm, onPress: () => void byCard() },
      ]);
      return;
    }
    setBusy(true);
    const failed = await recordRefund({ invoiceIds, method, refundedOn });
    setBusy(false);
    if (failed) return toast.error(failed);
    toast.success(tr.done);
    onDone();
  }

  return (
    <View style={styles.form}>
      <View role="radiogroup" aria-label={tr.sheetTitle} style={styles.choices}>
        {canRefundByCard ? (
          <ChoiceCard
            title={tr.byCard}
            hint={tr.byCardHint}
            selected={way === "carte"}
            onPress={() => setWay("carte")}
          />
        ) : null}
        <ChoiceCard
          title={tr.byHand}
          hint={tr.byHandHint}
          selected={way === "note"}
          onPress={() => setWay("note")}
        />
      </View>
      {way === "note" ? (
        <>
          <View style={styles.methods} role="radiogroup" aria-label={tr.method}>
            {REFUND_METHODS.map((m) => (
              <Pressable
                key={m}
                role="radio"
                aria-checked={method === m}
                onPress={() => setMethod(m)}
                style={[styles.method, method === m && styles.methodOn]}
              >
                <Text style={[styles.methodLabel, method === m && styles.methodLabelOn]}>
                  {fr.proSettlement.methods[m]}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.dateRow}>
            <Text style={styles.label}>{tr.refundedOn}</Text>
            <CompactDatePicker
              label={tr.refundedOn}
              date={refundedOn}
              minDate={yearAgo()}
              maxDate={today()}
              onDate={setRefundedOn}
            />
          </View>
        </>
      ) : null}
      <FicheButton
        label={tr.submit(amount)}
        icon={way === "carte" ? Wallet : Lock}
        tall
        loading={busy}
        onPress={() => void submit()}
      />
    </View>
  );
}

type RefundItem = MoneyOverview["refunds"][number];

/** « À rembourser » dans Argent : un avoir de trop-perçu par ligne, « Rembourser » ouvre la feuille. */
export function MoneyRefunds({
  refunds,
  locked,
  onRefresh,
}: {
  refunds: readonly RefundItem[];
  locked: boolean;
  onRefresh: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState<RefundItem | null>(null);
  if (refunds.length === 0) return null;
  const tm = fr.moneyOverview;
  return (
    <View style={styles.list}>
      <View style={styles.listHead}>
        <CardHeading
          title={tm.refundsTitle}
          size={17}
          right={
            <Text style={styles.listTotal}>
              {formatCents(refunds.reduce((sum, r) => sum + r.amountCents, 0))}
            </Text>
          }
        />
      </View>
      {refunds.map((item) => (
        <View key={item.invoiceId} style={styles.row}>
          <Pressable
            role="link"
            onPress={() => router.push(`/pro-chantier/${item.chantierId}` as Href)}
            style={({ pressed }) => [styles.rowHead, pressed && styles.pressed]}
          >
            <View style={styles.grow}>
              <Text style={styles.strong}>{item.client || item.chantier}</Text>
              <Text style={styles.meta}>
                {[
                  tm.refundMeta(item.numero, item.amendmentNumber),
                  item.client ? item.chantier : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
            <Text style={styles.strong}>{formatCents(item.amountCents)}</Text>
          </Pressable>
          <View style={styles.rowActions}>
            <FicheTag text={tr.todo} tone="warning" dot />
            <ExampleLock locked={locked}>
              <FicheButton
                label={tr.open}
                icon={Wallet}
                variant="secondary"
                onPress={() => setOpen(item)}
              />
            </ExampleLock>
          </View>
        </View>
      ))}
      <BottomSheet
        visible={open !== null}
        onClose={() => setOpen(null)}
        title={open ? tr.title(open.client || null) : tr.sheetTitle}
        closeLabel={tr.close}
      >
        {open ? (
          <RefundForm
            invoiceIds={[open.invoiceId]}
            amountCents={open.amountCents}
            canRefundByCard={open.canRefundByCard}
            onDone={() => {
              setOpen(null);
              void onRefresh();
            }}
          />
        ) : null}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  form: { gap: spacing(3) },
  choices: { gap: spacing(2) },
  choice: {
    gap: spacing(2),
    padding: spacing(3),
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  choiceOn: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors["primary-softer"],
  },
  choiceHead: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2.5) },
  radio: {
    width: 20,
    height: 20,
    marginTop: 1,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  radioOn: { borderWidth: 6, borderColor: colors.primary },
  choiceTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  choiceHint: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  percentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingLeft: spacing(7.5),
  },
  percentField: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    height: 40,
    paddingHorizontal: spacing(3),
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  percentInvalid: { borderColor: colors.danger },
  percentInput: {
    minWidth: 26,
    padding: 0,
    fontFamily: font.bold,
    fontSize: 16,
    color: colors.foreground,
    fontVariant: ["tabular-nums"],
  },
  percentSign: { fontFamily: font.medium, fontSize: 15, color: colors["muted-foreground"] },
  error: { fontFamily: font.regular, fontSize: 13, color: colors.danger },
  split: {
    gap: spacing(1.5),
    paddingTop: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  link: {
    fontFamily: font.semibold,
    fontSize: 14,
    color: colors["primary-strong"],
    textDecorationLine: "underline",
  },
  overpaid: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing(3),
    marginTop: spacing(1),
    padding: spacing(3),
    borderRadius: radius.input,
    backgroundColor: colors["warning-soft"],
  },
  overpaidTitle: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  overpaidAmount: {
    fontFamily: font.display,
    fontSize: 22,
    letterSpacing: -0.5,
    color: colors.warning,
    fontVariant: ["tabular-nums"],
  },
  methods: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  method: {
    flexGrow: 1,
    flexBasis: "45%",
    alignItems: "center",
    paddingVertical: spacing(3),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  methodOn: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors["primary-soft"],
  },
  methodLabel: { fontFamily: font.semibold, fontSize: 13, color: colors.foreground },
  methodLabelOn: { color: colors["primary-strong"] },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  label: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  list: {
    overflow: "hidden",
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  listHead: { paddingTop: 14, paddingBottom: 10, paddingHorizontal: spacing(4) },
  listTotal: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  row: {
    gap: spacing(2),
    paddingVertical: 14,
    paddingHorizontal: spacing(4),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowHead: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  rowActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  strong: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  meta: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
});
