import { openDues, type CashFacts, type MoneyOverview } from "@menao/core";
import { router } from "expo-router";
import { BellRing, HardHat, Lock, Target, TrendingUp } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { ExampleLock } from "@/components/examples";
import { MoneyRefunds } from "@/components/pro/amendment-money";
import { BalanceCard } from "@/components/pro/balance-card";
import { CashCard } from "@/components/pro/cash-card";
import { ChantierProfitLines } from "@/components/pro/chantier-profit-card";
import { Fold, FoldGroup, FoldLine } from "@/components/pro/fold";
import { MoneyChart } from "@/components/pro/money-chart";
import { MoneyLines, MoneyWithoutInvoice } from "@/components/pro/money-lines";
import { MoneyRetentions } from "@/components/pro/money-retentions";
import { MoneyHeader } from "@/components/pro/money-switcher";
import { MoneyTransfers } from "@/components/pro/money-transfers";
import { useQuoteReminders } from "@/components/pro/quote-remind-button";
import { ToolSwitch } from "@/components/pro/tools-kit";
import { DashboardSkeleton } from "@/components/skeletons";
import { fr } from "@/i18n/fr";
import type { BalanceData } from "@/lib/balance";
import { formatProfitCents } from "@/lib/chantier-profit";
import { useExamplesActive } from "@/lib/examples";
import { formatCents, formatCentsWhole, formatMonthName } from "@/lib/format";
import {
  loadMoneyEnsemble,
  type MoneyEnsembleData,
  type QuoteState,
} from "@/lib/pro-money-ensemble";
import { setAutoReminders } from "@/lib/pro-quotes";
import { useFocusData } from "@/lib/use-focus-data";
import { LinkText, Notice, Screen, Tappable, toast, useReveal } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proLiveMoney;
const tm = fr.moneyOverview;
const { colors, font, spacing } = theme;

/**
 * « Vue d'ensemble » de l'onglet Argent, simplifiée (F-455, comme F-454 sur le site, ADR 0616) :
 * l'argent mois par mois, ce qu'il faut faire rentrer, trois chiffres, et le reste (marges,
 * signature, retenues, relances) en lignes à ouvrir. Aucun lien vers l'abonnement (règle 10).
 */
