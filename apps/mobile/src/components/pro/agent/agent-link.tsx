import { router, type Href } from "expo-router";
import { ArrowRight } from "lucide-react-native";
import { Linking, Platform, Pressable, StyleSheet, Text } from "react-native";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;

export const MAPS = Platform.OS === "ios" ? "apple" : "google";

/**
 * Un onglet se retrouve dessous ; un écran s'ouvre par-dessus, et Retour ramène à la discussion ;
 * un itinéraire part dans la carte du téléphone.
 */
export const openScreen = (href: string) =>
  href.startsWith("https:")
    ? void Linking.openURL(href).catch(() => undefined)
    : /^\/pro(?:\/|$|\?)/.test(href)
      ? router.dismissTo(href as Href)
      : router.push(href as Href);

/** Écran proposé par une réponse ou par une carte de Manon. */
export function AgentLinkButton({
  href,
  label,
  title,
}: {
  href: string;
  label: string;
  title?: string | undefined;
}) {
  return (
    <Pressable
      role="link"
      aria-label={[label, title].filter(Boolean).join(", ")}
      onPress={() => openScreen(href)}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Text style={styles.text}>{label}</Text>
      <ArrowRight size={16} color={colors.foreground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: spacing(1.5),
    minHeight: theme.touchTarget,
    paddingHorizontal: spacing(4),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  text: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  pressed: { opacity: 0.7 },
});
