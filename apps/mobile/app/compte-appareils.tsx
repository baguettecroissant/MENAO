import { deviceLabel } from "@menao/core";
import { Laptop, Smartphone, Tablet } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { ActionScreen } from "@/components/pro/action-kit";
import { FicheButton, FicheCard } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import {
  loadSessions,
  revokeSession,
  signOutOtherDevices,
  type AccountSession,
} from "@/lib/account";
import { formatAgo } from "@/lib/format";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.account.devices;
const { colors, font, radius, spacing } = theme;
const ICONS = { phone: Smartphone, tablet: Tablet, computer: Laptop } as const;

/**
 * « Appareils connectés » (F-322, ADR 0508), comme sur le site : où le compte est ouvert, et
 * fermer un autre appareil ou tous les autres. Cet appareil se ferme par « Me déconnecter ».
 */
export default function AccountDevicesScreen() {
  const [loaded, reload] = useFocusData(loadSessions);
  const [removed, setRemoved] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sessions = (loaded ?? []).filter((session) => !removed.includes(session.id));
  const others = sessions.filter((session) => !session.current);

  async function revoke(session: AccountSession) {
    setBusy(session.id);
    setError(null);
    const failed = await revokeSession(session.id);
    setBusy(null);
    if (failed) return setError(failed);
    setRemoved((ids) => [...ids, session.id]);
    toast.success(t.revoked);
  }

  async function revokeOthers() {
    setBusy("others");
    setError(null);
    const failed = await signOutOtherDevices();
    setBusy(null);
    if (failed) return setError(failed);
    setRemoved((ids) => [...ids, ...others.map((session) => session.id)]);
    toast.success(t.othersRevoked);
  }

  return (
    <ActionScreen title={t.title} onRefresh={reload}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {loaded === null ? (
        <Notice tone="error">{fr.errors.generic}</Notice>
      ) : loaded === undefined ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <FicheCard padding={0} gap={0}>
          {sessions.map((session, index) => {
            const label = deviceLabel(session.user_agent);
            const Icon = ICONS[label.kind];
            const name = [label.device, label.client].filter(Boolean).join(" · ") || t.unknown;
            return (
              <View key={session.id} style={[styles.row, index > 0 && styles.border]}>
                <View style={styles.icon}>
                  <Icon size={18} color={colors.label} />
                </View>
                <View style={styles.text}>
                  <Text style={styles.name}>{name}</Text>
                  <Text style={styles.meta}>{t.lastActive(formatAgo(session.last_active_at))}</Text>
                </View>
                {session.current ? (
                  <Text style={styles.current}>{t.current}</Text>
                ) : (
                  <Pressable
                    role="button"
                    aria-label={`${t.signOut} : ${name}`}
                    disabled={busy !== null}
                    hitSlop={8}
                    onPress={() => revoke(session)}
                  >
                    {busy === session.id ? (
                      <ActivityIndicator color={colors.primary} />
                    ) : (
                      <Text style={styles.action}>{t.signOut}</Text>
                    )}
                  </Pressable>
                )}
              </View>
            );
          })}
        </FicheCard>
      )}
      {others.length > 0 ? (
        <FicheButton
          label={t.signOutOthers}
          variant="secondary"
          onPress={revokeOthers}
          loading={busy === "others"}
          disabled={busy !== null}
        />
      ) : null}
      <Text style={styles.hint}>{t.hint}</Text>
    </ActionScreen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.input,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  text: { flex: 1, gap: 2 },
  name: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  meta: { fontFamily: font.regular, fontSize: 13, color: colors.label },
  current: { fontFamily: font.semibold, fontSize: 12.5, color: colors.success },
  action: { fontFamily: font.semibold, fontSize: 14, color: colors.primary },
  hint: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
});
