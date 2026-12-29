import { claimableReward, nearestObjectives } from "@menao/core";
import { router } from "expo-router";
import { Award, Gauge, Target } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { BadgeIcon } from "@/components/grade/badge-icon";
import { LevelCard } from "@/components/grade/level-card";
import { FicheButton, FicheScreen, FicheSkeleton, NextStepCard } from "@/components/pro/fiche-kit";
import { Fold, FoldGroup, FoldLines } from "@/components/pro/fold";
import { MenaoScoreDetails } from "@/components/pro/menao-score-card";
import { StorefrontTabs } from "@/components/pro/storefront";
import { ProgressBar } from "@/components/pro/tools-kit";
import { PencilTick } from "@/components/scene/pencil-tick";
import { fr } from "@/i18n/fr";
import { formatDateNumeric } from "@/lib/format";
import { loadGrade, type GradeView } from "@/lib/grade";
import { loadMenaoScore } from "@/lib/score";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { withTeamPermission } from "@/components/team-gate";

const t = fr.grade;
const { colors, font, radius, spacing } = theme;

type Badge = GradeView["badges"][number];
type Objective = GradeView["objectives"][number];

/**
 * « Mon niveau » (F-24 ; F-455, ADR 0617), comme sur le site : les points au mètre ruban, la
 * récompense du niveau 5 à réclamer, l'objectif le plus proche en grand. Les autres objectifs, ceux
 * déjà atteints, les badges (un appui ouvre leur progression) et le score MENAO (ADR 0105)
 * tiennent en une ligne à ouvrir chacun.
 */
function GradeScreen() {
  // Rechargé à chaque retour sur l'écran (récompense demandée, nouveau badge).
  const [grade] = useFocusData(loadGrade);
  const [score] = useFocusData(loadMenaoScore);
  const [open, setOpen] = useState<Badge | null>(null);

  if (grade === undefined) return <FicheSkeleton title={fr.proStorefront.title} />;
  if (grade === null) {
    return (
      <FicheScreen title={fr.proStorefront.title}>
        <StorefrontTabs value="niveau" />
        <Notice tone="error">{t.error}</Notice>
      </FicheScreen>
    );
  }
  const claimable = claimableReward(grade.levels, grade.level, grade.claimedLevels);
  const claimed = grade.levels.some((l) => l.reward && grade.claimedLevels.includes(l.level));
  const [nearest, ...others] = nearestObjectives(grade.objectives.filter((o) => !o.achieved_at));
  const achieved = grade.objectives.filter((o) => o.achieved_at);
  const toEarn = grade.badges.filter((b) => !b.unlocked_at);
  const earned = grade.badges.filter((b) => b.unlocked_at);

  return (
    <FicheScreen title={fr.proStorefront.title}>
      <StorefrontTabs value="niveau" />
      {claimable ? (
        <NextStepCard title={t.rewardReady} text={claimable.reward}>
          <FicheButton
            label={t.claim}
            tall
            onPress={() =>
              router.push({ pathname: "/pro-recompense", params: { niveau: claimable.level } })
            }
          />
        </NextStepCard>
      ) : null}
      <LevelCard xp={grade.xp} levels={grade.levels} />
      {!claimable && claimed ? <Notice tone="success">{t.claimed}</Notice> : null}

      {nearest ? (
        <View style={styles.next}>
          <Text role="heading" style={styles.nextHeading}>
            {t.nextTitle}
          </Text>
          <NextObjective objective={nearest} />
        </View>
      ) : (
        <Notice tone="success">{t.noObjective}</Notice>
      )}

      <FoldGroup>
        {others.length > 0 ? (
          <Fold
            key="objectifs"
            flush
            icon={Target}
            title={t.howToEarn}
            detail={t.othersCount(others.length)}
          >
            <ObjectiveLines objectives={others} />
          </Fold>
        ) : null}
        {achieved.length > 0 ? (
          <Fold
            key="atteints"
            flush
            visual={
              <View style={styles.tick}>
                <PencilTick size={24} />
              </View>
            }
            title={t.achievedTitle}
            detail={t.achievedCount(achieved.length)}
          >
            <ObjectiveLines objectives={achieved} />
          </Fold>
        ) : null}
        <Fold
          key="badges"
          icon={Award}
          title={t.badgesTitle}
          detail={t.badgesCount(earned.length, grade.badges.length)}
        >
          {grade.badges.length === 0 ? (
            <Text style={styles.small}>{t.noBadge}</Text>
          ) : (
            <BadgeGrid badges={[...earned, ...toEarn]} onOpen={setOpen} />
          )}
        </Fold>
        <Fold
          key="score"
          icon={Gauge}
          title={fr.proScore.title}
          detail={score ? fr.proScore.outOf100(Math.round(score.score)) : null}
        >
          {score === undefined ? null : <MenaoScoreDetails score={score} />}
        </Fold>
      </FoldGroup>

      {/* Maquette « Artisan exceptionnel » : progression d'un badge. */}
      <BottomSheet
        visible={open !== null}
        onClose={() => setOpen(null)}
        title={open?.label ?? ""}
        closeLabel={t.close}
      >
        {open ? (
          <View style={styles.sheet}>
            <BadgeIcon code={open.code} unlocked={Boolean(open.unlocked_at)} size={96} />
            <View style={styles.status}>
              <Text style={styles.statusText}>
                {open.unlocked_at ? t.earnedOn(formatDateNumeric(open.unlocked_at)) : t.inProgress}
              </Text>
            </View>
            <Text style={[styles.small, styles.center]}>{open.description}</Text>
            <View style={styles.sheetProgress}>
              <View style={styles.between}>
                <Text style={styles.objectiveTitle}>{t.progression}</Text>
                <Text style={styles.percent}>{t.progress(open.progress, open.target)}</Text>
              </View>
              <ProgressBar value={open.progress} target={open.target} label={t.progression} />
              {!open.unlocked_at ? (
                <Text style={styles.small}>{t.remaining(open.target - open.progress)}</Text>
              ) : null}
            </View>
            <FicheButton label={t.continue} tall onPress={() => setOpen(null)} />
          </View>
        ) : null}
      </BottomSheet>
    </FicheScreen>
  );
}

