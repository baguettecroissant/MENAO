import { ARTISAN_STAGES, frenchSpacing, type ArtisanStage } from "@menao/core";
import { Check, ChevronLeft, MessageCircle, Navigation, Phone } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Image, type ImageSourcePropType, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearFill } from "@/components/client-space-kit";
import { STAGE_TONES } from "@/components/pro/live-kit";
import { TradeTools } from "@/components/trade-tools";
import { AgentBell } from "@/components/pro/agent/agent-bell";
import { fr } from "@/i18n/fr";
import { goBack } from "@/lib/navigation";
import { theme } from "@/ui/theme";

/**
 * Fiche d'un chantier « vivante » (lot 101, F-245, ADR 0443) : bandeau photo, frise des six
 * étapes en couleurs et carte « Prochaine étape » teintée de la couleur de l'étape.
 */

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

/**
 * Frise des six étapes : passées cochées dans leur couleur, l'étape en cours pleine, la suite en
 * gris clair.
 */
export function StageStepper({
  index,
  nowLabel = null,
}: {
  index: number;
  /** Nom précis de l'étape en cours (« Acompte reçu » plutôt que « Signé », F-263). */
  nowLabel?: string | null;
}) {
  return (
    <View style={styles.stepper} role="list" aria-label={t.stepsLabel}>
      {ARTISAN_STAGES.map((stage, i) => {
        const state = i < index ? "done" : i === index ? "now" : "next";
        const c = STAGE_TONES[stage];
        const name = (i === index ? nowLabel : null) ?? fr.proLive.stages[stage];
        return (
          <View
            key={stage}
            role="listitem"
            aria-label={t.stepSpoken(name, t.stepState[state])}
            style={styles.step}
          >
            <View
              style={[
                styles.dot,
                state === "next"
                  ? styles.dotNext
                  : { backgroundColor: c.fg, opacity: state === "done" ? 0.85 : 1 },
                state === "now" && { boxShadow: `0 0 0 4px ${c.bg}` },
              ]}
            >
              {state === "done" ? (
                <Check size={13} color={colors["primary-foreground"]} strokeWidth={3} />
              ) : null}
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.stepLabel,
                state === "now" && { color: colors.foreground, fontFamily: font.bold },
                state === "next" && styles.stepLabelNext,
              ]}
            >
              {name}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Carte « Prochaine étape » teintée de la couleur de l'étape en cours. */
export function StageNextCard({
  stage,
  icon: Icon,
  title,
  text,
  over = false,
  children,
}: {
  stage: ArtisanStage | null;
  icon?: LucideIcon;
  title: string;
  text?: string | null;
  /** Rien ne vient après (chantier terminé, litige) : sans « Prochaine étape » au-dessus. */
  over?: boolean;
  children?: ReactNode;
}) {
  const c = stage
    ? STAGE_TONES[stage]
    : { fg: colors["primary-strong"], bg: colors["primary-soft"] };
  return (
    <View style={[styles.next, { backgroundColor: c.bg, borderColor: `${c.fg}33` }]}>
      <View style={styles.nextHead}>
        {Icon ? (
          <View style={styles.nextIcon}>
            <Icon size={20} color={c.fg} />
          </View>
        ) : null}
        <View style={styles.nextText}>
          {over ? null : (
            <Text style={[styles.nextEyebrow, { color: c.fg }]}>
              {fr.proChantierFiche.nextStep}
            </Text>
          )}
          <Text role="heading" style={styles.nextTitle}>
            {title}
          </Text>
          {text ? <Text style={styles.nextBody}>{text}</Text> : null}
        </View>
      </View>
      {children}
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
  stepper: { flexDirection: "row", justifyContent: "space-between" },
  step: { flex: 1, alignItems: "center", gap: 6 },
  dot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  dotNext: { backgroundColor: colors.border },
  stepLabel: { fontFamily: font.semibold, fontSize: 11, color: colors.label },
  stepLabelNext: { fontFamily: font.medium, color: colors["muted-foreground"] },
  next: { gap: spacing(3), borderRadius: 16, borderWidth: 1, padding: spacing(4) },
  nextHead: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  nextIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  nextText: { flex: 1, gap: 3 },
  nextEyebrow: { fontFamily: font.bold, fontSize: 12 },
  nextTitle: { fontFamily: font.bold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  nextBody: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
});
