import "server-only";
import {
  parseSignupDemo,
  serializeSignupDemo,
  signupDemoAllowed,
  type SignupDemo,
} from "@menao/core";
import { cookies } from "next/headers";

/**
 * Inscription de démonstration (F-339, ADR 0522) : son état tient dans un cookie de session, limité
 * aux pages de l'inscription. Le rôle est revérifié à chaque lecture : le cookie seul n'ouvre rien,
 * et un artisan qui l'aurait garde son vrai dossier.
 */
export const SIGNUP_DEMO_COOKIE = "menao_inscription_demo";
const COOKIE_PATH = "/pro/onboarding";

/** Ouvre la démonstration, ou la reprend au début ; réservée aux commerciaux et à l'équipe. */
export const SIGNUP_DEMO_PATH = "/pro/onboarding/demonstration";
/** Dernier écran : dossier validé, puis l'espace de l'artisan. */
export const SIGNUP_DEMO_END = "/pro/onboarding/demonstration/fin";

export function signupDemoCookie(demo: SignupDemo) {
  return {
    name: SIGNUP_DEMO_COOKIE,
    value: serializeSignupDemo(demo),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: COOKIE_PATH,
  } as const;
}

/** Démonstration en cours pour ce compte ; null pour un artisan ou sans démonstration ouverte. */
export async function readSignupDemo(role: string | null | undefined): Promise<SignupDemo | null> {
  if (!signupDemoAllowed(role)) return null;
  return parseSignupDemo((await cookies()).get(SIGNUP_DEMO_COOKIE)?.value);
}

export async function writeSignupDemo(demo: SignupDemo): Promise<void> {
  (await cookies()).set(signupDemoCookie(demo));
}

/** Cookie effacé en quittant : même chemin, sinon le navigateur le garde. */
export const signupDemoClearedCookie = {
  name: SIGNUP_DEMO_COOKIE,
  value: "",
  path: COOKIE_PATH,
  maxAge: 0,
} as const;
