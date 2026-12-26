import { FunctionsHttpError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { priceImportedTender } from "./tender-actions";

const BASE = "/pro/demandes/appels-offres";

type PlanReading = { status?: string; rooms?: number; works?: number; warnings?: string[] };

/**
 * Lecture des plans d'un appel d'offres (F-140), lancée par le navigateur (F-264) : elle dure
 * souvent plus d'une minute, au-delà de ce que le serveur du site peut attendre (Cloudflare coupe
 * à 100 s, et la page restait sans redirection). La fonction tender-sheet vérifie le jeton de
 * l'utilisateur comme avant. Renvoie l'adresse de l'appel d'offres avec le résultat de la lecture.
 */
export async function readPlansInBrowser(
  tenderId: string,
  /** DPGF à relier à ces plans (F-387) : on y revient quand la lecture a réussi. */
  comparedTo?: string,
): Promise<string> {
  const supabase = createClient();
  // Relié avant la lecture : elle peut être quittée en route. Refusé, les plans restent un dossier
  // à part et la lecture s'ouvre dessus.
  const linked =
    comparedTo !== undefined &&
    !(
      await supabase.rpc("artisan_link_tender_plans", {
        p_tender_id: comparedTo,
        p_plan_id: tenderId,
      })
    ).error;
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
  if (linked && status === "ok") return `${BASE}/${comparedTo}?plans=ok#controle`;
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

type DpgfReading = { status?: string; posts?: number; warnings?: string[] };

/**
 * Lecture du DPGF de l'architecte (F-384, ADR 0553), lancée par le navigateur comme celle des
 * plans : un PDF long demande plus de temps que le serveur du site ne peut attendre. Les prix sont
 * proposés ensuite par le serveur. Renvoie l'adresse de l'appel d'offres avec le résultat.
 */
export async function readDpgfInBrowser(tenderId: string): Promise<string> {
  let status = "error";
  let data: DpgfReading | null = null;
  let priced = 0;
  try {
    const result = await createClient().functions.invoke<DpgfReading>("tender-sheet", {
      method: "POST",
      body: { action: "import", tenderId },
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
  if (status === "ok") {
    // Prix momentanément introuvables : le DPGF est lu, l'artisan garde ses postes.
    priced = await priceImportedTender(tenderId).catch(() => 0);
  }
  const query = new URLSearchParams({ lecture: status });
  if (status === "ok") {
    query.set("postes", String(data?.posts ?? 0));
    query.set("prix", String(priced));
    if (data?.warnings?.length) query.set("alertes", data.warnings.join(","));
  }
  return `${BASE}/${tenderId}?${query}`;
}
