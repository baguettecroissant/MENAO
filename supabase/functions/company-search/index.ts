// Edge Function company-search (F-340, ADR 0523) : secours de la recherche d'entreprise. Quand
// l'annuaire de l'État ne répond pas, le site et l'application cherchent la même entreprise ici,
// auprès de l'INSEE (API Sirene), et reçoivent une réponse au format de l'annuaire.
// Appelée sans session (l'artisan n'a pas encore de compte) : limites par adresse IP et globale.
// Rien n'est conservé, et la recherche n'est jamais écrite dans les journaux (règle 11).
import { sireneSearchResults, sireneSearchUrl } from "../../../packages/core/src/sirene-search.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { clientIp, sha256 } from "../_shared/client-ip.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";

/**
 * Quota de l'INSEE : 30 requêtes par minute pour tout MENAO. Le secours en laisse un tiers à la
 * vérification du SIRET (sirene-check), plus importante.
 */
const MAX_PER_MINUTE = 20;
const MAX_PER_IP_PER_MINUTE = 15;
const TIMEOUT_MS = 6000;

/** Réponses gardées quelques minutes en mémoire : la même recherche ne reprend pas le quota. */
const CACHE_TTL_MS = 5 * 60_000;
const CACHE_SIZE = 200;
const cache = new Map<string, { at: number; results: unknown[] }>();

/** L'adresse d'abord : un visiteur trop pressé n'entame pas la limite commune. */
async function withinLimits(req: Request): Promise<boolean> {
  const admin = adminClient();
  const ipHash = (await sha256(clientIp(req))).slice(0, 32);
  for (const [key, max] of [
    [`company-search:ip:${ipHash}`, MAX_PER_IP_PER_MINUTE],
    ["company-search:all", MAX_PER_MINUTE],
  ] as const) {
    const { data } = await admin.rpc("consume_rate_limit", {
      p_key: key,
      p_max: max,
      p_window_seconds: 60,
    });
    if (data !== true) return false;
  }
  return true;
}

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });

    const body = (await req.json().catch(() => null)) as { q?: unknown } | null;
    const query = typeof body?.q === "string" ? body.q.trim() : "";
    const baseUrl = env("INSEE_API_BASE_URL") || "https://api.insee.fr/api-sirene/3.11";
    const url = sireneSearchUrl(baseUrl, query);
    if (!url) return json({ status: "invalid" }, 400);

    const known = cache.get(url);
    if (known && Date.now() - known.at < CACHE_TTL_MS) {
      return json({ status: "ok", results: known.results });
    }

    const key = env("INSEE_API_KEY");
    if (!key) {
      console.error("company-search : INSEE_API_KEY absente");
      return json({ status: "unavailable" }, 503);
    }
    if (!(await withinLimits(req))) return json({ status: "rate_limited" }, 429);

    let res: Response;
    try {
      res = await fetch(url, {
        headers: { "X-INSEE-Api-Key-Integration": key, Accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      console.error(
        "company-search : API Sirene injoignable",
        error instanceof Error ? error.name : "",
      );
      return json({ status: "unavailable" }, 503);
    }

    // 404 : aucune entreprise ne correspond.
    if (!res.ok && res.status !== 404) {
      await res.body?.cancel();
      console.error(`company-search : réponse Sirene ${res.status}`);
      return json({ status: "unavailable" }, 503);
    }
    const results =
      res.status === 404 ? [] : sireneSearchResults(await res.json().catch(() => null), query);
    if (res.status === 404) await res.body?.cancel();
    if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value as string);
    cache.set(url, { at: Date.now(), results });
    return json({ status: "ok", results });
  }),
);
