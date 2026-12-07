import { levelProgress, nextReward, type GradeLevel } from "@menao/core";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const t = fr.grade;
const { colors, font, spacing } = theme;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
/** Or du niveau (lot 101), le même que sur l'accueil. */
const GOLD = "#f59e0b";
const SIZE = 132;
const STROKE = 10;

/**
 * « Mon niveau » (lot 101, F-245, ADR 0443) : le niveau dans un anneau doré qui se remplit vers le
 * niveau suivant, les points, ce qu'il reste pour la prochaine récompense, puis les paliers.
 */
export function LevelCard({ xp, levels }: { xp: number; levels: readonly GradeLevel[] }) {
  const reduced = useReducedMotion();
  const { current, next, progress } = levelProgress(levels, xp);
  const level = current?.level ?? 1;
  const reward = nextReward(levels, level);
  const radius = (SIZE - STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const shown = useSharedValue(reduced ? progress : 0);
  useEffect(() => {
    shown.value = reduced
      ? progress
      : withDelay(150, withTiming(progress, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [progress, reduced, shown]);
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - shown.value),
  }));
  const sorted = [...levels].sort((a, b) => a.level - b.level);
  const hint = reward?.reward
    ? t.pointsForReward(reward.xpMin - xp, reward.reward)
    : next
      ? t.pointsForLevel(next.xpMin - xp, next.level)
      : t.maxLevel;
  return (
    <View style={styles.wrap}>
      <View style={{ width: SIZE, height: SIZE }} aria-label={t.levelBig(level)} role="img">
        <Svg width={SIZE} height={SIZE}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={radius}
            stroke={colors.border}
            strokeWidth={STROKE}
            fill="none"
          />
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={radius}
            stroke={GOLD}
            strokeWidth={STROKE}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            animatedProps={animatedProps}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </Svg>
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <Text style={styles.level}>{level}</Text>
        </View>
      </View>
      <Text role="heading" style={styles.points}>
        {t.points(xp)}
      </Text>
      <Text style={styles.hint}>{hint}</Text>
      <View style={styles.steps} aria-label={t.levelProgress}>
        {sorted.map((l) => {
          const reached = l.xpMin <= xp;
          return (
            <View key={l.level} style={styles.step}>
              <View style={[styles.stepDot, reached ? styles.stepOn : styles.stepOff]}>
                <Text style={[styles.stepNumber, !reached && { color: "#b45309" }]}>{l.level}</Text>
              </View>
              <Text style={styles.stepXp}>{t.stepPoints(l.xpMin)}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: spacing(2), paddingVertical: spacing(2) },
  center: { alignItems: "center", justifyContent: "center" },
  level: { fontFamily: font.display, fontSize: 52, color: GOLD },
  points: {
    fontFamily: font.display,
    fontSize: 30,
    letterSpacing: -0.8,
    color: colors.foreground,
  },
  hint: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
    color: colors.label,
  },
  steps: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignSelf: "stretch",
    marginTop: spacing(3),
  },
  step: { flex: 1, alignItems: "center", gap: 6 },
  stepDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  stepOn: { backgroundColor: GOLD },
  stepOff: { backgroundColor: colors.surface, borderWidth: 2, borderColor: GOLD },
  stepNumber: { fontFamily: font.bold, fontSize: 15, color: "#ffffff" },
  stepXp: { fontFamily: font.medium, fontSize: 12, color: colors["muted-foreground"] },
});
