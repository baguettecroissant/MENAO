import { Plus, type LucideIcon } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { LinearFill } from "@/components/client-space-kit";
import { haptic } from "@/lib/haptics";
import { theme } from "@/ui/theme";

const { colors, radius } = theme;
const SIZE = 56;
/** Dégradé du rond « + », comme sur le site. */
const BLUE = [
  [0, "#5b79fb"],
  [1, "#3451d1"],
] as const;

/**
 * Bouton rond au centre de la barre d'onglets, comme les maquettes : loupe de la recherche du
 * client ; pour l'artisan, un « + » qui ouvre « Que voulez-vous faire ? » (F-455, comme le site). Il
 * dépasse au-dessus de la barre.
 */
export function CenterTabButton({
  icon: Icon,
  label,
  onPress,
}: {
  /** Sans icône : le « + » de l'artisan. */
  icon?: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.slot}>
      <Pressable
        role="button"
        aria-label={label}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        {/* Le dessin ne capte aucun toucher : tout le rond ouvre le menu (F-264, point 90). */}
        <View pointerEvents="none" style={styles.inner}>
          {Icon ? (
            <Icon size={26} color={colors["primary-foreground"]} />
          ) : (
            <>
              <LinearFill stops={BLUE} style={styles.round} />
              <Plus size={28} strokeWidth={2.4} color={colors["primary-foreground"]} />
            </>
          )}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1, alignItems: "center" },
  button: {
    width: SIZE,
    height: SIZE,
    marginTop: -SIZE / 3,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 6px 16px rgba(72, 105, 246, 0.35)",
  },
  pressed: { opacity: 0.85 },
  inner: { position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" },
  round: { overflow: "hidden", borderRadius: radius.pill },
});
