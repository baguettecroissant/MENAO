// Edge Function plan-chat (F-160, ADR 0346 ; F-388, ADR 0557) : « Demander à MENAO », le chat d'un
// appel d'offres. L'artisan demande ; le modèle part du dossier (plans, relevé, DPGF, contrôle),
// appelle les calculs de packages/core, cherche dans les bibliothèques, regarde les plans, prépare
// des changements à appliquer, puis répond ou demande une précision. Formule Ultimate et nombre de
// questions par mois vérifiés par la base (jeton de l'utilisateur). `stream: true` : les étapes
// arrivent au fil de l'eau. Journal : métriques seules (ai_runs).
import type Anthropic from "@anthropic-ai/sdk";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  type ChatAction,
  describeChatAction,
} from "../../../packages/core/src/plan-chat-actions.ts";
import type { ChatAnswer } from "../../../packages/core/src/plan-chat-tools.ts";
import { llmConfig, logAiRuns, planChatModel } from "../_shared/ai.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import { askPlanChat, type ChatOutcome, type ChatStep, type ChatUsage } from "./chat.ts";
import { cctpReader, findPosts, readDossier } from "./dossier.ts";
import { planImages } from "./images.ts";
import { chatLibrary, loadLibraryData } from "./library.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Plafonds de dépense : par entreprise et par heure, et tous comptes confondus. */
const MAX_PER_HOUR_USER = 30;
const MAX_PER_HOUR = 300;
/** Messages de la conversation repris pour le contexte. */
const HISTORY = 12;

type Stored = {
  role: string;
  content: string;
  result:
    (Partial<ChatAnswer> & { question?: { choix?: string[] }; actions_faites?: number[] }) | null;
};

/** Chiffrage et changements d'une réponse précédente, avec les codes à reprendre. */
function resultText({ result }: Stored): string[] {
  const out: string[] = [];
  const lines = result?.chiffrage?.lignes ?? [];
  if (lines.length > 0) {
    out.push(
      `Chiffrage affiché (code | ouvrage | quantité | prix unitaire en centimes) :\n${lines
        .map((l) =>
          [
            l.code,
            l.libelle,
            `${l.quantite} ${l.unite ?? ""}${l.piece ? `, ${l.piece}` : ""}`,
            l.prix_unitaire_centimes ?? "sans prix",
          ].join(" | "),
        )
        .join("\n")}`,
    );
  }
  const actions = (result?.actions ?? []) as ChatAction[];
  if (actions.length > 0) {
    const done = new Set(result?.actions_faites ?? []);
    out.push(
      `Changements proposés :\n${actions
        .map(
          (a, at) => `- ${describeChatAction(a)} : ${done.has(at) ? "appliqué" : "pas appliqué"}`,
        )
        .join("\n")}`,
    );
  }
  return out;
}

/** Dernières questions et réponses, et ce que les deux dernières réponses affichent. */
async function conversation(
  asUser: SupabaseClient,
  tenderId: string,
): Promise<{ history: Anthropic.MessageParam[]; results: string }> {
  const { data } = await asUser
    .from("tender_chat_messages")
    .select("role, content, result")
    .eq("tender_id", tenderId)
    .order("created_at", { ascending: false })
    .limit(HISTORY);
  const rows = ((data ?? []) as Stored[]).reverse();
  // La conversation commence par une question de l'artisan.
  while (rows[0] && rows[0].role !== "artisan") rows.shift();
  const results = rows
    .filter((m) => m.role !== "artisan")
    .slice(-2)
    .flatMap(resultText);
  return {
    history: rows.map((m) => {
      const choices = m.result?.question?.choix ?? [];
      return {
        role: m.role === "artisan" ? "user" : "assistant",
        content: `${m.content}${choices.length ? `\n(Choix proposés : ${choices.join(" ; ")})` : ""}`,
      };
    }),
    results: results.length
      ? `<resultats_precedents>\n${results.join("\n")}\n</resultats_precedents>`
      : "",
  };
}

/** Page que l'artisan a sous les yeux, quand l'écran la dit. */
function viewText(value: unknown, files: number): string {
  const v = (value ?? {}) as { fichier?: unknown; page?: unknown };
  const file = Number(v.fichier);
  const page = Number(v.page ?? 1);
  return Number.isInteger(file) && file >= 1 && file <= files && Number.isInteger(page) && page >= 1
    ? `L'artisan regarde le fichier ${file}, page ${page}.`
    : "";
}

