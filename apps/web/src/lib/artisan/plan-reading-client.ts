import { FunctionsHttpError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

const BASE = "/pro/demandes/appels-offres";

type PlanReading = { status?: string; rooms?: number; works?: number; warnings?: string[] };

/**
 * Lecture des plans d'un appel d'offres (F-140), lancée par le navigateur (F-264) : elle dure
 * souvent plus d'une minute, au-delà de ce que le serveur du site peut attendre (Cloudflare coupe
 * à 100 s, et la page restait sans redirection). La fonction tender-sheet vérifie le jeton de
 * l'utilisateur comme avant. Renvoie l'adresse de l'appel d'offres avec le résultat de la lecture.
 */
export async function readPlansInBrowser(tenderId: string): Promise<string> {
  const supabase = createClient();
  let status = "error";
  let data: PlanReading | null = null;
  try {
    const result = await supabase.functions.invoke<PlanReading>("tender-sheet", {
      method: "POST",
      body: { action: "plan", tenderId },
    });
    data = result.data;
    status = data?.status ?? "error";
    if (result.error instanceof FunctionsHttpError) {
      const parsed = (await result.error.context.json().catch(() => null)) as {
        status?: string;
      } | null;
      status = parsed?.status ?? "error";
    }
  } catch {
    status = "error";
  }
  return planReadingHref(tenderId, status, data);
}

/** Adresse du résultat : « lecture=ok&pieces=… », ou le motif de l'échec. */
export function planReadingHref(
  tenderId: string,
  status: string,
  data: { rooms?: number; works?: number; warnings?: string[] } | null,
): string {
  const query = new URLSearchParams({ lecture: status });
  if (status === "ok") {
    query.set("pieces", String(data?.rooms ?? 0));
    if (data?.works) query.set("ouvrages", String(data.works));
    if (data?.warnings?.length) query.set("alertes", data.warnings.join(","));
  }
  return `${BASE}/${tenderId}?${query}`;
}
