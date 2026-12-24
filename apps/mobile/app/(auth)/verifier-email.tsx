import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { AuthScreen } from "@/components/auth-kit";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { closeAuth } from "@/lib/navigation";
import { theme } from "@/ui/theme";

const { spacing } = theme;

/**
 * Après l'inscription : le lien de confirmation s'ouvre sur le site, puis on se connecte ici.
 * Nouvelle identité (F-355) : la lettre sort de la fente de la porte, boutons pleine largeur.
 */
export default function CheckEmail() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return (
    <AuthScreen
      back={false}
      mail
      title={fr.auth.checkEmailTitle}
      lead={fr.auth.checkEmailText(email ?? "")}
    >
      <View style={styles.actions}>
        <FicheButton
          label={fr.auth.backToSignIn}
          tall
          onPress={() => router.replace("/connexion")}
        />
        <FicheButton
          label={fr.auth.continueBrowsing}
          variant="secondary"
          tall
          onPress={closeAuth}
        />
      </View>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  actions: { gap: spacing(2.5), marginTop: spacing(2) },
});
