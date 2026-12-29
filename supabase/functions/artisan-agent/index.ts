// Edge Function artisan-agent (F-422, ADR 0590) : l'assistante personnelle de l'artisan. Elle lit
// tout son espace, agit quand le geste se défait, prépare quand il part chez un client. La demande
// continue même si la page est quittée ; la réponse attend dans le fil. Quota et droits vérifiés par
// la base (jeton de la personne). Journal : métriques seules (ai_runs).
import { createClient } from "@supabase/supabase-js";
import { spellMenao } from "../../../packages/core/src/menao-name.ts";
import {
  agentFilesSentence,
  type AgentOutgoing,
  readAgentOutgoing,
} from "../../../packages/core/src/agent-files.ts";
import {
  AGENT_QUESTION_MAX_LENGTH,
  agentConfirms,
} from "../../../packages/core/src/space-agent-tools.ts";
import { assistantOf } from "../../../packages/core/src/secretary-voice.ts";
import { parseTeamContext } from "../../../packages/core/src/team.ts";
import { agentModel, llmConfig, logAiRuns } from "../_shared/ai.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { fromApplication, withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import { loadAccount } from "./account.ts";
import { type AgentOutcome, type AgentUsage, askAgent } from "./agent.ts";
import { noteDesk } from "./note.ts";
import { emptyTrash, filesDesk, keepFiles, recentFiles, takeFiles } from "./files.ts";
import {
  actionDesk,
  type AgentThread,
  confirmable,
  heardBefore,
  historyOf,
  threadLimit,
} from "./session.ts";

/** Plafonds de dépense : par personne et par heure, et tous comptes confondus. */
const MAX_PER_HOUR_USER = 60;
const MAX_PER_HOUR = 1500;
/** Demandes avec photos, vidéos ou documents, par personne : elles coûtent davantage. */
const MAX_WITH_FILES_PER_HOUR = 25;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Send = (event: Record<string, unknown>) => void;

