import { AlertTriangle, Check, Clock, WifiOff } from "lucide-react-native";
import { useId } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Defs, Line, Pattern, Rect } from "react-native-svg";
import { fr } from "@/i18n/fr";
import type { ConfirmationBadge } from "@/lib/agenda-view";
import { formatDayMonthNumeric, formatTime } from "@/lib/format";
import { theme } from "@/ui/theme";
import { LEGEND, LOOKS, blockBorder, type Look } from "./look";

const { colors, font } = theme;
const tb = fr.proAgenda.board;

/** Hachures en diagonale (occupé du téléphone), sous le contenu du bloc. */
export function Stripes({ look }: { look: Look }) {
  const id = `hachures-${useId().replace(/:/g, "")}`;
  if (!look.stripe) return null;
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <Pattern
          id={id}
          patternUnits="userSpaceOnUse"
          width={8}
          height={8}
          patternTransform="rotate(45)"
        >
          <Rect width={8} height={8} fill={look.bg} />
          <Line x1={0} y1={0} x2={0} y2={8} stroke={look.stripe} strokeWidth={4} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

const BADGE_ICON = {
  confirme: Check,
  a_decaler: AlertTriangle,
  en_attente: Clock,
  pas_confirme: Clock,
};

/**
 * Pastille de confirmation d'une visite : « Confirmé » blanche à coche verte, « À décaler »
 * d'alerte, « En attente » ou « Pas encore confirmé » discrètes. `compact` : l'icône seule.
 */
export function ConfirmationPill({
  badge,
  compact = false,
}: {
  badge: ConfirmationBadge;
  compact?: boolean;
}) {
  const Icon = BADGE_ICON[badge];
  const tone =
    badge === "confirme"
      ? { bg: colors.surface, fg: colors.foreground, icon: colors.success }
      : badge === "a_decaler"
        ? { bg: colors.warning, fg: colors.surface, icon: colors.surface }
        : { bg: colors.surface, fg: colors.label, icon: colors["muted-foreground"] };
  return (
    <View
      aria-label={tb.confirmation[badge]}
      style={[styles.pill, compact && styles.pillCompact, { backgroundColor: tone.bg }]}
    >
      <Icon size={compact ? 11 : 12} color={tone.icon} strokeWidth={3} />
      {compact ? null : (
        <Text numberOfLines={1} style={[styles.pillText, { color: tone.fg }]}>
          {tb.confirmation[badge]}
        </Text>
      )}
    </View>
  );
}

/** Légende des couleurs : pastille, icône et nom de chaque type (lue d'un bloc par le lecteur). */
export function AgendaLegend() {
  const label = `${tb.legend.title} : ${LEGEND.map((k) => tb.legend.items[k]).join(", ")}`;
  return (
    <View accessible aria-label={label} style={styles.legend}>
      {LEGEND.map((k) => {
        const look = LOOKS[k];
        const Icon = look.icon;
        return (
          <View key={k} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: look.bg }, blockBorder(look)]}>
              <Stripes look={look} />
              <Icon size={11} color={look.fg} strokeWidth={2.6} />
            </View>
            <Text style={styles.legendText}>{tb.legend.items[k]}</Text>
          </View>
        );
      })}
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
    gap: 3,
    height: 18,
    paddingHorizontal: 6,
    borderRadius: 9,
    flexShrink: 0,
  },
  pillCompact: { width: 18, paddingHorizontal: 0, justifyContent: "center" },
  pillText: { fontFamily: font.bold, fontSize: 10.5 },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  swatch: {
    width: 22,
    height: 18,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  legendText: { fontFamily: font.semibold, fontSize: 12.5, color: colors.label },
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
