import { MENAO_SCORE_PARTS, MENAO_SCORE_POINTS } from "@menao/core";
import type { MenaoScoreParts } from "@menao/validation";
import { StyleSheet, Text, View } from "react-native";
import { InView } from "@/components/scene/in-view";
import { Tape } from "@/components/scene/tape-bar";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const t = fr.profile;
const { colors, font, spacing } = theme;
const pointsFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/**
 * Score MENAO sur 100 (ADR 0155), comme sur le site : le total au mètre ruban, puis les points de
 * chaque critère. Sur la fiche d'un artisan et dans son espace. `titled` : le nom du score à côté du
 * total, quand la carte n'a pas déjà son titre.
 */
export function MenaoScore({
  score,
  titled = false,
}: {
  score: MenaoScoreParts;
  titled?: boolean;
}) {
  return (
    <View style={styles.body}>
      <View style={styles.head}>
        {titled ? (
          <Text role="heading" style={styles.title}>
            {t.score}
          </Text>
        ) : null}
        <Text style={styles.total} accessibilityLabel={t.scoreTotal(Math.round(score.score))}>
          {Math.round(score.score)} <Text style={styles.outOf}>{t.scoreOutOf}</Text>
        </Text>
      </View>
      <InView>{(seen) => <Tape share={seen ? score.score / 100 : 0} />}</InView>
      <View style={styles.list}>
        {MENAO_SCORE_PARTS.map((part) => {
          const max = MENAO_SCORE_POINTS[part];
          return (
            <ScoreRow
              key={part}
              label={t.scoreParts[part]}
              value={t.scorePoints(pointsFormat.format(score[part]), max)}
              percent={(score[part] / max) * 100}
            />
          );
        })}
      </View>
    </View>
  );
}

/** Un critère et sa note, soulignés d'un trait de crayon bleu. */
export function ScoreRow({
  label,
  value,
  percent,
}: {
  label: string;
  value: string;
  percent: number;
}) {
  return (
    <View style={styles.item} accessible aria-label={`${label} : ${value}`}>
      <View style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value}>{value}</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.min(100, percent)}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing(3.5) },
  head: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing(4),
  },
  title: { fontFamily: font.display, fontSize: 18, letterSpacing: -0.35, color: colors.foreground },
  total: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -1,
    color: colors.foreground,
  },
  outOf: { fontFamily: font.semibold, fontSize: 16, letterSpacing: 0, color: colors.label },
  list: { gap: spacing(3.5), paddingTop: spacing(1.5) },
  item: { gap: spacing(2) },
  row: { flexDirection: "row", justifyContent: "space-between", gap: spacing(3) },
  label: { flex: 1, fontFamily: font.regular, fontSize: 15, color: colors.label },
  value: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 2, backgroundColor: "#2746c9" },
});
