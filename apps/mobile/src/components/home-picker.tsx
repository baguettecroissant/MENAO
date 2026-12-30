import { homeName, homePlaceLine } from "@menao/core";
import { Check, ChevronDown, House } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import type { Home } from "@/lib/logement";
import { theme } from "@/ui/theme";

const m = fr.clientSpace.homes;
const { colors, font, spacing } = theme;

/** « Pour quel logement ? » (F-477), dès le deuxième bien : une ligne, puis la liste en feuille. */
export function HomePicker({
  homes,
  home,
  onPick,
}: {
  homes: Home[];
  /** null : un autre endroit. */
  home: Home | null;
  onPick: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = home ? homeName(home) : m.elsewhere;
  const options = [
    ...homes.map((h) => ({
      id: h.id as string | null,
      name: homeName(h),
      place: homePlaceLine(h),
    })),
    { id: null, name: m.elsewhere, place: null },
  ];
  return (
    <>
      <Pressable
        role="button"
        aria-label={`${m.which} ${label}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <House size={20} color={colors["primary-strong"]} />
        <View style={styles.texts}>
          <Text style={styles.label}>{m.which}</Text>
          <Text style={styles.name} numberOfLines={1}>
            {label}
          </Text>
        </View>
        <ChevronDown size={18} color={colors.foreground} />
      </Pressable>
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={m.which}
        closeLabel={m.close}
      >
        <ScrollView role="radiogroup" aria-label={m.which} style={styles.list}>
          {options.map(({ id, name, place }) => {
            const on = id === (home?.id ?? null);
            return (
              <Pressable
                key={id ?? "ailleurs"}
                role="radio"
                aria-checked={on}
                onPress={() => {
                  haptic.select();
                  onPick(id);
                  setOpen(false);
                }}
                style={({ pressed }) => [styles.option, pressed && styles.pressed]}
              >
                <View style={styles.texts}>
                  <Text style={styles.name}>{name}</Text>
                  {place ? <Text style={styles.label}>{place}</Text> : null}
                </View>
                {on ? <Check size={20} color={colors.primary} strokeWidth={3} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 58,
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(2),
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.7 },
  texts: { flex: 1, minWidth: 0 },
  label: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.label },
  name: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  list: { maxHeight: 420 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 60,
    paddingVertical: spacing(2.5),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
