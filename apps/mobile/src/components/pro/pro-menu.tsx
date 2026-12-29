import { parisToday, teamCan, type TeamPermission } from "@menao/core";
import { router, usePathname, type Href } from "expo-router";
import { LifeBuoy, X } from "lucide-react-native";
import { useEffect, type ReactNode } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type TextStyle,
} from "react-native";
import { initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";
import { AvatarImage } from "@/components/avatar";
import { LinearFill } from "@/components/client-space-kit";
import { Logo } from "@/components/logo";
import { DayLeaf, RealObject, type ObjectName } from "@/components/real-object";
import { SideDrawer } from "@/components/side-drawer";
import { fr } from "@/i18n/fr";
import { formatDayMonth } from "@/lib/format";
import { loadProMenu, type ProMenu, type ProMenuBadge } from "@/lib/pro-menu";
import { proTabs } from "@/lib/pro-tabs";
import { useProfileSummary } from "@/lib/profile-summary";
import { useUnread } from "@/lib/unread";
import { useFocusData } from "@/lib/use-focus-data";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proMenu;
const { colors, font, radius, spacing } = theme;

type Item = {
  key: string;
  label: string;
  object: ObjectName;
  /** Onglet de la barre du bas, quand la place dans l'équipe l'y met. */
  tab: Href;
  /** Hors de la barre du bas : l'écran s'ouvre par-dessus. */
  screen?: Href;
  badge?: ProMenuBadge | "requests" | "messages";
  /** Réservée aux places qui ont l'un de ces droits (ADR 0241). */
  team?: readonly TeamPermission[];
};

/** Les rubriques du site, dans le même ordre, un objet réel pour chacune (ADR 0614). */
const ITEMS: readonly Item[] = [
  { key: "index", label: fr.tabs.home, object: "cafe", tab: "/pro" },
  {
    key: "demandes",
    label: fr.tabs.requests,
    object: "lettre",
    tab: "/pro/demandes",
    badge: "requests",
    team: ["requests"],
  },
  { key: "chantiers", label: fr.tabs.chantiers, object: "casque", tab: "/pro/chantiers" },
  {
    key: "agenda",
    label: fr.proAgenda.title,
    object: "ephemeride",
    tab: "/pro/agenda",
    screen: "/pro-agenda",
  },
  {
    key: "messages",
    label: fr.tabs.messages,
    object: "carte",
    tab: "/pro/messages",
    screen: "/pro-messages",
    badge: "messages",
  },
  {
    key: "secretaire",
    label: t.secretary,
    object: "combine",
    tab: "/pro-secretaire",
    screen: "/pro-secretaire",
    badge: "secretary",
    team: ["secretary"],
  },
  {
    key: "argent",
    label: fr.tabs.money,
    object: "terminal",
    tab: "/pro/argent",
    badge: "quotes",
    team: ["money"],
  },
  {
    key: "vitrine",
    label: fr.proMe.storefront.title,
    object: "cocarde",
    tab: "/pro-vitrine",
    screen: "/pro-vitrine",
    badge: "reviews",
    team: ["storefront"],
  },
  {
    key: "entreprise",
    label: fr.proMe.company.title,
    object: "chemise",
    tab: "/pro-mon-entreprise",
    screen: "/pro-mon-entreprise",
    badge: "company",
    // Sans aucun de ces droits, la page n'aurait rien à montrer.
    team: ["storefront", "dossier", "subscription", "team", "money"],
  },
];

/**
 * Menu ☰ de l'espace artisan (F-455), le même que sur le site au téléphone (ADR 0614, 0616) : la
 * plaque de l'entreprise, un objet réel par rubrique avec ce qui y attend, puis le compte et l'aide.
 * Aucun lien d'abonnement (CLAUDE.md règle 10).
 */
export function ProMenuDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <SideDrawer visible={open} onClose={onClose} label={fr.proMe.menu} closeLabel={t.close}>
      <MenuContent open={open} onClose={onClose} />
    </SideDrawer>
  );
}

