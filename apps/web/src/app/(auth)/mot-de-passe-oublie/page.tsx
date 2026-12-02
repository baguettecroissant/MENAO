import { AuthPage } from "@/components/auth/auth-page";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { ForgotPasswordForm } from "./forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <AuthPage title={fr.forgotPassword.title} intro={fr.forgotPassword.intro}>
      <ForgotPasswordForm />
      <p className="text-center text-sm">
        <TextLink href="/connexion">{fr.magicLink.back}</TextLink>
      </p>
    </AuthPage>
  );
}
