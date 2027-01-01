import type { Metadata } from "next";
import { safeRedirectPath } from "@menao/validation";
import { AuthPage } from "@/components/auth/auth-page";
import { ForgetSavedReads } from "@/components/auth/sign-out-form";
import { OAuthButtons } from "@/components/oauth-buttons";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { continueWithProvider } from "@/lib/auth/actions";
import { authAudience } from "@/lib/auth/context";
import { oauthProviders } from "@/lib/auth/oauth";
import { sharedAs } from "@/lib/site/images";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = {
  title: `${fr.signIn.title} — MENAO`,
  description: fr.authShell.signInIntro.client,
  ...sharedAs("connexion", "/connexion"),
};

const t = fr.authShell;

export default async function SignInPage({ searchParams }: PageProps<"/connexion">) {
  const params = await searchParams;
  // Sans ?next=, la page d'accueil dépend du rôle (choisie après connexion).
  const next = params.next ? safeRedirectPath(params.next) : "";
  const audience = authAudience(next);
  const pro = audience === "pro";
  return (
    <AuthPage panel={pro ? "pro" : "client"} proLine={!pro}>
      <ForgetSavedReads />
      <SignInForm
        next={next}
        signUpHref={pro ? "/pro/inscription" : "/inscription"}
        context={audience === "neutre" ? null : t.context[audience]}
        intro={pro ? t.signInIntro.pro : t.signInIntro.client}
        before={
          <>
            {params.erreur === "lien-invalide" && (
              <Alert tone="error">{fr.signIn.invalidLink}</Alert>
            )}
            {params.erreur === "oauth" && <Alert tone="error">{fr.signIn.oauthError}</Alert>}
            {params.erreur === "session-fermee" && (
              <Alert tone="info">{fr.signIn.sessionClosed}</Alert>
            )}
            {params.deconnexion === "partout" && (
              <Alert tone="success">{fr.signIn.signedOutEverywhere}</Alert>
            )}
            <OAuthButtons
              providers={oauthProviders}
              action={continueWithProvider}
              next={next || null}
            />
          </>
        }
      />
    </AuthPage>
  );
}
