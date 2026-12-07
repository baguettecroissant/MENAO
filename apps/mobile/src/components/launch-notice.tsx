import { Clock } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { FicheCard } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const t = fr.launch;
const { colors, font, spacing } = theme;

/** Compte de paiement fermé jusqu'au lancement (ADR 0387). */
export function PaymentsSoonCard() {
  return (
    <FicheCard padding={4.5} gap={2}>
      <View style={styles.row}>
        <View style={styles.iconSmall}>
          <Clock size={20} color={colors["primary-strong"]} />
        </View>
        <View style={styles.rowText}>
          <Text role="heading" style={styles.cardTitle}>
            {t.paymentsTitle}
          </Text>
          <Text style={styles.cardText}>{t.paymentsText}</Text>
        </View>
      </View>
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing(3.5) },
  iconSmall: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  rowText: { flex: 1, gap: spacing(1) },
  cardTitle: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  cardText: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
});
