import "server-only";
import { homePathForRole, roleFromAppMetadata } from "@menao/core";
import { parseRequestDetail, type RequestDetail } from "@menao/validation";
import { redirect } from "next/navigation";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";
import { mustRead } from "@/lib/supabase/must-read";

/** Actions de l'espace pro : artisan connecté (demandes et chantiers filtrés en base). */
export async function requireArtisan() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data || data.claims.is_anonymous) redirect("/connexion?next=/pro/demandes");
  const role = roleFromAppMetadata(data.claims.app_metadata);
  if (role !== "artisan") redirect(homePathForRole(role) as AnyRoute);
  return { supabase };
}

// Schéma partagé avec l'application (`@menao/validation`).
export { requestDetailSchema, type RequestDetail } from "@menao/validation";

export async function getRequestDetail(
  supabase: Awaited<ReturnType<typeof createClient>>,
  requestId: string,
): Promise<RequestDetail | null> {
  return (await getRequestDetailWithRaw(supabase, requestId))?.detail ?? null;
}

/** Détail contrôlé et réponse brute (champs lus à part, comme la taille estimée, F-334). */
export async function getRequestDetailWithRaw(
  supabase: Awaited<ReturnType<typeof createClient>>,
  requestId: string,
): Promise<{ detail: RequestDetail; raw: unknown } | null> {
  const data = await mustRead(() =>
    supabase.rpc("artisan_request_detail", { p_request_id: requestId }),
  );
  const detail = parseRequestDetail(data);
  return detail ? { detail, raw: data } : null;
}
