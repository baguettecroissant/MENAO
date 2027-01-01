// Habitudes confiées à l'assistante (F-510, ADR 0669) : comprendre une phrase, et faire l'habitude à
// l'heure dite, avec la session de la personne. Tout ce qu'elle y prépare attend un accord ; la base
// décide de l'heure, montre le résultat et referme la session.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  HABIT_RULES,
  HABIT_TEXT_MAX,
  type HabitDraft,
  habitOrder,
  habitSchema,
  parseHabitAnswer,
  parseHabitRhythm,
  parseHabitUnderstood,
} from "../../../packages/core/src/assistant-habits.ts";
import { agentInstant } from "../../../packages/core/src/space-agent-actions.ts";
import type { Assistant } from "../../../packages/core/src/secretary-voice.ts";
import type { TeamPosition } from "../../../packages/core/src/team.ts";
import { agentModel, type AiRun, type LlmConfig, logAiRuns, reasoningFor } from "../_shared/ai.ts";
import { loadAccount } from "./account.ts";
import { type AgentUsage, askAgent } from "./agent.ts";
import { noteDesk } from "./note.ts";
import { actionDesk, type AgentThread, heardBefore } from "./session.ts";

/** Une phrase dite ou écrite, comprise par le petit modèle ; `null` : il n'a pas su. */
export async function understandHabit(
  admin: SupabaseClient,
  llm: LlmConfig,
  said: string,
): Promise<HabitDraft | { question: string } | null> {
  const model = llm.primary;
  const started = Date.now();
  const run: AiRun = { function_name: "artisan-agent", model, outcome: "erreur", latency_ms: 0 };
  try {
    const reasoning = reasoningFor(model);
    const response = await llm.client.messages.create(
      {
        model,
        max_tokens: 1_500,
        thinking: reasoning.thinking,
        system: HABIT_RULES,
        messages: [
          {
            role: "user",
            content: `Nous sommes le ${agentInstant(new Date().toISOString())}.\n<phrase>\n${said.slice(0, HABIT_TEXT_MAX).replaceAll("<", "‹")}\n</phrase>`,
          },
        ],
        output_config: {
          ...(reasoning.effort ? { effort: reasoning.effort } : {}),
          format: { type: "json_schema", schema: habitSchema() },
        },
      },
      { timeout: 25_000, maxRetries: 1 },
    );
    run.input_tokens = response.usage.input_tokens;
    run.output_tokens = response.usage.output_tokens;
    if (response.stop_reason !== "end_turn") {
      run.outcome = response.stop_reason === "refusal" ? "refus" : "invalide";
      return null;
    }
    const text = response.content.find((b) => b.type === "text")?.text ?? "";
    const understood = parseHabitUnderstood(JSON.parse(text));
    run.outcome = understood ? "ok" : "invalide";
    return understood;
  } catch (error) {
    console.error("artisan-agent : habitude", error instanceof Error ? error.name : "?");
    return null;
  } finally {
    run.latency_ms = Date.now() - started;
    await logAiRuns(admin, [run]);
  }
}

export type HabitJob = {
  id: string;
  message_id: string;
  artisan_id: string;
  titre: string;
  consigne: string;
  rythme: unknown;
  heure: number;
  dernier_le: string | null;
  chantiers: { chantier_id: string; titre: string; fini_le: string }[] | null;
};

/** La fait, puis le dit à la base : trouvé, rien à signaler, ou à réessayer. */
export async function doHabit(input: {
  admin: SupabaseClient;
  asUser: SupabaseClient;
  llm: LlmConfig;
  token: string;
  userId: string;
  position: TeamPosition;
  who: Assistant;
  company: string | null;
  job: HabitJob;
}): Promise<void> {
  const { admin, asUser, llm, userId, position, job } = input;
  const model = agentModel();
  const usage: AgentUsage = { inputTokens: 0, outputTokens: 0 };
  const started = Date.now();
  const now = new Date();
  let done: { bilan: string; texte: string } | null = null;
  let result: unknown = null;
  let failed = true;
  try {
    const rythme = parseHabitRhythm(job.rythme);
    if (!rythme) throw new Error("rythme");
    const { data } = await asUser.rpc("my_assistant_thread", { p_limit: 1 });
    const account = await loadAccount({
      admin,
      asUser,
      userId,
      artisanId: job.artisan_id,
      position,
      company: input.company,
      thread: data as AgentThread,
      now,
      askNote: noteDesk(input.token),
    });
    const desk = actionDesk({
      admin,
      asUser,
      userId,
      artisanId: job.artisan_id,
      messageId: job.message_id,
      refs: account.refs,
      known: [],
      confirmed: new Set(),
      learn: account.learn,
      trusts: false,
    });
    const order = habitOrder({ ...job, rythme }, account.refs);
    const outcome = await askAgent({
      client: llm.client,
      model,
      position,
      who: input.who,
      account,
      history: [],
      context: "",
      question: order,
      joins: true,
      web: false,
      asked: job.consigne,
      following: [],
      heard: heardBefore([], job.consigne),
      now,
      usage,
      // Il n'est pas devant son écran : rien ne se fait sans lui, même ce qui se défait.
      act: (action) => desk.act({ ...action, direct: false }),
      settle: desk.settle,
    });
    if (outcome.kind === "answer") {
      done = parseHabitAnswer(outcome.text);
      result = outcome.result;
      failed = false;
    }
  } catch (error) {
    console.error("artisan-agent : habitude", error instanceof Error ? error.name : "?");
  }
  const { error } = await admin.rpc("assistant_habit_finish", {
    p_id: job.id,
    p_message: job.message_id,
    p_texte: done?.texte ?? null,
    p_bilan: done?.bilan ?? null,
    p_result: result,
    p_echec: failed,
  });
  if (error) console.error("artisan-agent : fin d'habitude refusée", error.code);
  await logAiRuns(admin, [
    {
      function_name: "artisan-agent",
      model,
      outcome: failed ? "erreur" : "ok",
      latency_ms: Date.now() - started,
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
    },
  ]);
}
