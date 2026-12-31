import { dashboardActivity, parisToday, teamCan, todoForPosition } from "@menao/core";
import { router } from "expo-router";
import { HardHat } from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { ExamplesCard } from "@/components/examples";
import { NewBadgeModal } from "@/components/grade/new-badge-modal";
import { FoldGroup, FoldRow } from "@/components/pro/fold";
import { MonthCard, TodayCard, TodoCard, WatchGroup } from "@/components/pro/home-blocks";
import { TeamCard } from "@/components/pro/team-card";
import { WeatherLine } from "@/components/pro/weather-line";
import { WorkerDay } from "@/components/pro/worker-day";
import { PushPrompt } from "@/components/push-prompt";
import { DashboardSkeleton } from "@/components/skeletons";
import { TabHeader } from "@/components/tab-header";
import { fr } from "@/i18n/fr";
import { useExamplesActive } from "@/lib/examples";
import { formatToday } from "@/lib/format";
import { loadGrade, markBadgesSeen } from "@/lib/grade";
import { loadDashboard } from "@/lib/pro-dashboard";
import { useProfileSummary } from "@/lib/profile-summary";
import { loadSecretaryTodo } from "@/lib/secretary";
import { useTeamPosition } from "@/lib/team";
import { useTeamDays, useWeather } from "@/lib/team-day";
import { comingWeather, dayOn } from "@/lib/team-view";
import { useUnread } from "@/lib/unread";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, useReveal } from "@/ui";
import { KeyboardShift } from "@/ui/keyboard";
import { theme } from "@/ui/theme";
import { useScreenEdges } from "@/ui/top-edge";

const t = fr.proDashboard;
const { colors, spacing } = theme;

/**
 * Accueil de l'artisan (F-16), le même que sur le site au téléphone (F-455, ADR 0616) : ce qu'il y a
 * à faire, la journée, le mois, puis le reste en lignes. Aucun lien vers l'abonnement ni vers le site
 * (règle 10).
 */
