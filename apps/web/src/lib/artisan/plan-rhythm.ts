import "server-only";
import { cookies } from "next/headers";

/**
 * Rythme choisi sur « Voici vos tarifs » (F-503, ADR 0662), mois ou année : gardé dans un cookie de
 * session jusqu'à l'étape « formule », qui l'enregistre avec le contrat. La formule, elle, est en
 * base (`artisans.plan_choisi`). Déclaré dans la politique cookies.
 */
const PLAN_RHYTHM_COOKIE = "menao_rythme";

export async function readYearlyChoice(): Promise<boolean> {
  return (await cookies()).get(PLAN_RHYTHM_COOKIE)?.value === "annuel";
}

export async function writeYearlyChoice(yearly: boolean): Promise<void> {
  (await cookies()).set({
    name: PLAN_RHYTHM_COOKIE,
    value: yearly ? "annuel" : "mensuel",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/pro/onboarding",
  });
}
