import { CLIENT_HERO_GRADIENT, CLIENT_HOME_BLUE } from "@menao/ui-tokens";
import { router, useFocusEffect } from "expo-router";
import {
  ArrowRight,
  Bell,
  Camera,
  HeartHandshake,
  Mic,
  Siren,
  UserRound,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useId, useState, type ReactNode } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { AvatarImage } from "@/components/avatar";
import { HeroFill, LinearFill } from "@/components/client-space-kit";
import { LightMark } from "@/components/light-mark";
import { Logo } from "@/components/logo";
import { tradeIcon } from "@/components/trade-icon";
import { fr } from "@/i18n/fr";
import { useProfileSummary } from "@/lib/profile-summary";
import { useTrades } from "@/lib/trades";
import { useUnread } from "@/lib/unread";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;
const h = fr.home;
export const HOME_GUTTER = spacing(4);
/** Métiers de la rangée qui défile ; les autres par « Tous les métiers ». */
const SHORTCUTS = 8;
/** Hauteur du lavis bleu en haut de l'accueil (maquette du lot 98 : 430 px). */
const WASH_HEIGHT = 430;
const STEP_IMAGES: ImageSourcePropType[] = [
  require("../../assets/home/etape-projet.jpg"),
  require("../../assets/home/etape-artisans.jpg"),
  require("../../assets/home/etape-suivi.jpg"),
];

/**
 * Cadre de l'accueil (lot 65, ADR 0359 ; « ancienne + bleu » du lot 98, F-239) : fond clair,
 * marque, cloche et photo du compte, puis le contenu. `wash` : lavis bleu et lueur en haut de la
 * page. Tirer vers le bas relit les données (`onRefresh`) et les compteurs de la cloche.
 */
export function HomeFrame({
  wash = false,
  onRefresh,
  children,
}: {
  wash?: boolean;
  onRefresh?: () => Promise<void>;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { refresh } = useUnread();
  const [refreshing, setRefreshing] = useState(false);

  // Retour sur l'accueil : pastille de la cloche à jour.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing(2) }]}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            accessibilityLabel={fr.nav.refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              refresh();
              await onRefresh();
              setRefreshing(false);
            }}
          />
        ) : undefined
      }
    >
      {wash ? <Wash /> : null}
      <HomeHeader />
      {children}
    </ScrollView>
  );
}

