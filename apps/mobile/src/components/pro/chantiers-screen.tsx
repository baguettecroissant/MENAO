import {
  ARTISAN_STAGES,
  CHANTIER_GROUPS,
  artisanStage,
  groupChantiers,
  teamCan,
  type ArtisanStage,
  type ChantierStatus,
  type ChantierTask,
} from "@menao/core";
import { CircleCheck, Search, SlidersHorizontal } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { EmptyState } from "@/components/empty-state";
import { SpaceExamplesNotice } from "@/components/examples";
import { GroupTitle, ListFilters, ListSearch, RoundButton } from "@/components/list-kit";
import { ChantierListRow } from "@/components/pro/chantier-row";
import { Fold, FoldGroup, FoldLines } from "@/components/pro/fold";
import { AllRequestsRow, NewRequests } from "@/components/pro/new-requests";
import { ChantierCardsSkeleton } from "@/components/skeletons";
import { TabHeader } from "@/components/tab-header";
import { fr } from "@/i18n/fr";
import { exampleChantierList } from "@/lib/example-data";
import { loadSpaceExamplesShown } from "@/lib/examples";
import { PREFETCH_DELAY_MS, PREFETCH_FIRST, prefetchChantier } from "@/lib/prefetch";
import { loadArtisanChantiers, type ArtisanChantierRow } from "@/lib/pro-chantiers";
import { proTabs } from "@/lib/pro-tabs";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, useReveal } from "@/ui";
import { theme } from "@/ui/theme";
import { useInTab, useScreenEdges } from "@/ui/top-edge";

const t = fr.proChantiers;
const tl = fr.proLiveChantiers;
const { colors, font, spacing } = theme;

type Filter = "tous" | ArtisanStage;

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const matches = (r: ArtisanChantierRow, needle: string) =>
  normalize(
    [r.title, r.client_first_name, r.client_last_name, r.code_postal, r.ville_nom]
      .filter(Boolean)
      .join(" "),
  ).includes(needle);

const inFilter = (r: ArtisanChantierRow, f: Filter) =>
  f === "tous" || artisanStage(r.status as ChantierStatus) === f;

/**
 * Onglet « Chantiers » de l'artisan (F-18), comme sur le site (F-455, ADR 0616) : les chantiers
 * rangés par qui doit agir (groupChantiers, @menao/core) — à vous de jouer, en cours et à venir, on
 * attend le client, terminés (repliés). Recherche et filtres par étape derrière deux boutons.
 */
