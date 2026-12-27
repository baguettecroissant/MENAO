import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { PencilTick } from "@/components/scene/pencil-tick";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { theme } from "@/ui/theme";
import { Muted, SearchField, StepTitle, normalizeSearch } from "./signup-parts";

const t = fr.proSignup.trades;
const { colors, font, spacing } = theme;

export type SignupTrade = { code: string; label: string };

/** Étape « métiers » : métiers en pastilles, cochés au crayon (choisis en bleu nuit), avec une recherche. */
export function TradesStep({
  trades,
  selected,
  onChange,
}: {
  trades: SignupTrade[];
  selected: string[];
  onChange: (codes: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const q = normalizeSearch(query);
  const visible = trades.filter((trade) => !q || normalizeSearch(trade.label).includes(q));
  return (
    <>
      <StepTitle title={t.title} lead={t.lead} />
      <SearchField label={t.search} value={query} onChangeText={setQuery} />
      <View style={styles.list}>
        {visible.map((trade) => {
          const on = selected.includes(trade.code);
          return (
            <TradeBox
              key={trade.code}
              label={trade.label}
              selected={on}
              onToggle={() =>
                onChange(on ? selected.filter((c) => c !== trade.code) : [...selected, trade.code])
              }
            />
          );
        })}
        {visible.length === 0 ? <Muted>{t.none(query)}</Muted> : null}
      </View>
    </>
  );
}

/** Un métier et sa case, cochée au crayon. */
function TradeBox({
  label,
  selected,
  onToggle,
}: {
  label: string;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      role="checkbox"
      aria-checked={selected}
      aria-label={label}
      onPress={() => {
        haptic.select();
        onToggle();
      }}
      style={({ pressed }) => [styles.box, selected && styles.boxOn, pressed && styles.pressed]}
    >
      <PencilTick shown={selected} size={26} />
      <Text style={[styles.label, selected && styles.labelOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    minHeight: 46,
    maxWidth: "100%",
    paddingLeft: 10,
    paddingRight: 18,
    borderRadius: 23,
    borderWidth: 1.5,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  boxOn: { borderColor: colors.foreground, backgroundColor: colors.foreground },
  label: { flexShrink: 1, fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  labelOn: { color: colors["primary-foreground"] },
  pressed: { transform: [{ scale: 0.97 }] },
});
