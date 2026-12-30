import { agentDay, type CashForecast } from "@menao/core";
import { useState } from "react";
import { StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import Svg, { Line, Path } from "react-native-svg";
import { fr } from "@/i18n/fr";
import { formatCentsWhole, formatMonthName } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;
const HEIGHT = 128;
const TONE = { bon: colors.success, tendu: colors.warning, manque: colors.danger };

/**
 * Le compte jour par jour (F-486), comme sur le site : une seule courbe, la ligne de zéro et le
 * point le plus bas. Glisser le doigt donne le montant d'un jour ; lâcher revient au point bas.
 */
export function CashChart({ forecast }: { forecast: CashForecast }) {
  const { days, low, tone, today } = forecast;
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const lowAt = days.findIndex((d) => d.on === low.on);
  const last = days.length - 1;
  const top = Math.max(0, ...days.map((d) => d.cents));
  const bottom = Math.min(0, ...days.map((d) => d.cents));
  const x = (i: number) => (i / last) * width;
  const y = (cents: number) => 8 + ((top - cents) / Math.max(1, top - bottom)) * (HEIGHT - 16);
  // En marches : l'argent bouge d'un coup, le jour où il rentre ou sort.
  const path = days
    .map((d, i) => (i === 0 ? `M0 ${y(d.cents)}` : `H${x(i)}V${y(d.cents)}`))
    .join("");
  const index = at ?? lowAt;
  const shown = days[index] ?? low;
  const color = TONE[tone];
  const follow = (event: GestureResponderEvent) => {
    if (!width) return;
    const next = Math.min(
      last,
      Math.max(0, Math.round((event.nativeEvent.locationX / width) * last)),
    );
    if (next === at) return;
    if (days[next]?.cents !== days[at ?? lowAt]?.cents) haptic.select();
    setAt(next);
  };
  const right = index > last / 2;
  return (
    <View
      accessible
      role="img"
      aria-label={`${fr.proCash.chartLabel}. ${agentDay(low.on, today)}, ${formatCentsWhole(low.cents)}`}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={styles.root}
    >
      <View style={styles.tip}>
        <Text
          style={[
            styles.tipText,
            right
              ? { right: Math.max(0, width - x(index) - 40) }
              : { left: Math.max(0, x(index) - 40) },
          ]}
        >
          <Text style={[styles.amount, shown.cents < 0 && styles.negative]}>
            {formatCentsWhole(shown.cents)}
          </Text>
          {`  ${agentDay(shown.on, today)}`}
        </Text>
      </View>
      <View
        style={styles.plot}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={follow}
        onResponderMove={follow}
        onResponderRelease={() => setAt(null)}
        onResponderTerminate={() => setAt(null)}
      >
        {width > 0 ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={width} height={HEIGHT}>
              <Path d={`${path}V${y(0)}H0Z`} fill={color} opacity={0.12} />
              <Line
                x1={0}
                x2={width}
                y1={y(0)}
                y2={y(0)}
                stroke={colors["border-strong"]}
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
              <Path d={path} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
            </Svg>
            <View
              style={[
                styles.dot,
                { left: x(index) - 7, top: y(shown.cents) - 7, backgroundColor: color },
              ]}
            />
          </View>
        ) : null}
      </View>
      <View style={styles.months}>
        {days.map((d, i) =>
          d.on.endsWith("-01") && i > 4 && i < last - 12 ? (
            <Text key={d.on} style={[styles.month, { left: x(i) }]}>
              {formatMonthName(d.on.slice(0, 7))}
            </Text>
          ) : null,
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing(1.5) },
  tip: { height: 24 },
  tipText: {
    position: "absolute",
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 22,
    color: colors["muted-foreground"],
  },
  amount: { fontFamily: font.bold, fontVariant: ["tabular-nums"], color: colors.foreground },
  negative: { color: colors.danger },
  plot: { height: HEIGHT },
  dot: {
    position: "absolute",
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 3,
    borderColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  months: { height: 20 },
  month: {
    position: "absolute",
    fontFamily: font.regular,
    fontSize: 13,
    color: colors["muted-foreground"],
  },
});
