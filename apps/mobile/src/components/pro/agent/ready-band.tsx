import { Check } from "lucide-react-native";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { AssistantFace } from "./agent-bell";

const t = fr.proAgent.board;
const { colors, font, radius, spacing } = theme;
/** En dessous, la phrase tient en deux mots, comme sur le site au téléphone. */
const WIDE = 640;

/** « 3 choses sont prêtes » (F-483) : la bande bleue de l'accueil et du point du jour. */
export function ReadyBand({
  count,
  onPress,
  rounded = false,
}: {
  count: number;
  onPress: () => void;
  rounded?: boolean;
}) {
  const wide = useWindowDimensions().width >= WIDE;
  const text = wide ? t.readyLead(count) + t.readyTime : t.readyTime;
  return (
    <Tappable
      role="button"
      aria-label={`${t.ready(count)}. ${text}. ${t.seeAll}`}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      scaleTo={0.985}
      style={[styles.band, rounded && styles.rounded]}
    >
      <View style={styles.face}>
        <AssistantFace size={48} />
      </View>
      <View style={styles.texts}>
        <Text style={styles.title}>{t.ready(count)}</Text>
        <Text style={styles.text}>{text}</Text>
      </View>
      <View style={styles.button}>
        <Text maxFontSizeMultiplier={1.3} style={styles.buttonText}>
          {t.seeAll}
        </Text>
      </View>
    </Tappable>
  );
}

/** Sur une ligne « À faire » : « Réponse prête », « Avis prêt ». */
export function ReadyMark({ label }: { label: string }) {
  return (
    <View style={styles.mark}>
      <Check size={16} strokeWidth={2.6} color={colors.success} />
      <Text style={styles.markText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: 14,
    backgroundColor: colors.ink,
  },
  rounded: { borderRadius: 20 },
  face: { borderRadius: 27, borderWidth: 3, borderColor: "rgba(255, 255, 255, 0.22)" },
  texts: { flex: 1, minWidth: 0 },
  title: {
    fontFamily: font.display,
    fontSize: 17,
    lineHeight: 21,
    letterSpacing: -0.3,
    color: "#ffffff",
  },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: "#dfe6ff" },
  button: {
    minHeight: theme.touchTarget,
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: "#ffffff",
  },
  buttonText: { fontFamily: font.semibold, fontSize: 15, color: colors.ink },
  mark: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 1 },
  markText: { fontFamily: font.semibold, fontSize: 14, lineHeight: 19, color: colors.success },
});
