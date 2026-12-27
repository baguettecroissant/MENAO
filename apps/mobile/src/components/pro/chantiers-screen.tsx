import {
  CHANTIER_FILTERS,
  chantierFilterCounts,
  chantierMatchesFilter,
  type ChantierFilter,
  type ChantierStatus,
} from "@menao/core";
import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { EmptyState } from "@/components/empty-state";
import { SpaceExamplesNotice } from "@/components/examples";
import { ListFilters } from "@/components/list-kit";
import { ChantierListRow } from "@/components/pro/chantier-row";
import { ChantierCardsSkeleton } from "@/components/skeletons";
import { TabHeader } from "@/components/tab-header";
import { fr } from "@/i18n/fr";
import { exampleChantierList } from "@/lib/example-data";
import { loadSpaceExamplesShown } from "@/lib/examples";
import { PREFETCH_DELAY_MS, PREFETCH_FIRST, prefetchChantier } from "@/lib/prefetch";
import { loadArtisanChantiers, type ArtisanChantierRow } from "@/lib/pro-chantiers";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, useReveal } from "@/ui";
import { useBottomSpace } from "@/ui/bottom-space";
import { theme } from "@/ui/theme";
import { BlueWash } from "@/components/client-space-kit";

const t = fr.proChantiers;
const tl = fr.proLiveChantiers;
const { colors, spacing } = theme;

/**
 * Onglet « Chantiers » de l'artisan (F-18), espace artisan « vivant » (lot 101, ADR 0443) :
 * filtres en pastilles qui défilent (« En cours », « Aujourd'hui », « Attente client », « Travaux »,
 * « Terminés »), chacun compté comme la liste qu'il affiche, puis une carte par chantier avec sa
 * vignette, son étape en couleur et sa prochaine action.
 */
export function ArtisanChantiersScreen({ switcher }: { switcher?: ReactNode }) {
  const [rows, reload] = useFocusData(loadArtisanChantiers, undefined, "tab:chantiers");
  // Rien reçu : chantiers d'exemple (ADR 0184), comme sur le site.
  const [examples, reloadExamples] = useFocusData(loadSpaceExamplesShown);
  const position = useTeamPosition();
  const [refreshing, setRefreshing] = useState(false);
  const bottomSpace = useBottomSpace();
  const [filter, setFilter] = useState<ChantierFilter>("en_cours");
  // Squelette pendant le premier chargement, puis fondu (ADR 0192).
  const reveal = useReveal(rows !== undefined);
  // Premiers chantiers chargés d'avance : les ouvrir est instantané (ADR 0193).
  useEffect(() => {
    if (!rows?.length) return;
    const timer = setTimeout(() => {
      for (const r of rows.slice(0, PREFETCH_FIRST)) prefetchChantier(r.chantier_id, r.title);
    }, PREFETCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [rows]);

  const showExamples = rows?.length === 0 && Boolean(examples);
  const list: ArtisanChantierRow[] = showExamples ? exampleChantierList() : (rows ?? []);
  const now = new Date();
  const filterable = (r: ArtisanChantierRow) => ({
    status: r.status as ChantierStatus,
    appointment_at: r.appointment_at,
    start_at: r.start_at,
  });
  const counts = chantierFilterCounts(list.map(filterable), now);
  // « En cours » toujours proposé ; les autres filtres seulement s'ils ont des chantiers.
  const filters = CHANTIER_FILTERS.filter((f) => f === "en_cours" || counts[f] > 0);
  // Filtre vidé entre deux chargements : premier filtre qui a des chantiers.
  const active: ChantierFilter =
    counts[filter] > 0 ? filter : (filters.find((f) => counts[f] > 0) ?? "en_cours");
  const shown = list.filter((r) => chantierMatchesFilter(filterable(r), active, now));
  const line = (r: ArtisanChantierRow) => (
    <ChantierListRow
      key={r.chantier_id}
      row={r}
      onPress={() => router.push(`/pro-chantier/${r.chantier_id}`)}
    />
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <BlueWash />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: spacing(10) + bottomSpace }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={async () => {
              setRefreshing(true);
              await reload();
              setRefreshing(false);
            }}
          />
        }
      >
        <TabHeader title={t.title}>{switcher}</TabHeader>
        {rows === undefined ? (
          <ChantierCardsSkeleton />
        ) : (
          <Animated.View entering={reveal} style={styles.list}>
            {rows === null ? <Notice tone="error">{t.error}</Notice> : null}
            {showExamples ? (
              <SpaceExamplesNotice onHidden={() => void reloadExamples()} />
            ) : rows?.length === 0 ? (
              <EmptyState illustration="chantiers">
                {/* Ouvrier (ADR 0241) : seulement les chantiers qui lui sont attribués. */}
                {position === "ouvrier" ? fr.proDashboard.worker.empty : t.empty}
              </EmptyState>
            ) : null}
            {list.length > 0 ? (
              <ListFilters
                chips
                label={t.filtersLabel}
                value={active}
                onChange={setFilter}
                items={filters.map((f) => ({
                  value: f,
                  label: tl.filters[f],
                  detail: String(counts[f]),
                }))}
              />
            ) : null}
            {shown.length > 0 ? <View style={styles.cards}>{shown.map(line)}</View> : null}
          </Animated.View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing(5), gap: spacing(4) },
  list: { gap: spacing(4) },
  cards: { gap: spacing(3) },
});
