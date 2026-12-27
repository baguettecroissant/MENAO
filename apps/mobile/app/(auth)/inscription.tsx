import { router } from "expo-router";
import { AuthScreen, AuthSwitch } from "@/components/auth-kit";
import { OAuthButtons } from "@/components/oauth-buttons";
import { QuickSignUpForm } from "@/components/sign-up-form";
import { fr } from "@/i18n/fr";
import { continueAfterSignIn } from "@/lib/after-sign-in";
import { signUpParticulier } from "@/lib/auth";
import { siteLinks } from "@/lib/env";

/**
 * Inscription d'un particulier, comme sur le site : avec Google ou Apple (ADR 0108), ou par
 * e-mail. Les artisans ont leur propre parcours (ADR 0113). Refonte « Nette » (lot 13) : logo,
 * grand titre, lien artisan sous le titre, « Déjà un compte ? » en bas. Inscription allégée
 * (lot 100, F-244) : prénom, e-mail et mot de passe ; nom et téléphone à la première demande.
 */
export default function SignUp() {
  return (
    <AuthScreen
      title={fr.auth.signUpTitle}
      lead={fr.auth.signUpIntro}
      context={fr.auth.signUpContext}
    >
      <OAuthButtons
        onSignedIn={(pending) =>
          pending ? router.replace("/finaliser-compte") : continueAfterSignIn()
        }
      />
      <QuickSignUpForm
        submitLabel={fr.auth.signUp}
        onSubmit={async (input) => {
          const error = await signUpParticulier(input, siteLinks.emailConfirmed);
          if (!error)
            router.replace({ pathname: "/verifier-email", params: { email: input.email } });
          return error;
        }}
      />
      <AuthSwitch
        question={fr.auth.haveAccount}
        label={fr.auth.signIn}
        onPress={() => router.replace("/connexion")}
      />
      <AuthSwitch
        question={fr.auth.proQuestion}
        label={fr.auth.proSignUpLink}
        onPress={() => router.replace("/pro-inscription")}
        border={false}
      />
    </AuthScreen>
  );
}
