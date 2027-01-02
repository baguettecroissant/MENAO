import {
  ARTISAN_SIGNUP_FINALIZE_PATH,
  ARTISAN_WELCOME_PATH,
  homePathForRole,
  roleFromAppMetadata,
  signupPending,
} from "@menao/core";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { ArtisanSignupFlow } from "@/components/pro/signup/signup-flow";
import { SignupFrame } from "@/components/pro/signup/signup-frame";
import { baseTradesLimit } from "@/lib/artisan/plan-limits";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

const t = fr.pro.signUp.finalize;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * Retour de Google ou Apple depuis l'inscription artisan (ADR 0110) : le parcours reprend avec les
 * choix gardés dans le navigateur, puis le compte à finaliser devient un compte artisan en attente.
 */
export default async function ArtisanFinalizePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/connexion?next=${encodeURIComponent(ARTISAN_SIGNUP_FINALIZE_PATH)}`);
  const role = roleFromAppMetadata(user.app_metadata);

  if (!signupPending(user.app_metadata) || role !== "particulier") {
    if (role === "artisan_en_attente") redirect(ARTISAN_WELCOME_PATH as AnyRoute);
    if (role !== "particulier") redirect(homePathForRole(role) as AnyRoute);
    // Compte client déjà en service : il ne devient pas un compte pro.
    return (
      <SignupFrame scene="key">
        <h1 className="su-title">{t.title}</h1>
        <Alert tone="info">{t.notAvailable}</Alert>
        <SignOutForm>
          <Button type="submit" variant="outline" size="lg" className="rounded-full">
            {t.signOut}
          </Button>
        </SignOutForm>
      </SignupFrame>
    );
  }

  const [{ data: profile }, { data: trades }, { data: base }] = await Promise.all([
    supabase.from("profiles").select("first_name, last_name").eq("user_id", user.id).maybeSingle(),
    supabase.from("trades").select("code, label").eq("active", true).order("sort_order"),
    // Limite de métiers de la formule de Base (ADR 0290).
    supabase.from("plans").select("limites").eq("code", "base").maybeSingle(),
  ]);

  return (
    <ArtisanSignupFlow
      trades={trades ?? []}
      providers={[]}
      maxTrades={baseTradesLimit(base?.limites)}
      oauth={{
        providerLabel: user.app_metadata.provider === "apple" ? "Apple" : "Google",
        email: user.email ?? null,
        firstName: profile?.first_name ?? "",
        lastName: profile?.last_name ?? "",
      }}
    />
  );
}
