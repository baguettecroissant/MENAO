import { AuthPage } from "@/components/auth/auth-page";
import { fr } from "@/i18n/fr";

export default function VerifyEmailPage() {
  return (
    <AuthPage title={fr.verifyEmail.title} intro={fr.verifyEmail.body} panel="nouveau">
      <p className="text-sm text-muted-foreground">{fr.verifyEmail.spam}</p>
    </AuthPage>
  );
}
