import type { Metadata } from "next";
import { ArtisanSignupFlow } from "@/components/pro/signup/signup-flow";
import { fr } from "@/i18n/fr";
import { oauthProviders } from "@/lib/auth/oauth";
import { mustRead } from "@/lib/supabase/must-read";
import { createPublicClient } from "@/lib/supabase/public";

export const metadata: Metadata = {
  title: `${fr.pro.software.signupTitle} — MENAO`,
  robots: { index: false },
};

// Liste des métiers servie depuis le cache (référentiel, spec §4.4).
export const revalidate = 3600;

/** Inscription courte au logiciel seul (F-515) : commune, entreprise, métiers, compte. */
export default async function SoftwareSignUpPage() {
  const trades = await mustRead(() =>
    createPublicClient()
      .from("trades")
      .select("code, label")
      .eq("active", true)
      .order("sort_order"),
  );
  return <ArtisanSignupFlow trades={trades ?? []} providers={oauthProviders} offer="logiciel" />;
}