/** L'objectif le plus proche, en grand : ce qu'il demande, où l'artisan en est, ce qu'il rapporte. */
function NextObjective({ objective: o }: { objective: Objective }) {
  return (
    <View style={styles.nextCard}>
      <View style={styles.objectiveHead}>
        <Text style={styles.nextTitle}>{o.title}</Text>
        <View style={styles.gain}>
          <Text style={styles.gainText}>{t.xpGain(o.xp)}</Text>
        </View>
      </View>
      <Text style={styles.nextText}>{o.description}</Text>
      <View style={styles.nextProgress}>
        <View style={styles.nextBar}>
          <ProgressBar
            value={o.progress}
            target={o.target}
            label={t.objectiveProgress(o.title)}
            track={colors.surface}
          />
        </View>
        <Text style={styles.nextCount}>{t.progress(o.progress, o.target)}</Text>
      </View>
    </View>
  );
}

/** Les autres objectifs, ou ceux déjà atteints : une ligne chacun. */
function ObjectiveLines({ objectives }: { objectives: Objective[] }) {
  return (
    <FoldLines>
      {objectives.map((o) => (
        <View key={o.code} style={styles.objective}>
          <View style={styles.objectiveHead}>
            <Text style={styles.objectiveTitle}>{o.title}</Text>
            <Text style={styles.percent}>{t.xpGain(o.xp)}</Text>
          </View>
          <Text style={styles.small}>
            {o.description}
            {" · "}
            {o.achieved_at
              ? t.achievedOn(formatDateNumeric(o.achieved_at))
              : t.progress(o.progress, o.target)}
          </Text>
          {o.achieved_at ? null : (
            <ProgressBar
              value={o.progress}
              target={o.target}
              label={t.objectiveProgress(o.title)}
              height={6}
            />
          )}
        </View>
      ))}
    </FoldLines>
  );
}

function BadgeGrid({ badges, onOpen }: { badges: Badge[]; onOpen: (badge: Badge) => void }) {
  return (
    <View style={styles.grid}>
      {badges.map((b) => {
        const on = Boolean(b.unlocked_at);
        return (
          <Tappable
            key={b.code}
            role="button"
            aria-label={on ? t.badgeEarned(b.label) : t.badgeToEarn(b.label, b.progress, b.target)}
            onPress={() => onOpen(b)}
            style={styles.badge}
          >
            <View style={on ? null : styles.faded}>
              <BadgeIcon code={b.code} unlocked={on} />
            </View>
            <Text style={[styles.badgeLabel, !on && styles.badgeLabelOff]} numberOfLines={2}>
              {b.label}
            </Text>
            {on ? null : (
              <View style={styles.badgeBar}>
                <ProgressBar value={b.progress} target={b.target} label={b.label} height={4} />
              </View>
            )}
          </Tappable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  small: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  center: { textAlign: "center" },
  percent: { fontFamily: font.semibold, fontSize: 13, color: colors["primary-strong"] },
  next: { gap: spacing(3) },
  nextHeading: {
    paddingHorizontal: 2,
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  nextCard: {
    gap: spacing(3),
    padding: spacing(5),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(72, 105, 246, 0.2)",
    backgroundColor: colors["primary-softer"],
  },
  nextTitle: {
    flexShrink: 1,
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 25,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  gain: {
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1),
  },
  gainText: { fontFamily: font.bold, fontSize: 14, color: colors["primary-strong"] },
  nextText: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  nextProgress: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  nextBar: { flex: 1 },
  nextCount: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  tick: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  objective: { gap: spacing(2), paddingHorizontal: spacing(4), paddingVertical: spacing(3.5) },
  objectiveHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  objectiveTitle: {
    flexShrink: 1,
    fontFamily: font.bold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.foreground,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  badge: {
    // Trois par ligne, intervalles compris, même sur un petit iPhone.
    flexBasis: "29%",
    flexGrow: 1,
    maxWidth: "32%",
    alignItems: "center",
    gap: spacing(2),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(2),
    paddingVertical: spacing(4),
  },
  faded: { opacity: 0.45 },
  badgeBar: { alignSelf: "stretch", paddingHorizontal: spacing(2) },
  badgeLabel: {
    minHeight: 32,
    fontFamily: font.bold,
    fontSize: 13,
    lineHeight: 16,
    textAlign: "center",
    color: colors.foreground,
  },
  badgeLabelOff: { color: colors["muted-foreground"] },
  sheet: { alignItems: "center", gap: spacing(3) },
  status: {
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1),
  },
  statusText: { fontFamily: font.medium, fontSize: 12, color: colors["muted-foreground"] },
  sheetProgress: { alignSelf: "stretch", gap: spacing(2) },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("storefront", GradeScreen);
