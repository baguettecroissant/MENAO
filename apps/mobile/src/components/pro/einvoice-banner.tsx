import { router } from "expo-router";
import { Plug } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const t = fr.proCompanyPage.einvoice.banner;
const { colors, font, radius, spacing } = theme;

/**
 * « Recevez vos factures fournisseurs dans MENAO » (lot 120, décision 8, ADR 0504), en tête de
 * l'onglet Argent quand la facture électronique est ouverte et que l'entreprise n'est pas reliée,
 * pour le responsable. Comme le bandeau de la TVA : discret, jamais bloquant ; mène à Mon entreprise.
 */
export function EInvoiceBanner() {
  return (
    <View role="status" style={styles.banner}>
      <View style={styles.head}>
        <Plug size={20} color="#7c3aed" />
        <View style={styles.texts}>
          <Text style={styles.title}>{t.title}</Text>
          <Text style={styles.text}>{t.text}</Text>
        </View>
      </View>
      <FicheButton label={t.action} onPress={() => router.push("/pro-mon-entreprise")} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: "#c4b5fd",
    backgroundColor: "#f5f3ff",
  },
  head: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2.5) },
  texts: { flex: 1, gap: 2 },
  title: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  text: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.label },
});
