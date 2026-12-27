import { CLIENT_HERO_GRADIENT, CLIENT_HOME_BLUE } from "@menao/ui-tokens";
import { router, useFocusEffect } from "expo-router";
import {
  ArrowRight,
  Bell,
  Camera,
  Mic,
  Siren,
  UserRound,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AvatarImage } from "@/components/avatar";
import { HeroFill } from "@/components/client-space-kit";
import { Logo } from "@/components/logo";
import { RealObject } from "@/components/real-object";
import { TradeTools } from "@/components/trade-tools";
import { Bay, StatusVeil, useBayScroll } from "@/components/scene/bay";
import { InView, ScrollSpyProvider, useScrollSpy } from "@/components/scene/in-view";
import { RoomPhoto, useRoomStory } from "@/components/scene/room-story";
import { TapeSteps } from "@/components/scene/tape-steps";
import { fr } from "@/i18n/fr";
import { useProfileSummary } from "@/lib/profile-summary";
import { useSession } from "@/lib/session";
import { useTrades } from "@/lib/trades";
import { useUnread } from "@/lib/unread";
import { useNarrow } from "@/lib/use-narrow";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;
const h = fr.home;
export const HOME_GUTTER = spacing(4);
/** Métiers de la rangée qui défile ; les autres par « Tous les métiers ». */
const SHORTCUTS = 8;
/** Hauteur de la photo des étapes. */
const ROOM = 236;

/** Hauteur du bonjour et de la vue sur les toits, au-dessus de la saisie. */
const HELLO = 178;

/**
 * Cadre de l'accueil connecté (lot 65, ADR 0359 ; « ancienne + bleu » du lot 98, F-239) : marque,
 * cloche et photo du compte, puis le contenu. En haut, la baie de Nice à l'heure qu'il est (F-376) :
 * le bonjour est sur la mer, la saisie mord sur les toits. Tirer vers le bas relit les données
 * (`onRefresh`) et les compteurs de la cloche.
 */
export function HomeFrame({
  onRefresh,
  children,
}: {
  onRefresh?: () => Promise<void>;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { refresh } = useUnread();
  const [refreshing, setRefreshing] = useState(false);
  const spy = useScrollSpy();
  const { y, covered, onScroll } = useBayScroll(HELLO + spacing(13), spy.look);

  // Retour sur l'accueil : pastille de la cloche à jour.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  return (
    <View style={styles.page}>
      <Animated.ScrollView
        style={styles.page}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing(2) }]}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              tintColor="#ffffff"
              colors={[colors.primary]}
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
        <Bay horizon={insets.top + 62} y={y} />
        <HomeHeader tone="white" />
        <ScrollSpyProvider spy={spy}>{children}</ScrollSpyProvider>
      </Animated.ScrollView>
      <StatusVeil shown={covered} />
    </View>
  );
}

/** Marque à gauche ; cloche des notifications et photo du compte (« Mon compte ») à droite. */
export function HomeHeader({ tone = "brand" }: { tone?: "brand" | "white" }) {
  const { notifications } = useUnread();
  const profile = useProfileSummary();
  const { space } = useSession();
  return (
    <View style={styles.top}>
      <View style={styles.brand}>
        <Logo size={28} tone={tone} />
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
            <Text allowFontScaling={false} style={styles.bellBadgeText}>
              {notifications > 9 ? "9+" : notifications}
            </Text>
          </View>
        ) : null}
      </Pressable>
      {/* Photo du compte : « Mon compte », d'où s'ouvrent aussi « Mes artisans » et Mon logement. */}
      <Pressable
        role="link"
        // Artisan : la photo ouvre « Moi » (lot 5, F-332) ; particulier : « Mon compte ».
        aria-label={space === "artisan" ? fr.proMe.title : fr.account.title}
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

