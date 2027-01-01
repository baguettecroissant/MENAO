import { AuthPage } from "@/components/auth/auth-page";
import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/server";
import { NewPasswordForm } from "./new-password-form";

export default async function NewPasswordPage() {
  // Le compte ouvert, en toutes lettres : on voit tout de suite si le navigateur en gardait un autre (F-512).
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email;
  return (
    <AuthPage
      title={fr.resetPassword.title}
      intro={email ? fr.resetPassword.account(email) : undefined}
      proLine={false}
    >
      <NewPasswordForm />
    </AuthPage>
  );
}
