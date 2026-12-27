// Fiche d'un appel de la secrétaire (F-276, ADR 0472), au rapport de fin d'appel de Vapi : la
// conversation écrite (jamais l'audio), un résumé en deux ou trois phrases, l'issue de l'appel et
// quelques détails. Analyse : celle de Vapi quand l'assistante a le plan d'analyse de MENAO
// (`analysis.structuredData` au schéma de @menao/core), sinon Claude côté serveur ; sans modèle
// disponible, le résumé de Vapi seul (ou rien). Enregistré par `voice_secretary_call_report`,
// idempotent sur l'identifiant de l'appel ; le message ou le rendez-vous pris pendant l'appel y est
// déjà rattaché. Aucune donnée personnelle dans les journaux (statut, modèle et durées seulement).
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  SECRETARY_CALL_ANALYSIS_JSON_SCHEMA,
  SECRETARY_CALL_ANALYSIS_PROMPT,
  callTranscriptText,
  callerTurns,
  outcomeAtEnd,
  parseCallAnalysis,
  vapiCallReport,
  type CallAnalysis,
  type CallTurn,
} from "../../../packages/core/src/secretary-calls.ts";
import { llmConfig, logAiRuns, reasoningFor, type AiRun } from "../_shared/ai.ts";

/** Résumé par Claude (Haiku) : quelques secondes ; Vapi n'attend pas la réponse du rapport. */
const SUMMARY_TIMEOUT_MS = 15_000;

async function summarize(admin: SupabaseClient, turns: CallTurn[]): Promise<CallAnalysis | null> {
  const llm = llmConfig();
  if (!llm) return null;
  const model = llm.primary;
  const run: AiRun = { function_name: "voice-assistant", model, outcome: "erreur", latency_ms: 0 };
  const started = Date.now();
  try {
    const reasoning = reasoningFor(model);
    const response = await llm.client.messages.create(
      {
        model,
        max_tokens: reasoning.effort ? 4000 : 1200,
        thinking: reasoning.thinking,
        system: [
          {
            type: "text",
            text: SECRETARY_CALL_ANALYSIS_PROMPT,
            cache_control: { type: "ephemeral" },
          },
        ],
        messages: [
          {
            role: "user",
            content: `Conversation de l'appel :\n\n${callTranscriptText(turns)}`,
          },
        ],
        output_config: {
          ...(reasoning.effort ? { effort: reasoning.effort } : {}),
          format: { type: "json_schema", schema: SECRETARY_CALL_ANALYSIS_JSON_SCHEMA },
        },
      },
      { timeout: SUMMARY_TIMEOUT_MS, maxRetries: 0 },
    );
    run.latency_ms = Date.now() - started;
    run.input_tokens = response.usage?.input_tokens ?? null;
    run.output_tokens = response.usage?.output_tokens ?? null;
    if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") {
      run.outcome = response.stop_reason === "refusal" ? "refus" : "invalide";
      return null;
    }
    const text = response.content.find((b) => b.type === "text")?.text ?? "";
    const analysis = parseCallAnalysis(JSON.parse(text));
    run.outcome = analysis ? "ok" : "invalide";
    return analysis;
  } catch (error) {
    run.latency_ms = Date.now() - started;
    run.outcome = error instanceof SyntaxError ? "invalide" : "erreur";
    console.error(
      "voice-assistant : résumé de l'appel en échec",
      error instanceof Error ? error.name : "",
    );
    return null;
  } finally {
    await logAiRuns(admin, [run]);
  }
}

/** Enregistre la fiche de l'appel ; ne lève jamais (le décompte des minutes reste fait). */
export async function recordSecretaryCall(
  admin: SupabaseClient,
  input: {
    artisanId: string;
    callId: string;
    message: unknown;
    channel: "essai" | "telephone";
    callerPhone: string | null;
    durationSeconds: number | null;
  },
): Promise<void> {
  try {
    const report = vapiCallReport(input.message);
    // Personne n'a parlé : rien à résumer.
    const spoke = callerTurns(report.turns) > 0;
    const analysis = spoke
      ? (parseCallAnalysis(report.structured, report.summary) ??
        (await summarize(admin, report.turns)))
      : null;
    const { error } = await admin.rpc("voice_secretary_call_report", {
      p_artisan_id: input.artisanId,
      p_call_id: input.callId,
      p_channel: input.channel,
      p_caller_phone: input.callerPhone ?? undefined,
      p_caller_phone_captured: input.callerPhone !== null,
      p_started_at: report.startedAt ?? undefined,
      p_duration_s: input.durationSeconds === null ? undefined : Math.round(input.durationSeconds),
      // F-423 : un client n'est jamais classé « sans suite » parce qu'un résumé a échoué.
      p_outcome: outcomeAtEnd({
        analysis: analysis?.outcome ?? null,
        spoke,
        callerKnown: input.channel === "telephone" && input.callerPhone !== null,
      }),
      // Sans analyse : le résumé de Vapi, s'il y en a un.
      p_summary: (analysis ? analysis.summary : report.summary) ?? undefined,
      p_caller_name: analysis?.callerName ?? undefined,
      p_city: analysis?.city ?? undefined,
      p_details: analysis?.details ?? {},
      p_transcript: report.turns,
    });
    if (error) console.error("voice-assistant : fiche de l'appel non enregistrée", error.code);
  } catch (error) {
    console.error(
      "voice-assistant : fiche de l'appel en échec",
      error instanceof Error ? error.name : "",
    );
  }
}
