import { router } from "expo-router";
import { ReceiptEuro } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const t = fr.proVat.banner;
const { colors, font, radius, spacing } = theme;

/**
 * « Confirmez votre TVA » (lot 118, F-311, ADR 0502), en tête de l'onglet Argent tant que le régime
 * de TVA n'est pas confirmé, pour le responsable de l'entreprise. Discret et jamais bloquant ;
 * mène à l'écran « Ma TVA ».
 */
export function VatBanner() {
  return (
    <View role="status" style={styles.banner}>
      <View style={styles.head}>
        <ReceiptEuro size={20} color={colors["primary-strong"]} />
        <View style={styles.texts}>
          <Text style={styles.title}>{t.title}</Text>
          <Text style={styles.text}>{t.text}</Text>
        </View>
      </View>
      <FicheButton label={t.action} onPress={() => router.push("/pro-tva")} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors["primary-soft"],
    backgroundColor: colors["primary-softer"],
  },
  head: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2.5) },
  texts: { flex: 1, gap: 2 },
  title: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  text: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.label },
});
