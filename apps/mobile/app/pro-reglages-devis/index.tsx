import type { DocumentTemplate } from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import { Euro, FileText, Palette } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { FicheSkeleton } from "@/components/pro/fiche-kit";
import {
  PreviewCard,
  QuotePreviewModal,
  previewInputFrom,
  useQuotePreview,
} from "@/components/pro/quote-preview";
import { BlockCard, SettingsScreen } from "@/components/pro/quote-settings-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import {
  QUOTE_SETTINGS_KEY,
  loadQuoteSettings,
  saveDocumentTemplate,
  type QuoteSettings,
} from "@/lib/quote-settings";
import { conditionsSummary, documentSummary, pricesSummary } from "@/lib/quote-settings-view";
import { invalidateScreen } from "@/lib/screen-cache";
import { useAutoSave } from "@/lib/use-auto-save";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuoteSettings;

/** Retour écrit en petit : « Mon entreprise » quand l'écran s'ouvre de là (lot 5, F-332). */
function useBackLabel(): string {
  const { depuis } = useLocalSearchParams<{ depuis?: string }>();
  return depuis === "entreprise" ? fr.proCompanyPage.title : t.back;
}

/**
 * « Mes réglages de devis » (lot 116, F-307, maquette « Sur téléphone ») : les trois blocs en
 * cartes résumées, puis le devis d'exemple tel qu'il sortira en PDF. Patron (comme « Argent »).
 */
function QuoteSettingsScreen() {
  const [data, reload] = useFocusData(loadQuoteSettings, undefined, QUOTE_SETTINGS_KEY);
  const back = useBackLabel();
  if (data === undefined) return <FicheSkeleton title={t.title} />;
  if (data === null) {
    return (
      <SettingsScreen back={back} title={t.title} onRefresh={reload}>
        <Notice tone="error">{t.error}</Notice>
      </SettingsScreen>
    );
  }
  return <QuoteSettingsList data={data} onRefresh={reload} />;
}

function QuoteSettingsList({
  data,
  onRefresh,
}: {
  data: QuoteSettings;
  onRefresh: () => Promise<void>;
}) {
  const save = useAutoSave(() => invalidateScreen(QUOTE_SETTINGS_KEY));
  const back = useBackLabel();
  const [open, setOpen] = useState(false);
  // Modèle changé dans l'aperçu : montré aussitôt, jusqu'à la relecture des réglages (un modèle
  // changé ailleurs entre-temps l'emporte).
  const [choice, setChoice] = useState<{ value: DocumentTemplate; over: DocumentTemplate } | null>(
    null,
  );
  const template =
    choice && choice.over === data.style.template ? choice.value : data.style.template;
  const style = { ...data.style, template };
  const input = previewInputFrom(data, { style });
  const { pages, failed } = useQuotePreview(input);

  function chooseTemplate(next: DocumentTemplate) {
    setChoice({ value: next, over: data.style.template });
    save.run("template", () => saveDocumentTemplate(next));
  }

  return (
    <SettingsScreen
      back={back}
      title={t.title}
      status={save.status}
      onRefresh={onRefresh}
      overlay={
        <QuotePreviewModal
          visible={open}
          onClose={() => setOpen(false)}
          pages={pages}
          failed={failed}
          logoUrl={data.logo?.url ?? null}
          template={style.template}
          onTemplate={chooseTemplate}
        />
      }
    >
      {save.errors.template ? <Notice tone="error">{save.errors.template}</Notice> : null}
      <View style={styles.blocks}>
        <BlockCard
          icon={Euro}
          tone="success"
          title={t.blocks.prix}
          summary={pricesSummary({
            ...data.prices,
            autoDraft: data.autoDraft,
            autoDraftAllowed: data.autoDraftAllowed,
          })}
          onPress={() => router.push("/pro-reglages-devis/prix")}
        />
        <BlockCard
          icon={FileText}
          tone="primary"
          title={t.blocks.conditions}
          summary={conditionsSummary({
            vatExempt: data.vatExempt,
            defaultVatBp: data.defaultVatBp,
            validityDays: data.validityDays,
            deposit: data.schedule.deposit,
            start: data.schedule.start,
            reminderDays: data.reminders.days,
            retention: data.retention,
          })}
          onPress={() => router.push("/pro-reglages-devis/conditions")}
        />
        <BlockCard
          icon={Palette}
          tone="violet"
          title={t.blocks.document}
          summary={documentSummary(style, data.logo !== null)}
          onPress={() => router.push("/pro-reglages-devis/document")}
        />
      </View>
      <PreviewCard
        pages={pages}
        failed={failed}
        logoUrl={data.logo?.url ?? null}
        onOpen={() => setOpen(true)}
      />
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  blocks: { gap: theme.spacing(3) },
});

export default withTeamPermission("money", QuoteSettingsScreen);
