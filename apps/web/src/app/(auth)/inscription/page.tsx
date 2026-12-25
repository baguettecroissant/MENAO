import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/auth-page";
import { OAuthButtons } from "@/components/oauth-buttons";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { continueWithProvider } from "@/lib/auth/actions";
import { oauthProviders } from "@/lib/auth/oauth";
import { sharedAs } from "@/lib/site/images";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = {
  title: `${fr.signUp.title} — MENAO`,
  description: fr.authShell.signUpIntro,
  ...sharedAs("accueil", "/inscription"),
};

const t = fr.authShell;

export default function SignUpPage() {
  return (
    <AuthPage
      title={t.signUpTitle}
      intro={t.signUpIntro}
      context={t.context.signUp}
      contextIcon="sparkles"
      panel="nouveau"
    >
      <OAuthButtons providers={oauthProviders} action={continueWithProvider} />
      <SignUpForm />
      <p className="text-center text-sm text-muted-foreground">
        {fr.signUp.haveAccount} <TextLink href="/connexion">{fr.signUp.signInLink}</TextLink>
      </p>
    </AuthPage>
  );
}