/** Réponse au fil de l'eau : étapes, gestes, puis la réponse. La page quittée n'arrête rien. */
function streamed(work: (send: Send) => Promise<void>): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let open = true;
      const send: Send = (event) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          open = false;
        }
      };
      const job = work(send).then(() => {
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
      question?: unknown;
      chantierId?: unknown;
      fichiers?: unknown;
    } | null;
    const sent: AgentOutgoing[] | null = readAgentOutgoing(body?.fichiers, user.id);
    if (!sent) return json({ status: "fichier" });
    const question =
      (typeof body?.question === "string" ? spellMenao(body.question.trim()) : "") ||
      (sent.length > 0 ? agentFilesSentence(sent) : "");
    if (question.length < 1 || question.length > AGENT_QUESTION_MAX_LENGTH) {
      return json({ status: "invalid" }, 400);
    }
    const llm = llmConfig();
    if (!llm) return json({ status: "unavailable" }, 503);
    const asUser = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
    const place = parseTeamContext((await asUser.rpc("my_team_context")).data);
    if (!place?.artisanId) return json({ status: "forbidden" }, 403);
    // Plafond de la personne d'abord : un compte qui insiste n'entame pas celui de tous.
    for (const [key, max] of [
      [`artisan-agent:user:${user.id}`, MAX_PER_HOUR_USER],
      ["artisan-agent:all", MAX_PER_HOUR],
    ] as const) {
      const { data } = await admin.rpc("consume_rate_limit", {
        p_key: key,
        p_max: max,
        p_window_seconds: 3600,
      });
      if (data !== true) return json({ status: "busy" }, 429);
    }
    if (sent.length > 0) {
      const { data } = await admin.rpc("consume_rate_limit", {
        p_key: `artisan-agent:fichiers:${user.id}`,
        p_max: MAX_WITH_FILES_PER_HOUR,
        p_window_seconds: 3600,
      });
      if (data !== true) return json({ status: "busy" }, 429);
    }
    // Contrôlées avant de compter la question : une pièce illisible ne coûte rien.
    const files = await takeFiles(admin, sent);
    if (typeof files === "string") {
      return json({ status: files === "lourd" ? "fichier_lourd" : "fichier" });
    }
    const asked = await asUser.rpc("assistant_ask", { p_question: question });
    if (asked.error) {
      const { code } = asked.error;
      if (code === "55P03") return json({ status: "occupee" }, 409);
      if (code === "53400") return json({ status: "quota" });
      return json(
        { status: code === "42501" ? "forbidden" : "error" },
        code === "42501" ? 403 : 500,
      );
    }
    const ids = asked.data as { question_id: string; reponse_id: string; artisan_id: string };

    return streamed(async (send) => {
      send({ type: "debut", question_id: ids.question_id, reponse_id: ids.reponse_id });
      const model = agentModel();
      const usage: AgentUsage = { inputTokens: 0, outputTokens: 0 };
      const started = Date.now();
      const now = new Date();
      const askNote = noteDesk(token ?? "");
      /** Chantiers dont le devis vient d'être écrit. */
      const quoted = new Set<string>();
      let outcome: AgentOutcome = { kind: "failed", reason: "invalid" };
      try {
        const kept = files.length
          ? keepFiles(admin, files, sent, {
              messageId: ids.question_id,
              userId: user.id,
              artisanId: ids.artisan_id,
            }).catch((error) => {
              // La réponse compte plus que la copie gardée dans le fil.
              console.error("artisan-agent :", error instanceof Error ? error.message : "?");
            })
          : null;
        const { data } = await asUser.rpc("my_assistant_thread", { p_limit: threadLimit });
        const thread = data as AgentThread;
        const { position } = place;
        const account = await loadAccount({
          admin,
          asUser,
          userId: user.id,
          artisanId: ids.artisan_id,
          position,
          company: place.company,
          thread,
          now,
          askNote,
        });
        const before = thread.messages.filter(
          (m) => m.id !== ids.question_id && m.id !== ids.reponse_id,
        );
        const recent = await recentFiles(admin, before, files, now);
        await kept;
        const pieces = filesDesk({
          admin,
          llm,
          artisanId: ids.artisan_id,
          refs: account.refs,
          fresh: files,
          recent,
        });
        const history = historyOf(before, account.refs, recent);
        const desk = actionDesk({
          admin,
          asUser,
          userId: user.id,
          artisanId: ids.artisan_id,
          messageId: ids.reponse_id,
          refs: account.refs,
          known: before.flatMap((m) => m.actions),
          confirmed: agentConfirms(question) ? confirmable(before, now) : new Set<string>(),
          learn: account.learn,
          files: pieces,
          onAction: (action) => {
            const written = action.kind === "devis" && action.status === "faite";
            const { chantier } = action.view;
            if (written && chantier) quoted.add(chantier);
            send({ type: "action", action });
          },
        });
        const site =
          typeof body?.chantierId === "string" && UUID.test(body.chantierId)
            ? account.book.chantiers.get(body.chantierId)
            : undefined;
        outcome = await askAgent({
          client: llm.client,
          model,
          position,
          who: assistantOf(place.assistant),
          account,
          history,
          context: site
            ? `L'artisan a sous les yeux le chantier [${account.refs.ref("chantier", site.id)}] ${site.title}${site.client ? ` (${site.client})` : ""}.`
            : "",
          question,
          files,
          desk: pieces,
          inApp: fromApplication(req),
          joins: body?.fichiers !== undefined,
          asked: [before.findLast((m) => m.role === "artisan")?.content, question]
            .filter(Boolean)
            .join("\n"),
          following: (before.findLast((m) => m.role === "assistante")?.actions ?? []).map(
            (a) => a.kind,
          ),
          heard: heardBefore(before, question),
          now,
          usage,
          act: desk.act,
          settle: desk.settle,
          onStep: (step) => send({ type: "etape", ...step }),
        });
      } catch (error) {
        console.error(
          "artisan-agent : réponse impossible",
          error instanceof Error ? error.name : "?",
        );
      }
      const failed = outcome.kind === "failed";
      const content = outcome.kind === "answer" ? outcome.text : "";
      const result = outcome.kind === "answer" ? outcome.result : null;
      await Promise.all([
        admin
          .from("assistant_messages")
          .update({ status: failed ? "echec" : "terminee", content, result })
          .eq("id", ids.reponse_id),
        logAiRuns(admin, [
          {
            function_name: "artisan-agent",
            model,
            outcome: failed ? "erreur" : "ok",
            latency_ms: Date.now() - started,
            input_tokens: usage.inputTokens,
            output_tokens: usage.outputTokens,
          },
        ]),
      ]);
      send({
        type: "fin",
        status:
          outcome.kind === "failed" ? (outcome.reason === "timeout" ? "timeout" : "error") : "ok",
        content,
        result,
      });
      // Devis écrit : sa note technique se prépare pendant que l'artisan le relit.
      await Promise.all([...quoted].map(askNote));
      await emptyTrash(admin).catch(() => undefined);
    });
  }),
);