/** Réponse au fil de l'eau : une étape par événement, puis le résultat. */
function streamed(
  work: (onStep: (step: ChatStep) => void) => Promise<Record<string, unknown>>,
): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let open = true;
      const send = (event: Record<string, unknown>) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          // Page quittée : la question se finit quand même et la réponse s'enregistre.
          open = false;
        }
      };
      const job = work((step) => send({ type: "etape", ...step })).then((result) => {
        send({ type: "fin", ...result });
        if (open) controller.close();
      });
      (
        globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }
      ).EdgeRuntime?.waitUntil(job);
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" },
  });
}

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const admin = adminClient();
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: null };
    const user = userData?.user;
    if (!user || user.is_anonymous) return json({ status: "forbidden" }, 401);

    const body = (await req.json().catch(() => null)) as {
      tenderId?: unknown;
      question?: unknown;
      vue?: unknown;
      stream?: unknown;
    } | null;
    const tenderId = typeof body?.tenderId === "string" ? body.tenderId : "";
    const question = typeof body?.question === "string" ? body.question.trim() : "";
    if (!UUID.test(tenderId) || question.length < 2 || question.length > 2000) {
      return json({ status: "invalid" }, 400);
    }

    // Appels à la base avec le jeton de l'utilisateur : formule, entreprise et quota vérifiés.
    const asUser = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
    const { data: quota, error: quotaError } = await asUser.rpc("artisan_plan_chat_quota");
    if (quotaError)
      return json({ status: quotaError.code === "42501" ? "forbidden" : "error" }, 403);
    const { used, limit } = quota as { used: number; limit: number };
    if (used >= limit) return json({ status: "quota", used, limit });

    const limits = await Promise.all(
      [
        [`plan-chat:user:${user.id}`, MAX_PER_HOUR_USER],
        ["plan-chat:all", MAX_PER_HOUR],
      ].map(([key, max]) =>
        admin.rpc("consume_rate_limit", { p_key: key, p_max: max, p_window_seconds: 3600 }),
      ),
    );
    if (!limits.every(({ data }) => data === true)) return json({ status: "busy" }, 429);

    const llm = llmConfig();
    if (!llm) return json({ status: "unavailable" }, 503);
    const [dossier, { history, results }, { data: trades }] = await Promise.all([
      readDossier(asUser, tenderId),
      conversation(asUser, tenderId),
      admin.from("trades").select("code, label").eq("active", true).order("sort_order"),
    ]);
    if (!dossier) return json({ status: "invalid" }, 404);

    const answerIt = async (onStep?: (step: ChatStep) => void) => {
      const model = planChatModel();
      const usage: ChatUsage = { inputTokens: 0, outputTokens: 0 };
      const started = Date.now();
      let outcome: ChatOutcome;
      try {
        outcome = await askPlanChat({
          client: llm.client,
          model,
          dossier: {
            ...dossier,
            posts: (text, lot) => findPosts(dossier.rows, text, lot),
            cctp: cctpReader(dossier),
          },
          trades: (trades ?? []).map((t) => `${t.code} : ${t.label}`).join("\n"),
          history,
          context: [results, viewText(body?.vue, dossier.files.length)].filter(Boolean).join("\n"),
          question,
          library: chatLibrary(() =>
            loadLibraryData(admin, asUser, dossier.artisanId, dossier.trades),
          ),
          images: planImages(admin, dossier.files),
          usage,
          onStep,
        });
      } catch (error) {
        console.error(
          "plan-chat : appel du modèle impossible",
          error instanceof Error ? error.name : "?",
        );
        outcome = { kind: "failed", reason: "invalid" };
      }
      await logAiRuns(admin, [
        {
          function_name: "plan-chat",
          model,
          outcome: outcome.kind === "failed" ? "erreur" : "ok",
          latency_ms: Date.now() - started,
          input_tokens: usage.inputTokens,
          output_tokens: usage.outputTokens,
        },
      ]);
      if (outcome.kind === "failed") {
        return { status: outcome.reason === "timeout" ? "timeout" : "error", code: 502 };
      }

      const answer = outcome.kind === "answer" ? outcome.answer : outcome.question;
      const result =
        outcome.kind === "question"
          ? { ...outcome.result, question: { texte: outcome.question, choix: outcome.choices } }
          : outcome.result;
      const { data: messageId, error: saveError } = await asUser.rpc("artisan_save_plan_chat", {
        p_tender_id: tenderId,
        p_question: question,
        p_answer: answer,
        p_result: result,
      });
      if (saveError) {
        return saveError.code === "53400"
          ? { status: "quota", code: 200 }
          : { status: "error", code: 500 };
      }
      return {
        status: "ok",
        code: 200,
        messageId,
        kind: outcome.kind,
        answer,
        result,
        used: used + 1,
        limit,
      };
    };
    if (body?.stream === true) {
      return streamed(async (onStep) => {
        const { code: _, ...result } = await answerIt(onStep);
        return result;
      });
    }
    const { code, ...result } = await answerIt();
    return json(result, code);
  }),
);
