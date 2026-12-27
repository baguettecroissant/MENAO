import { inboxGroups, isExampleId, requestFigures, shortTitle } from "@menao/core";
import { router } from "expo-router";
import { CalendarCheck, Inbox } from "lucide-react-native";
import { useEffect, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { EmptyState } from "@/components/empty-state";
import { ExampleBadge, SpaceExamplesNotice } from "@/components/examples";
import {
  FigureStrip,
  GroupTitle,
  ListGroup,
  ListRow,
  Swipe,
  type ListTone,
} from "@/components/list-kit";
import { LiveRequestCard } from "@/components/pro/request-live";
import { RequestCardsSkeleton } from "@/components/skeletons";
import { TabHeader } from "@/components/tab-header";
import { TopBar } from "@/components/top-bar";
import { fr } from "@/i18n/fr";
import { exampleInboxItems } from "@/lib/example-data";
import { loadSpaceExamplesShown } from "@/lib/examples";
import { formatDayMonth, formatDuration } from "@/lib/format";
import { PREFETCH_DELAY_MS, PREFETCH_FIRST, prefetchOpportunity } from "@/lib/prefetch";
import { loadInbox, loadResponseStats, type InboxItem } from "@/lib/pro-requests";
import { useUnread } from "@/lib/unread";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Title } from "@/ui";
import { useBottomSpace } from "@/ui/bottom-space";
import { theme } from "@/ui/theme";
import { BlueWash } from "@/components/client-space-kit";

const t = fr.proRequests;
const { colors, font, spacing } = theme;
const TONE: Record<InboxItem["status"], ListTone> = {
  envoyee: "primary",
  acceptee: "success",
  refusee: "neutral",
  expiree: "neutral",
  annulee: "neutral",
  a_verifier: "warning",
};

const titleOf = (r: InboxItem) =>
  (r.summary && shortTitle(r.summary)) || r.trade_label || t.detailTitle;
/** Fiche de la demande, avec la distance et le métier de la liste (case « Trajet », tuile). */
const openRequest = (r: InboxItem) =>
  router.push({
    pathname: "/opportunite/[id]",
    params: {
      id: r.request_id,
      ...(r.distance_km !== null && r.distance_km !== undefined
        ? { km: String(r.distance_km) }
        : {}),
      ...(r.trade_code ? { metier: r.trade_code } : {}),
    },
  });
const placeOf = (r: InboxItem) => [r.code_postal, r.ville_nom].filter(Boolean).join(" ");
/** Moins de 24 heures pour répondre : le temps restant passe en rouge. */
const URGENT_HOURS = 24;
const live = fr.proLiveRequests;

/**
 * Demandes reçues par l'artisan (F-16, F-17), refonte « Nette » (lot 3) puis espace « vivant »
 * (lot 101) : trois chiffres (à traiter, plus urgente, votre délai moyen), puis les demandes à
 * traiter en cartes (photo ou tuile du métier, budget, distance, anneau du délai), l'échéance la
 * plus proche en tête, et celles déjà traitées.
 */
