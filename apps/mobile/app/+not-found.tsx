import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Image, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;
/** Enduit du mur : il prolonge la photo jusqu'en haut de l'écran. */
const WALL = "#f5b452";
/** Fondu entre l'enduit uni et la photo. */
const BLEND = 72;

/** La porte murée par erreur, truelle au pied, comme la page introuvable du site (F-376). */
export default function NotFound() {
  const { width } = useWindowDimensions();
  const height = width * 1.5;
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.page}>
      <StatusBar style="dark" />
      <View aria-hidden pointerEvents="none" style={[styles.scene, { height }]}>
        <Image
          source={require("../assets/scene/bricked.webp")}
          accessibilityIgnoresInvertColors
          style={[styles.photo, { width, height }]}
        />
        <Svg width={width} height={BLEND}>
          <Defs>
            <LinearGradient id="mur" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={WALL} stopOpacity="1" />
              <Stop offset="1" stopColor={WALL} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect width={width} height={BLEND} fill="url(#mur)" />
        </Svg>
      </View>
      <View style={[styles.texts, { paddingTop: insets.top + spacing(11) }]}>
        <Text style={styles.eyebrow}>{fr.notFound.eyebrow}</Text>
        <Text role="heading" style={styles.title}>
          {fr.notFound.title}
        </Text>
        <Text style={styles.text}>{fr.notFound.text}</Text>
        <View style={styles.action}>
          <FicheButton label={fr.notFound.home} tall onPress={() => router.replace("/")} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: WALL },
  scene: { position: "absolute", left: 0, right: 0, bottom: 0 },
  photo: { position: "absolute", top: 0, left: 0 },
  texts: { alignItems: "center", gap: spacing(2.5), paddingHorizontal: spacing(6) },
  eyebrow: { fontFamily: font.bold, fontSize: 12.5, letterSpacing: 1, color: colors.foreground },
  title: {
    fontFamily: font.display,
    fontSize: 32,
    letterSpacing: -0.9,
    color: colors.foreground,
    textAlign: "center",
  },
  text: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 23,
    color: colors.foreground,
    textAlign: "center",
  },
  action: { alignSelf: "stretch", marginTop: spacing(2) },
});
