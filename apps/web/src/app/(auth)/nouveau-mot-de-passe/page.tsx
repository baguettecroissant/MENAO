import { AuthPage } from "@/components/auth/auth-page";
import { fr } from "@/i18n/fr";
import { NewPasswordForm } from "./new-password-form";

export default function NewPasswordPage() {
  return (
    <AuthPage title={fr.resetPassword.title} proLine={false}>
      <NewPasswordForm />
    </AuthPage>
  );
}
