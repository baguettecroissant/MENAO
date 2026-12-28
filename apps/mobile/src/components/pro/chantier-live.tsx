import { frenchSpacing } from "@menao/core";
import { ChevronLeft, MessageCircle, Navigation, Phone } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Image, type ImageSourcePropType, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearFill } from "@/components/client-space-kit";
import { TradeTools } from "@/components/trade-tools";
import { AgentBell } from "@/components/pro/agent/agent-bell";
import { fr } from "@/i18n/fr";
import { goBack } from "@/lib/navigation";
import { theme } from "@/ui/theme";

/** Bandeau photo d'un chantier (lot 101, F-245), en haut de la fiche vue par le particulier. */

const t = fr.proLiveChantiers;
const { colors, font, spacing } = theme;
const BANNER_HEIGHT = 250;
/** Sans photo : bandeau plus court, l'étape et l'action remontent. */
const BANNER_HEIGHT_TOOLS = 206;

/** Bouton rond blanc posé sur le bandeau (retour, message, appel). */
function RoundButton({
  icon: Icon,
  label,
  badge = 0,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  badge?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && styles.roundPressed]}
    >
      <Icon size={20} color={colors.foreground} strokeWidth={2.2} />
      {badge > 0 ? (
        <View style={styles.badge}>
          <Text allowFontScaling={false} style={styles.badgeText}>
            {badge > 9 ? "9+" : String(badge)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const VEIL_PHOTO = [
  [0, "#0b1020", 0.45],
  [0.3, "#0b1020", 0],
  [0.5, "#0b1020", 0],
  [1, "#0b1020", 0.78],
] as const;
const VEIL_TOOLS = [
  [0, "#0b1020", 0.35],
  [0.25, "#0b1020", 0],
  [0.4, "#0b1020", 0],
  [0.62, "#0b1020", 0.56],
  [1, "#0b1020", 0.82],
] as const;

/**
 * Bandeau du haut de la fiche : dernière photo du chantier (sinon les outils du métier), retour à
 * gauche, message et appel à droite, puis « Ville · Client · Devis » et le titre en blanc.
 */
export function ChantierBanner({
  photoUrl,
  scene = null,
  trade,
  seed,
  meta,
  title,
  tags,
  unread = 0,
  onMessage,
  onCall,
  onRoute,
}: {
  photoUrl: string | null;
  /** Scène du métier, chez le particulier, quand le chantier n'a pas encore de photo (F-444). */
  scene?: ImageSourcePropType | null;
  /** Code ou libellé du métier. */
  trade: string | null;
  /** Identifiant du chantier : toujours les mêmes outils. */
  seed: string;
  meta: string;
  title: string;
  /** Pastilles d'un chantier hors des six étapes (annulé, refusé, litige). */
  tags?: ReactNode;
  unread?: number;
  /** Messagerie MENAO ; aucune pour un client du carnet (ADR 0480). */
  onMessage: (() => void) | null;
  onCall: (() => void) | null;
  onRoute: (() => void) | null;
}) {
  const insets = useSafeAreaInsets();
  const picture = photoUrl ? { uri: photoUrl } : scene;
  const height = (picture ? BANNER_HEIGHT : BANNER_HEIGHT_TOOLS) + insets.top;
  return (
    <View style={[styles.banner, { height }]}>
      {picture ? (
        <Image
          source={picture}
          aria-hidden
          accessibilityIgnoresInvertColors
          resizeMode="cover"
          style={styles.bannerPhoto}
        />
      ) : (
        <TradeTools trade={trade} seed={seed} show="cover" style={StyleSheet.absoluteFill} />
      )}
      {/* Voile sombre en haut (barre d'état, boutons) et en bas (titre) ; plus fort sur l'enduit clair. */}
      <LinearFill stops={picture ? VEIL_PHOTO : VEIL_TOOLS} />
      <View style={[styles.bannerBar, { top: insets.top + spacing(1) }]}>
        <RoundButton icon={ChevronLeft} label={fr.nav.back} onPress={goBack} />
        <View style={styles.bannerActions}>
          {onRoute ? <RoundButton icon={Navigation} label={t.route} onPress={onRoute} /> : null}
          {onMessage ? (
            <RoundButton
              icon={MessageCircle}
              label={unread > 0 ? t.messageUnread(unread) : t.message}
              badge={unread}
              onPress={onMessage}
            />
          ) : null}
          {onCall ? <RoundButton icon={Phone} label={t.call} onPress={onCall} /> : null}
          <AgentBell place="photo" />
        </View>
      </View>
      <View style={styles.bannerText}>
        {tags ? <View style={styles.bannerTags}>{tags}</View> : null}
        {meta ? (
          <Text style={styles.bannerMeta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
        <Text role="heading" style={styles.bannerTitle} numberOfLines={3}>
          {frenchSpacing(title)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    overflow: "hidden",
    // Pleine largeur, sous la barre d'état : annule les marges du contenu de la fiche.
    marginHorizontal: -spacing(4),
    marginTop: -spacing(5),
    backgroundColor: colors.foreground,
  },
  // Une image embarquée garde sa taille d'origine sans largeur ni hauteur.
  bannerPhoto: { position: "absolute", width: "100%", height: "100%" },
  bannerBar: {
    position: "absolute",
    left: spacing(4),
    right: spacing(4),
    flexDirection: "row",
    justifyContent: "space-between",
  },
  bannerActions: { flexDirection: "row", gap: spacing(2) },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    boxShadow: "0 4px 12px -4px rgba(17, 23, 40, 0.35)",
  },
  roundPressed: { opacity: 0.8 },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  badgeText: { fontFamily: font.bold, fontSize: 10, color: colors["primary-foreground"] },
  bannerText: {
    position: "absolute",
    left: spacing(4),
    right: spacing(4),
    bottom: spacing(4),
    gap: spacing(1),
  },
  bannerTags: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5) },
  bannerMeta: { fontFamily: font.semibold, fontSize: 13, color: "rgba(255, 255, 255, 0.88)" },
  bannerTitle: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 29,
    letterSpacing: -0.7,
    color: "#ffffff",
  },
});
