import { type BalanceLine, type BalancePayout, payoutsByMonth } from "@menao/core";
import { router, type Href } from "expo-router";
import { ChevronDown, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { capitalize, FicheTag, type FicheTone } from "@/components/pro/fiche-kit";
import { DayLeaf } from "@/components/real-object";
import { fr } from "@/i18n/fr";
import { payoutTitle } from "@/lib/balance-text";
import { formatCentsMinus, formatMonthName } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proBalance;
const { colors, font, radius, spacing } = theme;
const TONE: Record<BalancePayout["status"], FicheTone> = {
  pending: "primary",
  in_transit: "primary",
  paid: "success",
  failed: "danger",
  canceled: "neutral",
};

/** « Mes virements », par mois ; chaque ligne s'ouvre sur les clients qu'elle contient (F-498). */
export function BalanceTransfers({
  payouts,
  onOlder,
  loadingOlder,
}: {
  payouts: readonly BalancePayout[];
  /** Absent : tout est affiché. */
  onOlder?: () => void;
  loadingOlder: boolean;
}) {
  // Le virement en route s'ouvre tout seul : c'est celui qu'on vient voir.
  const next = [...payouts]
    .reverse()
    .find((p) => (p.status === "pending" || p.status === "in_transit") && p.lines?.length);
  return (
    <View style={styles.card}>
      <Text role="heading" style={styles.heading}>
        {t.transfers}
      </Text>
      {payouts.length === 0 ? <Text style={styles.none}>{t.none}</Text> : null}
      {payoutsByMonth(payouts).map(({ month, payouts: list }) => (
        <View key={month}>
          <Text role="heading" aria-level={3} style={styles.month}>
            {`${capitalize(formatMonthName(month))} ${month.slice(0, 4)}`}
          </Text>
          {list.map((payout, i) => (
            <View key={payout.id} style={i > 0 && styles.separator}>
              <Transfer payout={payout} openAtFirst={payout.id === next?.id} />
            </View>
          ))}
        </View>
      ))}
      {onOlder ? (
        <Tappable
          role="button"
          aria-disabled={loadingOlder}
          disabled={loadingOlder}
          onPress={onOlder}
          style={styles.older}
        >
          <Text style={styles.olderText}>{loadingOlder ? t.olderLoading : t.older}</Text>
        </Tappable>
      ) : null}
    </View>
  );
}

function Transfer({ payout, openAtFirst }: { payout: BalancePayout; openAtFirst: boolean }) {
  const [open, setOpen] = useState(openAtFirst);
  const { title, detail } = payoutTitle(payout);
  const amount = formatCentsMinus(payout.amountCents);
  const total =
    payout.status === "paid" ? t.received : payout.status === "failed" ? t.returned : t.receive;
  return (
    <>
      <Tappable
        role="button"
        aria-expanded={open}
        aria-label={[title, detail, t.status[payout.status], amount].filter(Boolean).join(", ")}
        onPress={() => {
          haptic.select();
          setOpen(!open);
        }}
        scaleTo={0.985}
        style={styles.row}
      >
        <DayLeaf iso={`${payout.arrivalDate}T12:00:00Z`} width={44} />
        <View style={styles.texts}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {detail ? (
            <Text style={styles.detail} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
        <View style={styles.side}>
          <FicheTag text={t.status[payout.status]!} tone={TONE[payout.status]} dot />
          <Text style={styles.amount}>{amount}</Text>
        </View>
        <View style={open && styles.turned}>
          <ChevronDown size={20} color={colors["subtle-foreground"]} />
        </View>
      </Tappable>
      {open ? (
        <Animated.View
          entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
          style={styles.inside}
        >
          {payout.lines?.length ? (
            <View style={styles.lines}>
              {payout.lines.map((line, i) => (
                <View key={i} style={i > 0 && styles.separator}>
                  <Line line={line} />
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.unknown}>{payout.automatic ? t.unknownText : t.askedText}</Text>
          )}
          {payout.feesCents > 0 ? (
            <View style={styles.sum}>
              <Text style={styles.fees}>{t.fees}</Text>
              <Text style={styles.fees}>{formatCentsMinus(-payout.feesCents)}</Text>
            </View>
          ) : null}
          <View style={styles.sum}>
            <Text style={styles.total}>{total}</Text>
            <Text style={styles.total}>{amount}</Text>
          </View>
        </Animated.View>
      ) : null}
    </>
  );
}

function Line({ line }: { line: BalanceLine }) {
  const kind = t.line[line.kind]!;
  const what = line.kind === "paiement" ? line.tranche && t.tranche[line.tranche] : kind;
  const name = line.client ?? kind;
  const detail = [line.client || line.kind === "paiement" ? what : null, line.title]
    .filter(Boolean)
    .join(" · ");
  const amount = formatCentsMinus(line.amountCents);
  const body = (
    <>
      <View style={styles.texts}>
        <Text style={styles.title}>{name}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      <Text style={styles.lineAmount}>{amount}</Text>
    </>
  );
  const { chantierId } = line;
  if (!chantierId) return <View style={styles.line}>{body}</View>;
  return (
    <Tappable
      role="link"
      aria-label={[name, detail, amount].filter(Boolean).join(", ")}
      onPress={() => router.push(`/pro/chantiers/${chantierId}` as Href)}
      scaleTo={0.985}
      style={styles.line}
    >
      {body}
      <ChevronRight size={16} color={colors["subtle-foreground"]} />
    </Tappable>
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
  heading: {
    paddingHorizontal: spacing(4),
    paddingTop: spacing(5),
    paddingBottom: spacing(3),
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 27,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  none: {
    paddingHorizontal: spacing(4),
    paddingBottom: spacing(5),
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 23,
    color: colors["muted-foreground"],
  },
  month: {
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
    fontFamily: font.semibold,
    fontSize: 14,
    color: colors["muted-foreground"],
  },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3.5),
  },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  title: {
    fontFamily: font.semibold,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.25,
    color: colors.foreground,
  },
  detail: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  side: { alignItems: "flex-end", gap: spacing(1) },
  amount: {
    fontFamily: font.display,
    fontSize: 18,
    lineHeight: 23,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  turned: { transform: [{ rotate: "180deg" }] },
  inside: { gap: spacing(1.5), paddingHorizontal: spacing(4), paddingBottom: spacing(5) },
  lines: {
    overflow: "hidden",
    marginBottom: spacing(1.5),
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
  },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
  },
  lineAmount: {
    fontFamily: font.semibold,
    fontSize: 16,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  unknown: {
    paddingHorizontal: spacing(4),
    paddingBottom: spacing(1.5),
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  sum: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: spacing(4) },
  fees: {
    fontFamily: font.regular,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
    color: colors["muted-foreground"],
  },
  total: {
    fontFamily: font.bold,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  older: {
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  olderText: { fontFamily: font.semibold, fontSize: 16, color: colors.ink },
});
