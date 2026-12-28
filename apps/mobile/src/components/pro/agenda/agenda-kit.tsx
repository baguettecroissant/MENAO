import { AlertTriangle, Check, Clock, WifiOff } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import type { ConfirmationBadge } from "@/lib/agenda-view";
import { formatDayMonthNumeric, formatTime } from "@/lib/format";
import { theme } from "@/ui/theme";

const { colors, font } = theme;
const tb = fr.proAgenda.board;

const BADGE_ICON = {
  confirme: Check,
  a_decaler: AlertTriangle,
  en_attente: Clock,
  pas_confirme: Clock,
};

/**
 * Réponse du client au rappel de sa visite : « Confirmé » à coche verte, « À décaler » d'alerte,
 * « En attente » ou « Pas encore confirmé » discrètes.
 */
export function ConfirmationPill({ badge }: { badge: ConfirmationBadge }) {
  const Icon = BADGE_ICON[badge];
  const tone =
    badge === "confirme"
      ? { bg: colors.surface, fg: colors.foreground, icon: colors.success }
      : badge === "a_decaler"
        ? { bg: colors.warning, fg: colors.surface, icon: colors.surface }
        : { bg: colors.surface, fg: colors.label, icon: colors["muted-foreground"] };
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
      <Icon size={14} color={tone.icon} strokeWidth={2.8} />
      <Text numberOfLines={1} style={[styles.pillText, { color: tone.fg }]}>
        {tb.confirmation[badge]}
      </Text>
    </View>
  );
}

/** « Hors connexion · agenda du 20/12 à 14h05 » : heure de la dernière mise à jour. */
export function OfflineBanner({ savedAt }: { savedAt: string }) {
  const text = tb.offline.banner(
    tb.offline.when(formatDayMonthNumeric(savedAt), formatTime(savedAt)),
  );
  return (
    <View role="alert" style={styles.offline}>
      <WifiOff size={16} color={colors.surface} />
      <Text style={styles.offlineText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 14,
    flexShrink: 0,
  },
  pillText: { fontFamily: font.semibold, fontSize: 12.5 },
  offline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: colors.foreground,
  },
  offlineText: { flex: 1, fontFamily: font.semibold, fontSize: 13.5, color: colors.surface },
});
