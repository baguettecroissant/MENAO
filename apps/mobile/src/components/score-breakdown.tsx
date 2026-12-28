import { StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";
import { ScoreRow } from "./menao-score";

const t = fr.profile;
const { colors, font, spacing } = theme;
const ROWS = ["quality", "delays", "communication", "value_for_money"] as const;

export type ScoreDetail = Record<(typeof ROWS)[number], number> & {
  global: number;
  review_count: number;
  /** Propreté du chantier (point 109) : hors note globale (ADR 0091). */
  cleanliness?: number | null;
};

/**
 * Note des clients détaillée (F-28), comme sur le site : la note globale, une ligne par critère et
 * le nombre d'avis vérifiés. Sur la fiche d'un artisan et dans « Mes avis ».
 */
export function ScoreBreakdown({ score }: { score: ScoreDetail }) {
  return (
    <View style={styles.body}>
      <View style={styles.global}>
        <Text style={styles.globalLabel}>{t.scoreGlobal}</Text>
        <Text style={styles.globalValue}>{t.percent(score.global)}</Text>
      </View>
      {ROWS.map((row) => (
        <ScoreRow
          key={row}
          label={t.scoreRows[row]}
          value={t.percent(score[row])}
          percent={score[row]}
        />
      ))}
      {score.cleanliness != null ? (
        <ScoreRow
          label={t.scoreCleanliness}
          value={t.percent(score.cleanliness)}
          percent={score.cleanliness}
        />
      ) : null}
      <Text style={styles.basis}>{t.scoreBasis(score.review_count)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing(3.5) },
  global: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing(4),
  },
  globalLabel: {
    fontFamily: font.display,
    fontSize: 18,
    letterSpacing: -0.35,
    color: colors.foreground,
  },
  globalValue: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -1,
    color: colors.foreground,
  },
  basis: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
});
