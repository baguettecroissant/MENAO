import type { RequestDetail } from "@menao/validation";
import { Flag } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { TAG_TONES, type FicheTone } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const t = fr.proRequestReport;
const { font, spacing } = theme;

type Report = NonNullable<RequestDetail["signalement"]>;

const TONES: Record<Report["statut"], FicheTone> = {
  en_verification: "warning",
  confirme: "success",
  refuse: "neutral",
};

/**
 * État d'un signalement (lot 117, ADR 0501), à la place du lien « Signaler cette demande » : en
 * vérification, « Ne compte pas » (retenu d'office sans réponse de l'équipe sous 48 heures) ou
 * non retenu.
 */
export function RequestReportState({ report }: { report: Report }) {
  const color = TAG_TONES[TONES[report.statut]].fg;
  const text =
    report.statut === "confirme" && report.auto
      ? `${t.status.confirme} · ${t.auto}`
      : t.status[report.statut];
  return (
    <View role="status" style={styles.row}>
      <Flag size={16} color={color} style={styles.icon} />
      <Text style={[styles.text, { color }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    minHeight: 32,
  },
  icon: { flexShrink: 0 },
  text: { flexShrink: 1, fontFamily: font.semibold, fontSize: 14 },
});
