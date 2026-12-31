import {
  inboxGroups,
  isExampleId,
  matchRequests,
  REQUEST_SEARCH_FROM,
  shortTitle,
} from "@menao/core";
import { router } from "expo-router";
import { CalendarCheck, Inbox } from "lucide-react-native";
import { useEffect, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { EmptyState } from "@/components/empty-state";
import { ExampleBadge, SpaceExamplesNotice } from "@/components/examples";
import { GroupTitle, ListRow, ListSearch, Swipe, type ListTone } from "@/components/list-kit";
import { Fold, FoldGroup, FoldLines } from "@/components/pro/fold";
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
import { theme } from "@/ui/theme";
import { useScreenEdges } from "@/ui/top-edge";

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
const live = fr.proLiveRequests;

/**
 * Demandes reçues par l'artisan (F-16, F-17), comme sur le site (F-455, ADR 0616) : le temps de
 * réponse moyen sous le titre, les demandes à traiter en grandes cartes, la plus pressée en tête,
 * et celles déjà traitées dans une ligne qui s'ouvre.
 */
export function RequestsScreen({ tab = false }: { tab?: boolean }) {
  const [rows, reload] = useFocusData(loadInbox, undefined, "tab:demandes");
  const [stats, reloadStats] = useFocusData(loadResponseStats, undefined, "tab:reponse");
  // Rien reçu : demandes d'exemple (ADR 0184), comme sur le site.
  const [examples, reloadExamples] = useFocusData(loadSpaceExamplesShown);
  const { refresh } = useUnread();
  const [refreshing, setRefreshing] = useState(false);
  const edges = useScreenEdges();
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
  const [query, setQuery] = useState("");
  const shownDone = matchRequests(done, query);
  const lead =
    stats?.minutes != null ? live.answerTime(formatDuration(stats.minutes)) : live.subtitle;
  const swipeable = open.some((r) => !isExampleId(r.request_id));
  let index = 0;
  // Entrée en cascade discrète (ADR 0192).
  const entering = () =>
    FadeInDown.delay(40 * index++)
      .duration(260)
      .reduceMotion(ReduceMotion.System);
  const openRow = (r: InboxItem, i: number) => {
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
            first={i === 0}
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
      <ListRow
        key={r.request_id}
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
    );
  };
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {tab ? null : (
        <View style={styles.topBar}>
          <TopBar />
        </View>
      )}
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: spacing(12) }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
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
        <View style={styles.head}>
          {tab ? <TabHeader title={t.title} /> : <Title>{t.title}</Title>}
          <Text style={styles.lead}>{lead}</Text>
        </View>
        {/* Premier chargement : la forme des lignes (ADR 0192) ; elles arrivent ensuite en fondu. */}
        {rows === undefined ? <RequestCardsSkeleton /> : null}
        {rows === null ? <Notice tone="error">{t.error}</Notice> : null}
        {showExamples ? (
          <SpaceExamplesNotice onHidden={() => void reloadExamples()} />
        ) : rows?.length === 0 ? (
          <EmptyState illustration="demandes">{t.empty}</EmptyState>
        ) : null}
        {open.length > 0 ? (
          <>
            <GroupTitle title={t.openTitle} count={open.length} strong />
            <View style={styles.cards}>{open.map(openRow)}</View>
          </>
        ) : null}
        {done.length > 0 ? (
          <FoldGroup>
            <Fold
              // Rien à traiter : la ligne est déjà ouverte.
              key={open.length === 0 ? "ouvert" : "ferme"}
              icon={Inbox}
              title={t.doneTitle}
              detail={live.doneCount(done.length)}
              open={open.length === 0}
              flush
            >
              {done.length >= REQUEST_SEARCH_FROM ? (
                <View style={styles.search}>
                  <ListSearch value={query} onChangeText={setQuery} placeholder={t.doneSearch} />
                </View>
              ) : null}
              {shownDone.length === 0 ? (
                <Text style={styles.none}>{t.doneNoMatch}</Text>
              ) : (
                <FoldLines>{shownDone.map(doneRow)}</FoldLines>
              )}
            </Fold>
          </FoldGroup>
        ) : null}
        {swipeable ? <Text style={styles.hint}>{t.swipeHint}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  topBar: { paddingHorizontal: spacing(5), paddingTop: spacing(2) },
  content: { padding: spacing(5), gap: spacing(5) },
  head: { gap: spacing(1.5) },
  lead: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  cards: { gap: spacing(3) },
  search: { paddingHorizontal: spacing(4), paddingVertical: spacing(3) },
  none: {
    padding: spacing(5),
    textAlign: "center",
    fontFamily: font.regular,
    fontSize: 15,
    color: colors["muted-foreground"],
  },
  hint: {
    fontFamily: font.regular,
    fontSize: 13,
    color: colors["muted-foreground"],
    textAlign: "center",
  },
});