export function MoneyEnsembleScreen({
  switcher,
  overview,
  cash,
  balance,
  onOpen,
  notice,
  onRefreshOverview,
  onRefresh,
}: {
  switcher: ReactNode;
  /** Suivi des paiements (ADR 0237) ; null ou absent tant qu'il n'est pas lu. */
  overview: MoneyOverview | null | undefined;
  /** Trésorerie (F-486) : responsable de l'entreprise, Premium et Ultimate. */
  cash: CashFacts | null | undefined;
  /** « Mon solde » (F-498) : absent tant qu'il se lit, `null` : rien à montrer. */
  balance: BalanceData | null | undefined;
  onOpen: (view: "devis" | "factures") => void;
  /** Sous le titre : un bandeau discret, jamais bloquant (« Confirmez votre TVA », lot 118). */
  notice?: ReactNode;
  onRefreshOverview: () => Promise<unknown>;
  onRefresh: () => Promise<unknown>;
}) {
  const [data, reloadEnsemble] = useFocusData(loadMoneyEnsemble, undefined, "tab:ensemble");
  const reminders = useQuoteReminders();
  const examples = useExamplesActive();
  const reveal = useReveal(data !== undefined);
  const header = <MoneyHeader switcher={switcher} />;

  if (data === undefined) {
    return (
      <Screen>
        {header}
        <DashboardSkeleton />
      </Screen>
    );
  }
  const reload = () => Promise.all([reloadEnsemble(), onRefresh()]);
  if (data === null) {
    return (
      <Screen onRefresh={reload}>
        {header}
        <Notice tone="error">{t.error}</Notice>
      </Screen>
    );
  }
  const e = data.ensemble;
  const settled = () => Promise.all([reloadEnsemble(), onRefreshOverview()]);
  // La formule suit les paiements dus et relance toute seule (agent comptable avancé, ADR 0237).
  const followed = overview?.included ? overview : null;
  const dues = overview ? openDues(overview) : null;
  const retentions = overview?.retentions ?? [];
  // Une retenue à réclamer ou bloquée se voit ; les autres attendent leur date, rangées.
  const waiting = retentions.every((r) => r.state === "a_venir" || r.state === "en_cours");
  const listOfRetentions = (titled: boolean) => (
    <MoneyRetentions
      retentions={retentions}
      locked={examples}
      onRefresh={onRefreshOverview}
      titled={titled}
    />
  );
  return (
    <Screen onRefresh={reload}>
      {header}
      {notice}
      {balance === undefined ? <BalanceCard balance={null} /> : null}
      {balance?.balance ? <BalanceCard balance={balance.balance} /> : null}
      <Animated.View entering={reveal} style={styles.revealed}>
        <MoneyChart
          money={data.money}
          years={data.years}
          compared={e.against}
          previousMonth={e.previousMonth}
          margin={data.marginKnown}
        />
        {/* Virements annoncés par le client (lot 113), quelle que soit la formule. */}
        <MoneyTransfers
          transfers={overview?.transfers ?? []}
          locked={examples}
          onRefresh={settled}
        />
        <MoneyLines
          quotes={data.follow}
          reminders={examples ? null : (reminders ?? null)}
          overview={followed}
          dues={!followed && dues && dues.count > 0 ? dues : null}
          onDues={() => onOpen("factures")}
          allGood={dues?.count === 0 && data.toCollect.cents === 0}
          locked={examples}
          onRefresh={settled}
          onAllQuotes={() => onOpen("devis")}
        />
        {/* Trop-perçus à rembourser (lot 112 F2) et retenues à réclamer (lot 114). */}
        <MoneyRefunds
          refunds={overview?.refunds ?? []}
          locked={examples}
          onRefresh={onRefreshOverview}
        />
        {waiting ? null : listOfRetentions(true)}
        <MoneyWithoutInvoice items={followed?.withoutInvoice ?? []} />
        {cash?.included ? <CashCard facts={cash} /> : null}
        <Figures data={data} onQuotes={() => onOpen("devis")} />
        <FoldGroup>
          {data.marginKnown ? <MonthMargin data={data} /> : null}
          {data.chantierProfits.length > 0 ? <ChantierMargins data={data} /> : null}
          {Object.values(data.quoteCounts).some((n) => n > 0) ? (
            <SignatureRate data={data} onQuotes={() => onOpen("devis")} />
          ) : null}
          {retentions.length > 0 && waiting ? (
            <Fold
              icon={Lock}
              title={tm.retentionsTitle}
              detail={tm.retentionsTotal(
                formatCents(retentions.reduce((sum, r) => sum + r.totalCents, 0)),
                retentions.length,
              )}
              flush
            >
              {listOfRetentions(false)}
            </Fold>
          ) : null}
          {followed ? (
            <AutoReminders
              // Réglage changé ailleurs : l'interrupteur suit.
              key={String(followed.autoReminders)}
              enabled={followed.autoReminders}
              locked={examples}
              onChanged={onRefreshOverview}
            />
          ) : null}
        </FoldGroup>
      </Animated.View>
    </Screen>
  );
}