export function RequestsScreen({ tab = false }: { tab?: boolean }) {
  const [rows, reload] = useFocusData(loadInbox, undefined, "tab:demandes");
  const [stats, reloadStats] = useFocusData(loadResponseStats, undefined, "tab:reponse");
  // Rien reçu : demandes d'exemple (ADR 0184), comme sur le site.
  const [examples, reloadExamples] = useFocusData(loadSpaceExamplesShown);
  const { refresh } = useUnread();
  const [refreshing, setRefreshing] = useState(false);
  const bottomSpace = useBottomSpace();
  // Premières demandes chargées d'avance : les ouvrir est instantané (ADR 0193).
  useEffect(() => {
    if (!rows?.length) return;
    const timer = setTimeout(() => {
      for (const r of rows.slice(0, PREFETCH_FIRST)) {
        prefetchOpportunity(r.request_id, r.summary || r.trade_label || "");
      }
    }, PREFETCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [rows]);

  const now = new Date();
  const showExamples = rows?.length === 0 && Boolean(examples);
  const list = showExamples ? exampleInboxItems(now) : (rows ?? []);
  const { open, done } = inboxGroups(list, now);
  const figures = requestFigures(list, now);
  const urgent = figures.mostUrgent;
  const swipeable = open.some((r) => !isExampleId(r.request_id));
  let index = 0;
  // Entrée en cascade discrète (ADR 0192).
  const entering = () =>
    FadeInDown.delay(40 * index++)
      .duration(260)
      .reduceMotion(ReduceMotion.System);
  const openRow = (r: InboxItem) => {
    const title = titleOf(r);
    const place = placeOf(r);
    return (
      <Animated.View key={r.request_id} entering={entering()}>
        {/* Glisser pour répondre à une demande en attente (ADR 0196). */}
        <Swipe
          rounded
          enabled={!isExampleId(r.request_id)}
          actions={[
            {
              label: fr.proLists.swipe.answer,
              icon: CalendarCheck,
              tone: "primary",
              onPress: () =>
                router.push({
                  pathname: "/opportunite/[id]/rendez-vous",
                  params: { id: r.request_id, client: r.client_first_name ?? "" },
                }),
            },
          ]}
        >
          <LiveRequestCard
            request={r}
            now={now}
            onPressIn={() => prefetchOpportunity(r.request_id, title, place)}
            onPress={() => openRequest(r)}
          />
        </Swipe>
      </Animated.View>
    );
  };
  const doneRow = (r: InboxItem) => {
    const place = placeOf(r);
    return (
      <Animated.View key={r.request_id} entering={entering()}>
        <ListRow
          label={[t.status[r.status], titleOf(r), place].filter(Boolean).join(", ")}
          onPressIn={() => prefetchOpportunity(r.request_id, titleOf(r), place)}
          onPress={() => openRequest(r)}
          icon={{ icon: Inbox, tone: "neutral" }}
          title={titleOf(r)}
          detail={[r.ville_nom || r.code_postal, r.client_first_name, formatDayMonth(r.created_at)]
            .filter(Boolean)
            .join(" · ")}
          statusBelow
          status={{ text: t.status[r.status], tone: TONE[r.status] }}
          badge={isExampleId(r.request_id) ? <ExampleBadge /> : undefined}
        />
      </Animated.View>
    );
  };
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <BlueWash />
      {tab ? null : (
        <View style={styles.topBar}>
          <TopBar />
        </View>
      )}
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: spacing(10) + bottomSpace }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={async () => {
              setRefreshing(true);
              refresh();
              await Promise.all([reload(), reloadStats()]);
              setRefreshing(false);
            }}
          />
        }
      >
        {tab ? <TabHeader title={t.title} /> : <Title>{t.title}</Title>}
        {/* Premier chargement : la forme des lignes (ADR 0192) ; elles arrivent ensuite en fondu. */}
        {rows === undefined ? <RequestCardsSkeleton /> : null}
        {rows === null ? <Notice tone="error">{t.error}</Notice> : null}
        {showExamples ? (
          <SpaceExamplesNotice onHidden={() => void reloadExamples()} />
        ) : rows?.length === 0 ? (
          <EmptyState illustration="demandes">{t.empty}</EmptyState>
        ) : null}
        {list.length > 0 ? (
          <FigureStrip
            label={t.figures.label}
            figures={[
              { label: t.figures.open, value: String(figures.openCount) },
              urgent
                ? {
                    label: t.figures.urgent,
                    value: t.countdownValue(urgent.hours, urgent.minutes),
                    danger: urgent.hours < URGENT_HOURS,
                  }
                : { label: t.figures.urgent, value: t.figures.none, spoken: t.figures.noneSpoken },
              stats?.minutes != null
                ? { label: live.figureResponse, value: formatDuration(stats.minutes) }
                : {
                    label: live.figureResponse,
                    value: t.figures.none,
                    spoken: t.figures.noneSpoken,
                  },
            ]}
          />
        ) : null}
        {open.length > 0 ? (
          <>
            <GroupTitle title={t.openTitle} count={open.length} />
            <View style={styles.cards}>{open.map(openRow)}</View>
          </>
        ) : null}
        {done.length > 0 ? (
          <>
            <GroupTitle title={t.doneTitle} count={done.length} />
            <ListGroup>{done.map(doneRow)}</ListGroup>
          </>
        ) : null}
        {swipeable ? <Text style={styles.hint}>{t.swipeHint}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  topBar: { paddingHorizontal: spacing(5), paddingTop: spacing(2) },
  content: { padding: spacing(5), gap: spacing(4) },
  cards: { gap: spacing(3) },
  hint: {
    fontFamily: font.regular,
    fontSize: 13,
    color: colors["muted-foreground"],
    textAlign: "center",
  },
});
