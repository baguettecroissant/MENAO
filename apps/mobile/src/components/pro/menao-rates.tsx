import {
  formatCoefficient,
  formatEurosInput,
  type LibrarySettings,
  parseCoefficient,
  parseEuros,
} from "@menao/core";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { FicheButton } from "@/components/pro/fiche-kit";
import { FieldPair, ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { formatCents } from "@/lib/format";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;
const t = fr.proLibrary.catalogue.rates;

export type MenaoRates = Pick<LibrarySettings, "hourPriceCents" | "supplyCoefBp">;

/**
 * Les deux réglages qui font tous les prix de la bibliothèque MENAO (F-378), rappelés en une ligne
 * et changés dans une feuille : la liste suit aussitôt.
 */
export function MenaoRatesCard({
  rates,
  onSave,
  locked = false,
}: {
  rates: MenaoRates;
  /** Enregistre les deux réglages ; faux si rien n'a été gardé. */
  onSave: (rates: MenaoRates) => Promise<boolean>;
  /** Mode exemples : rien ne s'enregistre. */
  locked?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const missing = rates.hourPriceCents === null;
  const text =
    rates.hourPriceCents === null
      ? t.missing
      : t.summary(formatCents(rates.hourPriceCents), formatCoefficient(rates.supplyCoefBp));
  return (
    <>
      <Pressable
        role="button"
        aria-label={`${t.title} : ${text}`}
        disabled={locked}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.card,
          missing && styles.cardMissing,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.grow}>
          {missing ? null : <Text style={styles.title}>{t.title}</Text>}
          <Text style={styles.text}>{text}</Text>
        </View>
        {locked ? null : <Text style={styles.link}>{missing ? t.set : t.change}</Text>}
      </Pressable>
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t.title}
        closeLabel={fr.proLibrary.catalogue.close}
      >
        <RatesForm rates={rates} onSave={onSave} onDone={() => setOpen(false)} />
      </BottomSheet>
    </>
  );
}

function RatesForm({
  rates,
  onSave,
  onDone,
}: {
  rates: MenaoRates;
  onSave: (rates: MenaoRates) => Promise<boolean>;
  onDone: () => void;
}) {
  const [hour, setHour] = useState(
    rates.hourPriceCents === null ? "" : formatEurosInput(rates.hourPriceCents),
  );
  const [coef, setCoef] = useState(formatCoefficient(rates.supplyCoefBp));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    const hourPriceCents = hour.trim() ? parseEuros(hour) : null;
    const supplyCoefBp = parseCoefficient(coef.replace(/^×\s*/, ""));
    if (supplyCoefBp === null || (hour.trim() && hourPriceCents === null)) {
      return setError(t.invalid);
    }
    setError(null);
    setSaving(true);
    const saved = await onSave({ hourPriceCents, supplyCoefBp });
    setSaving(false);
    if (saved) onDone();
    else setError(t.error);
  }

  return (
    <>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <FieldPair>
        <ToolField
          label={t.hour}
          value={hour}
          onChangeText={setHour}
          keyboardType="decimal-pad"
          selectTextOnFocus
          autoFocus={rates.hourPriceCents === null}
          style={styles.grow}
        />
        <ToolField
          label={t.coef}
          value={coef}
          onChangeText={setCoef}
          keyboardType="decimal-pad"
          selectTextOnFocus
          style={styles.grow}
        />
      </FieldPair>
      <Text style={styles.hint}>{t.coefHint}</Text>
      <FicheButton label={t.save} tall loading={saving} onPress={() => void save()} />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 56,
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(2.5),
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardMissing: { borderColor: colors["primary-soft"], backgroundColor: colors["primary-soft"] },
  pressed: { opacity: 0.7 },
  grow: { flex: 1, minWidth: 0 },
  title: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  text: { fontFamily: font.semibold, fontSize: 15, lineHeight: 21, color: colors.foreground },
  link: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  hint: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
});
