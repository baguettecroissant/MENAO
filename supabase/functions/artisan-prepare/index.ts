// Edge Function artisan-prepare (F-483, ADR 0644) : ce que l'assistante prépare sans qu'on lui
// demande.
// - « run » : appelée par la base (pg_net, secret des notifications) quand une demande, un message
//   ou un devis attend. Elle prépare ; la base décide si ça attend un accord ou part après le temps
//   d'annuler, et revérifie tout au départ.
//   Les habitudes confiées à l'assistante (F-510, ADR 0669) se font au même appel : une session est
//   ouverte pour la personne, le temps de la faire, et l'assistante lit et prépare avec ses droits.
// - « relire » : le patron demande la relecture de son devis, avec son jeton.
// Journaux : métriques seulement (CLAUDE.md règle 11).
import { adminClient, json, teamArtisanId } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import { createClient } from "@supabase/supabase-js";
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

type Habit = { id: string; user_id: string; email: string; derniere: string | null };

/**
 * Confie une habitude à l'assistante, avec la session de la personne : la base vérifie ses droits
 * comme si elle la demandait elle-même. La session est notée tout de suite, et refermée à la fin.
 */
async function habit(admin: Admin, h: Habit): Promise<boolean> {
  try {
    const { data: link, error } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: h.email,
    });
    if (error || link.user.id !== h.user_id) throw new Error(error?.name ?? "personne");
    const own = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: opened } = await own.auth.verifyOtp({
      type: "magiclink",
      token_hash: link.properties.hashed_token,
    });
    const token = opened.session?.access_token;
    const session = token ? sessionOf(token) : null;
    if (!token || !session) throw new Error("session");
    const { error: unkept } = await admin.rpc("assistant_habit_session", {
      p_id: h.id,
      p_session: session,
      p_derniere: h.derniere,
    });
    if (unkept) throw new Error(unkept.code);
    const response = await fetch(`${env("SUPABASE_URL")}/functions/v1/artisan-agent`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: env("SUPABASE_ANON_KEY"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ habitude: h.id }),
      signal: AbortSignal.timeout(20_000),
    });
    // Elle la fait de son côté, et le dit à la base : ce flux n'apprend rien.
    const streaming = response.headers.get("Content-Type")?.includes("event-stream") === true;
    await response.body?.cancel();
    if (!response.ok || !streaming) throw new Error(`reponse ${response.status}`);
    return true;
  } catch (error) {
    console.error("artisan-prepare : habitude", error instanceof Error ? error.message : "?");
    await admin.rpc("assistant_habit_finish", {
      p_id: h.id,
      p_message: null,
      p_texte: null,
      p_bilan: null,
      p_echec: true,
    });
    return false;
  }
}

/** Identifiant de la session dans le jeton que la base vient de signer. */
function sessionOf(token: string): string | null {
  const payload = (token.split(".")[1] ?? "").replaceAll("-", "+").replaceAll("_", "/");
  const { session_id: id } = JSON.parse(atob(payload)) as { session_id?: unknown };
  return typeof id === "string" && UUID.test(id) ? id : null;
}

async function run(): Promise<Response> {
  const admin = adminClient();
  const started = Date.now();
  // Une base pas encore à jour n'en rend aucune.
  const { data: habits } = await admin.rpc("assistant_habit_claim", { p_limit: AT_ONCE });
  const given = Promise.all(((habits ?? []) as Habit[]).map((h) => habit(admin, h)));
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
  return json({ ready, failed, habits: (await given).length });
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
