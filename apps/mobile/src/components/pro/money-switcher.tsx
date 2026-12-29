import { teamCan } from "@menao/core";
import { router, type Href } from "expo-router";
import { FileText, Send, SlidersHorizontal } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { BottomSheet, SHEET_CLOSED_MS } from "@/components/bottom-sheet";
import { RoundButton } from "@/components/list-kit";
import { PillTabs } from "@/components/pro/fiche-kit";
import { FoldGroup, FoldRow } from "@/components/pro/fold";
import { LinearFill } from "@/components/client-space-kit";
import { TabHeader } from "@/components/tab-header";
import { fr } from "@/i18n/fr";
import { useExamplesActive } from "@/lib/examples";
import { useTeamPosition } from "@/lib/team";
import { theme } from "@/ui/theme";

const t = fr.proLiveMoney;

export const MONEY_VIEWS = [
  "ensemble",
  "devis",
  "factures",
  "clients",
  "depenses",
  "bibliotheque",
  "suivi",
] as const;
export type MoneyView = (typeof MONEY_VIEWS)[number];

/**
 * Onglets « Vue d'ensemble », « Devis », « Factures », « Clients », « Dépenses » en tête de
 * l'onglet Argent, comme sur le site au téléphone (ADR 0447, 0616) : pastilles qui filent jusqu'au
 * bord de l'écran, l'onglet actif en bleu nuit. Le suivi est sous la vue d'ensemble ; « Mes
 * ouvrages » s'ouvre depuis Devis, qui reste allumé.
 */
export function MoneySwitcher({
  value,
  onChange,
}: {
  value: MoneyView;
  onChange: (value: MoneyView) => void;
}) {
  const examples = useExamplesActive();
  const options: { value: MoneyView; label: string }[] = [
    { value: "ensemble", label: t.tab },
    { value: "devis", label: fr.tabs.quotes },
    { value: "factures", label: fr.tabs.invoices },
    // Pas de carnet d'exemple (ADR 0184).
    ...(examples ? [] : [{ value: "clients" as const, label: t.clients }]),
    { value: "depenses", label: fr.tabs.expenses },
  ];
  return (
    <PillTabs
      label={fr.tabs.money}
      options={options}
      value={value === "bibliotheque" ? "devis" : value}
      onChange={onChange}
      scrollable
    />
  );
}

/**
 * En-tête d'Argent : le titre, l'ajout de la vue (« Nouveau devis »), le bouton « Réglages » (devis,
 * comptable), puis les onglets. Les exemples n'ont ni ajout ni réglages (ADR 0364).
 */
export function MoneyHeader({ switcher, add }: { switcher: ReactNode; add?: ReactNode }) {
  const examples = useExamplesActive();
  return (
    <TabHeader title={fr.tabs.money}>
      <View style={styles.pills}>
        <View style={styles.pillsList}>
          {switcher}
          {/* Les onglets filent sous « Réglages » : ils s'effacent au lieu d'être coupés. */}
          <LinearFill
            horizontal
            style={styles.fade}
            stops={[
              [0, theme.colors.background, 0],
              [1, theme.colors.background],
            ]}
          />
        </View>
        {examples ? null : (
          <View style={styles.actions}>
            {add}
            <MoneySettings />
          </View>
        )}
      </View>
    </TabHeader>
  );
}

function MoneySettings() {
  const [open, setOpen] = useState(false);
  const position = useTeamPosition();
  // La feuille se referme d'abord : l'écran s'ouvre ensuite, sans qu'elle reste par-dessus.
  const go = (href: Href) => {
    setOpen(false);
    setTimeout(() => router.push(href), SHEET_CLOSED_MS);
  };
  return (
    <>
      <RoundButton
        label={t.settings.label}
        icon={SlidersHorizontal}
        pressed={open}
        onPress={() => setOpen(true)}
      />
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t.settings.label}
        closeLabel={fr.proLists.close}
      >
        <FoldGroup>
          <FoldRow
            icon={FileText}
            title={t.settings.quotes}
            detail={t.settings.quotesHint}
            onPress={() => go("/pro-reglages-devis")}
          />
          {teamCan(position ?? "patron", "accounting") ? (
            <FoldRow
              icon={Send}
              title={t.settings.accountant}
              detail={t.settings.accountantHint}
              onPress={() => go("/pro-comptable")}
            />
          ) : null}
        </FoldGroup>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: "row", alignItems: "center", gap: theme.spacing(2) },
  pillsList: { flex: 1, minWidth: 0, overflow: "hidden" },
  fade: { left: undefined, right: 0, width: 34 },
  actions: { flexDirection: "row", alignItems: "center", gap: theme.spacing(2) },
});
