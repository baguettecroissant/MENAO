import "server-only";
import {
  homePathForRole,
  isCommercialDemoAccount,
  partnerLinks,
  roleFromAppMetadata,
} from "@menao/core";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { cache } from "react";
import { avatarUrl } from "@/lib/chantier/storage";
import type { ShellAccount } from "@/lib/client/shell";
import { createClient } from "@/lib/supabase/server";
import { commercialDemoActive, demoCommercialSpace } from "./demo";
import { mustRead } from "@/lib/supabase/must-read";

/**
 * Espace commercial (F-65, ADR 0205) : réservé au rôle « commercial » (les autres rôles retournent
 * à leur accueil). Fiche du commercial (code, statut, zone : ADR 0207) et compte affiché dans la
 * coque. Mis en cache pour la durée de la requête.
 */
export const getCommercialSpace = cache(async (next = "/commercial") => {
  // Démo par lien (ADR 0344) : une conseillère fictive, sans compte ni base.
  if (await commercialDemoActive()) return demoCommercialSpace();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth || auth.claims.is_anonymous) {
    redirect(`/connexion?next=${encodeURIComponent(next)}` as Route);
  }
  const role = roleFromAppMetadata(auth.claims.app_metadata);
  if (role !== "commercial") redirect(homePathForRole(role) as Route);
  // Compte de démonstration (ADR 0544) : la conseillère fictive, sans rien lire en base.
  if (isCommercialDemoAccount(auth.claims.app_metadata)) return demoCommercialSpace(true);
  const userId = auth.claims.sub;
  const [commercial, { data: profile }] = await Promise.all([
    mustRead(() =>
      supabase
        .from("commercials")
        .select("code, nom, status, zone_codes_postaux, emploi, responsable")
        .eq("user_id", userId)
        .maybeSingle(),
    ),
    supabase
      .from("profiles")
      .select("first_name, last_name, phone, avatar_path")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  const account: ShellAccount = {
    firstName: profile?.first_name ?? null,
    lastName: profile?.last_name ?? null,
    avatarUrl: avatarUrl(supabase, profile?.avatar_path),
    role,
    employee: commercial?.emploi === "salarie",
    lead: commercial?.responsable === true,
  };
  return {
    supabase,
    userId,
    email: typeof auth.claims.email === "string" ? auth.claims.email : null,
    phone: profile?.phone ?? null,
    account,
    /** Code utilisable seulement si le commercial est actif. */
    commercial: commercial ?? null,
    active: commercial?.status === "actif",
    /** Salarié de MENAO (ADR 0645) : ni primes, ni relevés, ni factures, ni pièces d'indépendant. */
    employee: commercial?.emploi === "salarie",
    /** Responsable de l'équipe (F-514, ADR 0673) : voit l'avancement des conseillers. */
    lead: commercial?.responsable === true && commercial.status === "actif",
    /** Débuts de code postal de sa zone (ADR 0207) ; vide : pas de zone. */
    zone: commercial?.zone_codes_postaux ?? [],
    demo: false,
    demoAccount: false,
  };
});

/**
 * Lien d'inscription des artisans porté par le QR code (montrer, cartes, mémo) : avec le code du
 * conseiller actif. En démo, le code est fictif : le QR mène à la page des artisans, sans code,
 * pour qu'un artisan qui le scanne ne soit rattaché à personne (ADR 0451).
 */
export function signupLink(
  space: { commercial: { code: string } | null; active: boolean; demo: boolean },
  siteUrl: string,
): string | null {
  if (space.demo) return `${siteUrl.replace(/\/+$/, "")}/pro`;
  return space.commercial && space.active
    ? partnerLinks(siteUrl, space.commercial.code).pros
    : null;
}
