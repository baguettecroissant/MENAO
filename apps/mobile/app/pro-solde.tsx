import {
  type BalancePayout,
  balanceTotalCents,
  type ConnectBalance,
  parisToday,
} from "@menao/core";
import * as WebBrowser from "expo-web-browser";
import { BellRing, CalendarClock, Landmark, Lock, Receipt } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BalanceManage } from "@/components/pro/balance-manage";
import { BalanceTransfers } from "@/components/pro/balance-transfers";
import { FicheButton, FicheCard, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { FoldGroup, FoldLine, FoldRow } from "@/components/pro/fold";
import { ToolSwitch } from "@/components/pro/tools-kit";
import { type ObjectName, RealObject } from "@/components/real-object";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import {
  forgetBalance,
  loadBalance,
  loadOlderPayouts,
  loadPayoutAlerts,
  savePayoutAlerts,
} from "@/lib/balance";
import { availableHint, dayOf, pendingHint } from "@/lib/balance-text";
import { formatCentsMinus, formatMonthName } from "@/lib/format";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proBalance;
const { colors, font, spacing } = theme;

/**
 * Compte bancaire chez Stripe : une feuille par-dessus l'application, où l'artisan s'identifie.
 * MENAO ne voit jamais l'IBAN saisi (ADR 0658).
 */
const STRIPE_BANK = "https://dashboard.stripe.com/settings/payouts";
const STRIPE_ACCOUNT = "https://dashboard.stripe.com/account/status";

/**
 * « Mon solde » (F-498, ADR 0658), comme sur le site : où est l'argent des clients, les virements
 * et ce qu'ils contiennent, et de quoi les gérer sans quitter l'application.
 */
function BalanceScreen() {
  const [data, read] = useFocusData(loadBalance, undefined, "argent:solde");
  const patron = useTeamPosition() === "patron";
  const reload = () => {
    forgetBalance();
    return read();
  };
  if (!patron || data === null || (data && !data.balance)) {
    return (
      <FicheScreen title={t.title} onRefresh={reload}>
        <Notice tone={patron && data === null ? "error" : "info"}>
          {!patron ? t.ownerOnly : data === null ? t.unreadable : t.noAccount}
        </Notice>
      </FicheScreen>
    );
  }
  if (!data?.balance) return <FicheSkeleton title={t.title} />;
  return <BalanceContent balance={data.balance} onReload={reload} />;
}

function BalanceContent({
  balance,
  onReload,
}: {
  balance: ConnectBalance;
  onReload: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [older, setOlder] = useState<{ payouts: BalancePayout[]; nextCursor: string | null }>();
  const [loadingOlder, setLoadingOlder] = useState(false);
  const { schedule, refused, bank } = balance;
  const cursor = older ? older.nextCursor : balance.nextCursor;
  const recent = new Set(balance.payouts.map((p) => p.id));
  const payouts = [
    ...balance.payouts,
    ...(older?.payouts ?? []).filter((payout) => !recent.has(payout.id)),
  ];
  const manage = () => setOpen(true);
  /** Au retour de Stripe, la banque ou le blocage a pu changer. */
  const stripe = async (url: string) => {
    await WebBrowser.openBrowserAsync(url);
    await onReload();
  };

  async function loadOlder() {
    if (!cursor) return;
    setLoadingOlder(true);
    const page = await loadOlderPayouts(cursor);
    setLoadingOlder(false);
    if (!page) {
      toast.error(t.errors.failed!);
      return;
    }
    setOlder((known) => ({
      payouts: [...(known?.payouts ?? []), ...page.payouts],
      nextCursor: page.nextCursor,
    }));
  }

  return (
    <FicheScreen title={t.title} onRefresh={onReload}>
      {refused ? (
        <Warning
          title={t.refusedTitle(formatCentsMinus(refused.amountCents))}
          text={t.refusedText}
          action={t.checkIban}
          onPress={() => void stripe(STRIPE_BANK)}
        />
      ) : !balance.payoutsEnabled ? (
        <Warning
          title={t.stoppedTitle}
          text={t.stoppedText}
          action={t.stoppedAction}
          onPress={() => void stripe(STRIPE_ACCOUNT)}
        />
      ) : null}
      <Path balance={balance} />
      <FicheCard gap={4}>
        <View style={styles.bank}>
          <View style={styles.bankIcon}>
            <Landmark size={24} color={colors.ink} />
          </View>
          <View style={styles.texts}>
            <Text role="heading" style={styles.bankName}>
              {bank?.name ?? t.noBank}
            </Text>
            {bank ? <Text style={styles.bankAccount}>{t.account(bank.last4)}</Text> : null}
          </View>
        </View>
        <FicheButton label={t.manage} onPress={manage} tall />
        <View style={styles.never}>
          <Lock size={16} color={colors["muted-foreground"]} style={styles.lock} />
          <Text style={styles.neverText}>{t.never}</Text>
        </View>
      </FicheCard>
      <BalanceTransfers
        payouts={payouts}
        onOlder={cursor ? () => void loadOlder() : undefined}
        loadingOlder={loadingOlder}
      />
      <FoldGroup>
        <FoldRow
          icon={CalendarClock}
          title={t.auto}
          detail={t.interval[schedule?.interval ?? "daily"]}
          onPress={manage}
        />
        <FoldLine
          icon={Receipt}
          title={t.monthFees(formatMonthName(parisToday().slice(0, 7)))}
          detail={t.monthFeesDetail}
          trailing={<Text style={styles.fees}>{formatCentsMinus(balance.feesThisMonthCents)}</Text>}
        />
        <Alerts />
      </FoldGroup>
      <BalanceManage
        balance={balance}
        open={open}
        onClose={() => setOpen(false)}
        onChanged={onReload}
        onBank={() => {
          setOpen(false);
          void stripe(STRIPE_BANK);
        }}
      />
    </FicheScreen>
  );
}

/** « Me prévenir » : coupé, seul un virement refusé est encore signalé. */
function Alerts() {
  const [known, reload] = useFocusData(loadPayoutAlerts, undefined, "argent:solde-alertes");
  const [wanted, setWanted] = useState<boolean | null>(null);
  const on = wanted ?? known ?? true;
  async function change(next: boolean) {
    setWanted(next);
    if (await savePayoutAlerts(next)) await reload();
    else toast.error(t.errors.failed!);
    setWanted(null);
  }
  return (
    <FoldLine
      icon={BellRing}
      title={t.alerts}
      detail={on ? t.alertsOn : t.alertsOff}
      trailing={<ToolSwitch label={t.alerts} value={on} onChange={(next) => void change(next)} />}
    />
  );
}

function Warning(props: { title: string; text: string; action: string; onPress: () => void }) {
  return (
    <View role="alert" style={styles.warning}>
      <Text style={styles.warningText}>
        <Text style={styles.warningTitle}>{props.title}</Text> {props.text}
      </Text>
      <FicheButton label={props.action} onPress={props.onPress} />
    </View>
  );
}

/** Le chemin de l'argent : payé par le client, disponible, en route vers la banque. */
function Path({ balance: b }: { balance: ConnectBalance }) {
  const stops: { object: ObjectName; label: string; cents: number; hint: string }[] = [
    { object: "terminal", label: t.paid, cents: b.pendingCents, hint: pendingHint(b) },
    { object: "recu", label: t.available, cents: b.availableCents, hint: availableHint(b) },
    {
      object: "lettre",
      label: t.onTheWay,
      cents: b.onTheWayCents,
      hint: b.arrivesOn ? t.arrives(dayOf(b.arrivesOn)) : t.nothingOnTheWay,
    },
  ];
  return (
    <FicheCard gap={0}>
      <Text style={styles.soon}>{t.soon}</Text>
      <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
        {formatCentsMinus(balanceTotalCents(b))}
      </Text>
      <View style={styles.stops}>
        {stops.map((s, i) => (
          <View key={s.label} style={styles.stop}>
            <View style={styles.rail}>
              <RealObject name={s.object} width={48} height={48} />
              {i < 2 ? <View style={styles.dashes} /> : null}
            </View>
            <View
              accessible
              aria-label={`${s.label}, ${formatCentsMinus(s.cents)}. ${s.hint}`}
              style={[styles.stopTexts, i < 2 && styles.stopSpace]}
            >
              <Text style={styles.stopLabel}>{s.label}</Text>
              <Text style={styles.stopAmount}>{formatCentsMinus(s.cents)}</Text>
              <Text style={[styles.stopHint, i === 2 && b.arrivesOn ? styles.arrives : null]}>
                {s.hint}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  texts: { flex: 1, minWidth: 0 },
  soon: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  total: {
    fontFamily: font.display,
    fontSize: 38,
    lineHeight: 47,
    letterSpacing: -1.1,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  stops: { marginTop: spacing(5) },
  stop: { flexDirection: "row", gap: spacing(4) },
  rail: { width: 48, alignItems: "center" },
  // Trait en pointillés entre deux étapes : une bordure, car iOS ne pointille pas un seul côté.
  dashes: {
    flex: 1,
    width: 0,
    marginVertical: spacing(1.5),
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#a9b7f7",
  },
  stopTexts: { flex: 1, minWidth: 0, paddingTop: 2 },
  stopSpace: { paddingBottom: spacing(6) },
  stopLabel: {
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.foreground,
  },
  stopAmount: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 29,
    letterSpacing: -0.4,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  stopHint: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  arrives: { fontFamily: font.semibold, color: colors.success },
  bank: { flexDirection: "row", alignItems: "center", gap: spacing(4) },
  bankIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-softer"],
  },
  bankName: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  bankAccount: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    fontVariant: ["tabular-nums"],
    color: colors["muted-foreground"],
  },
  never: { flexDirection: "row", gap: spacing(2) },
  lock: { marginTop: 2 },
  neverText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  fees: {
    fontFamily: font.bold,
    fontSize: 16,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  warning: {
    gap: spacing(3.5),
    padding: spacing(4),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#f3c4c4",
    backgroundColor: colors["danger-soft"],
  },
  warningText: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.foreground,
  },
  warningTitle: { fontFamily: font.bold, color: colors.danger },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("money", BalanceScreen);