/** « Bonjour {prénom} ! » et la question, sur la mer ; `children` au pied des toits. */
export function HomeHello({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.hello}>
      <View style={styles.helloTexts}>
        <Text role="heading" aria-level={1} style={styles.helloTitle}>
          {title}
        </Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      {children}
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
  lifted = 0,
}: {
  compact?: boolean;
  blue?: boolean;
  /** Points dont la carte dépasse au-dessus de la feuille (accueil visiteur, F-355). */
  lifted?: number;
}) {
  const open = (params: { texte?: string; urgent?: string; action?: string } = {}) =>
    router.push({ pathname: "/recherche", params });
  const tight = useNarrow();
  const tool = (Icon: LucideIcon, label: string, onPress: () => void) => (
    <Pressable
      role="button"
      aria-label={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.tool, tight && styles.toolTight, pressed && styles.pressed]}
    >
      <Icon size={17} color={colors.foreground} />
      <Text maxFontSizeMultiplier={1.05} style={styles.toolText}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <>
      <View
        style={[
          styles.entry,
          blue && styles.entryBlue,
          lifted > 0 && [styles.entryLifted, { marginTop: -lifted }],
        ]}
      >
        <Pressable
          role="button"
          aria-label={h.tools.go}
          onPress={() => open()}
          style={[styles.entryField, compact && styles.entryFieldCompact]}
        >
          <Text style={styles.entryPlaceholder}>{h.searchPlaceholder}</Text>
        </Pressable>
        <View style={[styles.tools, tight && styles.toolsTight]}>
          {tool(Camera, h.tools.photo, () => open({ action: "photo" }))}
          {tool(Mic, h.tools.dictate, () => open({ action: "dictee" }))}
          <Pressable
            role="button"
            aria-label={h.tools.urgent}
            onPress={() => open({ urgent: "1" })}
            hitSlop={4}
            style={({ pressed }) => [
              styles.tool,
              tight && styles.toolTight,
              styles.toolUrgent,
              pressed && styles.pressed,
            ]}
          >
            <Siren size={16} color={colors.warning} />
            <Text maxFontSizeMultiplier={1.05} style={[styles.toolText, styles.toolUrgentText]}>
              {h.tools.urgent}
            </Text>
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

/** Métiers en une rangée qui défile, vers la recherche : chacun par son outil (F-376). */
export function TradeRow() {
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
        {trades.slice(0, SHORTCUTS).map((trade) => (
          <Pressable
            key={trade.code}
            role="button"
            onPress={() => router.push({ pathname: "/recherche", params: { metier: trade.code } })}
            style={({ pressed }) => [styles.trade, pressed && styles.pressed]}
          >
            <TradeTools
              trade={trade.code}
              seed={trade.code}
              emblem
              size={64}
              style={styles.tradeTools}
            />
            <Text style={styles.tradeLabel} numberOfLines={2}>
              {trade.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/**
 * « Comment ça marche » (F-355) : quand on y arrive, la salle de bain se refait au fil des trois
 * étapes, et le mètre se déroule de l'une à l'autre.
 */
export function Steps() {
  return <InView>{(seen) => <StepsCard playing={seen} />}</InView>;
}

function StepsCard({ playing }: { playing: boolean }) {
  const { room, reached } = useRoomStory(playing);
  const [width, setWidth] = useState(0);
  return (
    <View style={styles.section}>
      <Text role="heading" style={styles.sectionTitle}>
        {h.stepsTitle}
      </Text>
      <View style={styles.steps}>
        <View
          aria-hidden
          style={styles.room}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        >
          {width > 0 ? <RoomPhoto room={room} width={width} height={ROOM} /> : null}
        </View>
        <View style={styles.tape}>
          <TapeSteps items={h.illustratedSteps} reached={reached} spoken={h.stepLabel} />
        </View>
      </View>
    </View>
  );
}

/**
 * « Invitez votre artisan de confiance » (ADR 0162) dans le dégradé bleu MENAO (lot 98) : sa carte de
 * visite à droite, comme sur le site, et un bouton blanc.
 */
export function InviteCard() {
  const i = fr.inviteArtisan;
  const tight = useNarrow();
  return (
    <View style={styles.invite}>
      <HeroFill colors={CLIENT_HERO_GRADIENT.stops} />
      <RealObject
        name="carte"
        width={tight ? 104 : 132}
        height={tight ? 84 : 106}
        style={styles.inviteCards}
      />
      <View style={[styles.inviteTexts, tight && styles.inviteTextsTight]}>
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
  hello: { minHeight: HELLO, justifyContent: "space-between", gap: spacing(3) },
  helloTexts: { gap: spacing(1) },
  helloTitle: {
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 35,
    letterSpacing: -1,
    color: "#ffffff",
    ...theme.onPhoto,
  },
  subtitle: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 23,
    color: "#ffffff",
    ...theme.onPhoto,
  },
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
  entryLifted: { borderWidth: 0, boxShadow: "0 18px 40px -8px rgba(17, 23, 40, 0.28)" },
  entryField: { minHeight: 66 },
  entryFieldCompact: { minHeight: 44 },
  entryPlaceholder: {
    fontFamily: font.regular,
    fontSize: 17,
    lineHeight: 24,
    color: colors["muted-foreground"],
  },
  // Trois outils et le bouton d'envoi sur une ligne, même sur un petit téléphone (360 points).
  tools: { flexDirection: "row", alignItems: "center", gap: 6 },
  toolsTight: { gap: 4 },
  tool: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 20,
    backgroundColor: colors.background,
  },
  toolTight: { gap: 4, paddingHorizontal: 8 },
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
  tradeTools: { borderRadius: 20, borderWidth: 1, borderColor: "rgba(17, 23, 40, 0.08)" },
  tradeLabel: {
    fontFamily: font.medium,
    fontSize: 12.5,
    color: colors.foreground,
    textAlign: "center",
  },
  steps: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  room: {
    height: ROOM,
    overflow: "hidden",
    borderTopLeftRadius: 21,
    borderTopRightRadius: 21,
    backgroundColor: colors.border,
  },
  tape: { paddingHorizontal: spacing(4.5), paddingBottom: spacing(4.5) },
  // Invitation d'un artisan, dans le dégradé bleu.
  invite: {
    overflow: "hidden",
    gap: spacing(3),
    padding: spacing(4.5),
    borderRadius: 22,
    backgroundColor: CLIENT_HERO_GRADIENT.stops[1],
    boxShadow: "0 18px 34px -22px rgba(47, 69, 196, 0.8)",
  },
  inviteCards: { position: "absolute", right: -18, bottom: 8, transform: [{ rotate: "-7deg" }] },
  inviteTexts: { gap: spacing(1), maxWidth: 245 },
  inviteTextsTight: { maxWidth: 216 },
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
