import { router } from "expo-router";
import { Sparkles } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { PageHead } from "@/components/pro/dossier-kit";
import { KeyArt, KeyFob, MailArt } from "@/components/scene/door-arts";
import { SceneScreen } from "@/components/scene/scene-screen";
import { fr } from "@/i18n/fr";
import { Tappable } from "@/ui/motion";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;

/**
 * Briques des écrans de compte (refonte « Nette », lot 13), d'après les maquettes validées
 * (« InscriptionClientApp », « ConnexionMobile », « MotDePasseNette ») : logo « menao » en haut,
 * grand titre (Inter Tight) et phrase, formulaire, puis le lien vers l'autre écran sous un filet.
 */

/**
 * Écran de connexion, d'inscription ou de mot de passe : la porte bleue, sa clé et le porte-clés
 * MENAO qui se balance, comme sur le site (F-228, F-355) ; dessous, grand titre, phrase facultative,
 * puis le contenu. Retour en haut à gauche, sauf `back={false}`.
 */
export function AuthScreen({
  title,
  lead,
  context,
  back = true,
  step,
  mail = false,
  proLine = false,
  children,
}: {
  title: string;
  lead?: ReactNode;
  /** Pourquoi on est là, au-dessus du titre (« Pour envoyer votre demande aux artisans »). */
  context?: string;
  back?: boolean;
  /** Étape affichée : à chaque changement, le porte-clés se balance et l'écran repart du haut. */
  step?: string;
  /** Code ou lien reçu par e-mail : la lettre sort de la fente, à la place de la clé. */
  mail?: boolean;
  /** « Vous êtes artisan ? » en bas de l'écran, comme sur le site. */
  proLine?: boolean;
  children: ReactNode;
}) {
  return (
    <SceneScreen
      logo={!mail}
      back={back}
      page={step}
      art={(box) => (mail ? <MailArt box={box} letter="out" /> : <KeyArt box={box} />)}
      hang={mail ? undefined : (box) => <KeyFob box={box} beat={step} />}
    >
      <View style={[styles.head, !mail && styles.headKey]}>
        {context ? (
          <View style={styles.context}>
            <Sparkles size={16} color={colors["primary-strong"]} />
            <Text style={styles.contextText}>{context}</Text>
          </View>
        ) : null}
        <PageHead title={title} />
        {typeof lead === "string" ? <Text style={styles.lead}>{lead}</Text> : lead}
      </View>
      {children}
      {proLine ? (
        <View style={styles.pro}>
          <Text style={styles.proText}>{fr.auth.proHere}</Text>
          <Pressable role="link" hitSlop={8} onPress={() => router.replace("/pro-inscription")}>
            <Text style={styles.link}>{fr.auth.proSignUpLink}</Text>
          </Pressable>
        </View>
      ) : null}
    </SceneScreen>
  );
}

/**
 * Lien du bas, centré sous un filet : « Déjà un compte ? Me connecter ».
 */
export function AuthSwitch({
  question,
  label,
  onPress,
  border = true,
}: {
  question?: string;
  label: string;
  onPress: () => void;
  /** Filet au-dessus (absent pour « Revenir à la connexion »). */
  border?: boolean;
}) {
  return (
    <View style={[styles.switch, border && styles.switchBorder]}>
      {question ? <Text style={styles.question}>{question}</Text> : null}
      <Pressable role="link" hitSlop={8} onPress={onPress}>
        <Text style={styles.link}>{label}</Text>
      </Pressable>
    </View>
  );
}

/** « Pas encore de compte ? » et son bouton bordé de bleu, comme sur le site (F-444). */
export function AuthOther({
  question,
  label,
  onPress,
}: {
  question: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.other}>
      <Text style={styles.proText}>{question}</Text>
      <Tappable role="link" onPress={onPress} scaleTo={0.98} style={styles.otherButton}>
        <Text style={styles.otherLabel}>{label}</Text>
      </Tappable>
    </View>
  );
}

const styles = StyleSheet.create({
  context: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  contextText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  pro: { alignItems: "center", gap: spacing(0.5), marginTop: spacing(6) },
  proText: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
  other: { gap: spacing(2.5), marginTop: spacing(2) },
  otherButton: {
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  otherLabel: { fontFamily: font.semibold, fontSize: 15, color: colors["primary-strong"] },
  head: { gap: spacing(2.5), marginBottom: spacing(1) },
  // Le porte-clés pend sur le haut de la feuille.
  headKey: { marginTop: spacing(9) },
  lead: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  switch: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    columnGap: spacing(1.5),
    rowGap: spacing(1),
  },
  switchBorder: { paddingTop: spacing(3.5), borderTopWidth: 1, borderTopColor: colors.border },
  question: { fontFamily: font.regular, fontSize: 14, color: colors.foreground },
  link: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
});
