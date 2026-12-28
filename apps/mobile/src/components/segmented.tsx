import { Pressable, StyleSheet, Text, View } from "react-native";
import { haptic } from "@/lib/haptics";
import { useSession } from "@/lib/session";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;

/**
 * Choix unique en quelques boutons côte à côte (type de ligne, taux de TVA). Dans l'espace artisan,
 * mêmes pastilles que sur le site (`quote-ui.tsx`, F-455).
 */
export function Segmented<V extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
}) {
  const pro = useSession().space === "artisan";
  return (
    <View role="radiogroup" aria-label={label} style={[styles.group, pro && styles.groupPro]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            role="radio"
            aria-checked={selected}
            onPress={() => {
              haptic.select();
              onChange(option.value);
            }}
            style={[
              styles.option,
              pro && styles.optionPro,
              selected && (pro ? styles.optionOnPro : styles.optionOn),
            ]}
          >
            <Text
              style={[styles.text, selected && styles.textOn]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: "row",
    gap: spacing(1),
    borderRadius: radius.input,
    backgroundColor: colors.background,
    padding: spacing(1),
  },
  // Largeur selon le libellé, le reste partagé : « Main d'œuvre » n'est plus coupé à côté de « Autre ».
  option: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.input - 4,
    paddingHorizontal: spacing(2),
  },
  groupPro: { borderRadius: radius.pill, backgroundColor: colors.background },
  optionPro: { borderRadius: radius.pill },
  optionOnPro: {
    backgroundColor: colors.surface,
    boxShadow: "0 1px 2px rgba(60, 44, 14, 0.12), 0 4px 10px -4px rgba(60, 44, 14, 0.3)",
  },
  optionOn: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary },
  text: { fontFamily: font.medium, fontSize: 14, color: colors["muted-foreground"] },
  textOn: { fontFamily: font.semibold, color: colors["primary-strong"] },
});
