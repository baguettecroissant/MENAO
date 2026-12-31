import { messageTarget } from "@menao/core";
import { useCallback, useEffect, useState } from "react";
import { router } from "expo-router";
import { Lock } from "lucide-react-native";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { ConversationRow } from "./conversation-row";
import { ListFilters, ListGroup, ListSearch } from "@/components/list-kit";
import { ListRowsSkeleton } from "@/components/skeletons";
import { TabHeader } from "@/components/tab-header";
import { TopBar } from "@/components/top-bar";
import { fr } from "@/i18n/fr";
import { formatListDate } from "@/lib/format";
import {
  filterConversations,
  loadConversations,
  searchMessages,
  type ConversationItem,
  type MessageSearch,
} from "@/lib/messages";
import { loadChantierTrades } from "@/lib/client-space";
import { examplesActive } from "@/lib/examples";
import { PREFETCH_DELAY_MS, PREFETCH_FIRST, prefetchConversation } from "@/lib/prefetch";
import { useSession } from "@/lib/session";
import { useUnread } from "@/lib/unread";
import { useFocusData } from "@/lib/use-focus-data";
import { LinkText, Notice, Title, useReveal } from "@/ui";
import { theme } from "@/ui/theme";
import { useScreenEdges } from "@/ui/top-edge";
import { EmptyState } from "@/components/empty-state";
import { BlueWash } from "@/components/client-space-kit";

const t = fr.messages;
const noTrades = async (): Promise<Record<string, string>> => ({});
const { colors, font, spacing } = theme;

/**
 * Messages (F-40), du client avec ses artisans ou de l'artisan avec ses clients : une conversation
 * par chantier, rechargées à chaque retour. Refonte « Nette » (lot 4) : recherche (nom, chantier),
 * pastilles « Tous » / « Non lus », puis les conversations dans un seul cadre. Un message trouvé
 * ouvre la conversation à cet endroit (F-491). `standalone` : écran ouvert par-dessus les onglets
 * (bulle de l'en-tête de l'artisan, ADR 0188), avec la barre de retour.
 */
