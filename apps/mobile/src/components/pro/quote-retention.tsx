import {
  RETENTION_DEFAULT_PERCENT,
  RETENTION_MAX_PERCENT,
  RETENTION_MIN_PERCENT,
  retentionOf,
  type QuoteRetention,
} from "@menao/core";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { FicheCard, FicheRow } from "@/components/pro/fiche-kit";
import { ToolSwitch } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { formatCents } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { theme } from "@/ui/theme";

const t = fr.proQuote.elite.retention;
const { colors, font, spacing } = theme;

/** Taux saisi : entier de 1 à 5, sinon null (le champ reste en erreur). */
function parsePercent(value: string): number | null {
  const n = Number(value.trim());
  return Number.isInteger(n) && n >= RETENTION_MIN_PERCENT && n <= RETENTION_MAX_PERCENT ? n : null;
}

/**
 * « Retenue de garantie » de l'éditeur de devis (F-299, lot 114, ADR 0492), comme la maquette :
 * éteinte par défaut ; retenue sur les factures (1 à 5 %, proposée à 5 %) ou remplacée par une
 * caution bancaire ; en pied, la retenue de ce devis (calcul de @menao/core) et sa libération.
 */
export function QuoteRetentionCard({
  value,
  totalTtcCents,
  onChange,
}: {
  value: QuoteRetention;
  totalTtcCents: number;
  onChange: (value: QuoteRetention) => void;
}) {
  const [percentInput, setPercentInput] = useState(
    String(value?.mode === "retenue" ? value.percent : RETENTION_DEFAULT_PERCENT),
  );
  const percent = parsePercent(percentInput);
  const on = value !== null;
  const choose = (mode: "retenue" | "caution") => {
    if (value?.mode !== mode) haptic.select();
    onChange(
      mode === "caution" ? { mode } : { mode, percent: percent ?? RETENTION_DEFAULT_PERCENT },
    );
  };
  const option = (mode: "retenue" | "caution", label: string, detail: string) => {
    const selected = value?.mode === mode;
    return (
      <Pressable
        role="radio"
        aria-checked={selected}
        aria-label={`${label}, ${detail}`}
        onPress={() => choose(mode)}
        style={({ pressed }) => [styles.card, selected && styles.cardOn, pressed && styles.pressed]}
      >
        <View style={[styles.dot, selected && styles.dotOn]} />
        <View style={styles.cardText}>
          <Text style={styles.cardLabel}>{label}</Text>
          <Text style={styles.detail}>{detail}</Text>
        </View>
      </Pressable>
    );
  };
  return (
    <FicheCard padding={4.5} gap={3}>
      <View style={styles.head}>
        <View style={styles.headText}>
          <Text style={styles.title}>{t.title}</Text>
          <Text style={styles.detail}>{t.hint}</Text>
        </View>
        <ToolSwitch
          label={t.title}
          value={on}
          onChange={(next) =>
            onChange(
              next ? { mode: "retenue", percent: percent ?? RETENTION_DEFAULT_PERCENT } : null,
            )
          }
        />
      </View>
      {on ? (
        <>
          <View role="radiogroup" aria-label={t.title} style={styles.group}>
            {option("retenue", t.onInvoices, t.onInvoicesHint)}
            {value.mode === "retenue" ? (
              <View style={styles.percentRow}>
                <View style={[styles.percentBox, percent === null && styles.percentInvalid]}>
                  <TextInput
                    aria-label={t.percentLabel}
                    value={percentInput}
                    onChangeText={(text) => {
                      setPercentInput(text);
                      const next = parsePercent(text);
                      if (next !== null) onChange({ mode: "retenue", percent: next });
                    }}
                    keyboardType="number-pad"
                    maxLength={1}
                    style={styles.percentInput}
                  />
                  <Text style={styles.percentUnit}>%</Text>
                </View>
                <Text style={[styles.detail, percent === null && styles.error]}>
                  {t.percentMax}
                </Text>
              </View>
            ) : null}
            {option("caution", t.caution, t.cautionHint)}
          </View>
          <View style={styles.foot}>
            <FicheRow
              label={t.amount}
              value={formatCents(
                value.mode === "retenue" ? retentionOf(totalTtcCents, value.percent) : 0,
              )}
            />
            <FicheRow label={t.release} value={t.releaseValue} />
          </View>
        </>
      ) : null}
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  headText: { flex: 1, gap: 2 },
  title: { fontFamily: font.bold, fontSize: 15, lineHeight: 21, color: colors.foreground },
  group: { gap: spacing(2.5) },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(2.5),
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  // Bordure de 2 px : la marge intérieure perd 1 px, la carte garde sa taille.
  cardOn: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors["primary-softer"],
    paddingVertical: 10,
    paddingHorizontal: 11,
  },
  cardText: { flex: 1, minWidth: 0, gap: 2 },
  cardLabel: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: colors.foreground },
  detail: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  error: { color: colors.danger },
  pressed: { opacity: 0.75 },
  dot: {
    width: 18,
    height: 18,
    marginTop: 1,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexShrink: 0,
  },
  dotOn: { borderWidth: 5, borderColor: colors.primary },
  percentRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 28 },
  percentBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  percentInvalid: { borderColor: colors.danger },
  percentInput: {
    minWidth: 14,
    padding: 0,
    fontFamily: font.bold,
    fontSize: 15,
    color: colors.foreground,
  },
  percentUnit: {
    fontFamily: font.medium,
    fontSize: 15,
    color: colors["muted-foreground"],
  },
  foot: {
    gap: 6,
    paddingTop: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
