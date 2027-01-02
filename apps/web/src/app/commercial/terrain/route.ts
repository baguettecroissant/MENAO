import { type NextRequest, NextResponse } from "next/server";
import { COMMERCIAL_DEMO_COOKIE } from "@/lib/commercial/demo-cookie";

/**
 * « Mon espace terrain » (F-516, ADR 0675) : une démo restée ouverte sur cet appareil se referme,
 * sinon elle s'afficherait à la place de son propre espace. La page vérifie l'accès.
 */
export function GET(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/commercial/journee", request.url));
  response.cookies.delete(COMMERCIAL_DEMO_COOKIE);
  response.headers.set("cache-control", "no-store");
  return response;
}
