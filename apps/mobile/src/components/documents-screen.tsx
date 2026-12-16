import { FileText } from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { documentInfo, openChantierDocument } from "@/components/chantier/dossier";
import { EmptyState } from "@/components/empty-state";
import { type FicheTone } from "@/components/pro/fiche-kit";
import { IconSquare } from "@/components/pro/tools-kit";
import { TabHeader } from "@/components/tab-header";
import { fr } from "@/i18n/fr";
import { loadMyDocuments, type ChantierDocument, type DocumentSection } from "@/lib/chantiers";
import { keepHyphens } from "@/lib/format";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, ScreenSkeleton, Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { BlueWash } from "@/components/client-space-kit";

const t = fr.clientDocuments;
const { colors, font, radius, spacing } = theme;
/**
 * Couleur du carré d'icône de chaque type de document. Plus de pastille « Devis » ou « Facture » à
 * droite : le titre (« Devis signé », « Facture d'acompte ») le dit déjà (F-239).
 */
const KIND: Record<"devis" | "avenant" | "facture" | "pv", FicheTone> = {
  devis: "primary",
  avenant: "primary",
  facture: "success",
  pv: "neutral",
};

/**
 * « Mes documents » du client (onglet Documents des maquettes), comme sur le site : devis signés,
 * factures et PV, par chantier ; chacun s'ouvre en aperçu, puis se télécharge en PDF. Refonte
 * « Nette » (lot 11) : un groupe en carte par chantier, lignes avec carré d'icône coloré selon le type.
 */
export function DocumentsScreen() {
  const [sections, reload] = useFocusData(loadMyDocuments);
  const [refreshing, setRefreshing] = useState(false);

  if (sections === undefined) return <ScreenSkeleton />;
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
        {(sections ?? []).map((section) => (
          <DocumentGroup key={section.chantierId} section={section} />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Documents d'un chantier : titre (Inter Tight), artisan et nombre, puis une ligne par document. */
function DocumentGroup({ section }: { section: DocumentSection }) {
  return (
    <View style={styles.group}>
      <View style={styles.groupHead}>
        <View style={styles.flex}>
          <Text role="heading" style={styles.groupTitle}>
            {keepHyphens(section.title)}
          </Text>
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
      <IconSquare icon={FileText} tone={KIND[type]} size={38} />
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
    alignItems: "baseline",
    gap: spacing(3),
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: spacing(2),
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(3),
    paddingHorizontal: 14,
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
