import {
  canRemindNow,
  daysSince,
  nextAutoReminder,
  openItemLevel,
  openTotalCents,
  parisToday,
  quoteReminderState,
  type MoneyOverview,
} from "@menao/core";
import { router, type Href } from "expo-router";
import { Check, ChevronRight, HandCoins, Send } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ExampleLock } from "@/components/examples";
import { GroupTitle } from "@/components/list-kit";
import { CardHeading, FicheButton } from "@/components/pro/fiche-kit";
import { QuoteRemindButton } from "@/components/pro/quote-remind-button";
import { SettlementSheet } from "@/components/pro/settlement-sheet";
import { RealObject, type ObjectName } from "@/components/real-object";
import { fr } from "@/i18n/fr";
import { formatAgo, formatCents, formatDayMonth } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { sharePdf } from "@/lib/pdf";
import { prefetchChantier } from "@/lib/prefetch";
import type { FollowedQuote } from "@/lib/pro-money-ensemble";
import { sendPaymentReminder } from "@/lib/pro-quotes";
import { recordSettlement, settleInvoice } from "@/lib/pro-settlements";
import { Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proLiveMoney;
const tm = fr.moneyOverview;
const { colors, font, spacing } = theme;
type OpenItem = MoneyOverview["open"][number];
type OpenInvoice = MoneyOverview["openInvoices"][number];

/** Au-delà, la suite est dans l'onglet Devis. */
const MAX_QUOTES = 5;

const join = (parts: readonly (string | null | false | undefined)[]) =>
  parts.filter(Boolean).join(" · ");

/** « Acompte », « Solde »… ou « Acompte avenant n° 2 » (lot 112 F2). */
const kindLabel = (item: OpenItem) =>
  item.kind === "acompte_avenant"
    ? tm.amendmentDeposit(item.amendmentNumber ?? null)
    : (tm.kinds[item.kind] ?? "");
const invoiceLabel = (item: OpenInvoice) =>
  item.kind === "situation" ? tm.situationNumber(item.situation ?? 1) : (tm.kinds.libre ?? "");

/** Le geste d'un devis : le modifier, relancer le client, terminer le brouillon ; sinon l'ouvrir. */
type QuoteAction = "modifier" | "relancer" | "terminer" | "ouvrir";
function quoteAction(q: FollowedQuote, remindedAt: string | null | undefined): QuoteAction {
  if (q.status === "revision_demandee") return "modifier";
  if (q.status === "brouillon") return "terminer";
  // `undefined` : la base ne sait pas quand ce devis a été relancé.
  if (remindedAt === undefined) return "ouvrir";
  return quoteReminderState({ sentAt: q.sentAt, remindedAt }) === "possible"
    ? "relancer"
    : "ouvrir";
}

/**
 * « À faire rentrer » (F-455, comme F-454 sur le site, ADR 0616) : ce qui attend un geste pour que
 * l'argent arrive. D'abord les paiements dus (formules avec le comptable avancé, ADR 0238), puis les
 * devis à modifier, à relancer ou à terminer. Un seul bouton plein, sur la première ligne ; les
 * lignes suivantes s'ouvrent d'un toucher.
 */
export function MoneyLines({
  quotes,
  reminders,
  overview,
  dues: untracked,
  onDues,
  allGood,
  locked,
  onRefresh,
  onAllQuotes,
}: {
  quotes: readonly FollowedQuote[];
  /** Dernière relance des devis ; null : inconnue, « Relancer » n'est pas proposé. */
  reminders: Record<string, string | null> | null;
  /** Paiements dus ; null quand la formule ne les suit pas. */
  overview: MoneyOverview | null;
  /** Paiements à recevoir quand la formule ne les suit pas : le total seulement. */
  dues: { count: number; cents: number } | null;
  onDues: () => void;
  /** Vrai s'il n'y a vraiment rien à réclamer : « tout est à jour » ne se dit qu'à ce moment-là. */
  allGood: boolean;
  /** Mode exemples : les gestes restent visibles mais inactifs. */
  locked: boolean;
  onRefresh: () => Promise<unknown>;
  onAllQuotes: () => void;
}) {
  const [now] = useState(() => new Date());
  const [settling, setSettling] = useState<OpenItem | null>(null);
  const [settlingInvoice, setSettlingInvoice] = useState<OpenInvoice | null>(null);
  const open = overview?.open ?? [];
  const invoices = overview?.openInvoices ?? [];
  const dues = open.length + invoices.length;
  const count = dues + (untracked?.count ?? 0) + quotes.length;
  if (count === 0 && !allGood) return null;
  const shown = quotes.slice(0, MAX_QUOTES);
  const first =
    dues > 0
      ? null
      : (shown.find((q) => quoteAction(q, reminders?.[q.quoteId]) !== "ouvrir") ?? null);
  const today = parisToday(now);
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        {count > 0 ? (
          <GroupTitle title={t.followTitle} count={count} strong />
        ) : (
          <Text role="heading" style={styles.title}>
            {t.followTitle}
          </Text>
        )}
        {dues > 0 ? (
          <Text style={styles.meta}>
            {t.openTotal(formatCents(openTotalCents([...open, ...invoices])), dues)}
          </Text>
        ) : null}
      </View>
      {count === 0 ? (
        <View style={styles.good}>
          <Check size={20} color={colors.success} strokeWidth={2.6} />
          <Text style={styles.goodText}>{t.followEmpty}</Text>
        </View>
      ) : null}
      {untracked ? (
        <Line
          first
          object="terminal"
          title={t.duesTitle(untracked.count)}
          detail={t.duesHint}
          amountCents={untracked.cents}
          chevron
          onPress={onDues}
        />
      ) : null}
      {open.map((item, index) => {
        const days = daysSince(item.since, now);
        const next =
          !item.lastReminder && overview?.autoReminders ? nextAutoReminder(item.since, now) : null;
        return (
          <Line
            key={`${item.chantierId}-${item.kind}-${item.amendmentId ?? ""}`}
            first={index === 0}
            object="terminal"
            title={item.chantier}
            late={openItemLevel(days) === "en_retard" || item.failed}
            detail={join([
              kindLabel(item),
              days !== null && tm.dueSince(days),
              item.failed && tm.failed,
            ])}
            note={
              item.lastReminder
                ? tm.lastReminder(formatDayMonth(item.lastReminder), item.reminders)
                : next
                  ? tm.nextAuto(formatDayMonth(next))
                  : null
            }
            amountCents={item.amountCents}
            onPressIn={() => prefetchChantier(item.chantierId, item.chantier, null)}
            onPress={() => router.push(`/pro-chantier/${item.chantierId}` as Href)}
          >
            <ExampleLock locked={locked}>
              <View style={styles.actions}>
                <PaymentRemindButton item={item} now={now} primary={index === 0} />
                <FicheButton
                  label={fr.proSettlement.open}
                  icon={HandCoins}
                  variant="secondary"
                  grow="fit"
                  onPress={() => setSettling(item)}
                />
              </View>
            </ExampleLock>
          </Line>
        );
      })}
      {/* Factures libres et situations à régler (lot 111 C2) : pas de relance, règlement noté. */}
      {invoices.map((item, index) => (
        <Line
          key={item.invoiceId}
          first={open.length + index === 0}
          object="recu"
          title={item.client || item.title}
          late={item.dueOn !== null && item.dueOn < today}
          detail={join([invoiceLabel(item), item.numero, item.client ? item.title : null])}
          note={item.dueOn ? tm.dueOn(formatDayMonth(item.dueOn)) : null}
          amountCents={item.amountCents}
          onPress={() => void sharePdf({ invoiceId: item.invoiceId }, item.numero)}
        >
          <ExampleLock locked={locked}>
            <View style={styles.actions}>
              <FicheButton
                label={fr.proInvoices.settle}
                icon={HandCoins}
                variant="secondary"
                grow="fit"
                onPress={() => setSettlingInvoice(item)}
              />
            </View>
          </ExampleLock>
        </Line>
      ))}
      {shown.map((q, index) => (
        <QuoteLine
          key={q.quoteId}
          quote={q}
          remindedAt={reminders?.[q.quoteId]}
          first={!untracked && dues + index === 0}
          primary={q === first}
        />
      ))}
      {quotes.length > shown.length ? (
        <Tappable role="link" onPress={onAllQuotes} scaleTo={0.985} style={styles.all}>
          <Text style={styles.allText}>{t.allQuotes}</Text>
          <ChevronRight size={18} color={colors["primary-strong"]} />
        </Tappable>
      ) : null}
      {settlingInvoice ? (
        <SettlementSheet
          visible
          heading={`${invoiceLabel(settlingInvoice)} ${settlingInvoice.numero}`}
          amountCents={settlingInvoice.amountCents}
          clientName={settlingInvoice.client || null}
          onRecord={({ method, receivedOn, reference }) =>
            settleInvoice({ invoiceId: settlingInvoice.invoiceId, method, receivedOn, reference })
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
    </View>
  );
}

/** « Relancer » un paiement dû (ADR 0238), d'un toucher : au plus une fois tous les 3 jours. */
function PaymentRemindButton({
  item,
  now,
  primary,
}: {
  item: OpenItem;
  now: Date;
  primary: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  if (sent || !canRemindNow(item.lastReminder, now)) {
    return (
      <View
        accessible
        aria-label={sent ? tm.reminded : fr.proQuoteReminder.tooSoon}
        style={styles.done}
      >
        <Check size={17} color={colors.success} strokeWidth={2.6} />
        <Text style={styles.doneText}>{fr.proQuoteReminder.done}</Text>
      </View>
    );
  }
  async function send() {
    setPending(true);
    const failed = await sendPaymentReminder(item.chantierId, item.kind);
    setPending(false);
    if (failed) {
      toast.error(failed);
      return;
    }
    haptic.success();
    setSent(true);
    toast.success(tm.reminded);
  }
  return (
    <FicheButton
      label={tm.remindShort}
      icon={Send}
      variant={primary ? "primary" : "secondary"}
      grow="fit"
      loading={pending}
      onPress={() => void send()}
    />
  );
}

function QuoteLine({
  quote: q,
  remindedAt,
  first,
  primary,
}: {
  quote: FollowedQuote;
  remindedAt: string | null | undefined;
  first: boolean;
  primary: boolean;
}) {
  const action = quoteAction(q, remindedAt);
  const sheet = `/pro-chantier/${q.chantierId}` as Href;
  const editor = `/pro-chantier/${q.chantierId}/devis` as Href;
  const draft = q.status === "brouillon";
  return (
    <Line
      first={first}
      object={draft ? "plume" : "signature"}
      title={q.title}
      detail={join([
        q.clientName,
        draft
          ? t.draft
          : q.status === "revision_demandee"
            ? t.revision
            : remindedAt
              ? t.remindedAgo(formatAgo(remindedAt))
              : q.sentAt && t.sentAgo(formatAgo(q.sentAt)),
      ])}
      amountCents={q.totalTtcCents}
      onPressIn={draft ? undefined : () => prefetchChantier(q.chantierId, q.title, q.clientName)}
      onPress={() => router.push(draft ? editor : sheet)}
      chevron={!primary}
    >
      {primary ? (
        action === "relancer" ? (
          <QuoteRemindButton
            quoteId={q.quoteId}
            sentAt={q.sentAt}
            remindedAt={remindedAt}
            primary
            tall
          />
        ) : (
          <FicheButton
            label={t.actions[action === "modifier" ? "modifier" : "terminer"]}
            tall
            onPress={() => router.push(editor)}
          />
        )
      ) : null}
    </Line>
  );
}

/** Une ligne d'argent : objet, titre, précision, montant ; ses boutons dessous. Toute la ligne s'ouvre. */
function Line({
  first,
  object,
  title,
  detail,
  note = null,
  late = false,
  amountCents,
  chevron = false,
  onPress,
  onPressIn,
  children = null,
}: {
  first: boolean;
  object: ObjectName;
  title: string;
  detail: string;
  note?: string | null;
  late?: boolean;
  amountCents: number | null;
  /** Rien d'autre à toucher : la flèche dit que la ligne s'ouvre. */
  chevron?: boolean;
  onPress: () => void;
  onPressIn?: () => void;
  children?: ReactNode;
}) {
  const amount = amountCents === null ? null : formatCents(amountCents);
  return (
    <View style={[styles.line, !first && styles.separator]}>
      <Tappable
        role="link"
        aria-label={[title, detail, note, amount].filter(Boolean).join(", ")}
        onPressIn={onPressIn}
        onPress={onPress}
        scaleTo={0.985}
        style={styles.row}
      >
        <RealObject name={object} width={44} height={44} />
        <View style={styles.texts}>
          <Text style={styles.lineTitle} numberOfLines={2}>
            {title}
          </Text>
          <Text style={[styles.meta, late && { color: colors.danger }]}>{detail}</Text>
          {note ? <Text style={styles.meta}>{note}</Text> : null}
        </View>
        {amount ? <Text style={styles.amount}>{amount}</Text> : null}
        {chevron ? <ChevronRight size={20} color={colors["subtle-foreground"]} /> : null}
      </Tappable>
      {children}
    </View>
  );
}

/** « À vérifier » : un paiement reçu dont la facture n'a pas pu être émise (ADR 0237). */
export function MoneyWithoutInvoice({ items }: { items: MoneyOverview["withoutInvoice"] }) {
  if (items.length === 0) return null;
  return (
    <View style={[styles.card, styles.check]}>
      <CardHeading title={tm.checkTitle} size={17} />
      {items.map((item) => (
        <Tappable
          key={`${item.chantierId}-${item.kind}-${item.paidAt}`}
          role="link"
          onPress={() => router.push(`/pro-chantier/${item.chantierId}` as Href)}
          scaleTo={0.985}
          style={styles.row}
        >
          <View style={styles.texts}>
            <Text style={styles.lineTitle}>{item.chantier}</Text>
            <Text style={styles.meta}>
              {join([
                tm.withoutInvoice(tm.kinds[item.kind] ?? ""),
                item.paidAt ? formatDayMonth(item.paidAt) : null,
              ])}
            </Text>
          </View>
          <Text style={styles.amount}>{formatCents(item.amountCents)}</Text>
        </Tappable>
      ))}
      <Text style={styles.meta}>{tm.withoutInvoiceHint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  head: { gap: 2, paddingHorizontal: spacing(4), paddingTop: spacing(4.5), paddingBottom: 2 },
  title: {
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  good: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingHorizontal: spacing(4),
    paddingTop: spacing(2),
    paddingBottom: spacing(4.5),
  },
  goodText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  line: { gap: spacing(3), paddingHorizontal: spacing(4), paddingVertical: spacing(3.5) },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  lineTitle: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  meta: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  amount: {
    fontFamily: font.display,
    fontSize: 17,
    letterSpacing: -0.3,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  done: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    paddingHorizontal: spacing(2),
  },
  doneText: { fontFamily: font.semibold, fontSize: 15, color: colors.success },
  all: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing(4),
  },
  allText: { fontFamily: font.semibold, fontSize: 15.5, color: colors["primary-strong"] },
  check: { gap: spacing(3), padding: spacing(4) },
});
