import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { documentInfo, openChantierDocument } from "@/components/chantier/dossier";
import { EmptyState } from "@/components/empty-state";
import { ListFilters } from "@/components/list-kit";
import { MiniSheet } from "@/components/mini-sheet";
import { RealObject } from "@/components/real-object";
import { TabHeader } from "@/components/tab-header";
import { fr } from "@/i18n/fr";
import type { ChantierDocument, DocumentSection } from "@/lib/chantiers";
import { loadDocumentsWithTrades } from "@/lib/client-space";
import { keepTogether } from "@/lib/format";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, ScreenSkeleton, Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { BlueWash, TradePill } from "@/components/client-space-kit";

const t = fr.clientDocuments;
const { colors, font, radius, spacing } = theme;
const FILTERS = ["all", "devis", "facture", "pv"] as const;
type Filter = (typeof FILTERS)[number];

/** Un avenant se range avec les devis, comme sur le site. */
function matches(d: ChantierDocument, filter: Filter): boolean {
  if (filter === "all") return true;
  const { type } = documentInfo(d);
  return type === filter || (filter === "devis" && type === "avenant");
}

/**
 * « Mes documents » du client (onglet Documents des maquettes), comme sur le site : devis signés,
 * factures et PV, par chantier ; chacun s'ouvre en aperçu, puis se télécharge en PDF. Filtres par
 * type, une chemise par chantier et une petite feuille par document, comme sur le site (F-444).
 */
export function DocumentsScreen() {
  const [sections, reload] = useFocusData(loadDocumentsWithTrades);
  const [filter, setFilter] = useState<Filter>("all");
  const [refreshing, setRefreshing] = useState(false);

  if (sections === undefined) return <ScreenSkeleton />;
  const all = (sections ?? []).flatMap((s) => s.documents);
  const count = (kind: Filter) => all.filter((d) => matches(d, kind)).length;
  const shown = (sections ?? [])
    .map((s) => ({ ...s, documents: s.documents.filter((d) => matches(d, filter)) }))
    .filter((s) => s.documents.length > 0);
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <BlueWash />
      <ScrollView
        contentContainerStyle={styles.content}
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
        <TabHeader title={t.title} subtitle={t.subtitle} />
        {sections === null ? <Notice tone="error">{t.error}</Notice> : null}
        {sections?.length === 0 ? (
          <EmptyState illustration="documents">{t.empty}</EmptyState>
        ) : null}
        {all.length > 0 ? (
          <ListFilters
            chips
            label={t.filtersLabel}
            value={filter}
            onChange={setFilter}
            items={FILTERS.map((kind) => ({
              value: kind,
              label: t.filters[kind],
              detail: String(count(kind)),
            }))}
          />
        ) : null}
        {all.length > 0 && shown.length === 0 ? <Text style={styles.meta}>{t.none}</Text> : null}
        {shown.map((section) => (
          <DocumentGroup key={section.chantierId} section={section} />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Documents d'un chantier : sa chemise, son titre, son métier, puis une ligne par document. */
function DocumentGroup({ section }: { section: DocumentSection & { tradeCode: string | null } }) {
  return (
    <View style={styles.group}>
      <View style={styles.groupHead}>
        <RealObject name="chemise" width={42} height={56} />
        <View style={[styles.flex, styles.groupTexts]}>
          <Text role="heading" style={styles.groupTitle}>
            {keepTogether(section.title)}
          </Text>
          <TradePill code={section.tradeCode} small />
          {section.artisan ? <Text style={styles.meta}>{section.artisan}</Text> : null}
        </View>
        <Text style={styles.count}>{t.count(section.documents.length)}</Text>
      </View>
      {section.documents.map((d) => (
        <DocumentLine key={`${d.kind}-${d.id}`} document={d} />
      ))}
    </View>
  );
}

/** Un document : un appui ouvre son aperçu, d'où il se télécharge en PDF. */
function DocumentLine({ document: d }: { document: ChantierDocument }) {
  const { title, type, meta } = documentInfo(d);
  return (
    <Tappable
      role="link"
      aria-label={fr.documentPreview.open(title, meta)}
      onPress={() => void openChantierDocument(d)}
      style={styles.row}
    >
      <MiniSheet kind={type} signed={type === "pv" || ("signed" in d && Boolean(d.signed))} />
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.meta}>{meta}</Text>
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing(5), gap: spacing(4), paddingBottom: spacing(10) },
  group: {
    overflow: "hidden",
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  groupHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3.5),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(4),
  },
  groupTitle: {
    fontFamily: font.display,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.34,
    color: colors.foreground,
  },
  count: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  groupTexts: { gap: spacing(1.5) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(4),
    paddingVertical: spacing(3.5),
    paddingHorizontal: spacing(5),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowTitle: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  meta: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
});