function MenuContent({ open, onClose }: { open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  // Le tiroir couvre tout l'écran, bandeau des exemples compris : la marge du téléphone, entière.
  const top = Math.max(insets.top, initialWindowMetrics?.insets.top ?? 0);
  // Téléphone de taille courante : un peu plus serré, tout tient sans défiler, comme sur le site.
  const compact = useWindowDimensions().height < 900;
  const [menu, reload] = useFocusData(loadProMenu, undefined, "tab:menu");
  const { requests, messages, refresh } = useUnread();
  const person = useProfileSummary();
  const pathname = usePathname();
  useEffect(() => {
    if (!open) return;
    refresh();
    void reload();
  }, [open, refresh, reload]);

  const position = menu?.position ?? null;
  const tabs = proTabs(position);
  const can = (permissions?: readonly TeamPermission[]) =>
    !permissions || !position || permissions.some((p) => teamCan(position, p));
  const counts = { ...menu?.badges, requests, messages };
  function go(href: Href, tab: boolean) {
    onClose();
    if (tab) router.navigate(href);
    else router.push(href);
  }
  return (
    <>
      <LinearFill
        stops={[
          [0, "#fffefb"],
          [1, "#f5eedf"],
        ]}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          compact && styles.contentCompact,
          { paddingTop: top + spacing(2), paddingBottom: insets.bottom + spacing(2) },
        ]}
      >
        <View style={styles.head}>
          <View style={styles.logo}>
            <Logo size={30} />
          </View>
          <Pressable
            role="button"
            aria-label={t.close}
            onPress={onClose}
            hitSlop={8}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          >
            <X size={22} color={colors["muted-foreground"]} />
          </Pressable>
        </View>
        <Sign menu={menu ?? null} onPress={() => go("/pro-disponibilites", false)} />
        {menu?.visibility ? (
          <Note visibility={menu.visibility} onGo={(href) => go(href, false)} />
        ) : null}
        <View role="navigation" aria-label={t.label} style={styles.nav}>
          {ITEMS.filter((item) => can(item.team)).map((item) => {
            const isTab = !item.screen || (tabs as string[]).includes(item.key);
            return (
              <MenuLine
                key={item.key}
                item={item}
                compact={compact}
                active={isTab && pathname === item.tab}
                count={item.badge ? (counts[item.badge] ?? 0) : 0}
                onPress={() => go(isTab ? item.tab : item.screen!, isTab)}
              />
            );
          })}
        </View>
        <View>
          <Tappable
            role="link"
            onPress={() => go("/compte", false)}
            scaleTo={0.985}
            style={styles.account}
          >
            <View style={styles.avatar}>
              {person?.avatarUrl ? (
                <AvatarImage uri={person.avatarUrl} style={styles.avatarImage} />
              ) : (
                <>
                  <LinearFill
                    stops={[
                      [0, "#dfe6ff"],
                      [1, "#a9baff"],
                    ]}
                  />
                  <Text allowFontScaling={false} style={styles.initials}>
                    {person?.initials ?? ""}
                  </Text>
                </>
              )}
            </View>
            <View style={styles.flex}>
              <Text style={styles.accountName} numberOfLines={1}>
                {person?.name ?? fr.proMe.title}
              </Text>
              {position && position !== "patron" ? (
                <Text style={styles.accountRole}>{fr.proTeam.roles[position]}</Text>
              ) : null}
            </View>
          </Tappable>
          <Tappable
            role="link"
            onPress={() => go("/aide", false)}
            scaleTo={0.985}
            style={styles.help}
          >
            <LifeBuoy size={22} color={colors.foreground} />
            <Text style={styles.helpText}>{t.help}</Text>
          </Tappable>
        </View>
      </ScrollView>
    </>
  );
}

type SignState = { ok: boolean; label: string };

/** Ce que la plaque dit de la fiche publique ; rien pour un membre de l'équipe (ADR 0241). */
function signState(menu: ProMenu | null): SignState | null {
  if (menu?.example) return { ok: false, label: t.example };
  if (!menu?.visibility) return null;
  const { missing, publicHidden, availability } = menu.visibility;
  if (missing.length > 0) return { ok: false, label: t.state.hidden };
  if (publicHidden) return { ok: false, label: t.state.masked };
  if (availability.kind === "pause") return { ok: false, label: ta.pause };
  if (availability.kind === "conges")
    return { ok: false, label: ta.conges(formatDayMonth(availability.until)) };
  return { ok: true, label: t.state.visible };
}
const ta = fr.proAgenda.availability;

