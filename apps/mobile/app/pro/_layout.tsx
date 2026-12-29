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
import { useEffect, useState, type ComponentProps } from "react";
import { CenterTabButton } from "@/components/center-tab-button";
import { QuickActions } from "@/components/pro/quick-actions";
import { ProMenuDrawer } from "@/components/pro/pro-menu";
import { ProTopBar } from "@/components/pro/pro-top-bar";
import { useTabBarOptions } from "@/components/tab-bar";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { charterRequired } from "@/lib/charter";
import { useExamplesActive } from "@/lib/examples";
import { preloadArtisanTabs } from "@/lib/preload";
import { PRO_TABS, proTabs, type ProTab } from "@/lib/pro-tabs";
import { useSession } from "@/lib/session";
import { useUnread } from "@/lib/unread";
import { theme } from "@/ui/theme";
import { UnderTopBar } from "@/ui/top-edge";
import { useTeamPosition } from "@/lib/team";

type TabOptions = Extract<ComponentProps<typeof Tabs.Screen>["options"], { title?: string }>;

const tab = (title: string, Icon: LucideIcon): TabOptions => ({
  title,
  tabBarIcon: ({ color, size }) => <Icon color={color} size={size} />,
});

/**
 * Espace artisan (F-16, ADR 0084, 0130 puis 0188) : accueil « À faire maintenant », demandes (72 h
 * pour répondre, avec leur pastille), (+) actions rapides, chantiers, argent (devis, factures,
 * dépenses) ; sans l'argent, l'agenda puis les messages prennent la place (`proTabs`). La barre du haut, fixe, porte le menu, Manon, les messages et la cloche, comme sur le
 * site au téléphone (F-455, ADR 0616). L'agenda s'ouvre depuis l'accueil et le menu. Aucun lien vers l'abonnement ni vers le site (CLAUDE.md règle 10). Charte qualité en vigueur signée
 * d'abord (ADR 0109), comme sur le site.
 */
export default function ProLayout() {
  const { space, role } = useSession();
  const { requests } = useUnread();
  const tabBarOptions = useTabBarOptions();
  const [actions, setActions] = useState(false);
  const [menu, setMenu] = useState(false);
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
    demandes: {
      ...tab(fr.tabs.requests, Inbox),
      tabBarBadge: requests > 0 ? requests : undefined,
      tabBarBadgeStyle: { backgroundColor: theme.colors.primary, fontSize: 11 },
      tabBarAccessibilityLabel:
        requests > 0 ? `${fr.tabs.requests}, ${fr.tabs.requestsBadge(requests)}` : undefined,
    },
    nouveau: {
      title: fr.tabs.quickActions,
      tabBarButton: () => (
        <CenterTabButton label={fr.tabs.quickActions} onPress={() => setActions(true)} />
      ),
    },
    chantiers: tab(fr.tabs.chantiers, HardHat),
    argent: tab(fr.tabs.money, Wallet),
    agenda: tab(fr.proAgenda.title, CalendarDays),
    messages: tab(fr.tabs.messages, MessageCircle),
  };
  return (
    <UnderTopBar.Provider value={!signup}>
      <Tabs
        screenOptions={{
          ...tabBarOptions,
          ...(signup
            ? { tabBarStyle: { display: "none" } }
            : {
                headerShown: true,
                header: () => <ProTopBar onMenu={() => setMenu(true)} />,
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
      <ProMenuDrawer open={menu} onClose={() => setMenu(false)} />
    </UnderTopBar.Provider>
  );
}
