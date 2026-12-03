import { type NextRequest, NextResponse } from "next/server";
import { COMMERCIAL_DEMO_COOKIE, COMMERCIAL_DEMO_STAFF } from "@/lib/commercial/demo-cookie";

/**
 * « Quitter la démo » (ADR 0344) : le cookie de la démo est retiré, retour à l'accueil du site, ou
 * au back-office quand la démo en a été ouverte (ADR 0428).
 */
export function GET(request: NextRequest) {
  const staff = request.cookies.get(COMMERCIAL_DEMO_COOKIE)?.value === COMMERCIAL_DEMO_STAFF;
  const response = NextResponse.redirect(new URL(staff ? "/admin/commerciaux" : "/", request.url));
  response.cookies.delete(COMMERCIAL_DEMO_COOKIE);
  response.headers.set("cache-control", "no-store");
  return response;
}
