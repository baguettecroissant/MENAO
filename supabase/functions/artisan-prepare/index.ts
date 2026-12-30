// Edge Function artisan-prepare (F-483, ADR 0644) : ce que l'assistante prépare sans qu'on lui
// demande.
// - « run » : appelée par la base (pg_net, secret des notifications) quand une demande, un message
//   ou un devis attend. Elle prépare ; la base décide si ça attend un accord ou part après le temps
//   d'annuler, et revérifie tout au départ.
// - « relire » : le patron demande la relecture de son devis, avec son jeton.
// Journaux : métriques seulement (CLAUDE.md règle 11).
import { adminClient, json, teamArtisanId } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import { type Context, prepare, type Prepared, review } from "./prepare.ts";

/** Temps de travail d'un appel : la suite est reprise à la minute suivante. */
const BUDGET_MS = 70_000;
/** Préparés en même temps : un message n'attend pas derrière dix demandes. */
const AT_ONCE = 4;
const MAX_REVIEWS = 40;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Admin = ReturnType<typeof adminClient>;

async function one(admin: Admin, id: string): Promise<boolean> {
  let result: Prepared | null = null;
  let failure: string | null = null;
  try {
    const { data, error } = await admin.rpc("assistant_prepare_context", { p_id: id });
    if (error) throw new Error(error.code);
    const context = data as Context | null;
    if (context?.bonne === true) result = await prepare(admin, context, new Date());
  } catch (error) {
    console.error("artisan-prepare :", error instanceof Error ? error.name : "?");
    failure = "indisponible";
  }
  const { error } = await admin.rpc("assistant_prepare_finish", {
    p_id: id,
    p_result: result,
    p_failure: failure,
  });
  if (error) console.error("artisan-prepare : fin refusée", error.code);
  return failure === null && !error;
}

async function run(): Promise<Response> {
  const admin = adminClient();
  const started = Date.now();
  let ready = 0;
  let failed = 0;
  while (Date.now() - started < BUDGET_MS) {
    const { data, error } = await admin.rpc("assistant_prepare_claim", { p_limit: AT_ONCE });
    const claimed = (data ?? []) as { id: string }[];
    if (error || claimed.length === 0) break;
    for (const ok of await Promise.all(claimed.map((c) => one(admin, c.id)))) {
      if (ok) ready++;
      else failed++;
    }
  }
  return json({ ready, failed });
}

const relire = withCors(async (req) => {
  const admin = adminClient();
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const { data } = token ? await admin.auth.getUser(token) : { data: null };
  if (!data?.user || data.user.is_anonymous) return json({ status: "forbidden" }, 401);
  const body = (await req.json().catch(() => null)) as { quoteId?: unknown } | null;
  const quoteId =
    typeof body?.quoteId === "string" && UUID.test(body.quoteId) ? body.quoteId : null;
  if (!quoteId) return json({ status: "invalid" }, 400);
  const artisanId = await teamArtisanId(admin, data.user.id, { owner: true });
  if (!artisanId) return json({ status: "forbidden" }, 403);
  const { data: context } = await admin.rpc("quote_review_context", {
    p_quote_id: quoteId,
    p_artisan_id: artisanId,
  });
  if (!context) return json({ status: "not_found" }, 404);
  const { data: allowed } = await admin.rpc("consume_rate_limit", {
    p_key: `artisan-prepare:${artisanId}`,
    p_max: MAX_REVIEWS,
    p_window_seconds: 3600,
  });
  if (allowed !== true) return json({ status: "busy" }, 429);
  try {
    await review(admin, context as Context, new Date());
    return json({ status: "ok" });
  } catch (error) {
    console.error("artisan-prepare : relecture", error instanceof Error ? error.name : "?");
    return json({ status: "error" }, 500);
  }
});

Deno.serve((req) => {
  const given = req.headers.get("x-menao-secret");
  if (given === null) return relire(req);
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const secret = env("NOTIFY_SECRET");
  if (!secret || given !== secret) return json({ status: "forbidden" }, 401);
  return run();
});
