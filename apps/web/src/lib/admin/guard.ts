import "server-only";
import {
  ALL_TEAM_RIGHTS,
  homePathForRole,
  isTeam,
  roleFromAppMetadata,
  teamAllows,
  teamRightsFrom,
  type MenaoRole,
  type TeamAccess,
  type TeamNeed,
  type TeamRightKey,
  type TeamRights,
} from "@menao/core";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";
import { adminDemoActive } from "./demo";

/**
 * Droits en vigueur d'un membre de l'équipe (ADR 0640), lus une fois par requête. Sans double
 * authentification, la base ne répond rien : aucun droit. La direction a tout, sans lecture.
 */
const readRights = cache(async (role: MenaoRole): Promise<TeamRights> => {
  if (role === "admin") return ALL_TEAM_RIGHTS;
  const supabase = await createClient();
  const { data, error } = await supabase.from("team_rights").select("key, level").eq("role", role);
  // Base indisponible : une erreur à réessayer, pas un membre sans droits renvoyé à l'accueil.
  if (error) throw new Error("Droits de l'équipe illisibles", { cause: error });
  return teamRightsFrom(role, data);
});

export async function teamAccess(role: MenaoRole): Promise<TeamAccess> {
  return { role, rights: await readRights(role) };
}

/**
 * Accès au back-office selon les droits du rôle (ADR 0049, 0286, 0640) : chaque page et chaque
 * action dit ce qu'elle demande ; sans ce droit, retour à l'accueil. Double authentification exigée
 * pour tous : sans session aal2, renvoi vers l'activation ou la vérification du TOTP.
 * La base applique ses propres règles (`app.can_view`, `app.can_act`) : ces gardes ne sont qu'un
 * confort d'interface.
 */
export async function requireTeam({
  need = true,
  level = 1,
  requireMfa = true,
}: { need?: TeamNeed; level?: 1 | 2; requireMfa?: boolean } = {}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) redirect("/connexion?next=/admin");

  const role = roleFromAppMetadata(data.claims.app_metadata);
  if (!isTeam(role)) redirect(homePathForRole(role) as AnyRoute);

  const aal = (data.claims as { aal?: string }).aal;
  if (requireMfa && aal !== "aal2") {
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const verified = factors?.totp.some((f) => f.status === "verified");
    redirect(verified ? "/admin/mfa/verifier" : "/admin/mfa/activer");
  }
  const access = await teamAccess(role);
  const request = await headers();
  if (!teamAllows(access, need, level)) {
    // Une action refusée ramène sur son écran avec un message ; une page fermée, à l'accueil.
    const action = request.has("next-action");
    redirect((action ? backTo(request.get("referer"), "acces", "lecture") : "/admin") as AnyRoute);
  }
  // Données d'exemple (ADR 0423, 0640) : aucun enregistrement n'est accepté. Une action serveur renvoie
  // sur l'écran d'où elle vient, avec un message. Seulement une fois la double authentification
  // passée : le cookie dure 12 heures et ne doit pas refuser le code d'une nouvelle connexion
  // (sinon on reste bloqué devant l'écran de vérification).
  if (aal === "aal2" && request.has("next-action") && (await adminDemoActive())) {
    redirect(backTo(request.get("referer"), "demo", "lecture") as AnyRoute);
  }
  return { supabase, userId: data.claims.sub, aal, role, rights: access.rights };
}

/** Écran d'où vient une action refusée, avec la raison (`?demo=lecture`, `?acces=lecture`). */
function backTo(referer: string | null, key: "demo" | "acces", value: string): string {
  const home = `/admin?${key}=${value}`;
  try {
    const url = new URL(referer ?? "", "https://menao.fr");
    if (!url.pathname.startsWith("/admin")) return home;
    url.searchParams.delete("fait");
    url.searchParams.set(key, value);
    return `${url.pathname}?${url.searchParams.toString()}`;
  } catch {
    return home;
  }
}

/** Lecture : voir au moins une de ces rubriques. */
export const requireView = (...need: TeamRightKey[]) => requireTeam({ need });

/** Écriture : agir dans au moins une de ces rubriques, ou avoir ce geste. */
export const requireAct = (...need: TeamRightKey[]) => requireTeam({ need, level: 2 });

/** Direction seule : l'équipe et ses droits. */
export const requireDirection = () => requireTeam({ need: "direction" });
