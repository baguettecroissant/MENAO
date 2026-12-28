import { router, useIsFocused } from "expo-router";
import { openingLabel } from "@menao/core";
import { BlurView } from "expo-blur";
import { StatusBar } from "expo-status-bar";
import { ChevronRight, Clock, ShieldCheck } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { ClientHomeScreen } from "@/components/client-home";
import { HOME_GUTTER, HomeHeader, NeedEntry, Steps, TradeRow } from "@/components/home-kit";
import { City, SKYLINE } from "@/components/scene/city";
import { Peephole } from "@/components/scene/doorway";
import { EnamelSign } from "@/components/scene/enamel-sign";
import { InView, ScrollSpyProvider, useScrollSpy } from "@/components/scene/in-view";
import { PencilTick } from "@/components/scene/pencil-tick";
import { SHEET_ROUND } from "@/components/scene/scene-screen";
import { fr } from "@/i18n/fr";
import { useRequestsOpening } from "@/lib/requests-opening";
import { useSession } from "@/lib/session";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;
const h = fr.home;
/** Agrandissement de la ville : assez large pour son balancement. */
const ZOOM = 1.07;
/** La saisie dépasse d'autant sur la plage. */
const OVERLAP = 46;

/**
 * Accueil de l'espace client (ADR 0055), ouvert à tous sans compte. Nouvelle identité (F-355,
 * ADR 0537) : la ville du site à l'heure de Nice, la promesse écrite sur le ciel et la saisie posée
 * au bord de la mer ; puis l'œil de la porte et les contrôles cochés au crayon, les métiers et la
 * salle de bain qui se refait le long du mètre. Un client connecté y trouve son accueil
 * (« ancienne + bleu », F-239, lot 98), remis à zéro au changement de compte.
 */
export function HomeScreen() {
  const { signedIn, session } = useSession();
  if (signedIn && session) return <ClientHomeScreen key={session.user.id} />;
  return <GuestHome />;
}