export function DashboardScreen() {
  const [data, reload] = useFocusData(loadDashboard, undefined, "tab:accueil");
  // Gamification (F-24) : « Mon niveau » et badge tout juste obtenu à fêter.
  const [grade, reloadGrade] = useFocusData(loadGrade);
  const [celebrated, setCelebrated] = useState(false);
  // Photo de profil : une ligne invite à en ajouter une tant qu'il n'y en a pas.
  const profile = useProfileSummary();
  const { refresh } = useUnread();
  const edges = useScreenEdges();
  const [refreshing, setRefreshing] = useState(false);
  const examples = useExamplesActive();
  // Place dans l'entreprise (ADR 0241) : l'ouvrier voit ses rendez-vous et ses chantiers ; le chef,
  // tout sauf ce qui revient au patron (dossier, paiements en ligne, avis, grade, parrainage).
  const position = useTeamPosition() ?? "patron";
  const patron = position === "patron";
  // Squelette pendant le premier chargement, puis fondu (ADR 0192).
  const reveal = useReveal(data !== undefined);
  const newBadge = celebrated
    ? null
    : (grade?.badges.find((b) => b.unlocked_at && !b.seen) ?? null);
  async function closeBadge(next?: () => void) {
    setCelebrated(true);
    await markBadgesSeen();
    next?.();
    reloadGrade();
  }

  const now = new Date();
  // Encours de l'année : soldes à réclamer (ADR 0185).
  const activity = data ? dashboardActivity(data.activityInput, now.getFullYear(), now) : null;
  const [calls] = useFocusData(loadSecretaryTodo);
  // Équipe du jour, consignes et météo (F-487) : rien dans les exemples ni tant qu'ils se proposent.
  const [days, reloadDays] = useTeamDays();
  const forecast = useWeather();
  const sample = examples || (patron && data?.examplesShown === true);
  const weather = sample ? null : comingWeather(forecast, now);

  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {/* Un mot à laisser sur une consigne : le champ reste au-dessus du clavier. */}
      <KeyboardShift active={false}>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.primary}
              colors={[colors.primary]}
              onRefresh={async () => {
                setRefreshing(true);
                refresh();
                await Promise.all([reload(), reloadGrade(), reloadDays()]);
                setRefreshing(false);
              }}
            />
          }
        >
          <TabHeader eyebrow={formatToday(now)} title={t.greeting(data?.firstName ?? null)} />

          {data === undefined || (position === "ouvrier" && days === undefined && !examples) ? (
            <DashboardSkeleton />
          ) : data === null ? (
            <Notice tone="error">{t.error}</Notice>
          ) : position === "ouvrier" ? (
            <Animated.View entering={reveal} style={styles.blocks}>
              {examples ? null : <PushPrompt />}
              {/* Journées pas lues, ou gardées d'un autre jour : ses rendez-vous. */}
              {days && dayOn(days, parisToday(now)) ? (
                <WorkerDay days={days} weather={forecast} now={now} onChanged={reloadDays} />
              ) : (
                <TodayCard
                  work={data.work}
                  items={data.day}
                  currentId={data.currentDayItemId}
                  later={data.later}
                  now={now}
                />
              )}
              <FoldGroup>
                <FoldRow
                  icon={HardHat}
                  title={t.worker.chantiers}
                  detail={t.worker.open}
                  href="/pro/chantiers"
                />
              </FoldGroup>
            </Animated.View>
          ) : (
            <Animated.View entering={reveal} style={styles.blocks}>
              {/* Compte suspendu sans document en cause : l'alerte générique reste. */}
              {data.suspended && !data.renewals.some((r) => r.daysLeft < 0) ? (
                <Notice tone="error">{t.suspended}</Notice>
              ) : null}
              {data.radiated ? (
                <Notice tone="error">{t.radiated(data.radiated.reason)}</Notice>
              ) : null}
              {/* Inscription non finalisée : aucune action possible dans l'application (règle 10). */}
              {patron && data.visibility && data.visibility.missing.includes("abonnement") ? (
                <Notice tone="info">{t.hiddenSignup}</Notice>
              ) : null}
              {/* Rien reçu pour l'instant : l'espace rempli d'exemples (ADR 0184). */}
              {data.examplesShown && !examples ? (
                <ExamplesCard
                  title={fr.proExamples.dashboardCard.title}
                  text={fr.proExamples.dashboardCard.text}
                  action={fr.proExamples.dashboardCard.open}
                  onHide={() => void reload()}
                />
              ) : null}
              <TodoCard
                items={todoForPosition(data.todo, position)}
                facts={data.facts}
                clients={data.clients}
                calls={teamCan(position, "secretary") ? (calls ?? null) : null}
              />
              <TodayCard
                work={data.work}
                items={data.day}
                currentId={data.currentDayItemId}
                later={data.later}
                now={now}
                weather={weather ? <WeatherLine {...weather} /> : null}
              />
              {days && !sample ? <TeamCard days={days} onChanged={reloadDays} /> : null}
              {activity && data.moneyKnown !== false && teamCan(position, "money") ? (
                <MonthCard data={data} toCollectCents={activity.toCollectCents} />
              ) : null}
              <WatchGroup
                renewals={patron ? data.renewals : []}
                grade={patron ? (grade ?? null) : null}
                review={patron ? data.latestReview : null}
                missingPhoto={Boolean(profile && !profile.avatarUrl)}
              />
              {examples ? null : <PushPrompt compact />}
            </Animated.View>
          )}
        </ScrollView>
      </KeyboardShift>
      <NewBadgeModal
        badge={newBadge}
        onClose={() => closeBadge()}
        onCollection={() => closeBadge(() => router.push("/pro-grade"))}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing(4), paddingBottom: spacing(12), gap: spacing(4.5) },
  blocks: { gap: spacing(4) },
});