export function MessagesScreen({ standalone = false }: { standalone?: boolean } = {}) {
  const { refresh } = useUnread();
  const edges = useScreenEdges();
  const artisan = useSession().space === "artisan";
  const load = useCallback(async (): Promise<ConversationItem[] | null> => {
    const rows = await loadConversations();
    refresh();
    return rows;
  }, [refresh]);
  const [rows, reload] = useFocusData(load, undefined, "tab:messages");
  // Pastille du métier de chaque chantier, chez le particulier seulement (F-444).
  const [trades] = useFocusData(artisan ? noTrades : loadChantierTrades);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "unread">("all");
  // Squelette des conversations pendant le premier chargement, puis fondu (ADR 0192).
  const reveal = useReveal(rows !== undefined);
  // Premières conversations chargées d'avance : les ouvrir est instantané (ADR 0193).
  useEffect(() => {
    if (!rows?.length) return;
    const timer = setTimeout(() => {
      for (const r of rows.slice(0, PREFETCH_FIRST)) {
        prefetchConversation(r.chantier_id, artisan, r.other_name);
      }
    }, PREFETCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [rows, artisan]);
  const now = new Date();
  const unreadCount = rows ? rows.filter((r) => r.unread > 0).length : 0;
  const shown = rows ? filterConversations(rows, { query, unreadOnly: filter === "unread" }) : [];
  // Recherche dans le texte des messages et des notes internes (F-331), dès deux lettres.
  const term = query.trim();
  const searchable = term.length >= 2 && !examplesActive();
  const [found, setFound] = useState<{ term: string; result: MessageSearch | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!searchable) return;
    let live = true;
    const timer = setTimeout(() => {
      void searchMessages(term).then((result) => {
        if (live) setFound({ term, result });
      });
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [term, searchable, attempt]);
  // Null : la recherche court encore.
  const search = searchable && found?.term === term ? found : null;
  const hits = search?.result?.hits ?? [];
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      <BlueWash />
      {standalone ? (
        <View style={styles.header}>
          <TopBar />
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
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
        {standalone ? (
          <Title>{t.title}</Title>
        ) : (
          <TabHeader title={t.title} subtitle={artisan ? undefined : t.subtitle} />
        )}
        {rows === undefined ? (
          <ListRowsSkeleton rows={4} avatar />
        ) : rows === null ? (
          <Notice tone="error">{t.error}</Notice>
        ) : rows.length === 0 ? (
          <EmptyState illustration="messages">{artisan ? t.emptyPro : t.empty}</EmptyState>
        ) : (
          <Animated.View entering={reveal} style={styles.list}>
            <ListSearch
              value={query}
              onChangeText={setQuery}
              placeholder={artisan ? t.searchPlaceholder : t.searchPlaceholderClient}
            />
            <ListFilters
              chips
              label={t.filtersLabel}
              value={filter}
              onChange={setFilter}
              items={[
                { value: "all", label: t.filterAll, detail: `· ${rows.length}` },
                { value: "unread", label: t.filterUnread, detail: `· ${unreadCount}` },
              ]}
            />
            {shown.length === 0 && searchable ? null : shown.length === 0 ? (
              <Text role="status" style={styles.none}>
                {filter === "unread" && !query.trim() ? t.noUnread : t.noMatch}
              </Text>
            ) : (
              <ListGroup>
                {shown.map((row) => (
                  <ConversationRow
                    key={row.chantier_id}
                    row={row}
                    now={now}
                    trade={trades?.[row.chantier_id]}
                  />
                ))}
              </ListGroup>
            )}
            {searchable ? (
              <View style={styles.hits}>
                <Text role="heading" style={styles.hitsTitle}>
                  {t.searchResults}
                </Text>
                {search === null ? (
                  <Text role="status" style={styles.hitsNone}>
                    {t.searching}
                  </Text>
                ) : search.result === null ? (
                  <View style={styles.hitsFailed}>
                    <Notice tone="error">{t.searchFailed}</Notice>
                    <LinkText
                      label={t.searchRetry}
                      onPress={() => {
                        setFound(null);
                        setAttempt((n) => n + 1);
                      }}
                    />
                  </View>
                ) : hits.length === 0 ? (
                  <Text style={styles.hitsNone}>{t.noMessageMatch}</Text>
                ) : (
                  <ListGroup>
                    {hits.map((h) => (
                      <Pressable
                        key={h.id}
                        role="link"
                        onPress={() =>
                          router.push({
                            pathname: "/conversation/[id]",
                            params: { id: h.chantierId, message: messageTarget(h) },
                          })
                        }
                        style={({ pressed }) => [styles.hit, pressed && styles.pressed]}
                      >
                        <View style={styles.hitHead}>
                          <Text style={styles.hitName} numberOfLines={1}>
                            {h.otherName} · {h.title}
                          </Text>
                          <Text style={styles.hitDate}>{formatListDate(h.at, now)}</Text>
                        </View>
                        <View style={styles.hitBodyRow}>
                          {h.note ? <Lock size={12} color={colors["muted-foreground"]} /> : null}
                          <Text style={styles.hitBody} numberOfLines={2}>
                            {h.mine ? t.you : ""}
                            {h.body}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                  </ListGroup>
                )}
                {search?.result?.more ? (
                  <Text style={styles.hitsNone}>{t.searchCapped(hits.length)}</Text>
                ) : null}
              </View>
            ) : null}
          </Animated.View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing(5), paddingTop: spacing(2) },
  content: { padding: spacing(5), gap: spacing(4), paddingBottom: spacing(10) },
  list: { gap: spacing(4) },
  pressed: { opacity: 0.7 },
  hits: { gap: spacing(2) },
  hitsTitle: {
    fontFamily: font.bold,
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: colors["muted-foreground"],
  },
  hitsNone: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  hitsFailed: { gap: spacing(2), alignItems: "flex-start" },
  hit: { gap: 2, paddingHorizontal: spacing(4), paddingVertical: spacing(3) },
  hitHead: { flexDirection: "row", alignItems: "baseline", gap: spacing(2) },
  hitName: { flex: 1, fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  hitDate: { fontFamily: font.regular, fontSize: 12, color: colors["muted-foreground"] },
  hitBodyRow: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  hitBody: { flex: 1, fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  none: {
    paddingVertical: spacing(6),
    textAlign: "center",
    fontFamily: font.regular,
    fontSize: 15,
    color: colors["muted-foreground"],
  },
});
