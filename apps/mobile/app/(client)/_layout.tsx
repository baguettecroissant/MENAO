import { Redirect, Tabs } from "expo-router";
import { FileText, House, MessageCircle, UserRound, Users } from "lucide-react-native";
import { useTabBarOptions } from "@/components/tab-bar";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { useSession } from "@/lib/session";
import { useUnread } from "@/lib/unread";
import { theme } from "@/ui/theme";

/**
 * Espace client, ouvert sans compte (ADR 0055). Espace « vivant » du lot 96 (F-237, ADR 0435) :
 * Accueil (chantiers et demandes compris), Messages, Documents, Artisans, Compte. L'ancien onglet
 * « Chantiers » et la loupe centrale restent des routes, cachées de la barre (liens, notifications).
 * Un artisan ou un membre de l'équipe qui se connecte est renvoyé vers son espace.
 */
export default function ClientLayout() {
  const { space } = useSession();
  const { messages } = useUnread();
  const tabBarOptions = useTabBarOptions();
  if (space === "artisan") return <Redirect href="/pro" />;
  if (space === "equipe") return <Redirect href="/equipe" />;
  return (
    <Tabs screenOptions={tabBarOptions} screenListeners={{ tabPress: () => haptic.select() }}>
      <Tabs.Screen
        name="accueil"
        options={{
          title: fr.tabs.home,
          tabBarIcon: ({ color, size }) => <House color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: fr.tabs.messages,
          tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size} />,
          // Messages non lus (F-40), comme la pastille de « Mon espace » sur le site.
          tabBarBadge: messages > 0 ? messages : undefined,
          tabBarBadgeStyle: { backgroundColor: theme.colors.primary, fontSize: 11 },
          tabBarAccessibilityLabel:
            messages > 0 ? `${fr.tabs.messages}, ${fr.messages.unread(messages)}` : undefined,
        }}
      />
      <Tabs.Screen
        name="documents"
        options={{
          title: fr.tabs.documents,
          tabBarIcon: ({ color, size }) => <FileText color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="artisans"
        options={{
          title: fr.tabs.artisans,
          tabBarIcon: ({ color, size }) => <Users color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="mon-compte"
        options={{
          title: fr.tabs.account,
          tabBarIcon: ({ color, size }) => <UserRound color={color} size={size} />,
        }}
      />
      {/* Ancien onglet « Mes chantiers », fusionné dans l'accueil (F-237). */}
      <Tabs.Screen name="chantiers" options={{ href: null }} />
      {/* Ancienne loupe centrale : la saisie s'ouvre depuis l'accueil. */}
      <Tabs.Screen name="nouvelle-recherche" options={{ href: null }} />
    </Tabs>
  );
}
