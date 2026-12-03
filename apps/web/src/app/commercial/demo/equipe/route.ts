import { type NextRequest, NextResponse } from "next/server";
import { staffSignedIn } from "@/lib/commercial/demo";
import {
  COMMERCIAL_DEMO_COOKIE,
  COMMERCIAL_DEMO_MAX_AGE,
  COMMERCIAL_DEMO_STAFF,
} from "@/lib/commercial/demo-cookie";

/**
 * Démo de l'espace commercial ouverte depuis le back-office (ADR 0428) : réservée à l'équipe, sans
 * passer par le lien public (qui peut rester désactivé). Les autres voient la page « lien invalide ».
 */
export async function GET(request: NextRequest) {
  if (!(await staffSignedIn())) {
    return NextResponse.redirect(new URL("/commercial/demo/invalide", request.url));
  }
  const response = NextResponse.redirect(new URL("/commercial", request.url));
  response.cookies.set(COMMERCIAL_DEMO_COOKIE, COMMERCIAL_DEMO_STAFF, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COMMERCIAL_DEMO_MAX_AGE,
  });
  response.headers.set("cache-control", "no-store");
  return response;
}
