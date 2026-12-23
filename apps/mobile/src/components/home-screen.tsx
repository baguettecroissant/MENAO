import { router } from "expo-router";
import { openingLabel } from "@menao/core";
import { Check, ChevronRight, Clock, ShieldCheck } from "lucide-react-native";
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { ClientHomeScreen } from "@/components/client-home";
import { HomeFrame, NeedEntry, Steps, TradeRow } from "@/components/home-kit";
import { fr } from "@/i18n/fr";
import { useRequestsOpening } from "@/lib/requests-opening";
import { useSession } from "@/lib/session";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;
// Photo du site (personnages fictifs), réduite pour l'application.
const HERO: ImageSourcePropType = require("../../assets/home/accueil.jpg");

const h = fr.home;

/**
 * Accueil de l'espace client (ADR 0055), ouvert à tous sans compte. Refonte du lot 65 (ADR 0359,
 * maquettes « AccueilAppVisiteur » et « AccueilAppConnecte ») : ambiance claire avec photo, une
 * promesse en titre, la saisie comme élément principal (exemples, photo, dictée, urgence), les
 * contrôles faits sur chaque artisan, les métiers en une rangée et « Comment ça marche » illustré.
 * Un client connecté y trouve son accueil (« ancienne + bleu », F-239, lot 98), remis à zéro au
 * changement de compte.
 */
export function HomeScreen() {
  const { signedIn, session } = useSession();
  if (signedIn && session) return <ClientHomeScreen key={session.user.id} />;
  return <GuestHome />;
}

function GuestHome() {
  const opening = useRequestsOpening();
  return (
    <HomeFrame>
      <View style={styles.photo}>
        <Image source={HERO} style={styles.photoImage} resizeMode="cover" alt={h.photoAlt} />
        <View style={styles.photoBadge}>
          <ShieldCheck size={15} color={colors.success} />
          <Text style={styles.photoBadgeText}>{h.photoBadge}</Text>
        </View>
      </View>
      <View style={styles.head}>
        {/* Avant l'ouverture des demandes (ADR 0387), la date tout de suite (lot 100, F-244), lue
            dans la base (lot 117, ADR 0501). */}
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
      </View>
      <NeedEntry />
      <View style={styles.card}>
        <Text role="heading" style={styles.sectionTitle}>
          {h.verifyTitle}
        </Text>
        {h.verify.map((item) => (
          <View key={item.title} style={styles.proof}>
            <View style={styles.proofIcon}>
              <Check size={17} strokeWidth={3} color={colors.success} />
            </View>
            <View style={styles.proofText}>
              <Text style={styles.proofTitle}>{item.title}</Text>
              <Text style={styles.muted}>{item.text}</Text>
            </View>
          </View>
        ))}
      </View>
      <TradeRow />
      <Steps />
      <Tappable
        role="link"
        aria-label={`${h.artisan.title} ${h.artisan.text}`}
        onPress={() => router.push("/pro-inscription")}
        style={styles.artisan}
      >
        <View style={styles.proofText}>
          <Text style={styles.artisanTitle}>{h.artisan.title}</Text>
          <Text style={styles.artisanText}>{h.artisan.text}</Text>
        </View>
        <ChevronRight size={20} color={colors["primary-foreground"]} />
      </Tappable>
    </HomeFrame>
  );
}

const styles = StyleSheet.create({
  photo: { height: 216, borderRadius: 26, overflow: "hidden", backgroundColor: colors.border },
  photoImage: { width: "100%", height: "100%" },
  photoBadge: {
    position: "absolute",
    left: spacing(3),
    bottom: spacing(3),
    maxWidth: "92%",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    minHeight: 32,
    paddingVertical: spacing(1),
    paddingHorizontal: spacing(3),
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.94)",
  },
  photoBadgeText: {
    flexShrink: 1,
    fontFamily: font.semibold,
    fontSize: 13,
    color: colors.foreground,
  },
  head: { gap: spacing(1.5) },
  opening: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    marginBottom: spacing(1),
    paddingVertical: spacing(1.5),
    paddingHorizontal: spacing(3),
    borderRadius: 999,
    backgroundColor: colors["warning-soft"],
  },
  openingText: { flexShrink: 1, fontFamily: font.bold, fontSize: 13, color: colors.warning },
  title: {
    fontFamily: font.display,
    fontSize: 34,
    lineHeight: 36,
    letterSpacing: -1.1,
    color: colors.foreground,
  },
  subtitle: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: colors.label },
  card: {
    gap: spacing(3.5),
    padding: spacing(4.5),
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  sectionTitle: {
    fontFamily: font.display,
    fontSize: 20,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  proof: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  proofIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors["success-soft"],
    alignItems: "center",
    justifyContent: "center",
  },
  proofText: { flex: 1, gap: 2 },
  proofTitle: { fontFamily: font.bold, fontSize: 15.5, color: colors.foreground },
  muted: {
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  artisan: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(3.5),
    paddingHorizontal: spacing(4),
    borderRadius: 18,
    backgroundColor: colors.foreground,
  },
  artisanTitle: { fontFamily: font.bold, fontSize: 15.5, color: colors["primary-foreground"] },
  artisanText: { fontFamily: font.regular, fontSize: 13.5, color: "rgba(255, 255, 255, 0.8)" },
});
