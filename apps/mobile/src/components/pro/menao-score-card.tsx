import { menaoScoreTips, type MenaoScoreTip } from "@menao/core";
import type { MyMenaoScore } from "@menao/validation";
import { router, type Href } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { MenaoScore } from "@/components/menao-score";
import { fr } from "@/i18n/fr";
import { Body, Notice, Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proScore;
const { colors, font, spacing } = theme;

/** Écran où l'artisan gagne les points de chaque conseil. */
const TIP_HREF: Record<MenaoScoreTip["key"], Href> = {
  verifie: "/pro-documents",
  diplome: "/pro-metiers",
  qualification: "/pro-metiers",
  profil: "/pro-profil-public",
};

/**
 * Score MENAO de l'artisan (ADR 0155), dans sa ligne de « Mon niveau » (F-455) : total, points de
 * chaque critère et conseils pour en gagner. `null` : lecture ratée. Sans lien vers le site
 * (règle 10).
 */
export function MenaoScoreDetails({ score }: { score: MyMenaoScore | null }) {
  if (score === null) return <Notice tone="error">{t.error}</Notice>;
  const tips = menaoScoreTips(score.parts, {
    verified: score.facts.verified,
    diploma: score.facts.diplome,
    qualification: score.facts.qualification,
  });
  return (
    <View style={styles.body}>
      <Body muted>{t.intro}</Body>
      <MenaoScore score={{ score: score.score, ...score.parts }} />
      {tips.length > 0 ? (
        <View style={styles.tips}>
          <Text role="heading" style={styles.tipsTitle}>
            {t.tipsTitle}
          </Text>
          {tips.map((tip) => (
            <Tappable
              key={tip.key}
              onPress={() => router.push(TIP_HREF[tip.key])}
              accessibilityRole="link"
              style={styles.tip}
            >
              <Text style={styles.tipText}>{t.tips[tip.key]}</Text>
              <Text style={styles.tipPoints}>{t.tipPoints(tip.points)}</Text>
              <ChevronRight size={18} color={colors["muted-foreground"]} />
            </Tappable>
          ))}
        </View>
      ) : null}
      <Text style={styles.hint}>{t.progressHint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing(4) },
  tips: {
    gap: spacing(1),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing(3),
  },
  tipsTitle: { fontFamily: font.medium, fontSize: 14, color: colors.foreground },
  tip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    paddingVertical: spacing(2),
  },
  tipText: { flex: 1, fontFamily: font.regular, fontSize: 14, color: colors.foreground },
  tipPoints: { fontFamily: font.medium, fontSize: 14, color: colors.success },
  hint: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
});