export function ArtisanChantiersScreen({ switcher }: { switcher?: ReactNode }) {
  const [rows, reload] = useFocusData(loadArtisanChantiers, undefined, "tab:chantiers");
  // Rien reçu : chantiers d'exemple (ADR 0184), comme sur le site.
  const [examples, reloadExamples] = useFocusData(loadSpaceExamplesShown);
  const position = useTeamPosition();
  const [refreshing, setRefreshing] = useState(false);
  const edges = useScreenEdges();
  const inTab = useInTab();
  // Un chantier commence par une demande (F-456) : les nouvelles en tête, toutes en bas de la page.
  // Pas quand Demandes a son onglet (chef d'équipe).
  const withRequests =
    inTab && teamCan(position ?? "patron", "requests") && !proTabs(position).includes("demandes");
  const [filter, setFilter] = useState<Filter>("tous");
  const [query, setQuery] = useState("");
  const [tool, setTool] = useState<"recherche" | "filtres" | null>(null);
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
  // Gestes permis par la place dans l'équipe, comme sur le site ; tous pour le patron.
  const can = (task: ChantierTask) =>
    teamCan(
      position ?? "patron",
      task === "faire_devis" || task === "revoir_devis" ? "money" : "chantierDecisions",
    );
  const needle = normalize(query.trim());
  const count = (f: Filter) => list.filter((r) => inFilter(r, f)).length;
  // Étape vidée entre deux chargements : tous les chantiers.
  const active = count(filter) > 0 ? filter : "tous";
  const shown = list.filter((r) => inFilter(r, active) && (!needle || matches(r, needle)));
  const groups = groupChantiers(
    shown.map((r) => ({ ...r, status: r.status as ChantierStatus })),
    now,
    can,
  );
  const toggle = (name: "recherche" | "filtres") => {
    if (tool === name && name === "recherche") setQuery("");
    setTool(tool === name ? null : name);
  };
  const lines = (group: readonly ArtisanChantierRow[]) =>
    group.map((r) => <ChantierListRow key={r.chantier_id} row={r} now={now} can={can} />);

  const tools =
    list.length > 0 ? (
      <View style={styles.tools}>
        <RoundButton
          label={tl.searchLabel}
          icon={Search}
          pressed={tool === "recherche" || needle !== ""}
          onPress={() => toggle("recherche")}
        />
        <RoundButton
          label={tl.filtersLabel}
          icon={SlidersHorizontal}
          pressed={tool === "filtres" || active !== "tous"}
          onPress={() => toggle("filtres")}
        />
      </View>
    ) : null;
  // Une recherche ou un filtre en cours : seulement les chantiers, sans les demandes autour.
  const sorting = tool !== null || needle !== "" || active !== "tous";
  const folded = (group: (typeof CHANTIER_GROUPS)[number]) =>
    group === "termines" && active === "tous" && !needle;
  // Recherche et filtres sur la ligne du premier groupe ; sur la leur quand il n'y en a pas.
  const firstGroup = CHANTIER_GROUPS.find((g) => groups[g].length > 0);
  const toolsAlone = !firstGroup || folded(firstGroup);
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: spacing(12) }]}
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
        {list.length > 0 && (tool === "recherche" || needle) ? (
          <ListSearch autoFocus value={query} onChangeText={setQuery} placeholder={tl.search} />
        ) : null}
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
            {list.length > 0 && (tool === "filtres" || active !== "tous") ? (
              <ListFilters
                chips
                label={tl.filtersLabel}
                value={active}
                onChange={setFilter}
                items={(["tous", ...ARTISAN_STAGES] as const)
                  .filter((f) => f === "tous" || count(f) > 0)
                  .map((f) => ({
                    value: f,
                    label: f === "tous" ? tl.all : fr.proLive.stages[f],
                    detail: String(count(f)),
                  }))}
              />
            ) : null}
            {list.length > 0 && shown.length === 0 ? (
              <Text style={styles.none}>{needle ? tl.noFound : tl.noMatch}</Text>
            ) : null}
            {withRequests && !sorting ? <NewRequests /> : null}
            {toolsAlone && tools ? <View style={styles.toolsAlone}>{tools}</View> : null}
            {CHANTIER_GROUPS.map((group) =>
              groups[group].length === 0 ? null : folded(group) ? (
                <FoldGroup key={group}>
                  <Fold
                    icon={CircleCheck}
                    title={tl.groups.termines}
                    detail={tl.count(groups.termines.length)}
                    flush
                  >
                    <FoldLines>{lines(groups.termines)}</FoldLines>
                  </Fold>
                </FoldGroup>
              ) : (
                <View key={group} style={styles.group}>
                  <View style={styles.groupHead}>
                    <View style={styles.groupTitle}>
                      <GroupTitle
                        title={tl.groups[group]}
                        count={groups[group].length}
                        strong={group === "a_vous"}
                      />
                    </View>
                    {group === firstGroup ? tools : null}
                  </View>
                  <FoldGroup>{lines(groups[group])}</FoldGroup>
                </View>
              ),
            )}
            {withRequests && !sorting ? <AllRequestsRow /> : null}
          </Animated.View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing(5), gap: spacing(4) },
  list: { gap: spacing(6) },
  group: { gap: spacing(4) },
  groupHead: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  groupTitle: { flex: 1 },
  tools: { flexDirection: "row", gap: spacing(2) },
  toolsAlone: { alignItems: "flex-end" },
  none: {
    padding: spacing(5),
    fontFamily: font.regular,
    fontSize: 15,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
});
