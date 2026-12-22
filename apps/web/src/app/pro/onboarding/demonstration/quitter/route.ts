import { isStaff, roleFromAppMetadata } from "@menao/core";
import { type NextRequest, NextResponse } from "next/server";
import { signupDemoClearedCookie } from "@/lib/artisan/signup-demo";
import { commercialDemoActive } from "@/lib/commercial/demo";
import { createClient } from "@/lib/supabase/server";

/**
 * « Quitter la démonstration » (F-339, ADR 0522) : retour là où elle a été ouverte, « Montrer à
 * l'artisan » pour un commercial, la page des commerciaux pour l'équipe.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const staff = isStaff(roleFromAppMetadata(auth?.claims.app_metadata));
  // L'équipe qui montre aussi l'espace commercial en démonstration y revient.
  const back =
    staff && !(await commercialDemoActive())
      ? "/admin/commerciaux"
      : "/commercial/montrer?onglet=demo";
  const response = NextResponse.redirect(new URL(back, request.url));
  response.cookies.set(signupDemoClearedCookie);
  response.headers.set("cache-control", "no-store");
  return response;
}
