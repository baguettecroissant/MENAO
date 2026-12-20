import { VAT_REGIMES, frenchVatNumber, type VatRegime } from "@menao/core";
import { centsToEurosInput } from "@menao/validation";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useState } from "react";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheScreen,
  FicheSkeleton,
} from "@/components/pro/fiche-kit";
import { SwitchCard, ToolField } from "@/components/pro/tools-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import {
  loadVatSettings,
  saveVatSettings,
  type FieldErrors,
  type VatSettingsView,
} from "@/lib/my-company";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proVat;
const { colors, font, radius, spacing } = theme;

/**
 * « Ma TVA » (lot 118, F-311, ADR 0502), comme le bloc « Ma TVA et mes factures » du site : régime
 * de TVA, option sur les débits, immatriculation et capital social, enregistrés par la base
 * (save_vat_settings, responsable de l'entreprise). Ouvert depuis « Mon entreprise » et depuis le
 * bandeau « Confirmez votre TVA » de l'onglet Argent. Seul endroit de la TVA pour un artisan validé
 * (lot 5, F-332) : la franchise vaut « non assujetti » (save_vat_settings écrit assujetti_tva), un
 * autre régime affiche le numéro de TVA intracommunautaire, comme l'inscription.
 */
function VatScreen() {
  const [view, reload] = useFocusData(loadVatSettings, undefined, "pro:tva");
  if (view === undefined) return <FicheSkeleton title={t.title} />;
  if (view === null) {
    return (
      <FicheScreen title={t.title} onRefresh={reload}>
        <Notice tone="error">{t.loadError}</Notice>
      </FicheScreen>
    );
  }
  return <VatContent view={view} onSaved={reload} />;
}

function VatContent({ view, onSaved }: { view: VatSettingsView; onSaved: () => Promise<void> }) {
  const [regime, setRegime] = useState<VatRegime>(view.regime);
  const [debits, setDebits] = useState(view.debits);
  const [immatriculation, setImmatriculation] = useState(view.immatriculation ?? "");
  const [capital, setCapital] = useState(centsToEurosInput(view.capitalCents));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const franchise = regime === "franchise";

  async function save() {
    setBusy(true);
    setError(null);
    const result = await saveVatSettings({
      regime,
      // Franchise en base : la TVA n'est jamais due sur les débits.
      debits: !franchise && debits,
      immatriculation,
      capital: view.individual ? "" : capital,
    });
    setBusy(false);
    setErrors(result.ok ? {} : (result.fields ?? {}));
    if (!result.ok) {
      setError(result.error ?? null);
      return;
    }
    toast.success(t.saved);
    await onSaved();
  }

  return (
    <FicheScreen
      title={t.title}
      onRefresh={onSaved}
      footer={<FicheButton label={t.save} tall onPress={() => void save()} loading={busy} />}
    >
      <Text style={styles.lead}>{t.lead}</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}

      <FicheCard padding={4.5} gap={3}>
        <CardHeading title={t.regime} size={17} />
        <View role="radiogroup" aria-label={t.regime} style={styles.choices}>
          {VAT_REGIMES.map((value) => {
            const on = value === regime;
            const option = t.regimes[value];
            return (
              <Pressable
                key={value}
                role="radio"
                aria-checked={on}
                aria-label={`${option.label}, ${option.detail}`}
                onPress={() => {
                  if (!on) haptic.select();
                  setRegime(value);
                }}
                style={({ pressed }) => [
                  styles.choice,
                  on && styles.choiceOn,
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.radio, on && styles.radioOn]}>
                  {on ? <View style={styles.radioDot} /> : null}
                </View>
                <View style={styles.choiceText}>
                  <Text style={styles.choiceLabel}>{option.label}</Text>
                  <Text style={styles.choiceDetail}>{option.detail}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        {errors.regime ? <Notice tone="error">{errors.regime}</Notice> : null}
        {!franchise && view.siren ? (
          <Text style={styles.note}>{fr.proCompany.tvaNumber(frenchVatNumber(view.siren))}</Text>
        ) : null}
      </FicheCard>

      {franchise ? null : (
        <FicheCard padding={4.5} gap={3}>
          <CardHeading title={t.due} size={17} />
          <SwitchCard
            label={t.debits}
            hint={t.debitsHint}
            value={debits}
            onChange={setDebits}
            soft
          />
          {errors.debits ? <Notice tone="error">{errors.debits}</Notice> : null}
        </FicheCard>
      )}

      <FicheCard padding={4.5} gap={3}>
        <CardHeading title={t.mentions} size={17} />
        <ToolField
          label={t.immatriculation}
          value={immatriculation}
          onChangeText={setImmatriculation}
          placeholder={t.immatriculationPlaceholder}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={120}
          hint={t.immatriculationHint}
          error={errors.immatriculation}
        />
        {view.individual ? (
          <>
            <ToolField label={t.capital} value={t.capitalNone} editable={false} />
            <Text style={styles.note}>{t.individualHelp}</Text>
          </>
        ) : (
          <ToolField
            label={t.capital}
            value={capital}
            onChangeText={setCapital}
            keyboardType="decimal-pad"
            error={errors.capital}
          />
        )}
      </FicheCard>

      <Text style={styles.note}>{t.note}</Text>
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  lead: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  note: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.label },
  choices: { gap: spacing(2) },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(3),
    paddingHorizontal: spacing(3.5),
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  choiceOn: { borderColor: colors.foreground, backgroundColor: colors["primary-softer"] },
  pressed: { opacity: 0.85 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors["border-strong"],
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.foreground },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.foreground },
  choiceText: { flex: 1, gap: 2 },
  choiceLabel: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  choiceDetail: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
});

// Responsable de l'entreprise : le seul à pouvoir enregistrer (ADR 0241, save_vat_settings).
export default withTeamPermission("money", VatScreen);
