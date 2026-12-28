import { StyleSheet, Text, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const t = fr.installments;
const { colors, font, spacing } = theme;

/** Paiement choisi, pendant l'ouverture de la page de Stripe : une fois, ou plusieurs avec Alma. */
export type PayMode = "une" | "fois";

/**
 * « Payer en 2, 3 ou 4 fois » (F-447, ADR 0609), sous « Payer … », comme sur le site : ouvre la page de paiement avec Alma seul.
 * TODO(legal) : crédit à la consommation ; textes et mention à faire valider avant d'activer Alma.
 */
export function InstallmentsPay({
  onPress,
  pending,
}: {
  onPress: () => void;
  pending: PayMode | null;
}) {
  return (
    <View style={styles.box}>
      <FicheButton
        label={t.pay}
        onPress={onPress}
        variant="secondary"
        tall
        loading={pending === "fois"}
        disabled={pending === "une"}
      />
      <Text style={styles.hint}>
        {t.payHint} <Text style={styles.notice}>{t.creditNotice}</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing(2) },
  hint: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
  notice: { fontFamily: font.semibold, color: colors.label },
});
