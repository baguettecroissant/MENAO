import { router, useFocusEffect } from "expo-router";
import { Bell, MessageCircle, type LucideIcon } from "lucide-react-native";
import { useCallback, useContext } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AvatarImage } from "@/components/avatar";
import { LinearFill } from "@/components/client-space-kit";
import { fr } from "@/i18n/fr";
import { loadProMenu } from "@/lib/pro-menu";
import { proTabs } from "@/lib/pro-tabs";
import { useProfileSummary } from "@/lib/profile-summary";
import { useTeamPosition } from "@/lib/team";
import { useUnread } from "@/lib/unread";
import { useFocusData } from "@/lib/use-focus-data";
import { theme } from "@/ui/theme";
import { OpenMore } from "@/ui/top-edge";

const { colors, font, radius } = theme;

function TitleButton({
  icon: Icon,
  label,
  count,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  count: number;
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
 * À droite du titre des onglets de l'artisan (F-456) : les messages, la cloche et le rond du
 * compte, qui ouvre ce qui n'est pas dans la barre du bas. La ligne défile avec la page.
 */
export function TitleActions() {
  const { notifications, messages, refresh } = useUnread();
  const profile = useProfileSummary();
  const [menu] = useFocusData(loadProMenu, undefined, "tab:menu");
  const openMore = useContext(OpenMore);
  const tabs = proTabs(useTeamPosition());
  useFocusEffect(useCallback(() => refresh(), [refresh]));
  const waiting = menu ? menu.badges.secretary + menu.badges.reviews + menu.badges.company : 0;
  return (
    <View style={styles.row}>
      {/* L'ouvrier a ses messages dans la barre du bas. */}
      {tabs.includes("messages") ? null : (
        <TitleButton
          icon={MessageCircle}
          label={
            messages > 0 ? `${fr.tabs.messages}, ${fr.messages.unread(messages)}` : fr.tabs.messages
          }
          count={messages}
          onPress={() => router.push("/pro-messages")}
        />
      )}
      <TitleButton
        icon={Bell}
        label={fr.notificationCenter.bell(notifications)}
        count={notifications}
        onPress={() => router.push("/notifications")}
      />
      <Pressable
        role="button"
        aria-label={fr.proMe.menu}
        hitSlop={4}
        onPress={() => openMore?.()}
        style={({ pressed }) => [styles.round, pressed && styles.pressed]}
      >
        <View style={styles.avatar}>
          {profile?.avatarUrl ? (
            <AvatarImage uri={profile.avatarUrl} style={styles.avatarImage} />
          ) : (
            <>
              <LinearFill
                stops={[
                  [0, "#dfe6ff"],
                  [1, "#a9baff"],
                ]}
              />
              <Text allowFontScaling={false} style={styles.initials}>
                {profile?.initials ?? ""}
              </Text>
            </>
          )}
        </View>
        {waiting > 0 ? <View style={styles.dot} /> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", marginRight: -2 },
  button: { width: 42, height: 44, alignItems: "center", justifyContent: "center" },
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
  round: { width: 44, height: 44, marginLeft: 4, alignItems: "flex-end", justifyContent: "center" },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: 38, height: 38 },
  initials: { fontFamily: font.semibold, fontSize: 14, color: colors.ink },
  dot: {
    position: "absolute",
    top: 2,
    right: -1,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: "#faf7ef",
    backgroundColor: colors.primary,
  },
});
