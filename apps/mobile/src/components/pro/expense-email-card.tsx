import { Mail } from "lucide-react-native";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const b = fr.proExpenses.inbox;
const { colors, font, spacing } = theme;

/**
 * Adresse e-mail de transfert des factures (F-304, ADR 0497), comme le bloc « Ou transférez-les
 * par e-mail » du site (maquette P115Boite) : une adresse par entreprise, à donner à ses
 * fournisseurs ou pour transférer ses factures ; ce qui y arrive attend dans « À vérifier ».
 * L'adresse se sélectionne ; le bouton ouvre la feuille de partage du téléphone, qui propose
 * « Copier » (l'appli n'a pas de bibliothèque de presse-papiers). Affichée seulement quand la
 * réception est en service et pour le patron (adresse null sinon).
 */
export function ExpenseEmailCard({ address }: { address: string }) {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.tile}>
          <Mail size={20} color={colors["primary-strong"]} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.title}>{b.emailTitle}</Text>
          {/* Coupée devant l'arobase plutôt qu'au milieu d'un mot ; copiée par le bouton. */}
          <Text style={styles.address} aria-label={address}>
            {address.replace("@", "\u200b@")}
          </Text>
        </View>
      </View>
      <Pressable
        role="button"
        hitSlop={8}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        onPress={() => {
          Share.share({ message: address }).catch(() => undefined);
        }}
      >
        <Text style={styles.buttonText}>{b.emailCopy}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing(3),
    padding: spacing(3.5),
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  texts: { flex: 1, gap: 2 },
  title: { fontFamily: font.bold, fontSize: 14.5, color: colors.foreground },
  address: {
    fontFamily: font.medium,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors["primary-strong"],
  },
  button: {
    alignSelf: "flex-start",
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: spacing(4),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.6 },
  buttonText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
});