function GuestHome() {
  const opening = useRequestsOpening();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const spy = useScrollSpy();
  const y = useSharedValue(0);
  const [covered, setCovered] = useState(false);
  // Hauteur du haut de page (logo, titre), mesurée : la ville commence juste dessous.
  const [head, setHead] = useState(insets.top + 252);
  const scale = (width * ZOOM) / SKYLINE.frame;
  const sea = head - spacing(3) + SKYLINE.height * scale;
  const edge = sea - 44;
  const look = spy.look;
  const focused = useIsFocused();
  const onScroll = useAnimatedScrollHandler((event) => {
    y.set(event.contentOffset.y);
  });
  // Tous les 50 points, les blocs animés regardent s'ils sont à l'écran.
  useAnimatedReaction(
    () => Math.round(y.get() / 50),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(look);
    },
  );
  useAnimatedReaction(
    () => y.get() > edge - insets.top,
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(setCovered, now);
    },
  );
  const height = edge + SHEET_ROUND;
  const drift = useAnimatedStyle(() => ({
    transform: [
      { translateY: y.get() < 0 ? y.get() : y.get() * 0.4 },
      { scale: y.get() < 0 ? 1 - y.get() / height : 1 },
    ],
  }));
  return (
    <View style={styles.page}>
      {/* Un écran posé par-dessus reprend la barre d'état, en sombre. */}
      {focused ? <StatusBar style={covered ? "dark" : "light"} /> : null}
      <ScrollSpyProvider spy={spy}>
        <Animated.ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={styles.scroll}
        >
          <Animated.View style={[styles.scene, { width, height }, drift]}>
            <City width={width} height={height} bottom={sea} zoom={ZOOM} />
          </Animated.View>
          <View
            style={[styles.head, { paddingTop: insets.top + spacing(2) }]}
            onLayout={(event) => setHead(Math.round(event.nativeEvent.layout.height))}
          >
            <HomeHeader tone="white" />
            <View style={styles.promise}>
              {/* Avant l'ouverture des demandes (ADR 0387), la date tout de suite (lot 100, F-244),
                  lue dans la base (lot 117, ADR 0501). */}
              {opening.open ? null : (
                <View style={styles.opening}>
                  <Clock size={15} color={colors.warning} />
                  <Text style={styles.openingText}>
                    {fr.launch.opening(openingLabel(opening.opensAt))}
                  </Text>
                </View>
              )}
              <Text role="heading" aria-level={1} style={styles.title}>
                {h.title}
              </Text>
              <Text style={styles.subtitle}>{h.subtitle}</Text>
              <View style={styles.badge}>
                <ShieldCheck size={15} color="#ffffff" />
                <Text style={styles.badgeText}>{h.photoBadge}</Text>
              </View>
            </View>
          </View>
          <View style={[styles.sheet, { marginTop: edge - head }]}>
            <NeedEntry lifted={OVERLAP} />
            <InView>
              {(seen) => (
                <View style={styles.card}>
                  <View style={styles.cardHead}>
                    <Text role="heading" style={styles.cardTitle}>
                      {h.verifyTitle}
                    </Text>
                    <Peephole size={96} />
                  </View>
                  {h.verify.map((item, index) => (
                    <View
                      key={item.title}
                      accessible
                      style={[styles.proof, index > 0 && styles.proofLine]}
                    >
                      <PencilTick shown={seen} delay={200 + index * 420} />
                      <View style={styles.proofText}>
                        <Text style={styles.proofTitle}>{item.title}</Text>
                        <Text style={styles.muted}>{item.text}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </InView>
            <TradeRow />
            <Steps />
            <Tappable
              role="link"
              aria-label={`${h.artisan.title} ${h.artisan.text}`}
              onPress={() => router.push("/pro-inscription")}
            >
              <EnamelSign style={styles.artisan}>
                <View style={styles.artisanTexts}>
                  <Text style={styles.artisanTitle}>{h.artisan.title}</Text>
                  <Text style={styles.artisanText}>{h.artisan.text}</Text>
                </View>
                <View aria-hidden>
                  <ChevronRight size={22} color="#ffffff" />
                </View>
              </EnamelSign>
            </Tappable>
          </View>
        </Animated.ScrollView>
      </ScrollSpyProvider>
      {covered ? (
        <Animated.View
          entering={FadeIn.duration(160)}
          exiting={FadeOut.duration(160)}
          pointerEvents="none"
          style={[styles.veil, { height: insets.top }]}
        >
          <BlurView intensity={24} tint="light" style={styles.veilBlur} aria-hidden />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1 },
  scene: { position: "absolute", top: 0, left: 0, transformOrigin: "top" },
  head: { gap: spacing(3), paddingHorizontal: HOME_GUTTER },
  promise: { alignItems: "center", gap: spacing(2) },
  opening: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    marginBottom: spacing(0.5),
    paddingVertical: spacing(1.5),
    paddingHorizontal: spacing(3),
    borderRadius: 999,
    backgroundColor: colors["warning-soft"],
  },
  openingText: { flexShrink: 1, fontFamily: font.bold, fontSize: 13, color: colors.warning },
  title: {
    fontFamily: font.display,
    fontSize: 36,
    lineHeight: 38,
    letterSpacing: -1.25,
    color: "#ffffff",
    textAlign: "center",
  },
  subtitle: {
    maxWidth: 330,
    fontFamily: font.regular,
    fontSize: 15.5,
    lineHeight: 22,
    color: "#ffffff",
    textAlign: "center",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    paddingVertical: spacing(1.5),
    paddingHorizontal: spacing(3),
    borderRadius: 999,
    backgroundColor: "rgba(9, 19, 58, 0.44)",
  },
  badgeText: { flexShrink: 1, fontFamily: font.semibold, fontSize: 13, color: "#ffffff" },
  sheet: {
    gap: spacing(5),
    paddingHorizontal: HOME_GUTTER,
    paddingBottom: spacing(10),
    borderTopLeftRadius: SHEET_ROUND,
    borderTopRightRadius: SHEET_ROUND,
    backgroundColor: colors.background,
    boxShadow: "0 -14px 34px rgba(12, 18, 38, 0.16)",
  },
  card: {
    marginTop: spacing(3),
    paddingHorizontal: spacing(4.5),
    paddingBottom: spacing(2),
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: spacing(3), marginTop: -spacing(3) },
  cardTitle: {
    flex: 1,
    paddingTop: spacing(3),
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 26,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  proof: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3.5),
    paddingVertical: spacing(3),
  },
  proofLine: { borderTopWidth: 1, borderTopColor: colors.border },
  proofText: { flex: 1, gap: 2 },
  proofTitle: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  muted: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  artisan: { flexDirection: "row", alignItems: "center", gap: spacing(3), paddingHorizontal: 28 },
  artisanTexts: { flex: 1, gap: 3 },
  artisanTitle: { fontFamily: font.display, fontSize: 19, letterSpacing: -0.4, color: "#ffffff" },
  artisanText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: "#ffffff" },
  veil: { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden" },
  veilBlur: { flex: 1, backgroundColor: "rgba(249, 247, 240, 0.82)" },
});