/** Plaque émaillée au nom de l'entreprise ; celle du patron ouvre « Mes disponibilités ». */
function Sign({ menu, onPress }: { menu: ProMenu | null; onPress: () => void }) {
  const name = menu?.company ?? fr.brand;
  const state = signState(menu);
  const size: TextStyle =
    name.length > 19
      ? { fontSize: 16, lineHeight: 19 }
      : name.length > 13
        ? { fontSize: 18.5, lineHeight: 22 }
        : { fontSize: 23, lineHeight: 27 };
  const plate = (
    <View style={styles.sign}>
      <LinearFill
        stops={[
          [0, "#3158e6"],
          [0.55, "#2546c6"],
          [1, "#1c37a6"],
        ]}
      />
      {/* Reflet de l'émail. */}
      <LinearFill
        diagonal
        stops={[
          [0, "#ffffff", 0.26],
          [0.36, "#ffffff", 0.05],
          [0.38, "#ffffff", 0],
          [1, "#ffffff", 0],
        ]}
      />
      <View style={styles.signRim} />
      <View style={styles.signLine} />
      <View style={styles.screws}>
        <View style={styles.screw} />
        <View style={styles.screw} />
      </View>
      <Text style={[styles.signName, size]} numberOfLines={2}>
        {name}
      </Text>
      {state ? (
        <View style={styles.signState}>
          <View style={[styles.dot, state.ok && styles.dotOk]} />
          <Text style={styles.signStateText} numberOfLines={1}>
            {state.label}
          </Text>
        </View>
      ) : null}
    </View>
  );
  if (!menu?.visibility) return plate;
  return (
    <Tappable
      role="link"
      aria-label={[name, state?.label].filter(Boolean).join(", ")}
      onPress={onPress}
      scaleTo={0.985}
    >
      {plate}
    </Tappable>
  );
}

/** Où faire ce qu'il manque ; la formule ne se règle pas dans l'appli (ADR 0124). */
const MISSING_HREF = {
  validation: "/pro-mon-entreprise",
  abonnement: null,
  paiements: "/pro-paiements",
} as const;

/** Sous la plaque, seulement quand il y a quelque chose à faire ou à savoir sur la fiche. */
function Note({
  visibility,
  onGo,
}: {
  visibility: NonNullable<ProMenu["visibility"]>;
  onGo: (href: Href) => void;
}) {
  const { missing, publicHidden, availability } = visibility;
  const link = (key: string, text: string, href: Href | null) =>
    href ? (
      <Pressable key={key} role="link" hitSlop={4} onPress={() => onGo(href)}>
        <Text style={styles.noteLink}>{text}</Text>
      </Pressable>
    ) : (
      <Text key={key} style={styles.noteText}>
        {text}
      </Text>
    );
  let text: string;
  let links: ReactNode;
  if (missing.length > 0) {
    text = t.note.hidden;
    links = missing.map((key) => link(key, t.note.missing[key], MISSING_HREF[key]));
  } else if (publicHidden) {
    text = t.note.masked;
    links = link("equipe", t.note.maskedAction, "/contact");
  } else if (availability.kind === "disponible") {
    return null;
  } else {
    text =
      availability.kind === "a_partir_du"
        ? ta.aPartirDu(formatDayMonth(availability.date))
        : t.note.away;
    links = link("disponibilites", t.note.manage, "/pro-disponibilites");
  }
  return (
    <View style={styles.note}>
      <Text style={styles.noteText}>{text}</Text>
      {links}
    </View>
  );
}

