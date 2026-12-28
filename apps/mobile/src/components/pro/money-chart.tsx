import { moneyMonths, type MonthAgainstPrevious } from "@menao/core";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { fr } from "@/i18n/fr";
import { formatCents, formatCentsWhole, formatMonthName } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import type { MoneyRows } from "@/lib/pro-money-ensemble";
import { useCountUp } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proLiveMoney;
const against = fr.proLiveHome.against;
const { colors, font, spacing } = theme;
const HEIGHT = 80;

/** Une barre qui monte à l'ouverture, en cascade avec ses voisines, puis change de hauteur. */
function Bar({ ratio, index, color }: { ratio: number; index: number; color: string }) {
  const reduced = useReducedMotion();
  const target = Math.max(6, Math.round(HEIGHT * ratio));
  const height = useSharedValue(reduced ? target : 0);
  useEffect(() => {
    height.value = reduced
      ? target
      : withDelay(
          60 + index * 30,
          withTiming(target, { duration: 460, easing: Easing.out(Easing.cubic) }),
        );
  }, [target, index, reduced, height]);
  const style = useAnimatedStyle(() => ({ height: height.value }));
  return <Animated.View style={[styles.bar, { backgroundColor: color }, style]} />;
}

/**
 * L'argent mois par mois (F-455, comme F-454 sur le site) : douze barres, une seule série à la fois
 * (encaissé ou marge). Toucher une barre met son mois en grand ; au départ, le mois en cours. Les
 * années passées se choisissent quand il y en a.
 */
export function MoneyChart({
  money,
  years,
  compared,
  previousMonth,
  margin,
}: {
  money: MoneyRows;
  years: readonly number[];
  compared: MonthAgainstPrevious;
  previousMonth: string;
  /** Factures et dépenses connues : « Marge » se choisit. */
  margin: boolean;
}) {
  const [now] = useState(() => new Date());
  const [marginView, setMarginView] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  /** Année choisie ; null : les douze derniers mois. */
  const [year, setYear] = useState<number | null>(null);
  const months = moneyMonths(money, now, year);
  const onMargin = margin && marginView;
  const cents = (m: (typeof months)[number]) => (onMargin ? m.marginCents : m.collectedCents);
  const max = Math.max(1, ...months.map((m) => Math.abs(cents(m))));
  const total = months.reduce((sum, m) => sum + cents(m), 0);
  // À l'arrivée : le mois en cours ; dans une année passée, son dernier mois.
  const shown =
    months.find((m) => m.month === picked) ?? months.find((m) => m.current) ?? months.at(-1);
  const value = shown ? cents(shown) : 0;
  const counted = useCountUp(value, 700);
  if (!shown) return null;
  const name = formatMonthName(shown.month);
  const comparison =
    !onMargin && shown.current && compared
      ? compared.kind === "depasse"
        ? against.depasseShort(formatMonthName(previousMonth))
        : against.en_cours(compared.percent, formatMonthName(previousMonth))
      : null;
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.label}>{onMargin ? t.marginTitle(name) : t.collectedIn(name)}</Text>
        {margin ? (
          <View role="tablist" aria-label={t.viewsLabel} style={styles.views}>
            {[false, true].map((view) => {
              const on = view === marginView;
              return (
                <Pressable
                  key={String(view)}
                  role="tab"
                  aria-selected={on}
                  hitSlop={{ top: 6, bottom: 6 }}
                  onPress={() => {
                    if (!on) haptic.select();
                    setMarginView(view);
                  }}
                  style={[styles.view, on && styles.viewOn]}
                >
                  <Text maxFontSizeMultiplier={1.1} style={[styles.viewText, on && styles.onInk]}>
                    {view ? t.views.margin : t.views.collected}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
      <Text
        style={[styles.value, value < 0 && { color: colors.danger }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        aria-label={formatCents(value)}
      >
        {formatCents(counted)}
      </Text>
      <Text
        style={[
          styles.note,
          comparison && styles.noteStrong,
          comparison && compared?.kind === "depasse" && { color: colors.success },
        ]}
      >
        {comparison ?? t.periodTotal(formatCentsWhole(total), year)}
      </Text>
      <View style={styles.months}>
        {months.map((m, index) => {
          const on = m.month === shown.month;
          const v = cents(m);
          const label = formatMonthName(m.month);
          return (
            <Pressable
              key={index}
              role="button"
              aria-selected={on}
              aria-label={t.bar(label, formatCents(v))}
              onPress={() => {
                haptic.select();
                setPicked(m.month);
              }}
              style={styles.month}
            >
              <View style={styles.track}>
                <Bar
                  ratio={Math.abs(v) / max}
                  index={index}
                  color={
                    on
                      ? v < 0
                        ? colors.danger
                        : colors.primary
                      : v < 0
                        ? colors["danger-soft"]
                        : colors["primary-soft"]
                  }
                />
              </View>
              <Text allowFontScaling={false} style={[styles.letter, on && styles.letterOn]}>
                {label.charAt(0).toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {years.length > 1 ? (
        <View role="tablist" aria-label={t.yearsLabel} style={styles.years}>
          {[null, ...years].map((y) => (
            <Pressable
              key={y ?? "recent"}
              role="tab"
              aria-selected={y === year}
              onPress={() => {
                haptic.select();
                setPicked(null);
                setYear(y);
              }}
              style={[styles.year, y === year && styles.yearOn]}
            >
              <Text style={[styles.yearText, y === year && styles.yearTextOn]}>
                {y ?? t.lastMonths}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(4.5),
    boxShadow: theme.cardShadow,
  },
  head: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2),
  },
  label: { flexShrink: 1, fontFamily: font.regular, fontSize: 15, color: colors.label },
  views: {
    flexDirection: "row",
    marginRight: -6,
    padding: 3,
    borderRadius: 999,
    backgroundColor: colors.background,
  },
  view: { minHeight: 32, justifyContent: "center", borderRadius: 999, paddingHorizontal: 10 },
  viewOn: { backgroundColor: colors.ink },
  viewText: { fontFamily: font.semibold, fontSize: 13.5, color: colors.label },
  onInk: { color: colors.surface },
  value: {
    fontFamily: font.display,
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -1.2,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  note: {
    paddingTop: 2,
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  noteStrong: { fontFamily: font.semibold, color: colors["primary-strong"] },
  months: { flexDirection: "row", gap: 6, paddingTop: spacing(4.5) },
  month: { flex: 1, alignItems: "center", gap: 8 },
  track: { height: HEIGHT, alignSelf: "stretch", justifyContent: "flex-end" },
  bar: {
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  letter: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  letterOn: { fontFamily: font.bold, color: colors.foreground },
  years: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingTop: spacing(3.5) },
  year: { minHeight: 38, justifyContent: "center", borderRadius: 999, paddingHorizontal: 12 },
  yearOn: { backgroundColor: colors.background },
  yearText: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  yearTextOn: { fontFamily: font.semibold, color: colors.foreground },
});
