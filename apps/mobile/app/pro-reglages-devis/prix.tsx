import { formatCoefficient, formatEurosInput, type DocumentTemplate } from "@menao/core";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FicheSkeleton } from "@/components/pro/fiche-kit";
import { PreviewSheet, previewInputFrom } from "@/components/pro/quote-preview";
import {
  MoreOptions,
  SettingsScreen,
  useBackToSettings,
  useFormKey,
} from "@/components/pro/quote-settings-kit";
import { SwitchCard, ToolField } from "@/components/pro/tools-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import {
  QUOTE_SETTINGS_KEY,
  loadQuoteSettings,
  saveAutoDraft,
  saveCoefficient,
  saveDocumentTemplate,
  saveHourCost,
  saveHourPrice,
  saveMarginAlert,
  type QuoteSettings,
} from "@/lib/quote-settings";
import { invalidateScreen } from "@/lib/screen-cache";
import { useAutoSave, type SaveResult } from "@/lib/use-auto-save";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuoteSettings;
const tp = t.prices;
const { colors, font, spacing } = theme;

const euros = (cents: number | null) => (cents === null ? "" : formatEurosInput(cents));
const percent = (bp: number | null) => (bp === null ? "" : String(bp / 100).replace(".", ","));

/** « Mes prix » (lot 116) : prix et coût de l'heure, coefficient, alerte de marge, brouillon. */
function PricesScreen() {
  const [data, reload] = useFocusData(loadQuoteSettings, undefined, QUOTE_SETTINGS_KEY);
  const back = useBackToSettings();
  const [key, touch] = useFormKey(
    data ? JSON.stringify([data.prices, data.autoDraft, data.autoDraftAllowed]) : "",
  );
  if (data === undefined) return <FicheSkeleton title={t.blocks.prix} />;
  if (data === null) {
    return (
      <SettingsScreen back={t.backToList} onBack={back} title={t.blocks.prix} onRefresh={reload}>
        <Notice tone="error">{t.error}</Notice>
      </SettingsScreen>
    );
  }
  return <PricesForm key={key} data={data} onTouch={touch} onBack={back} />;
}

function PricesForm({
  data,
  onTouch,
  onBack,
}: {
  data: QuoteSettings;
  onTouch: () => void;
  onBack: () => void;
}) {
  const save = useAutoSave(() => invalidateScreen(QUOTE_SETTINGS_KEY));
  const [hourPrice, setHourPrice] = useState(euros(data.prices.hourPriceCents));
  const [coef, setCoef] = useState(formatCoefficient(data.prices.coefBp));
  const [hourCost, setHourCost] = useState(euros(data.prices.hourCostCents));
  const [alert, setAlert] = useState(percent(data.prices.alertBp));
  const [autoDraft, setAutoDraft] = useState(data.autoDraftAllowed && data.autoDraft);
  const [template, setTemplate] = useState<DocumentTemplate>(data.style.template);
  const [previewOpen, setPreviewOpen] = useState(false);

  /** Champ texte : enregistré après la pause ou à la sortie du champ. */
  function typed(
    key: string,
    set: (value: string) => void,
    store: (value: string) => Promise<SaveResult>,
  ) {
    return {
      onChangeText: (value: string) => {
        set(value);
        onTouch();
        save.later(key, () => store(value));
      },
      onBlur: () => save.flush(key),
      error: save.errors[key],
    };
  }

  return (
    <SettingsScreen
      back={t.backToList}
      onBack={onBack}
      title={t.blocks.prix}
      status={save.status}
      onPreview={() => setPreviewOpen(true)}
      overlay={
        <PreviewSheet
          input={previewInputFrom(data, { style: { ...data.style, template } })}
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          onTemplate={(next) => {
            setTemplate(next);
            onTouch();
            save.run("template", () => saveDocumentTemplate(next));
          }}
        />
      }
    >
      <ToolField
        label={tp.hourPrice}
        hint={tp.hourPriceHint}
        value={hourPrice}
        keyboardType="decimal-pad"
        inputMode="decimal"
        trailing={<Text style={styles.unit}>{tp.perHour}</Text>}
        {...typed("hourPrice", setHourPrice, saveHourPrice)}
      />
      <ToolField
        label={tp.coef}
        hint={tp.coefHint}
        value={coef}
        keyboardType="decimal-pad"
        inputMode="decimal"
        trailing={<Text style={styles.unit}>×</Text>}
        {...typed("coef", setCoef, saveCoefficient)}
      />
      {data.autoDraftAllowed ? (
        <View style={styles.group}>
          <SwitchCard
            label={tp.autoTitle}
            hint={tp.autoText}
            value={autoDraft}
            onChange={(on) => {
              setAutoDraft(on);
              onTouch();
              save.run("autoDraft", () => saveAutoDraft(on));
            }}
          />
          {save.errors.autoDraft ? <Text style={styles.error}>{save.errors.autoDraft}</Text> : null}
        </View>
      ) : null}
      <MoreOptions label={tp.moreLabel}>
        <ToolField
          label={tp.hourCost}
          hint={tp.hourCostHint}
          value={hourCost}
          keyboardType="decimal-pad"
          inputMode="decimal"
          trailing={<Text style={styles.unit}>{tp.perHour}</Text>}
          {...typed("hourCost", setHourCost, saveHourCost)}
        />
        <ToolField
          label={tp.alert}
          hint={tp.alertHint}
          value={alert}
          keyboardType="decimal-pad"
          inputMode="decimal"
          trailing={<Text style={styles.unit}>{tp.alertUnit}</Text>}
          {...typed("alert", setAlert, saveMarginAlert)}
        />
      </MoreOptions>
      {save.errors.template ? <Notice tone="error">{save.errors.template}</Notice> : null}
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  unit: {
    fontFamily: font.medium,
    fontSize: 15,
    color: colors["muted-foreground"],
    paddingRight: spacing(1),
  },
  group: { gap: spacing(2) },
  error: { fontFamily: font.medium, fontSize: 13, color: colors.danger },
});

export default withTeamPermission("money", PricesScreen);
