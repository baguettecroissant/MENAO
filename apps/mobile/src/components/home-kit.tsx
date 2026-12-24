import { CLIENT_HERO_GRADIENT, CLIENT_HOME_BLUE } from "@menao/ui-tokens";
import { BlurView } from "expo-blur";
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
import { useCallback, useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AvatarImage } from "@/components/avatar";
import { BlueWash, HeroFill } from "@/components/client-space-kit";
import { LightMark } from "@/components/light-mark";
import { Logo } from "@/components/logo";
import { InView, ScrollSpyProvider, useScrollSpy } from "@/components/scene/in-view";
import { RoomPhoto, useRoomStory } from "@/components/scene/room-story";
import { TapeSteps } from "@/components/scene/tape-steps";
import { tradeIcon } from "@/components/trade-icon";
import { fr } from "@/i18n/fr";
import { useProfileSummary } from "@/lib/profile-summary";
import { useSession } from "@/lib/session";
import { useTrades } from "@/lib/trades";
import { useUnread } from "@/lib/unread";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;
const h = fr.home;
export const HOME_GUTTER = spacing(4);
/** Métiers de la rangée qui défile ; les autres par « Tous les métiers ». */
const SHORTCUTS = 8;
/** Hauteur de la photo des étapes. */
const ROOM = 236;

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
  const spy = useScrollSpy();

  // Retour sur l'accueil : pastille de la cloche à jour.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  return (
    <View style={styles.page}>
      <ScrollView
        style={styles.page}
        onScroll={spy.look}
        scrollEventThrottle={100}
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
        {wash ? <BlueWash /> : null}
        <HomeHeader />
        <ScrollSpyProvider spy={spy}>{children}</ScrollSpyProvider>
      </ScrollView>
      {/* Sous l'heure, un voile crème flouté : le texte ne passe plus dessous en défilant (lot 100). */}
      <BlurView
        intensity={24}
        tint="light"
        style={[styles.statusVeil, wash && styles.statusVeilBlue, { height: insets.top }]}
        pointerEvents="none"
        aria-hidden
      />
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
            <Text style={styles.bellBadgeText}>{notifications > 9 ? "9+" : notifications}</Text>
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

/** « Bonjour {prénom} ! » et la question en dessous (le logo en verre est sur l'invitation). */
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
      <Text role="heading" aria-level={1} style={styles.helloTitle}>
        {title}
      </Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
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
  statusVeil: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(249, 247, 240, 0.82)",
  },
  // Accueil connecté : même bleu que le haut du lavis (#dbe3ff).
  statusVeilBlue: { backgroundColor: "rgba(219, 227, 255, 0.82)" },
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
  hello: { gap: spacing(1.5) },
  helloTitle: {
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 35,
    letterSpacing: -1,
    color: colors.foreground,
  },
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
  entryLifted: { borderWidth: 0, boxShadow: "0 18px 40px -8px rgba(17, 23, 40, 0.28)" },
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
