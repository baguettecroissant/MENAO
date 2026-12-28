import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { resendArtisanCode, verifyArtisanCode } from "@/lib/artisan-signup";
import { LinkText, Notice } from "@/ui";
import { theme } from "@/ui/theme";
import { StepTitle } from "./signup-parts";

const t = fr.proSignup.code;
const { colors, font, spacing } = theme;

/** Code à 6 chiffres reçu par e-mail : confirme l'adresse sans quitter l'application. */
export function CodeStep({
  email,
  password,
  onVerified,
  onChangeEmail,
}: {
  email: string;
  /** Mot de passe tapé à l'étape « compte » (ADR 0529). */
  password: string;
  onVerified: () => void;
  onChangeEmail: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [resent, setResent] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit() {
    setPending(true);
    setError(null);
    const failure = await verifyArtisanCode(email, code, password);
    setPending(false);
    if (failure) return setError(failure);
    onVerified();
  }

  return (
    <>
      <StepTitle title={t.title} lead={t.lead(email)} />
      {/* Une case par chiffre ; le champ, invisible, est posé dessus. */}
      <View>
        <View aria-hidden style={styles.cells}>
          {Array.from({ length: 6 }, (_, i) => (
            <View
              key={i}
              style={[
                styles.cell,
                focused && i === code.length && styles.cellNext,
                error ? styles.cellError : null,
              ]}
            >
              <Text style={styles.digit}>{code[i] ?? ""}</Text>
            </View>
          ))}
        </View>
        <TextInput
          aria-label={t.label}
          value={code}
          onChangeText={(text) => setCode(text.replace(/\D/g, "").slice(0, 6))}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={6}
          caretHidden
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={styles.code}
        />
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {resent ? <Notice tone="success">{t.resent}</Notice> : null}
      <Text style={styles.hint}>{t.spam}</Text>
      <FicheButton
        label={t.submit}
        tall
        onPress={() => void submit()}
        loading={pending}
        disabled={code.length !== 6}
      />
      <View style={styles.links}>
        <LinkText
          label={t.resend}
          onPress={async () => {
            const failure = await resendArtisanCode(email);
            setError(failure);
            setResent(!failure);
          }}
        />
        <LinkText label={t.changeEmail} onPress={onChangeEmail} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  cells: { flexDirection: "row", gap: 6 },
  cell: {
    flex: 1,
    maxWidth: 58,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  cellNext: { borderWidth: 2, borderColor: colors.primary },
  cellError: { borderColor: colors.danger },
  digit: { fontFamily: font.display, fontSize: 30, color: colors.foreground },
  code: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    // Le texte tapé est dessiné par les cases.
    fontSize: 16,
    color: "transparent",
    outlineWidth: 0,
  },
  hint: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  links: { flexDirection: "row", flexWrap: "wrap", gap: spacing(6) },
});
