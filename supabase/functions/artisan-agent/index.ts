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
import {
  parseAgentMission,
  parseAgentPreferences,
} from "../../../packages/core/src/space-agent-memory.ts";
import { assistantOf } from "../../../packages/core/src/secretary-voice.ts";
import { parseTeamContext } from "../../../packages/core/src/team.ts";
import { agentModel, type AiRun, llmConfig, logAiRuns } from "../_shared/ai.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { fromApplication, withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import { loadAccount } from "./account.ts";
import { type AgentOutcome, type AgentUsage, askAgent, warmAgent } from "./agent.ts";
import { noteDesk } from "./note.ts";
import { SPOKEN, writtenFrom } from "./rules.ts";
import { filesDesk, keepFiles, recentFiles, takeFiles } from "./files.ts";
import { emptyTrash } from "../_shared/trash.ts";
import { callContext } from "./call.ts";
import { doHabit, type HabitJob, understandHabit } from "./habit.ts";
import { learnFrom } from "./memory.ts";
import {
  actionDesk,
  actionText,
  type AgentThread,
  confirmable,
  heardBefore,
  historyOf,
  threadLimit,
} from "./session.ts";

/** Plafonds de dépense : par personne et par heure (une conversation parlée va vite), et tous
 *  comptes confondus. */
const MAX_PER_HOUR_USER = 120;
const MAX_PER_HOUR = 1500;
/** Conversations ouvertes, par personne : chacune met la consigne en mémoire. */
const MAX_WARM_PER_HOUR = 20;
/** Demandes avec photos, vidéos ou documents, par personne : elles coûtent davantage. */
const MAX_WITH_FILES_PER_HOUR = 25;
/** Habitudes dites sur leur page, par personne (F-510). */
const MAX_UNDERSTOOD_PER_HOUR = 40;
/** Passages d'une longue mission, 90 secondes environ chacun (F-472). */
const MAX_PASSAGES = 6;
const HEARTBEAT_MS = 20_000;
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

