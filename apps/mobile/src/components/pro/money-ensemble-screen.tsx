import { router } from "expo-router";
import { type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { ChantierProfitListCard } from "@/components/pro/chantier-profit-card";
import { MonthBars } from "@/components/pro/live-kit";
import { DashboardSkeleton } from "@/components/skeletons";
import { TabHeader } from "@/components/tab-header";
import { fr } from "@/i18n/fr";
import { formatCents, formatCentsWhole, formatMonthName } from "@/lib/format";
import { loadMoneyEnsemble } from "@/lib/pro-money-ensemble";
import { useFocusData } from "@/lib/use-focus-data";
import { useNarrow } from "@/lib/use-narrow";
import { Notice, Screen, Tappable, useCountUp, useReveal } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proLiveMoney;
const { colors, font, radius, spacing } = theme;

/** Couleurs des chiffres des cartes (planche P101Argent). */
const TONE = {
  neutral: colors.foreground,
  primary: colors["primary-strong"],
  expenses: "#b45309",
  success: colors.success,
};

/** Carte d'un chiffre de la vue d'ensemble ; un toucher ouvre la liste concernée. */
function FigureCard({
  label,
  value,
  hint,
  tone,
  onPress,
  action,
}: {
  label: string;
  value: string;
  hint: string;
  tone: keyof typeof TONE;
  onPress?: () => void;
  action?: string;
}) {
  const tight = useNarrow();
  const body = (
    <>
      <Text style={styles.cardLabel}>{label}</Text>
      <Text
        style={[styles.cardValue, tight && styles.cardValueTight, { color: TONE[tone] }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      <Text style={styles.cardHint}>{hint}</Text>
    </>
  );
  return onPress ? (
    <Tappable
      role="button"
      aria-label={`${label} : ${value}. ${action ?? ""}`}
      onPress={onPress}
      style={styles.card}
    >
      {body}
    </Tappable>
  ) : (
    <View style={styles.card}>{body}</View>
  );
}

/**
 * « Vue d'ensemble » de l'onglet Argent (lot 101, F-245, ADR 0443) : l'encaissé du mois qui défile
 * jusqu'à sa valeur, comparé au mois précédent entier, les barres des derniers mois, puis l'argent
 * à venir, les devis en attente de signature, les dépenses et la marge du mois. Une carte dont la
 * donnée manque est masquée. Aucun lien vers l'abonnement (règle 10).
 */
export function MoneyEnsembleScreen({
  switcher,
  onOpen,
  followUp,
  notice,
  onRefreshFollowUp,
}: {
  switcher?: ReactNode;
  /** Sous le titre : un bandeau discret, jamais bloquant (« Confirmez votre TVA », lot 118). */
  notice?: ReactNode;
  onOpen: (view: "devis" | "depenses") => void;
  /** Sous la vue d'ensemble : le suivi (à encaisser, relances), selon la formule (ADR 0447). */
  followUp?: ReactNode;
  onRefreshFollowUp?: () => Promise<unknown>;
}) {
  const [data, reloadEnsemble] = useFocusData(loadMoneyEnsemble, undefined, "tab:ensemble");
  const reload = () => Promise.all([reloadEnsemble(), onRefreshFollowUp?.()]);
  const reveal = useReveal(data !== undefined);
  const shown = useCountUp(data?.ensemble.monthCents ?? 0, 900);

  if (data === undefined) {
    return (
      <Screen>
        <TabHeader title={fr.tabs.money}>{switcher}</TabHeader>
        <DashboardSkeleton />
      </Screen>
    );
  }
  if (data === null) {
    return (
      <Screen onRefresh={reload}>
        <TabHeader title={fr.tabs.money}>{switcher}</TabHeader>
        <Notice tone="error">{t.error}</Notice>
      </Screen>
    );
  }
  const e = data.ensemble;
  const month = formatMonthName(e.month);
  const previous = formatMonthName(e.previousMonth);
  const margin = data.expensesKnown && e.margin.incomeCents > 0 ? e.margin : null;

  return (
    <Screen onRefresh={reload}>
      <TabHeader title={fr.tabs.money}>{switcher}</TabHeader>
      {notice}
      <Animated.View entering={reveal} style={styles.revealed}>
        <View style={styles.hero}>
          <View style={styles.heroHead}>
            <Text style={styles.heroLabel}>{t.collectedIn(month)}</Text>
            {e.against ? (
              <View
                style={[
                  styles.pill,
                  e.against.kind === "depasse" ? styles.pillUp : styles.pillFlat,
                ]}
              >
                <Text
                  style={[
                    styles.pillText,
                    e.against.kind === "depasse" && { color: colors.success },
                  ]}
                >
                  {t.against(e.against.kind, e.against.percent, previous)}
                </Text>
              </View>
            ) : null}
          </View>
          <Text
            style={styles.heroValue}
            numberOfLines={1}
            adjustsFontSizeToFit
            aria-label={formatCents(e.monthCents)}
          >
            {formatCents(shown)}
          </Text>
          <MonthBars bars={e.bars} height={88} />
          {e.since ? (
            <Text style={styles.since}>
              {t.since(
                formatMonthName(e.since.month),
                formatCentsWhole(e.since.cents),
                e.since.count,
              )}
            </Text>
          ) : null}
        </View>

        <View style={styles.grid}>
          <FigureCard
            // Au centime, comme les autres montants de l'aperçu (F-268, P2-29).
            label={t.upcoming}
            value={formatCents(data.upcoming.cents)}
            hint={t.upcomingHint(data.upcoming.count)}
            tone="neutral"
            onPress={() => router.push("/pro/chantiers")}
          />
          <FigureCard
            label={t.pending}
            value={formatCents(data.pending.cents)}
            hint={t.pendingHint(data.pending.count)}
            tone="primary"
            onPress={() => onOpen("devis")}
            action={t.openQuotes}
          />
          {data.expensesKnown ? (
            <FigureCard
              label={t.expensesOf(month)}
              value={formatCents(e.margin.expensesCents)}
              hint={t.expensesHint(e.expensesCount)}
              tone="expenses"
              onPress={() => onOpen("depenses")}
              action={t.openExpenses}
            />
          ) : null}
          {margin ? (
            <FigureCard
              label={t.margin}
              value={formatCents(margin.marginCents)}
              hint={t.marginHint}
              tone={margin.marginCents >= 0 ? "success" : "expenses"}
            />
          ) : null}
        </View>
        <ChantierProfitListCard lines={data.chantierProfits} />
      </Animated.View>
      {followUp}
    </Screen>
  );
}

const styles = StyleSheet.create({
  revealed: { gap: spacing(3) },
  hero: {
    gap: spacing(2),
    borderRadius: radius.card + 4,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(5),
    boxShadow: "0 1px 3px rgba(17, 23, 40, 0.06)",
  },
  heroHead: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: spacing(2),
    rowGap: spacing(1),
  },
  heroLabel: { flexShrink: 1, fontFamily: font.semibold, fontSize: 15, color: colors.label },
  pill: { borderRadius: 999, paddingHorizontal: spacing(2.5), paddingVertical: spacing(1) },
  pillUp: { backgroundColor: colors["success-soft"] },
  pillFlat: { backgroundColor: colors.background },
  pillText: { fontFamily: font.semibold, fontSize: 12, color: colors["muted-foreground"] },
  heroValue: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -1.2,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  since: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing(3) },
  card: {
    flexGrow: 1,
    flexBasis: "45%",
    minHeight: 118,
    gap: spacing(1.5),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(4),
  },
  cardLabel: { fontFamily: font.medium, fontSize: 13, color: colors.label },
  cardValue: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.6,
    fontVariant: ["tabular-nums"],
  },
  cardValueTight: { fontSize: 20, letterSpacing: -0.5 },
  cardHint: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 16,
    color: colors["muted-foreground"],
  },
});
