import { Redirect, Tabs } from "expo-router";
import {
  CalendarDays,
  HardHat,
  House,
  Inbox,
  MessageCircle,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useState, type ComponentProps } from "react";
import { AssistantTabButton } from "@/components/pro/assistant-tab-button";
import { MoreSheet } from "@/components/pro/more-sheet";
import { QuickActions } from "@/components/pro/quick-actions";
import { useTabBarOptions } from "@/components/tab-bar";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { charterRequired } from "@/lib/charter";
import { useExamplesActive } from "@/lib/examples";
import { preloadArtisanTabs } from "@/lib/preload";
import { PRO_TABS, proTabs, type ProTab } from "@/lib/pro-tabs";
import { useSession } from "@/lib/session";
import { useUnread } from "@/lib/unread";
import { useTeamPosition } from "@/lib/team";
import { theme } from "@/ui/theme";
import { OpenMore } from "@/ui/top-edge";

type TabOptions = Extract<ComponentProps<typeof Tabs.Screen>["options"], { title?: string }>;

/** Un onglet ; `count` : ce qui y attend, en pastille, dit par `counted`. */
const tab = (
  title: string,
  Icon: LucideIcon,
  count = 0,
  counted: (n: number) => string = fr.tabs.requestsBadge,
): TabOptions => ({
  title,
  tabBarIcon: ({ color, size }) => <Icon color={color} size={size} />,
  ...(count > 0 && {
    tabBarBadge: count > 99 ? "99+" : count,
    tabBarBadgeStyle: { backgroundColor: theme.colors.primary, fontSize: 11 },
    tabBarAccessibilityLabel: `${title}, ${counted(count)}`,
  }),
});

/**
 * Espace artisan (F-16, ADR 0084), barre du bas de F-456 (ADR 0619) : accueil, agenda, Manon au
 * milieu (« Que voulez-vous faire ? »), chantiers avec les demandes en tête, argent ; un chef ou un
 * ouvrier a les rubriques de sa place (`proTabs`). Pas de barre en haut : les messages, la cloche et
 * le rond du compte sont sur la ligne du titre et défilent avec la page. Aucun lien vers
 * l'abonnement ni vers le site (CLAUDE.md règle 10). Charte qualité en vigueur signée d'abord
 * (ADR 0109), comme sur le site.
 */
export default function ProLayout() {
  const { space, role } = useSession();
  const { requests, messages } = useUnread();
  const tabBarOptions = useTabBarOptions();
  const [actions, setActions] = useState(false);
  const [menu, setMenu] = useState(false);
  const openMenu = useCallback(() => setMenu(true), []);
  const [charter, setCharter] = useState<"a_verifier" | "a_signer" | "ok">("a_verifier");
  useEffect(() => {
    if (space !== "artisan") return;
    let active = true;
    charterRequired()
      .then((required) => active && setCharter(required ? "a_signer" : "ok"))
      .catch(() => active && setCharter("ok"));
    return () => {
      active = false;
    };
  }, [space]);
  // Onglets chargés d'avance pendant que l'accueil s'affiche (ADR 0192), puis de nouveau à
  // l'entrée ou à la sortie des exemples, qui vident les écrans gardés.
  const examples = useExamplesActive();
  // Place dans l'entreprise (ADR 0241) : un ouvrier n'a ni demandes ni argent.
  const shown = proTabs(useTeamPosition());
  useEffect(() => {
    if (space !== "artisan" || charter !== "ok") return;
    const timer = setTimeout(preloadArtisanTabs, 800);
    return () => clearTimeout(timer);
  }, [space, charter, examples]);
  if (space !== "artisan") return <Redirect href="/" />;
  if (charter === "a_signer") return <Redirect href="/pro-charte" />;
  // Inscription en cours (F-444) : seulement la chemise du dossier, sans onglets, comme sur le
  // site. L'espace rempli d'exemples (ADR 0184), lui, garde les siens.
  const signup = role === "artisan_en_attente" && !examples;
  const options: Record<ProTab | "nouveau", TabOptions> = {
    index: tab(fr.tabs.home, House),
    demandes: tab(fr.tabs.requests, Inbox, requests),
    nouveau: {
      title: fr.tabs.quickActions,
      tabBarButton: () => (
        <AssistantTabButton label={fr.tabs.quickActions} onPress={() => setActions(true)} />
      ),
    },
    // Un chantier commence par une demande : les nouvelles sont en tête de cet onglet.
    chantiers: tab(fr.tabs.chantiers, HardHat, shown.includes("demandes") ? 0 : requests),
    argent: tab(fr.tabs.money, Wallet),
    agenda: tab(fr.proAgenda.title, CalendarDays),
    messages: tab(fr.tabs.messages, MessageCircle, messages, fr.messages.unread),
  };
  return (
    <OpenMore.Provider value={openMenu}>
      <Tabs
        screenOptions={{
          ...tabBarOptions,
          ...(signup
            ? { tabBarStyle: { display: "none" } }
            : {
                tabBarActiveTintColor: theme.colors.ink,
              }),
        }}
        screenListeners={{ tabPress: () => haptic.select() }}
      >
        {[...shown, ...PRO_TABS.filter((tab) => !shown.includes(tab))].map((name) => (
          <Tabs.Screen
            key={name}
            name={name}
            options={{ ...options[name], href: shown.includes(name) ? undefined : null }}
          />
        ))}
        {/* Ancien onglet « Devis » : renvoie vers l'onglet Argent (ADR 0188). */}
        <Tabs.Screen name="devis" options={{ href: null }} />
      </Tabs>
      <QuickActions open={actions} onClose={() => setActions(false)} />
      <MoreSheet open={menu} onClose={() => setMenu(false)} />
    </OpenMore.Provider>
  );
}
