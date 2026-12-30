import { agentDay, cashForecast, parisToday, type CashFacts } from "@menao/core";
import { router, type Href } from "expo-router";
import { ChevronRight, Sparkles, Wallet } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { askAssistant } from "@/lib/agent-question";
import { formatCentsWhole } from "@/lib/format";
import { LinkText, Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { CashChart } from "./cash-chart";

const t = fr.proCash;
const { colors, font, spacing } = theme;
const MOVES_SHOWN = 5;
const SHORT_DAY = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const formatShortDay = (day: string) => SHORT_DAY.format(new Date(`${day}T12:00:00Z`));
const edit = () => router.push("/pro-tresorerie" as Href);
const listed = (parts: string[]) =>
  parts.length > 1 ? `${parts.slice(0, -1).join(", ")}${t.and}${parts.at(-1)}` : (parts[0] ?? "");

/**
 * Trésorerie sur trois mois (F-486, ADR 0647), comme sur le site : le jour où ça coince se dit en
 * premier, la courbe ensuite, puis quoi faire. Rien ne vient de la banque.
 */
export function CashCard({ facts }: { facts: CashFacts }) {
  const [all, setAll] = useState(false);
  const today = parisToday();
  const f = cashForecast(facts, today);
  if (!f) {
    return (
      <View style={styles.card}>
        <View style={styles.emptyHead}>
          <View style={styles.icon}>
            <Wallet size={22} color={colors.ink} />
          </View>
          <Text role="heading" style={styles.emptyTitle}>
            {t.empty.title}
          </Text>
        </View>
        <Text style={styles.text}>{t.empty.text}</Text>
        <FicheButton label={t.empty.action} tall onPress={edit} />
      </View>
    );
  }
  const short = f.shortOn !== null;
  const tight = f.tone === "tendu";
  const moves = all ? f.moves : f.moves.slice(0, MOVES_SHOWN);
  const apart = [
    f.undatedCents > 0 && t.undated(formatCentsWhole(f.undatedCents)),
    f.oldCents > 0 && t.old(formatCentsWhole(f.oldCents)),
    f.waitingCents > 0 && t.waiting(formatCentsWhole(f.waitingCents)),
    f.oldBillsCents > 0 && t.oldBills(formatCentsWhole(f.oldBillsCents)),
  ].filter((x): x is string => Boolean(x));
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.label}>{t.title}</Text>
        <Text role="heading" style={[styles.title, short && styles.danger]}>
          {f.shortOn
            ? t.short(agentDay(f.shortOn, today))
            : tight
              ? t.tight(agentDay(f.low.on, today))
              : t.good}
        </Text>
        <Text style={styles.text}>
          {short
            ? t.shortText(formatCentsWhole(-f.low.cents))
            : tight
              ? t.tightText(formatCentsWhole(f.low.cents))
              : t.goodText(formatCentsWhole(f.low.cents), agentDay(f.low.on, today))}
        </Text>
      </View>
      <CashChart forecast={f} />
      {f.advice.length > 0 ? (
        <View>
          <Text role="heading" style={styles.subtitle}>
            {f.tone === "bon" ? t.sleeping : t.advice}
          </Text>
          {f.advice.map((a, index) => (
            <Tappable
              key={a.text}
              role="button"
              onPress={() => askAssistant(a.ask)}
              scaleTo={0.985}
              style={[styles.advice, index > 0 && styles.separator]}
            >
              <Sparkles size={18} color={colors.primary} />
              <Text style={styles.adviceText}>{a.text}</Text>
              <ChevronRight size={20} color={colors["subtle-foreground"]} />
            </Tappable>
          ))}
        </View>
      ) : null}
      {moves.length > 0 ? (
        <View>
          <Text role="heading" style={styles.subtitle}>
            {t.moves}
          </Text>
          {moves.map((m, index) => (
            <View
              key={`${m.on}-${m.label}-${index}`}
              accessible
              accessibilityLabel={`${agentDay(m.on, today)}, ${m.label}, ${m.cents > 0 ? "+" : "−"} ${formatCentsWhole(Math.abs(m.cents))}${m.late ? `, ${t.late}` : ""}`}
              style={[
                styles.move,
                index > 0 && moves[index - 1]?.on !== m.on ? styles.separator : null,
              ]}
            >
              {/* La date se dit une fois ; les mouvements du même jour s'alignent dessous. */}
              <Text style={styles.moveDay}>
                {moves[index - 1]?.on === m.on ? "" : formatShortDay(m.on)}
              </Text>
              <Text style={styles.moveLabel} numberOfLines={2}>
                {m.label}
                {m.late ? <Text style={styles.late}>{` · ${t.late}`}</Text> : null}
              </Text>
              <Text style={[styles.moveCents, m.cents > 0 && styles.good]}>
                {m.cents > 0 ? `+ ${formatCentsWhole(m.cents)}` : `− ${formatCentsWhole(-m.cents)}`}
              </Text>
            </View>
          ))}
          {f.moves.length > MOVES_SHOWN ? (
            <LinkText label={all ? t.less : t.more(f.moves.length)} onPress={() => setAll(!all)} />
          ) : null}
        </View>
      ) : null}
      <View style={styles.foot}>
        <Text style={styles.small}>
          {facts.balance
            ? t.from(formatCentsWhole(facts.balance.cents), agentDay(facts.balance.on, today))
            : ""}
          {apart.length > 0 ? ` ${t.apart(listed(apart))}` : ""}
          {facts.costs.length === 0 ? ` ${t.noCosts}` : ""}
        </Text>
        <FicheButton
          label={t.update}
          variant={f.stale || facts.costs.length === 0 ? "primary" : "secondary"}
          onPress={edit}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing(5),
    padding: spacing(4),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  emptyHead: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors["primary-softer"],
  },
  emptyTitle: {
    flex: 1,
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 25,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  head: { gap: spacing(1) },
  label: { fontFamily: font.regular, fontSize: 15, color: colors.label },
  title: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.7,
    color: colors.foreground,
  },
  danger: { color: colors.danger },
  good: { color: colors.success },
  text: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  subtitle: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  advice: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: spacing(3) },
  adviceText: {
    flex: 1,
    paddingVertical: spacing(2.5),
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 20,
    color: colors.foreground,
  },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  move: { flexDirection: "row", alignItems: "center", gap: spacing(3), paddingVertical: 7 },
  grow: { flex: 1, minWidth: 0 },
  moveDay: { width: 62, fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  late: { color: colors.danger },
  moveLabel: {
    flex: 1,
    minWidth: 0,
    fontFamily: font.regular,
    fontSize: 15,
    color: colors.foreground,
  },
  moveCents: {
    fontFamily: font.bold,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  small: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  foot: {
    gap: spacing(3),
    paddingTop: spacing(4),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
