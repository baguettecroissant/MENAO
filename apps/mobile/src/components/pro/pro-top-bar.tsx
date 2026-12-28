import { router } from "expo-router";
import { Bell, Menu, MessageCircle, type LucideIcon } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LogoMark, LogoWordmark } from "@/components/logo";
import { AgentBell } from "@/components/pro/agent/agent-bell";
import { fr } from "@/i18n/fr";
import { useUnread } from "@/lib/unread";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;

/** Icône de la barre, avec sa pastille. */
function BarButton({
  icon: Icon,
  label,
  count = 0,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  count?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="link"
      aria-label={label}
      hitSlop={2}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Icon size={24} color={colors.foreground} />
      {count > 0 ? (
        <View style={styles.badge}>
          <Text allowFontScaling={false} style={styles.badgeText}>
            {count > 9 ? "9+" : count}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Barre du haut des onglets de l'artisan, la même que sur le site au téléphone (F-455, ADR 0616) :
 * le menu, le logo, Manon, les messages et les notifications. Elle reste en place quand la page
 * défile. Le menu ouvre « Moi » : fiche, entreprise, secrétaire, réglages.
 */
export function ProTopBar() {
  const insets = useSafeAreaInsets();
  const { notifications, messages } = useUnread();
  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      <View style={styles.row}>
        <BarButton icon={Menu} label={fr.proMe.menu} onPress={() => router.push("/compte")} />
        <View role="img" aria-label={fr.brand} style={styles.logo}>
          <LogoMark size={27} />
          <LogoWordmark height={18} color={colors.foreground} />
        </View>
        <AgentBell />
        <BarButton
          icon={MessageCircle}
          label={
            messages > 0 ? `${fr.tabs.messages}, ${fr.messages.unread(messages)}` : fr.tabs.messages
          }
          count={messages}
          onPress={() => router.push("/pro-messages")}
        />
        <BarButton
          icon={Bell}
          label={fr.notificationCenter.bell(notifications)}
          count={notifications}
          onPress={() => router.push("/notifications")}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.paper,
  },
  row: {
    height: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1),
    paddingHorizontal: spacing(2),
  },
  logo: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing(2) },
  button: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
  badge: {
    position: "absolute",
    top: 2,
    right: 0,
    minWidth: 19,
    height: 19,
    paddingHorizontal: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontFamily: font.bold, fontSize: 11.5, color: colors["primary-foreground"] },
});