/** Trois chiffres, l'un sous l'autre. */
function Figures({ data, onQuotes }: { data: MoneyEnsembleData; onQuotes: () => void }) {
  const rows = [
    {
      label: t.upcoming,
      hint: t.upcomingHint(data.upcoming.count),
      value: formatCentsWhole(data.upcoming.cents),
      onPress: () => router.push("/pro/chantiers"),
    },
    {
      label: t.pending,
      hint: t.pendingHint(data.pending.count),
      value: formatCents(data.pending.cents),
      onPress: onQuotes,
    },
    {
      label: t.toCollect,
      hint: t.toCollectHint(data.toCollect.count),
      value: formatCentsWhole(data.toCollect.cents),
      onPress: null,
    },
  ];
  return (
    <View style={styles.figures}>
      {rows.map((row, index) => {
        const label = `${row.label}, ${row.value}. ${row.hint}`;
        const body = (
          <>
            <Text style={styles.figureLabel}>{row.label}</Text>
            <Text style={styles.figureValue}>{row.value}</Text>
          </>
        );
        const style = [styles.figure, index > 0 && styles.separator];
        return row.onPress ? (
          <Tappable
            key={row.label}
            role="link"
            aria-label={label}
            onPress={row.onPress}
            scaleTo={0.985}
            style={style}
          >
            {body}
          </Tappable>
        ) : (
          <View key={row.label} accessible aria-label={label} style={style}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

/** Marge du mois : factures HT − dépenses HT. */
function MonthMargin({ data: { ensemble } }: { data: MoneyEnsembleData }) {
  const { margin } = ensemble;
  const month = formatMonthName(ensemble.month);
  return (
    <Fold
      icon={TrendingUp}
      title={t.marginTitle(month)}
      detail={formatProfitCents(margin.marginCents)}
    >
      <View role="img" aria-label={t.marginLabel(month)} style={styles.track}>
        <View
          style={{ flexGrow: Math.max(0, margin.marginCents), backgroundColor: colors.success }}
        />
        <View style={{ flexGrow: margin.expensesCents, backgroundColor: AMBER }} />
      </View>
      <View style={styles.legend}>
        <LegendRow
          color={colors.success}
          label={t.invoiced}
          value={formatCents(margin.incomeCents)}
        />
        <LegendRow
          color={AMBER}
          label={t.expensesOf(ensemble.expensesCount)}
          value={formatCents(margin.expensesCents)}
        />
      </View>
    </Fold>
  );
}

/** Orangé des dépenses, comme sur le site. */
const AMBER = "#f59e0b";

function LegendRow({ color, label, value }: { color?: string; label: string; value: string }) {
  return (
    <View style={styles.legendRow}>
      {color ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      <Text style={styles.legendLabel}>{label}</Text>
      <Text style={styles.legendValue}>{value}</Text>
    </View>
  );
}

/** Marge de mes chantiers (lot 115 B, F-301) : qui rapporte, qui coûte. */
function ChantierMargins({ data: { chantierProfits } }: { data: MoneyEnsembleData }) {
  const percents = chantierProfits.flatMap((p) =>
    p.marginPercent === null ? [] : [p.marginPercent],
  );
  return (
    <Fold
      icon={HardHat}
      title={fr.proChantierProfit.listTitle}
      detail={t.profitsLine(
        chantierProfits.length,
        percents.length ? [Math.min(...percents), Math.max(...percents)] : null,
      )}
      flush
    >
      <ChantierProfitLines lines={chantierProfits} />
    </Fold>
  );
}

const STATES: readonly QuoteState[] = ["brouillon", "envoye", "signe", "refuse"];

/** Taux de signature et devis par état. */
function SignatureRate({
  data: { signature, quoteCounts },
  onQuotes,
}: {
  data: MoneyEnsembleData;
  onQuotes: () => void;
}) {
  return (
    <Fold
      icon={Target}
      title={t.signatureTitle}
      detail={t.signatureLine(
        signature.rate,
        signature.averageCents === null ? null : formatCentsWhole(signature.averageCents),
      )}
    >
      <Text style={styles.hint}>{t.signatureHint}</Text>
      <View style={styles.legend}>
        {STATES.filter((state) => quoteCounts[state] > 0).map((state) => (
          <LegendRow key={state} label={t.states[state]} value={String(quoteCounts[state])} />
        ))}
      </View>
      <LinkText label={t.allQuotes} onPress={onQuotes} />
    </Fold>
  );
}

/** « Relances automatiques » (ADR 0238) : l'interrupteur est à droite de sa ligne. */
function AutoReminders({
  enabled,
  locked,
  onChanged,
}: {
  enabled: boolean;
  locked: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const [on, setOn] = useState(enabled);
  const [saving, setSaving] = useState(false);
  async function toggle(next: boolean) {
    if (saving) return;
    setOn(next);
    setSaving(true);
    const failed = await setAutoReminders(next);
    setSaving(false);
    if (failed) {
      setOn(!next);
      toast.error(failed);
      return;
    }
    toast.success(next ? tm.autoOn : tm.autoOff);
    void onChanged();
  }
  return (
    <FoldLine
      icon={BellRing}
      title={tm.autoTitle}
      detail={t.autoHint}
      trailing={
        <ExampleLock locked={locked}>
          <ToolSwitch label={tm.autoLabel} value={on} onChange={(next) => void toggle(next)} />
        </ExampleLock>
      }
    />
  );
}

const styles = StyleSheet.create({
  revealed: { gap: spacing(4) },
  figures: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(1),
    boxShadow: theme.cardShadow,
  },
  figure: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: spacing(3) },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  figureLabel: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.foreground,
  },
  figureValue: {
    fontFamily: font.display,
    fontSize: 21,
    letterSpacing: -0.5,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  track: {
    height: 12,
    flexDirection: "row",
    overflow: "hidden",
    borderRadius: 6,
    backgroundColor: colors.background,
  },
  legend: { gap: spacing(2) },
  legendRow: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { flex: 1, fontFamily: font.regular, fontSize: 15, color: colors.foreground },
  legendValue: {
    fontFamily: font.bold,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  hint: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
});
