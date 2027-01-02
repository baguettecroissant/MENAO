import "server-only";
import { homePathForRole, roleFromAppMetadata } from "@menao/core";
import { redirect } from "next/navigation";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

/**
 * Session du particulier pour une page de l'espace client : sans compte ou en recherche anonyme
 * (ADR 0012), connexion puis retour à `next`. Les autres rôles vont à leur espace : les écrans de
 * l'espace client ne s'affichent que pour un particulier (ADR 0417).
 */
export async function clientPageSession(next: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data || data.claims.is_anonymous) redirect(`/connexion?next=${next}` as AnyRoute);
  const home = homePathForRole(roleFromAppMetadata(data.claims.app_metadata));
  if (home !== "/mon-espace") redirect(home as AnyRoute);
  return { supabase, userId: data.claims.sub };
}
