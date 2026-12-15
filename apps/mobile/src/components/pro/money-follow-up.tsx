import {
  MONEY_REMINDER_DAYS,
  canRemindNow,
  daysSince,
  nextAutoReminder,
  openItemLevel,
  openTotalCents,
  type MoneyOverview,
} from "@menao/core";
import { router, type Href } from "expo-router";
import { CircleHelp, HandCoins, Send } from "lucide-react-native";
import { Fragment, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { ExampleLock } from "@/components/examples";
import { CardHeading, FicheButton, FicheTag, type FicheTone } from "@/components/pro/fiche-kit";
import { SettlementSheet } from "@/components/pro/settlement-sheet";
import { ToolSwitch } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { useExamplesActive } from "@/lib/examples";
import { formatCents, formatDayMonth } from "@/lib/format";
import { sharePdf } from "@/lib/pdf";
import { recordSettlement, settleInvoice } from "@/lib/pro-settlements";
import { sendPaymentReminder, setAutoReminders } from "@/lib/pro-quotes";
import { toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.moneyOverview;
const { colors, font, radius, spacing } = theme;
type OpenItem = MoneyOverview["open"][number];
type OpenInvoice = MoneyOverview["openInvoices"][number];

/** « Acompte », « Solde »… ou « Acompte avenant n° 2 » (lot 112 F2). */
const kindLabel = (item: OpenItem) =>
  item.kind === "acompte_avenant"
    ? t.amendmentDeposit(item.amendmentNumber ?? null)
    : (t.kinds[item.kind] ?? "");

const LEVEL_TONES: Record<ReturnType<typeof openItemLevel>, FicheTone> = {
  recent: "neutral",
  a_relancer: "warning",
  en_retard: "danger",
};

/**
 * Suivi de l'argent (F-87, ADR 0237), agent comptable avancé, sous la vue d'ensemble d'Argent comme
 * sur le site (ADR 0447) : ce qui reste à encaisser avec l'ancienneté, la frise des relances et
 * « Relancer », la carte des relances automatiques, puis ce qui cloche. Les chiffres du mois sont
 * déjà dans la vue d'ensemble. Calculs dans @menao/core (règle 4).
 */
export function MoneyFollowUp({
  overview,
  onRefresh,
}: {
  overview: MoneyOverview;
  onRefresh: () => Promise<unknown>;
}) {
  const [auto, setAuto] = useState(overview.autoReminders);
  const [savingAuto, setSavingAuto] = useState(false);
  const examples = useExamplesActive();
  const [settling, setSettling] = useState<OpenItem | null>(null);
  const [settlingInvoice, setSettlingInvoice] = useState<OpenInvoice | null>(null);

  /** « Relancer » : relancer le client ou ouvrir le chantier (ADR 0238), 3 jours entre deux relances. */
  function actions(item: OpenItem) {
    const open = () => router.push(`/pro-chantier/${item.chantierId}` as Href);
    const allowed = canRemindNow(item.lastReminder, new Date());
    Alert.alert(item.chantier, allowed ? t.remindHint : t.remindTooSoon, [
      ...(allowed
        ? [
            {
              text: t.remind,
              onPress: async () => {
                const failed = await sendPaymentReminder(item.chantierId, item.kind);
                if (failed) toast.error(failed);
                else {
                  toast.success(t.reminded);
                  void onRefresh();
                }
              },
            },
          ]
        : []),
      // Règlement reçu hors MENAO (lot 111 C1) : la feuille de saisie.
      { text: fr.proSettlement.open, onPress: () => setSettling(item) },
      { text: t.openChantier, onPress: open },
      { text: t.cancel, style: "cancel" as const },
    ]);
  }

  async function toggleAuto(next: boolean) {
    if (savingAuto) return;
    setAuto(next);
    setSavingAuto(true);
    const failed = await setAutoReminders(next);
    setSavingAuto(false);
    if (failed) {
      setAuto(!next);
      toast.error(failed);
    } else toast.success(next ? t.autoOn : t.autoOff);
  }
  const now = new Date();
  const openTotal = openTotalCents([...overview.open, ...overview.openInvoices]);

  return (
    <>
      <View style={styles.list}>
        <View style={styles.listHead}>
          <CardHeading
            title={t.openTitle}
            size={17}
            right={<Text style={styles.listTotal}>{formatCents(openTotal)}</Text>}
          />
        </View>
        {overview.open.length + overview.openInvoices.length === 0 ? (
          <Text style={[styles.empty, styles.rowBorder]}>{t.openEmpty}</Text>
        ) : (
          overview.open.map((item) => (
            <OpenRow
              key={`${item.chantierId}-${item.kind}-${item.amendmentId ?? ""}`}
              item={item}
              now={now}
              auto={auto}
              onRemind={() => actions(item)}
              locked={examples}
            />
          ))
        )}
        {/* Factures libres (lot 111 C2a) et situations (C2b) à régler : pas de relance, règlement noté. */}
        {overview.openInvoices.map((item) => {
          const kindLabel =
            item.kind === "situation" ? t.situationNumber(item.situation ?? 1) : t.kinds.libre;
          const late = item.dueOn !== null && item.dueOn < now.toISOString().slice(0, 10);
          return (
            <View key={item.invoiceId} style={[styles.row, styles.rowBorder]}>
              <Pressable
                role="button"
                aria-label={`${item.client || item.title}, ${kindLabel} ${item.numero}, ${formatCents(item.amountCents)}`}
                onPress={() => void sharePdf({ invoiceId: item.invoiceId }, item.numero)}
                style={({ pressed }) => [styles.rowHead, pressed && styles.pressed]}
              >
                <View style={styles.rowTitles}>
                  <Text style={styles.strong}>{item.client || item.title}</Text>
                  <Text style={styles.meta}>
                    {[kindLabel, item.numero, item.client ? item.title : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </View>
                <Text style={styles.strong}>{formatCents(item.amountCents)}</Text>
              </Pressable>
              <View style={styles.remindRow}>
                {item.dueOn ? (
                  <FicheTag
                    text={t.dueOn(formatDayMonth(item.dueOn))}
                    tone={late ? "danger" : "neutral"}
                    dot
                  />
                ) : (
                  <View />
                )}
                <ExampleLock locked={examples}>
                  <FicheButton
                    label={fr.proInvoices.settle}
                    icon={HandCoins}
                    variant="secondary"
                    onPress={() => setSettlingInvoice(item)}
                  />
                </ExampleLock>
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.card}>
        <View style={styles.autoHead}>
          <View style={styles.flex}>
            <CardHeading title={t.autoTitle} size={17} />
          </View>
          <ExampleLock locked={examples}>
            <ToolSwitch
              label={t.autoLabel}
              value={auto}
              onChange={(next) => void toggleAuto(next)}
            />
          </ExampleLock>
        </View>
        <Text style={styles.text}>{t.autoText}</Text>
        <View style={styles.autoSteps}>
          {MONEY_REMINDER_DAYS.map((days) => (
            <View key={days} style={styles.autoStep}>
              <View style={styles.autoBadge}>
                <Text style={styles.autoBadgeText}>{t.stepLabel(days)}</Text>
              </View>
              <Text style={styles.autoStepText}>{t.stepText(days)}</Text>
            </View>
          ))}
        </View>
        <View style={styles.note}>
          <CircleHelp size={15} color={colors["muted-foreground"]} style={styles.noteIcon} />
          <Text style={[styles.text, styles.flex]}>{t.manualNote}</Text>
        </View>
      </View>

      {overview.withoutInvoice.length > 0 ? (
        <View style={styles.card}>
          <CardHeading title={t.checkTitle} size={17} />
          {overview.withoutInvoice.map((item) => (
            <Pressable
              key={`${item.chantierId}-${item.kind}-${item.paidAt}`}
              role="link"
              onPress={() => router.push(`/pro-chantier/${item.chantierId}` as Href)}
              style={({ pressed }) => [styles.checkRow, pressed && styles.pressed]}
            >
              <View style={styles.flex}>
                <Text style={styles.strong}>{item.chantier}</Text>
                <Text style={styles.meta}>
                  {[
                    t.withoutInvoice(t.kinds[item.kind] ?? ""),
                    item.paidAt ? formatDayMonth(item.paidAt) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </View>
              <Text style={styles.strong}>{formatCents(item.amountCents)}</Text>
            </Pressable>
          ))}
          <Text style={styles.meta}>{t.withoutInvoiceHint}</Text>
        </View>
      ) : null}
      <Text style={styles.ttc}>{t.ttc}</Text>
      {settlingInvoice ? (
        <SettlementSheet
          visible
          heading={`${settlingInvoice.kind === "situation" ? t.situationNumber(settlingInvoice.situation ?? 1) : t.kinds.libre} ${settlingInvoice.numero}`}
          amountCents={settlingInvoice.amountCents}
          clientName={settlingInvoice.client || null}
          onRecord={({ method, receivedOn, reference }) =>
            settleInvoice({
              invoiceId: settlingInvoice.invoiceId,
              method,
              receivedOn,
              reference,
            })
          }
          onClose={() => setSettlingInvoice(null)}
          onDone={() => {
            setSettlingInvoice(null);
            void onRefresh();
          }}
        />
      ) : null}
      {settling ? (
        <SettlementSheet
          visible
          chantierId={settling.chantierId}
          kind={settling.kind}
          heading={settling.kind === "acompte_avenant" ? kindLabel(settling) : null}
          onRecord={
            settling.kind === "acompte_avenant"
              ? (input) =>
                  recordSettlement({
                    ...input,
                    chantierId: settling.chantierId,
                    kind: "acompte_avenant",
                    amendmentId: settling.amendmentId ?? null,
                  })
              : undefined
          }
          amountCents={settling.amountCents}
          clientName={settling.chantier}
          onClose={() => setSettling(null)}
          onDone={() => {
            setSettling(null);
            void onRefresh();
          }}
        />
      ) : null}
    </>
  );
}

/** Paiement à encaisser : chantier, montant, pastilles, frise des relances, « Relancer », info. */
function OpenRow({
  item,
  now,
  auto,
  onRemind,
  locked,
}: {
  item: OpenItem;
  now: Date;
  auto: boolean;
  onRemind: () => void;
  /** Mode exemples : « Relancer » visible mais inactif. */
  locked: boolean;
}) {
  const days = daysSince(item.since, now);
  const next = auto && !item.lastReminder ? nextAutoReminder(item.since, now) : null;
  const info = item.lastReminder
    ? t.lastReminder(formatDayMonth(item.lastReminder), item.reminders)
    : next
      ? t.nextAuto(formatDayMonth(next))
      : null;
  return (
    <View style={[styles.row, styles.rowBorder]}>
      <Pressable
        role="link"
        aria-label={`${item.chantier}, ${kindLabel(item)}, ${formatCents(item.amountCents)}`}
        onPress={() => router.push(`/pro-chantier/${item.chantierId}` as Href)}
        style={({ pressed }) => [styles.rowHead, pressed && styles.pressed]}
      >
        <View style={styles.rowTitles}>
          <Text style={styles.strong}>{item.chantier}</Text>
          <Text style={styles.meta}>{kindLabel(item)}</Text>
        </View>
        <Text style={styles.strong}>{formatCents(item.amountCents)}</Text>
      </Pressable>
      {days !== null || item.failed ? (
        <View style={styles.tags}>
          {days !== null ? (
            <FicheTag text={t.dueSince(days)} tone={LEVEL_TONES[openItemLevel(days)]} dot />
          ) : null}
          {item.failed ? <FicheTag text={t.failed} tone="danger" /> : null}
        </View>
      ) : null}
      <View style={styles.remindRow}>
        <ReminderTrack sent={Math.min(item.reminders, MONEY_REMINDER_DAYS.length)} />
        <ExampleLock locked={locked}>
          <FicheButton label={t.remindShort} icon={Send} variant="secondary" onPress={onRemind} />
        </ExampleLock>
      </View>
      {info ? <Text style={styles.info}>{info}</Text> : null}
    </View>
  );
}

/** Frise J+7 — J+15 — J+30 : relances faites en points pleins, à venir en points creux. */
function ReminderTrack({ sent }: { sent: number }) {
  return (
    <View accessible aria-label={t.remindersLabel(sent)} style={styles.track}>
      {MONEY_REMINDER_DAYS.map((days, i) => {
        const on = i < sent;
        return (
          <Fragment key={days}>
            {i > 0 ? <View style={[styles.trackLine, i < sent && styles.trackLineOn]} /> : null}
            <View style={styles.trackStep}>
              <View style={[styles.trackDot, on ? styles.trackDotOn : styles.trackDotOff]} />
              <Text style={[styles.trackText, !on && styles.trackTextOff]}>
                {t.stepLabel(days)}
              </Text>
            </View>
          </Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  list: {
    overflow: "hidden",
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  listHead: { paddingTop: 14, paddingBottom: 10, paddingHorizontal: spacing(4) },
  listTotal: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  empty: {
    paddingVertical: 14,
    paddingHorizontal: spacing(4),
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  row: { gap: spacing(2), paddingVertical: 14, paddingHorizontal: spacing(4) },
  rowHead: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  rowTitles: { flex: 1, minWidth: 0, gap: 2 },
  strong: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  meta: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  remindRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  info: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors["muted-foreground"],
  },
  track: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  trackStep: { flexDirection: "row", alignItems: "center", gap: 5 },
  trackDot: { width: 10, height: 10, borderRadius: 5 },
  trackDotOn: { backgroundColor: colors.foreground },
  trackDotOff: {
    borderWidth: 2,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  trackText: { fontFamily: font.semibold, fontSize: 12, color: colors.foreground },
  trackTextOff: { color: colors["muted-foreground"] },
  trackLine: { width: 14, height: 2, backgroundColor: colors.border },
  trackLineOn: { backgroundColor: colors.foreground },
  card: {
    gap: spacing(3),
    padding: 18,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  text: {
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  autoSteps: { gap: 10 },
  autoStep: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  autoBadge: {
    width: 44,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  autoBadgeText: { fontFamily: font.bold, fontSize: 12, color: colors.foreground },
  autoStepText: {
    flex: 1,
    paddingTop: 3,
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.label,
  },
  autoHead: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  note: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2) },
  noteIcon: { marginTop: 2, flexShrink: 0 },
  checkRow: { flexDirection: "row", justifyContent: "space-between", gap: spacing(3) },
  ttc: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors["muted-foreground"],
  },
});