/** Lavis bleu (#dbe3ff → #e9edfb → transparent) et lueur ronde en haut à droite. */
function Wash() {
  const id = `glow${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View style={styles.wash} aria-hidden pointerEvents="none">
      {/* Même bleu au-dessus de la page quand on la tire vers le bas. */}
      <View style={styles.washOverscroll} />
      <LinearFill
        stops={[
          [0, CLIENT_HOME_BLUE.washTop],
          [0.45, CLIENT_HOME_BLUE.washMid],
          [1, colors.background, 0],
        ]}
      />
      <Svg width={260} height={260} style={styles.glow}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset={0} stopColor={CLIENT_HOME_BLUE.glow} stopOpacity={0.35} />
            <Stop offset={1} stopColor={CLIENT_HOME_BLUE.glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Marque à gauche ; cloche des notifications et photo du compte (« Mon compte ») à droite. */
function HomeHeader() {
  const { notifications } = useUnread();
  const profile = useProfileSummary();
  return (
    <View style={styles.top}>
      <View style={styles.brand}>
        <Logo size={28} />
      </View>
      <Pressable
        role="button"
        aria-label={fr.notificationCenter.bell(notifications)}
        onPress={() => router.push("/notifications")}
        style={({ pressed }) => [styles.roundButton, pressed && styles.pressed]}
      >
        <Bell size={21} color={colors.foreground} />
        {notifications > 0 ? (
          <View style={styles.bellBadge}>
            <Text style={styles.bellBadgeText}>{notifications > 9 ? "9+" : notifications}</Text>
          </View>
        ) : null}
      </Pressable>
      {/* Photo du compte : « Mon compte », d'où s'ouvrent aussi « Mes artisans » et Mon logement. */}
      <Pressable
        role="link"
        aria-label={fr.account.title}
        onPress={() => router.push("/compte")}
        style={({ pressed }) => [
          styles.roundButton,
          styles.avatar,
          profile?.initials && !profile.avatarUrl ? styles.avatarFilled : null,
          pressed && styles.pressed,
        ]}
      >
        {profile?.avatarUrl ? (
          <AvatarImage uri={profile.avatarUrl} style={styles.avatarImage} />
        ) : profile?.initials ? (
          <Text style={styles.avatarInitial}>{profile.initials}</Text>
        ) : (
          <UserRound size={21} color={colors.foreground} />
        )}
      </Pressable>
    </View>
  );
}

/**
 * « Bonjour {prénom} ! » et la question en dessous ; à droite, le petit logo en verre dont la
 * lumière suit la situation (lot 97, ADR 0436).
 */
export function HomeHello({
  title,
  subtitle,
  mood,
  children,
}: {
  title: string;
  subtitle: string;
  mood: Parameters<typeof LightMark>[0]["mood"];
  children?: ReactNode;
}) {
  return (
    <View style={styles.hello}>
      <View style={styles.helloTexts}>
        <Text role="heading" aria-level={1} style={styles.helloTitle}>
          {title}
        </Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
        {children}
      </View>
      <LightMark mood={mood} width={84} style={styles.helloMark} />
    </View>
  );
}

/**
 * Entrée de la demande (maquette du lot 65) : la carte ouvre l'écran de saisie ; « Photo »,
 * « Dicter » et « Urgent » l'ouvrent avec l'action déjà lancée, un exemple avec son texte.
 * `blue` : carte cerclée de bleu (lot 98).
 */
export function NeedEntry({
  compact = false,
  blue = false,
}: {
  compact?: boolean;
  blue?: boolean;
}) {
  const open = (params: { texte?: string; urgent?: string; action?: string } = {}) =>
    router.push({ pathname: "/recherche", params });
  const tool = (Icon: LucideIcon, label: string, onPress: () => void) => (
    <Pressable
      role="button"
      aria-label={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.tool, pressed && styles.pressed]}
    >
      <Icon size={17} color={colors.foreground} />
      <Text style={styles.toolText}>{label}</Text>
    </Pressable>
  );
  return (
    <>
      <View style={[styles.entry, blue && styles.entryBlue]}>
        <Pressable
          role="button"
          aria-label={h.tools.go}
          onPress={() => open()}
          style={[styles.entryField, compact && styles.entryFieldCompact]}
        >
          <Text style={styles.entryPlaceholder}>{h.searchPlaceholder}</Text>
        </Pressable>
        <View style={styles.tools}>
          {tool(Camera, h.tools.photo, () => open({ action: "photo" }))}
          {tool(Mic, h.tools.dictate, () => open({ action: "dictee" }))}
          <Pressable
            role="button"
            aria-label={h.tools.urgent}
            onPress={() => open({ urgent: "1" })}
            hitSlop={4}
            style={({ pressed }) => [styles.tool, styles.toolUrgent, pressed && styles.pressed]}
          >
            <Siren size={16} color={colors.warning} />
            <Text style={[styles.toolText, styles.toolUrgentText]}>{h.tools.urgent}</Text>
          </Pressable>
          <View style={styles.spacer} />
          <Pressable
            role="button"
            aria-label={h.tools.go}
            onPress={() => open()}
            style={({ pressed }) => [styles.go, pressed && styles.pressed]}
          >
            <ArrowRight size={22} color={colors["primary-foreground"]} />
          </Pressable>
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        aria-label={h.examplesLabel}
        style={styles.bleed}
        contentContainerStyle={styles.bleedContent}
      >
        {h.examples.map((example) => (
          <Pressable
            key={example}
            role="button"
            onPress={() => open({ texte: example })}
            style={({ pressed }) => [styles.example, pressed && styles.pressed]}
          >
            <Text style={styles.exampleText}>{example}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </>
  );
}

/** Métiers en une rangée qui défile, vers la recherche. `tint` : tuiles bleu clair (lot 98). */
export function TradeRow({ tint = false }: { tint?: boolean }) {
  const trades = useTrades();
  if (trades.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text role="heading" style={styles.sectionTitle}>
          {h.tradesTitle}
        </Text>
        <Pressable role="link" onPress={() => router.push("/recherche")} hitSlop={8}>
          <Text style={styles.link}>{h.allTrades}</Text>
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.bleedContent}
      >
        {trades.slice(0, SHORTCUTS).map((trade) => {
          const Icon = tradeIcon(trade.code);
          return (
            <Pressable
              key={trade.code}
              role="button"
              onPress={() =>
                router.push({ pathname: "/recherche", params: { metier: trade.code } })
              }
              style={({ pressed }) => [styles.trade, pressed && styles.pressed]}
            >
              <View style={[styles.tradeIcon, tint && styles.tradeIconTint]}>
                <Icon size={26} color={colors.primary} />
              </View>
              <Text style={styles.tradeLabel} numberOfLines={1}>
                {trade.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** « Comment ça marche », en trois étapes illustrées. */
export function Steps() {
  return (
    <View style={styles.section}>
      <Text role="heading" style={styles.sectionTitle}>
        {h.stepsTitle}
      </Text>
      {h.illustratedSteps.map((step, i) => (
        <View key={step.title} style={styles.step}>
          <Image source={STEP_IMAGES[i]} style={styles.stepImage} alt="" />
          <View style={styles.stepText}>
            <Text style={styles.stepLabel}>{h.stepLabel(i + 1)}</Text>
            <Text style={styles.stepTitle}>{step.title}</Text>
            <Text style={styles.muted}>{step.text}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * « Invitez votre artisan de confiance » (ADR 0162) dans le dégradé bleu MENAO (lot 98) : logo en
 * verre en haut à droite, pastille d'icône blanche et bouton blanc.
 */
export function InviteCard() {
  const i = fr.inviteArtisan;
  return (
    <View style={styles.invite}>
      <HeroFill colors={CLIENT_HERO_GRADIENT.stops} />
      <View style={styles.inviteMark} aria-hidden pointerEvents="none">
        <LightMark mood="accueil" width={140} />
      </View>
      <View style={styles.inviteTexts}>
        <View style={styles.inviteIcon}>
          <HeartHandshake size={20} color={colors["primary-foreground"]} />
        </View>
        <Text style={styles.inviteTitle}>{i.title}</Text>
        <Text style={styles.inviteText}>{i.cardText}</Text>
      </View>
      <Pressable
        role="link"
        onPress={() => router.push("/inviter-artisan")}
        style={({ pressed }) => [styles.inviteButton, pressed && styles.pressed]}
      >
        <Text style={styles.inviteButtonText}>{i.cardAction}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: HOME_GUTTER, paddingBottom: spacing(10), gap: spacing(4.5) },
  pressed: { opacity: 0.8 },
  wash: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: WASH_HEIGHT,
  },
  washOverscroll: {
    position: "absolute",
    top: -1000,
    left: 0,
    right: 0,
    height: 1000,
    backgroundColor: CLIENT_HOME_BLUE.washTop,
  },
  glow: { position: "absolute", top: 40, right: -40, width: 260, height: 260 },
  top: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  brand: { flex: 1, alignItems: "flex-start" },
  roundButton: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadge: {
    position: "absolute",
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadgeText: { fontFamily: font.bold, fontSize: 10, color: colors["primary-foreground"] },
  avatar: { overflow: "hidden" },
  avatarFilled: { backgroundColor: colors.foreground, borderColor: colors.foreground },
  avatarImage: { width: theme.touchTarget, height: theme.touchTarget },
  avatarInitial: { fontFamily: font.bold, fontSize: 15, color: colors["primary-foreground"] },
  hello: { flexDirection: "row", alignItems: "center", marginRight: -spacing(2) },
  helloTexts: { flex: 1, gap: spacing(1.5) },
  helloTitle: {
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 35,
    letterSpacing: -1,
    color: colors.foreground,
  },
  helloMark: { marginTop: -spacing(4), marginBottom: -spacing(5) },
  subtitle: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: colors.label },
  entry: {
    gap: spacing(3.5),
    padding: spacing(4),
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: "0 14px 34px rgba(17, 23, 40, 0.08)",
  },
  // Saisie cerclée de bleu et ombre bleutée (lot 98).
  entryBlue: {
    borderWidth: 1.5,
    borderColor: CLIENT_HOME_BLUE.ring,
    boxShadow: "0 18px 36px -20px rgba(72, 105, 246, 0.55)",
  },
  entryField: { minHeight: 66 },
  entryFieldCompact: { minHeight: 44 },
  entryPlaceholder: {
    fontFamily: font.regular,
    fontSize: 17,
    lineHeight: 24,
    color: colors["muted-foreground"],
  },
  // Trois outils et le bouton d'envoi sur une ligne, même sur un petit iPhone (375 points).
  tools: { flexDirection: "row", alignItems: "center", gap: 6 },
  tool: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 20,
    backgroundColor: colors.background,
  },
  toolText: { fontFamily: font.semibold, fontSize: 13, color: colors.foreground },
  toolUrgent: { backgroundColor: colors["warning-soft"] },
  toolUrgentText: { fontFamily: font.bold, color: colors.warning },
  spacer: { flex: 1 },
  go: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  // Rangées qui défilent jusqu'au bord droit de l'écran.
  bleed: { marginHorizontal: -HOME_GUTTER, flexGrow: 0 },
  bleedContent: { paddingHorizontal: HOME_GUTTER, gap: spacing(2) },
  example: {
    height: 38,
    paddingHorizontal: spacing(3.5),
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
    justifyContent: "center",
  },
  exampleText: { fontFamily: font.medium, fontSize: 13.5, color: colors.foreground },
  section: { gap: spacing(3) },
  sectionHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  sectionTitle: {
    fontFamily: font.display,
    fontSize: 20,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  link: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  muted: {
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  trade: { width: 78, alignItems: "center", gap: spacing(2) },
  tradeIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  tradeIconTint: {
    backgroundColor: CLIENT_HOME_BLUE.tile,
    borderColor: CLIENT_HOME_BLUE.tileBorder,
  },
  tradeLabel: {
    fontFamily: font.medium,
    fontSize: 12.5,
    color: colors.foreground,
    textAlign: "center",
  },
  step: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(2.5),
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  stepImage: { width: 84, height: 84, borderRadius: 12 },
  stepText: { flex: 1, gap: 2 },
  stepLabel: {
    fontFamily: font.bold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors["primary-strong"],
  },
  stepTitle: { fontFamily: font.bold, fontSize: 15.5, color: colors.foreground },
  // Invitation d'un artisan, dans le dégradé bleu.
  invite: {
    overflow: "hidden",
    gap: spacing(3),
    padding: spacing(4.5),
    borderRadius: 22,
    backgroundColor: CLIENT_HERO_GRADIENT.stops[1],
    boxShadow: "0 18px 34px -22px rgba(47, 69, 196, 0.8)",
  },
  inviteMark: { position: "absolute", top: -18, right: -26, opacity: 0.9 },
  inviteTexts: { gap: spacing(1), maxWidth: 245 },
  inviteIcon: {
    width: 42,
    height: 42,
    marginBottom: spacing(1.5),
    borderRadius: 13,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  inviteTitle: { fontFamily: font.bold, fontSize: 16.5, color: colors["primary-foreground"] },
  inviteText: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: "rgba(255, 255, 255, 0.9)",
  },
  inviteButton: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(2.25),
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  inviteButtonText: {
    fontFamily: font.bold,
    fontSize: 14.5,
    color: CLIENT_HERO_GRADIENT.stops[2],
  },
});
