import { levelProgress, nextReward, type GradeLevel } from "@menao/core";
import { Image, StyleSheet, Text, View } from "react-native";
import { ProgressBar } from "@/components/pro/tools-kit";
import { RealObject } from "@/components/real-object";
import { Tape } from "@/components/scene/tape-bar";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const t = fr.grade;
const { colors, font, radius, spacing } = theme;
const CASE = require("../../../assets/assistant/tape-case.webp");
/** Largeur d'un repère, centré sur sa graduation. */
const MARK = 52;

/**
 * « Mon niveau » (F-455, ADR 0617), comme sur le site : les points au mètre ruban, un repère par
 * niveau à sa distance, ce qu'il reste jusqu'au suivant, et la prochaine récompense.
 */
export function LevelCard({ xp, levels }: { xp: number; levels: readonly GradeLevel[] }) {
  const { current, next, progress } = levelProgress(levels, xp);
  const level = current?.level ?? 1;
  const reward = nextReward(levels, level);
  const sorted = [...levels].sort((a, b) => a.level - b.level);
  const end = Math.max(1, ...sorted.map((l) => l.xpMin));
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.eyebrow}>
          <Text style={styles.eyebrowText}>{t.yourLevel}</Text>
          <View style={styles.chip}>
            <Text style={styles.chipText}>{t.level(level)}</Text>
          </View>
        </View>
        <Text role="heading" style={styles.points}>
          {t.points(xp)}
        </Text>
        <Text style={styles.hint}>
          {next ? t.pointsForLevel(next.xpMin - xp, next.level) : t.maxLevel}
        </Text>
      </View>

      <View
        role="progressbar"
        aria-label={t.levelProgress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <View style={styles.tape}>
          <Image source={CASE} fadeDuration={0} style={styles.case} />
          <View style={styles.slot}>
            <Tape share={Math.min(1, xp / end)} />
          </View>
        </View>
        <View aria-hidden style={styles.marks}>
          {sorted.map((l) => {
            const reached = l.level <= level;
            return (
              <View key={l.level} style={[styles.mark, { left: `${(l.xpMin / end) * 100}%` }]}>
                <View
                  style={[
                    styles.dot,
                    reached && styles.dotReached,
                    l.level === level && styles.dotNow,
                  ]}
                >
                  <Text style={[styles.dotText, reached && { color: colors.surface }]}>
                    {l.level}
                  </Text>
                </View>
                <Text style={styles.threshold}>{t.stepPoints(l.xpMin)}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {reward ? (
        <View style={styles.reward}>
          <RealObject name="colis" width={60} height={60} />
          <View style={styles.rewardTexts}>
            <Text style={styles.rewardOf}>{t.rewardOf(reward.level)}</Text>
            <Text style={styles.rewardName}>{reward.reward}</Text>
            <ProgressBar
              value={xp}
              target={Math.max(1, reward.xpMin)}
              label={t.rewardOf(reward.level)}
              height={6}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing(5),
    padding: spacing(5),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  head: { gap: spacing(1) },
  eyebrow: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  eyebrowText: { fontFamily: font.semibold, fontSize: 14, color: colors["muted-foreground"] },
  chip: {
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
    paddingHorizontal: spacing(2.25),
    paddingVertical: 3,
  },
  chipText: { fontFamily: font.bold, fontSize: 12, color: "#ffffff" },
  points: {
    fontFamily: font.display,
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -1.2,
    color: colors.foreground,
  },
  hint: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  tape: { flexDirection: "row", alignItems: "flex-end" },
  case: { width: 50, height: 50, marginRight: -3, zIndex: 1 },
  // Le dernier repère reste dans la carte.
  slot: { flex: 1, marginBottom: 3, marginRight: MARK / 2 - 8 },
  marks: { height: 50, marginTop: spacing(2.5), marginLeft: 47, marginRight: MARK / 2 - 8 },
  mark: {
    position: "absolute",
    top: 0,
    width: MARK,
    marginLeft: -MARK / 2,
    alignItems: "center",
    gap: 5,
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  dotReached: { borderColor: colors.ink, backgroundColor: colors.ink },
  dotNow: { boxShadow: "0 0 0 4px rgba(39, 70, 201, 0.14)" },
  dotText: { fontFamily: font.bold, fontSize: 13, color: colors["muted-foreground"] },
  threshold: { fontFamily: font.semibold, fontSize: 12, color: colors["muted-foreground"] },
  reward: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3.5),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing(5),
  },
  rewardTexts: { flex: 1, gap: spacing(1) },
  rewardOf: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  rewardName: {
    fontFamily: font.bold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.foreground,
    marginBottom: spacing(1.5),
  },
});
