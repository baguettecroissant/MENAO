import { homePathForRole, roleFromAppMetadata, signupPending } from "@menao/core";
import { safeRedirectPath } from "@menao/validation";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { AuthPage } from "@/components/auth/auth-page";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";
import { CompleteSignupForm } from "./complete-signup-form";

const t = fr.completeSignup;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * « Finaliser mon compte » (ADR 0108) : après une première connexion avec Google ou Apple, le
 * client vérifie son nom, ajoute son téléphone s'il le souhaite et accepte les CGU, comme à
 * l'inscription par e-mail. Le garde (proxy.ts) y ramène tant que ce n'est pas fait.
 */
export default async function CompleteSignupPage({ searchParams }: PageProps<"/finaliser-compte">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? safeRedirectPath(params.next) : null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");
  if (!signupPending(user.app_metadata)) {
    redirect((next ?? homePathForRole(roleFromAppMetadata(user.app_metadata))) as AnyRoute);
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("user_id", user.id)
    .maybeSingle();
  const provider = user.app_metadata.provider === "apple" ? "Apple" : "Google";

  return (
    <AuthPage
      title={t.title}
      intro={t.intro(provider, user.email ?? null)}
      panel="nouveau"
      proLine={false}
    >
      <CompleteSignupForm
        next={next}
        firstName={profile?.first_name ?? ""}
        lastName={profile?.last_name ?? ""}
      />
      <SignOutForm className="text-center">
        <button type="submit" className="text-sm font-medium text-primary-strong underline">
          {t.notYou}
        </button>
      </SignOutForm>
    </AuthPage>
  );
}
