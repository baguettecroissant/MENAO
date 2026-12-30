import type { SupabaseClient, User } from "@supabase/supabase-js";

/** Niveau d'authentification du jeton (aal1 / aal2), lu sans vérification : le jeton l'a été. */
function tokenAal(token: string): string | null {
  try {
    const part = (token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "=")));
    return typeof payload?.aal === "string" ? payload.aal : null;
  } catch {
    return null;
  }
}

/**
 * Le membre de l'équipe peut-il agir (ADR 0640) ? Double authentification exigée ; la direction peut
 * tout, les autres rôles selon la table `team_rights`, comme `app.can_act` dans la base. Sans `key` :
 * réservé à la direction.
 */
export async function teamCanAct(
  admin: SupabaseClient,
  user: User | null | undefined,
  token: string,
  key?: "dossiers" | "croissance" | "commerciaux",
): Promise<boolean> {
  if (!user || tokenAal(token) !== "aal2") return false;
  const role = user.app_metadata?.role;
  if (role === "admin") return true;
  if (!key || typeof role !== "string") return false;
  const { data } = await admin
    .from("team_rights")
    .select("level")
    .eq("role", role)
    .eq("key", key)
    .maybeSingle();
  return data?.level === 2;
}
