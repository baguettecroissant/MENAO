import {
  SIGNUP_DEMO_START,
  homePathForRole,
  isCommercialDemoAccount,
  roleFromAppMetadata,
  signupDemoAllowed,
} from "@menao/core";
import { type NextRequest, NextResponse } from "next/server";
import { signupDemoCookie } from "@/lib/artisan/signup-demo";
import { createClient } from "@/lib/supabase/server";

/**
 * Ouvre l'inscription de démonstration, ou la reprend au début (F-339, ADR 0522). Réservée aux
 * commerciaux actifs, au compte de démonstration et à l'équipe : les autres comptes retournent à
 * leur accueil.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const role = auth?.claims.is_anonymous ? null : roleFromAppMetadata(auth?.claims.app_metadata);
  const to = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.url));
    response.headers.set("cache-control", "no-store");
    return response;
  };
  if (!auth || !role) return to("/connexion?next=/commercial/montrer?onglet=demo");
  if (!signupDemoAllowed(role)) return to(homePathForRole(role));
  // Le compte de démonstration (ADR 0544) n'a pas de fiche de commercial : sa marque suffit.
  if (role === "commercial" && !isCommercialDemoAccount(auth.claims.app_metadata)) {
    const { data } = await supabase
      .from("commercials")
      .select("status")
      .eq("user_id", auth.claims.sub)
      .maybeSingle();
    if (data?.status !== "actif") return to("/commercial");
  }
  const response = to("/pro/onboarding");
  response.cookies.set(signupDemoCookie(SIGNUP_DEMO_START));
  return response;
}
