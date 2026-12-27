import { emailCodeSchema, emailStepSchema, signInSchema } from "@menao/validation";
import { router } from "expo-router";
import { ArrowRight, KeyRound, Mail } from "lucide-react-native";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { AuthOther, AuthScreen } from "@/components/auth-kit";
import { OAuthButtons } from "@/components/oauth-buttons";
import { PasswordField } from "@/components/password-field";
import { FicheButton } from "@/components/pro/fiche-kit";
import { ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { continueAfterSignIn } from "@/lib/after-sign-in";
import { sendSignInCode, signIn, verifySignInCode } from "@/lib/auth";
import { isConfigured } from "@/lib/env";
import { closeAuth } from "@/lib/navigation";
import { resumePendingRequest, sendScreenParams } from "@/lib/requests";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const a = fr.auth;
const { colors, font, radius, spacing } = theme;

type Step = "email" | "password" | "code";

/**
 * Connexion en deux temps (lot 100, F-244), comme le site depuis F-228 : Apple et Google, puis
 * l'adresse e-mail seule ; ensuite le mot de passe (avec l'œil), ou un code à 6 chiffres reçu par
 * e-mail. On ne dit jamais si un compte existe pour l'adresse. Ouverte par-dessus l'écran d'où
 * l'on vient : on y revient une fois connecté. Une demande commencée sans compte (lien de
 * confirmation reçu par e-mail) reprend à l'écran d'envoi.
 */
export default function SignInScreen() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [failure, setFailure] = useState<string | null>(isConfigured ? null : fr.errors.config);
  const [info, setInfo] = useState<string | null>(null);
  const [pending, setPending] = useState<"submit" | "code" | null>(null);

  function go(next: Step) {
    setStep(next);
    setFieldError(undefined);
    setFailure(null);
    setInfo(null);
  }

  async function signedIn() {
    const resumed = await resumePendingRequest();
    if (resumed) {
      router.replace({
        pathname: "/projet/[id]/envoyer",
        params: sendScreenParams(resumed.projectId, resumed.artisanIds, resumed.lots),
      });
    } else {
      closeAuth();
    }
  }

  function submitEmail() {
    const parsed = emailStepSchema.safeParse({ email });
    if (!parsed.success) return setFieldError(parsed.error.issues[0]?.message);
    setEmail(parsed.data.email);
    go("password");
  }

  async function submitPassword() {
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) return setFieldError(parsed.error.issues[0]?.message);
    setFieldError(undefined);
    setFailure(null);
    setPending("submit");
    const { error } = await signIn(parsed.data);
    if (error) {
      setPending(null);
      return setFailure(error);
    }
    await signedIn();
    setPending(null);
  }

  async function requestCode(again = false) {
    setFailure(null);
    setPending("code");
    const error = await sendSignInCode(email);
    setPending(null);
    if (error) return setFailure(error);
    setCode("");
    if (again) setInfo(a.codeResent);
    else go("code");
  }

  async function submitCode() {
    const parsed = emailCodeSchema.safeParse({ email, code });
    if (!parsed.success) return setFieldError(parsed.error.issues[0]?.message);
    setFieldError(undefined);
    setFailure(null);
    setPending("submit");
    const error = await verifySignInCode(email, parsed.data.code);
    if (error) {
      setPending(null);
      return setFailure(error);
    }
    await signedIn();
    setPending(null);
  }

  const notices = (
    <>
      {failure ? <Notice tone="error">{failure}</Notice> : null}
      {info ? <Notice tone="success">{info}</Notice> : null}
    </>
  );

  if (step === "email") {
    return (
      <AuthScreen step={step} title={a.signInTitle} lead={a.signInText} proLine>
        <OAuthButtons
          onSignedIn={(isPending) =>
            isPending ? router.replace("/finaliser-compte") : continueAfterSignIn()
          }
        />
        <View style={styles.form}>
          {notices}
          <ToolField
            label={a.email}
            placeholder={a.emailPlaceholder}
            value={email}
            onChangeText={setEmail}
            error={fieldError}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={submitEmail}
          />
          <FicheButton
            label={a.continue}
            after={ArrowRight}
            onPress={submitEmail}
            tall
            disabled={!isConfigured}
          />
        </View>
        <AuthOther
          question={a.noAccount}
          label={a.createAccount}
          onPress={() => router.replace("/inscription")}
        />
      </AuthScreen>
    );
  }

  const emailChip = (
    <View style={styles.chip}>
      <Mail size={18} color={colors["muted-foreground"]} />
      <Text style={styles.chipText} numberOfLines={1}>
        {email}
      </Text>
      <Pressable role="button" hitSlop={10} onPress={() => go("email")}>
        <Text style={styles.chipLink}>{a.editEmail}</Text>
      </Pressable>
    </View>
  );

  if (step === "code") {
    return (
      <AuthScreen step={step} mail title={a.codeTitle} lead={a.codeText(email)}>
        <View style={styles.form}>
          {emailChip}
          {notices}
          <ToolField
            label={a.codeLabel}
            value={code}
            onChangeText={setCode}
            error={fieldError}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={7}
            returnKeyType="go"
            onSubmitEditing={submitCode}
          />
          <FicheButton
            label={a.codeSubmit}
            onPress={submitCode}
            tall
            loading={pending === "submit"}
          />
          <View style={styles.links}>
            <Pressable role="button" hitSlop={8} onPress={() => requestCode(true)}>
              <Text style={styles.link}>{a.codeResend}</Text>
            </Pressable>
            <Pressable role="button" hitSlop={8} onPress={() => go("password")}>
              <Text style={styles.link}>{a.codeUsePassword}</Text>
            </Pressable>
          </View>
        </View>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen step={step} title={a.passwordTitle} lead={a.passwordText}>
      <View style={styles.form}>
        {emailChip}
        {notices}
        <PasswordField
          label={a.password}
          labelRight={
            <Pressable role="link" hitSlop={8} onPress={() => router.push("/mot-de-passe-oublie")}>
              <Text style={styles.forgot}>{a.forgotPassword}</Text>
            </Pressable>
          }
          value={password}
          onChangeText={setPassword}
          error={fieldError}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submitPassword}
          autoFocus
        />
        <FicheButton
          label={a.signIn}
          onPress={submitPassword}
          tall
          loading={pending === "submit"}
        />
        <View style={styles.or}>
          <View style={styles.rule} />
          <Text style={styles.orText}>{a.or}</Text>
          <View style={styles.rule} />
        </View>
        <FicheButton
          label={a.sendCode}
          icon={Mail}
          variant="secondary"
          onPress={() => requestCode()}
          tall
          loading={pending === "code"}
        />
        {Platform.OS === "ios" ? (
          <View style={styles.hint}>
            <KeyRound size={18} color={colors["primary-strong"]} />
            <Text style={styles.hintText}>{a.keychainHint}</Text>
          </View>
        ) : null}
      </View>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing(3.5) },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    minHeight: 48,
    paddingHorizontal: spacing(3.5),
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipText: { flex: 1, fontFamily: font.regular, fontSize: 15, color: colors.foreground },
  chipLink: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  forgot: { fontFamily: font.semibold, fontSize: 13, color: colors["primary-strong"] },
  or: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  rule: { flex: 1, height: 1, backgroundColor: colors.border },
  orText: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  hint: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingVertical: spacing(3),
    paddingHorizontal: spacing(3.5),
    borderRadius: 14,
    backgroundColor: colors["primary-soft"],
  },
  hintText: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors["primary-strong"],
  },
  links: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing(3),
  },
  link: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
});
