import type { LucideIcon } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { haptic } from "@/lib/haptics";
import { theme } from "@/ui/theme";

const { colors, radius } = theme;
export const CENTER_SIZE = 56;

/**
 * Bouton rond au centre de la barre d'onglets, comme les maquettes : la loupe de la recherche du
 * client. Il dépasse au-dessus de la barre. Celui de l'artisan : `AssistantTabButton`.
 */
export function CenterTabButton({
  icon: Icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  return (
    <View style={centerTab.slot}>
      <Pressable
        role="button"
        aria-label={label}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        style={({ pressed }) => [centerTab.button, pressed && centerTab.pressed]}
      >
        {/* Le dessin ne capte aucun toucher : tout le rond ouvre le menu (F-264, point 90). */}
        <View pointerEvents="none" style={centerTab.inner}>
          <Icon size={26} color={colors["primary-foreground"]} />
        </View>
      </Pressable>
    </View>
  );
}

export const centerTab = StyleSheet.create({
  slot: { flex: 1, alignItems: "center" },
  button: {
    width: CENTER_SIZE,
    height: CENTER_SIZE,
    marginTop: -CENTER_SIZE / 3,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 6px 16px rgba(72, 105, 246, 0.35)",
  },
  pressed: { opacity: 0.85 },
  inner: { position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" },
});