function MenuLine({
  item,
  active,
  count,
  compact,
  onPress,
}: {
  item: Item;
  active: boolean;
  count: number;
  compact: boolean;
  onPress: () => void;
}) {
  const size = compact ? 40 : 44;
  return (
    <Tappable
      role="link"
      aria-label={count > 0 ? `${item.label}, ${t.toDo(count)}` : item.label}
      aria-current={active ? "page" : undefined}
      onPress={onPress}
      scaleTo={0.985}
      style={[styles.line, { height: compact ? 46 : 50 }, active && styles.lineOn]}
    >
      <View
        style={[styles.object, { width: size, height: size }, active && styles.objectOn]}
        pointerEvents="none"
      >
        {/* L'éphéméride est au jour d'aujourd'hui, à Paris. */}
        {item.object === "ephemeride" ? (
          <DayLeaf iso={`${parisToday()}T12:00:00Z`} width={size * 0.8} />
        ) : (
          <RealObject
            name={item.object}
            width={size}
            height={size - 4}
            // Le combiné occupe peu de place dans son image.
            style={item.object === "combine" ? styles.big : undefined}
          />
        )}
      </View>
      <Text style={[styles.lineText, active && styles.lineTextOn]} numberOfLines={1}>
        {item.label}
      </Text>
      {count > 0 ? (
        <View style={styles.count}>
          <View style={styles.countRim}>
            <Text allowFontScaling={false} style={styles.countText}>
              {count > 99 ? "99+" : count}
            </Text>
          </View>
        </View>
      ) : null}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  content: { flexGrow: 1, gap: spacing(4), paddingHorizontal: spacing(4) },
  contentCompact: { gap: spacing(3) },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
    paddingLeft: 6,
  },
  logo: { justifyContent: "center" },
  close: { width: 44, height: 44, marginRight: -8, alignItems: "center", justifyContent: "center" },
  sign: {
    minHeight: 84,
    justifyContent: "center",
    alignItems: "center",
    gap: 2,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#2546c6",
  },
  signRim: {
    ...StyleSheet.absoluteFill,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: "#f4f6fb",
  },
  signLine: {
    position: "absolute",
    top: 5.5,
    left: 5.5,
    right: 5.5,
    bottom: 5.5,
    borderRadius: 9,
    borderWidth: 1.3,
    borderColor: "rgba(244, 246, 251, 0.95)",
  },
  screws: {
    ...StyleSheet.absoluteFill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
  },
  screw: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: "#7d879c",
    backgroundColor: "#eef1f7",
  },
  signName: {
    fontFamily: font.display,
    letterSpacing: -0.4,
    textAlign: "center",
    color: "#ffffff",
  },
  signState: { flexDirection: "row", alignItems: "center", gap: 7, maxWidth: "100%" },
  signStateText: { flexShrink: 1, fontFamily: font.medium, fontSize: 13, color: "#ffffff" },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#ffb454" },
  dotOk: { backgroundColor: "#5fe3ac" },
  note: {
    alignItems: "flex-start",
    gap: 4,
    marginTop: -4,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: "rgba(255, 180, 84, 0.2)",
  },
  noteText: { fontFamily: font.regular, fontSize: 13, lineHeight: 17.5, color: colors.foreground },
  noteLink: {
    fontFamily: font.semibold,
    fontSize: 13,
    lineHeight: 17.5,
    color: "#8a4205",
    textDecorationLine: "underline",
  },
  nav: { flex: 1, gap: 2, paddingTop: 4 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 8,
    paddingRight: 12,
    borderRadius: 16,
  },
  lineOn: {
    backgroundColor: colors.surface,
    boxShadow: "0 1px 2px rgba(60, 44, 14, 0.12), 0 12px 24px -12px rgba(60, 44, 14, 0.4)",
  },
  lineText: { flex: 1, fontFamily: font.medium, fontSize: 16, color: colors.foreground },
  lineTextOn: { fontFamily: font.bold, color: colors.ink },
  object: { alignItems: "center", justifyContent: "center" },
  objectOn: { transform: [{ rotate: "-5deg" }, { scale: 1.14 }] },
  big: { transform: [{ scale: 1.3 }] },
  count: {
    minWidth: 26,
    height: 26,
    padding: 2,
    borderRadius: radius.pill,
    backgroundColor: "#2546c6",
    boxShadow: "0 2px 4px rgba(10, 14, 34, 0.3)",
  },
  countRim: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "rgba(244, 246, 251, 0.9)",
  },
  countText: {
    includeFontPadding: false,
    fontFamily: font.bold,
    fontSize: 13,
    lineHeight: 16,
    color: "#ffffff",
  },
  account: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 8,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: 40, height: 40 },
  initials: { fontFamily: font.semibold, fontSize: 14.5, color: colors.ink },
  accountName: { fontFamily: font.medium, fontSize: 15, color: colors.foreground },
  accountRole: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  help: {
    flexDirection: "row",
    alignItems: "center",
    gap: 21,
    minHeight: 44,
    paddingHorizontal: 17,
  },
  helpText: { fontFamily: font.medium, fontSize: 15, color: colors.foreground },
});