/** Passe la suite d'une longue mission à un nouvel appel de la fonction, avec le jeton de la personne. */
async function handOver(token: string, body: Record<string, unknown>): Promise<boolean> {
  try {
    const response = await fetch(`${env("SUPABASE_URL")}/functions/v1/artisan-agent`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: env("SUPABASE_ANON_KEY"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    // Son flux n'intéresse personne : l'écran relit le fil.
    const streaming = response.headers.get("Content-Type")?.includes("event-stream") === true;
    await response.body?.cancel();
    return response.ok && streaming;
  } catch (error) {
    console.error("artisan-agent : suite", error instanceof Error ? error.name : "?");
    return false;
  }
}

Deno.serve(
  withCors(async (req) => {
    // Réveil, avant la première phrase (F-485) : rien n'est lu.
    if (req.method === "GET") return new Response(null, { status: 204 });
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const admin = adminClient();
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    const asUser = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
    // Lues ensemble : à la voix, chaque aller-retour s'entend.
    const [userData, team] = token
      ? await Promise.all([
          admin.auth.getUser(token).then((r) => r.data),
          asUser.rpc("my_team_context").then((r) => r.data),
        ])
      : [null, null];
    const user = userData?.user;
    if (!user || user.is_anonymous) return json({ status: "forbidden" }, 401);

    const body = (await req.json().catch(() => null)) as {
      question?: unknown;
      chantierId?: unknown;
      fichiers?: unknown;
      /** Suite d'une longue mission, demandée par la fonction elle-même : réponse et passage. */
      suite?: unknown;
      passage?: unknown;
      inApp?: unknown;
      joins?: unknown;
      /** Il lui parle et l'écoute (F-485). */
      voix?: unknown;
      /** Il ouvre la conversation (F-495) : rien n'est demandé, la première réponse viendra plus vite. */
      reveil?: unknown;
      /** Pendant qu'elle l'appelle pour le point (F-510). */
      appel?: unknown;
      /** Habitude à faire maintenant, demandée par la préparation avec la session de la personne. */
      habitude?: unknown;
      /** Habitude dite en une phrase, à comprendre. */
      comprendre?: unknown;
    } | null;
    if (body?.reveil === true) {
      const llm = llmConfig();
      const place = parseTeamContext(team);
      if (!llm || !place?.artisanId) return new Response(null, { status: 204 });
      const { data } = await admin.rpc("consume_rate_limit", {
        p_key: `artisan-agent:reveil:${user.id}`,
        p_max: MAX_WARM_PER_HOUR,
        p_window_seconds: 3600,
      });
      if (data !== true) return new Response(null, { status: 204 });
      const started = Date.now();
      const model = agentModel();
      try {
        const usage = await warmAgent({
          client: llm.client,
          model,
          position: place.position,
          who: assistantOf(place.assistant),
          inApp: fromApplication(req),
          joins: body.joins === true,
          web: env("AI_AGENT_WEB") !== "non",
        });
        await logAiRuns(admin, [
          {
            function_name: "artisan-agent",
            model,
            outcome: "ok",
            latency_ms: Date.now() - started,
            input_tokens: usage.inputTokens,
            output_tokens: usage.outputTokens,
          },
        ]);
      } catch (error) {
        // Sans mise en mémoire, la première réponse est seulement plus lente.
        console.error("artisan-agent : réveil", error instanceof Error ? error.name : "?");
      }
      return new Response(null, { status: 204 });
    }
    if (typeof body?.comprendre === "string") {
      const llm = llmConfig();
      const place = parseTeamContext(team);
      if (!llm) return json({ status: "unavailable" }, 503);
      if (!place?.artisanId || place.position === "ouvrier") {
        return json({ status: "forbidden" }, 403);
      }
      const { data } = await admin.rpc("consume_rate_limit", {
        p_key: `artisan-agent:comprendre:${user.id}`,
        p_max: MAX_UNDERSTOOD_PER_HOUR,
        p_window_seconds: 3600,
      });
      if (data !== true) return json({ status: "busy" }, 429);
      const said = spellMenao(body.comprendre.trim());
      const understood = said.length >= 5 ? await understandHabit(admin, llm, said) : null;
      return json(understood ? { status: "ok", ...understood } : { status: "flou" });
    }
    if (typeof body?.habitude === "string") {
      const llm = llmConfig();
      const place = parseTeamContext(team);
      if (!llm || !UUID.test(body.habitude) || !place?.artisanId) {
        return json({ status: "forbidden" }, 403);
      }
      // `null` : déjà prise, ou plus à faire. Seule la base met une habitude en route.
      const { data } = await admin.rpc("assistant_habit_context", {
        p_id: body.habitude,
        p_user: user.id,
      });
      if (!data) return json({ status: "rien" });
      const { position, company, assistant } = place;
      return streamed(() =>
        doHabit({
          admin,
          asUser,
          llm,
          token: token ?? "",
          userId: user.id,
          position,
          who: assistantOf(assistant),
          company,
          job: data as HabitJob,
        }),
      );
    }
    const next =
      typeof body?.suite === "string" && UUID.test(body.suite)
        ? { id: body.suite, passage: Number(body.passage) }
        : null;
    if (next && !(next.passage >= 2 && next.passage <= MAX_PASSAGES)) {
      return json({ status: "invalid" }, 400);
    }
    const sent: AgentOutgoing[] | null = next ? [] : readAgentOutgoing(body?.fichiers, user.id);
    if (!sent) return json({ status: "fichier" });
    const written =
      (typeof body?.question === "string" ? spellMenao(body.question.trim()) : "") ||
      (sent.length > 0 ? agentFilesSentence(sent) : "");
    if (!next && (written.length < 1 || written.length > AGENT_QUESTION_MAX_LENGTH)) {
      return json({ status: "invalid" }, 400);
    }
    const llm = llmConfig();
    if (!llm) return json({ status: "unavailable" }, 503);
    const place = parseTeamContext(team);
    if (!place?.artisanId) return json({ status: "forbidden" }, 403);
    const { artisanId, position } = place;
    const under = async (key: string, max: number) =>
      (
        await admin.rpc("consume_rate_limit", {
          p_key: key,
          p_max: max,
          p_window_seconds: 3600,
        })
      ).data === true;
    // Plafond de la personne d'abord : un compte qui insiste n'entame pas celui de tous.
    if (!(await under(`artisan-agent:${next ? "suite" : "user"}:${user.id}`, MAX_PER_HOUR_USER))) {
      return json({ status: "busy" }, 429);
    }
    const calling =
      !next && typeof body?.appel === "string" && UUID.test(body.appel) ? body.appel : null;
    const now = new Date();
    const askNote = noteDesk(token ?? "");
    // Son compte se lit pendant que la question s'enregistre : une demi-seconde de blanc en moins.
    const reading = (async () => {
      const { data } = await asUser.rpc("my_assistant_thread", { p_limit: threadLimit });
      const thread = data as AgentThread;
      const account = await loadAccount({
        admin,
        asUser,
        userId: user.id,
        artisanId,
        position,
        company: place.company,
        thread,
        now,
        askNote,
      });
      return { thread, account };
    })();
    // Demande refusée ci-dessous : cette lecture ne sert plus, ratée ou non.
    reading.catch(() => undefined);
    if (!(await under("artisan-agent:all", MAX_PER_HOUR))) return json({ status: "busy" }, 429);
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
    const asked = next
      ? await asUser.rpc("assistant_continue", { p_message_id: next.id, p_passage: next.passage })
      : await asUser.rpc("assistant_ask", {
          p_question: written,
          ...(calling && { p_appel: calling }),
          // Parlée : ses minutes de voix, pas ses questions du mois (F-511).
          ...(body?.voix === true && { p_voix: true }),
        });
    if (asked.error) {
      const { code } = asked.error;
      if (code === "55P03") return json({ status: "occupee" }, 409);
      if (code === "53400") return json({ status: "quota" });
      return json(
        { status: code === "42501" ? "forbidden" : "error" },
        code === "42501" ? 403 : 500,
      );
    }
    // Passage déjà pris, ou conversation effacée entre-temps.
    if (!asked.data) return json({ status: "rien" });
    const ids = asked.data as {
      question_id: string;
      reponse_id: string;
      artisan_id: string;
      question?: string;
      mission?: unknown;
      questions?: unknown;
    };
    const question = next ? (ids.question ?? "") : written;
    const passage = next?.passage ?? 1;
    const inApp = next ? body?.inApp === true : fromApplication(req);
    const joins = next ? body?.joins === true : body?.fichiers !== undefined;

    return streamed(async (send) => {
      send({
        type: "debut",
        question_id: ids.question_id,
        reponse_id: ids.reponse_id,
        questions: ids.questions,
      });
      const model = agentModel();
      const usage: AgentUsage = { inputTokens: 0, outputTokens: 0 };
      const started = Date.now();
      const run = (failed: boolean): AiRun => ({
        function_name: "artisan-agent",
        model,
        outcome: failed ? "erreur" : "ok",
        latency_ms: Date.now() - started,
        input_tokens: usage.inputTokens,
        output_tokens: usage.outputTokens,
      });
      /** Chantiers dont le devis vient d'être écrit. */
      const quoted = new Set<string>();
      let outcome: AgentOutcome = { kind: "failed", reason: "invalid" };
      /** Tant qu'il bat, l'écran sait que la réponse arrive (F-472). */
      const alive = async () => {
        await admin
          .from("assistant_messages")
          .update({ vu_at: new Date().toISOString() })
          .eq("id", ids.reponse_id)
          .eq("status", "en_cours");
      };
      const heart = setInterval(() => void alive().catch(() => undefined), HEARTBEAT_MS);
      let study: (() => Promise<void>) | null = null;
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
        // Ce qu'elle a à dire pendant l'appel, et comment ; `null` : ce n'est pas un appel.
        const [{ thread, account }, call] = await Promise.all([
          reading,
          calling ? callContext(asUser, calling) : null,
        ]);
        const before = thread.messages.filter(
          (m) => m.id !== ids.question_id && m.id !== ids.reponse_id,
        );
        /** Ce que les passages d'avant ont déjà fait. */
        const earlier = next
          ? (thread.messages.find((m) => m.id === ids.reponse_id)?.actions ?? [])
          : [];
        const recent = await recentFiles(
          admin,
          next ? thread.messages.filter((m) => m.id !== ids.reponse_id) : before,
          files,
          now,
        );
        const shown = next ? (recent.get(ids.question_id) ?? []) : files;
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
        const near = new Set<string>();
        let noted = false;
        const desk = actionDesk({
          admin,
          asUser,
          userId: user.id,
          artisanId: ids.artisan_id,
          messageId: ids.reponse_id,
          refs: account.refs,
          known: before.flatMap((m) => m.actions),
          earlier,
          // Au téléphone, « oui » prépare : il valide sur l'écran, après l'appel.
          confirmed:
            !call && agentConfirms(question) ? confirmable(before, now) : new Set<string>(),
          learn: account.learn,
          files: pieces,
          onAction: (action) => {
            const written = action.kind === "devis" && action.status === "faite";
            const { chantier } = action.view;
            if (chantier) near.add(chantier);
            if (action.kind === "retenir") noted = true;
            if (written && chantier) quoted.add(chantier);
            send({ type: "action", action });
          },
        });
        const site =
          typeof body?.chantierId === "string" && UUID.test(body.chantierId)
            ? account.book.chantiers.get(body.chantierId)
            : undefined;
        if (site) near.add(site.id);
        const previous = before.findLast((m) => m.role === "artisan")?.content;
        const reglages = parseAgentPreferences(thread.reglages);
        // Base pas encore à jour : elle retient seulement ce qu'on lui demande.
        study = async () => {
          if (!reglages?.apprendre) return;
          await learnFrom({
            admin,
            asUser,
            llm,
            userId: user.id,
            artisanId: ids.artisan_id,
            book: account.book,
            refs: account.refs,
            said: [previous, question].filter((x): x is string => Boolean(x)),
            near,
            kept: noted,
          });
        };
        outcome = await askAgent({
          client: llm.client,
          model,
          position,
          who: assistantOf(place.assistant),
          account,
          history,
          context: [
            writtenFrom(inApp),
            site
              ? `L'artisan a sous les yeux le chantier [${account.refs.ref("chantier", site.id)}] ${site.title}${site.client ? ` (${site.client})` : ""}.`
              : "",
            call ?? (body?.voix === true ? SPOKEN : ""),
          ]
            .filter(Boolean)
            .join("\n"),
          question,
          files: shown,
          desk: pieces,
          inApp,
          joins,
          web: env("AI_AGENT_WEB") !== "non",
          canRelay: reglages !== null && passage < MAX_PASSAGES,
          ...(next
            ? {
                mission: {
                  steps: parseAgentMission(ids.mission),
                  done: earlier.map((a) => actionText(a, account.refs)).join("\n"),
                },
              }
            : {}),
          onMission: async (etapes) => {
            send({ type: "mission", etapes });
            await admin
              .from("assistant_messages")
              .update({ mission: etapes, vu_at: new Date().toISOString() })
              .eq("id", ids.reponse_id);
          },
          asked: [previous, question].filter(Boolean).join("\n"),
          following: (before.findLast((m) => m.role === "assistante")?.actions ?? []).map(
            (a) => a.kind,
          ),
          heard: heardBefore(before, question),
          now,
          usage,
          act: desk.act,
          settle: desk.settle,
          onStep: (step) => send({ type: "etape", ...step }),
          onSay: (texte) => send({ type: "dit", texte }),
          spoken: body?.voix === true,
        });
      } catch (error) {
        console.error(
          "artisan-agent : réponse impossible",
          error instanceof Error ? error.name : "?",
        );
      }
      clearInterval(heart);
      if (outcome.kind === "relay") {
        await logAiRuns(admin, [run(false)]);
        const taken = await handOver(token ?? "", {
          suite: ids.reponse_id,
          passage: passage + 1,
          inApp,
          joins,
        });
        if (taken) {
          await Promise.all([...quoted].map(askNote));
          return;
        }
        outcome = { kind: "failed", reason: "timeout" };
      }
      const failed = outcome.kind === "failed";
      const content = outcome.kind === "answer" ? outcome.text : "";
      const result = outcome.kind === "answer" ? outcome.result : null;
      await Promise.all([
        admin
          .from("assistant_messages")
          .update({ status: failed ? "echec" : "terminee", content, result })
          .eq("id", ids.reponse_id),
        logAiRuns(admin, [run(failed)]),
      ]);
      send({
        type: "fin",
        status:
          outcome.kind === "failed" ? (outcome.reason === "timeout" ? "timeout" : "error") : "ok",
        content,
        result,
      });
      // Longue mission : il a sans doute rangé son téléphone.
      if (passage > 1 && !failed) {
        await admin.rpc("assistant_mission_done", { p_message_id: ids.reponse_id });
      }
      // Devis écrit : sa note technique se prépare pendant que l'artisan le relit.
      await Promise.all([
        ...[...quoted].map(askNote),
        failed
          ? null
          : study?.().catch((error: unknown) => {
              console.error("agent-memory :", error instanceof Error ? error.name : "?");
            }),
      ]);
      await emptyTrash(admin).catch(() => undefined);
    });
  }),
);
