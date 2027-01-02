import "server-only";
import {
  examplePhotoKey,
  homePathForRole,
  roleFromAppMetadata,
  signupDemoAllowed,
  type ExamplePhoto,
} from "@menao/core";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { DEMO_COMPANY } from "./signup-demo-company";
import { teamContext } from "./space";
import type { ShellAccount } from "@/lib/client/shell";
import { commercialDemoActive, staffSignedIn } from "@/lib/commercial/demo";
import type { AnyRoute } from "@/lib/route";

/** Pages d'exemples de l'espace pro (ADR 0184). */
export { EXAMPLES_BASE } from "./examples-base";

const PHOTOS: Record<ExamplePhoto, string> = {
  carrelage: "/images/metiers/carreleur-400.webp",
  plomberie: "/images/metiers/plombier-400.webp",
  chauffage: "/images/metiers/chauffagiste-400.webp",
};

/** Image fournie avec le site pour une photo d'exemple (`exemple/…`). */
export function examplePhotoUrl(path: string): string | null {
  const key = examplePhotoKey(path);
  return key ? PHOTOS[key] : null;
}

/** L'entreprise fictive de l'inscription de démonstration, montrée par un conseiller ou l'équipe. */
function companyViewer(presenter: "commercial" | "equipe") {
  const { firstName, lastName, name } = DEMO_COMPANY;
  return {
    firstName: firstName as string | null,
    company: name as string | null,
    account: { firstName, lastName, avatarUrl: null, role: "artisan" } satisfies ShellAccount,
    presenter,
    validated: false,
  };
}

/**
 * Visiteur des exemples : tout compte artisan, dossier en cours, en vérification ou validé.
 * Aucune donnée de la base n'est montrée, seulement le compte (coque) et l'état du dossier.
 */
export const requireExampleViewer = cache(async () => {
  // Démo de l'espace commercial (ADR 0344) : la conseillère fictive montre aussi l'espace pro.
  if ((await commercialDemoActive()) && !(await staffSignedIn()))
    return companyViewer("commercial");
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth || auth.claims.is_anonymous) redirect("/connexion?next=/pro/decouvrir");
  const role = roleFromAppMetadata(auth.claims.app_metadata);
  // Commerciaux de terrain (ADR 0205) et équipe : l'espace d'exemples sert à la démo, après
  // l'inscription de démonstration (ADR 0522). C'est l'espace de l'entreprise fictive qu'elle montre.
  if (signupDemoAllowed(role)) return companyViewer(role === "commercial" ? role : "equipe");
  if (role !== "artisan" && role !== "artisan_en_attente") {
    redirect(homePathForRole(role) as AnyRoute);
  }
  const [{ data: profile }, { data: artisan }, team] = await Promise.all([
    supabase
      .from("profiles")
      .select("first_name, last_name, avatar_path")
      .eq("user_id", auth.claims.sub)
      .maybeSingle(),
    // Fiche du patron ou de l'entreprise d'un membre (ADR 0240).
    teamContext().then(async (team) =>
      team?.artisanId
        ? await supabase.from("artisans").select("status").eq("id", team.artisanId).maybeSingle()
        : { data: null },
    ),
    teamContext(),
  ]);
  return {
    firstName: profile?.first_name ?? null,
    company: team?.company ?? null,
    account: {
      firstName: profile?.first_name ?? null,
      lastName: profile?.last_name ?? null,
      avatarUrl: profile?.avatar_path
        ? supabase.storage.from("avatars").getPublicUrl(profile.avatar_path).data.publicUrl
        : null,
      role,
    },
    presenter: null,
    // Validé (ou suspendu, radié) : l'espace pro est ouvert, le bandeau y ramène.
    validated:
      role === "artisan" &&
      (artisan?.status === "valide" ||
        artisan?.status === "suspendu" ||
        artisan?.status === "radie"),
  };
});
