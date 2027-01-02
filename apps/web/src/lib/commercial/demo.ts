import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import type { ShellAccount } from "@/lib/client/shell";
import { createClient } from "@/lib/supabase/server";
import { demoClient } from "./demo-space/client";
import { isTeam, roleFromAppMetadata } from "@menao/core";
import { COMMERCIAL_DEMO_COOKIE, COMMERCIAL_DEMO_STAFF } from "./demo-cookie";

/**
 * Démo de l'espace commercial (F-65, lot 57, ADR 0344) : ouverte par le lien à clé secrète, qui
 * pose un cookie. Chaque page revérifie la clé (lien changé ou désactivé : la démo se ferme).
 * Un conseiller connecté garde son espace. L'équipe l'ouvre aussi depuis le back-office (ADR 0428) :
 * sans clé, son rôle est revérifié.
 * Troisième entrée, sans cookie : le compte de démonstration (ADR 0544), reconnu dans `space.ts`.
 */
export const commercialDemoActive = cache(async (): Promise<boolean> => {
  const key = (await cookies()).get(COMMERCIAL_DEMO_COOKIE)?.value;
  if (key === COMMERCIAL_DEMO_STAFF) return staffSignedIn();
  if (!key || !/^[a-f0-9]{32}$/.test(key)) return false;
  const supabase = await createClient();
  // Connecté avec son propre compte de conseiller : c'est lui qui s'ouvre, même si le lien de démo
  // est passé un jour par ce navigateur (F-448).
  const { data: auth } = await supabase.auth.getClaims();
  if (auth && roleFromAppMetadata(auth.claims.app_metadata) === "commercial") return false;
  const { data } = await supabase.rpc("commercial_demo_open", { p_key: key });
  return data === true;
});

/** Un compte de l'équipe est-il connecté ? */
export async function staffSignedIn(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data || data.claims.is_anonymous) return false;
  return isTeam(roleFromAppMetadata(data.claims.app_metadata));
}

/** Compte affiché dans la démo : une conseillère fictive. */
export const DEMO_ACCOUNT: ShellAccount = {
  firstName: "Sarah",
  lastName: "K.",
  avatarUrl: null,
  role: "commercial",
};

/**
 * Espace d'une conseillère fictive, de la même forme que `getCommercialSpace()`. `demoAccount` :
 * ouvert avec le compte de démonstration, pas avec le lien.
 */
export function demoCommercialSpace(demoAccount = false) {
  return {
    supabase: demoClient(),
    userId: null,
    email: null,
    phone: "+33639980010",
    account: DEMO_ACCOUNT,
    commercial: {
      id: "demo",
      code: "SARAH-06",
      nom: "Sarah K.",
      status: "actif" as const,
      zone_codes_postaux: ["06"],
      emploi: "independant",
      responsable: false,
    },
    active: true,
    employee: false,
    lead: false,
    zone: ["06"],
    direction: false,
    demo: true,
    demoAccount,
  };
}
