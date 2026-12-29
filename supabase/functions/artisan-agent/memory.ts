// Ce que l'assistante apprend (F-472, ADR 0635). Après chaque réponse, un petit modèle relit les seuls
// mots de l'artisan et ce qu'il a corrigé après elle, et garde ce qui resservira. Le texte d'un client
// n'y entre jamais. Tout se lit et s'efface dans « Ce que Manon sait » ; rien dans les journaux.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  agentLearnSchema,
  AGENT_LEARN_RULES,
  type AgentLearned,
  type AgentLearnTarget,
  agentLearnText,
  type AgentLesson,
  parseAgentLearned,
} from "../../../packages/core/src/space-agent-memory.ts";
import { agentFlat, agentMatches } from "../../../packages/core/src/space-agent-context.ts";
import type { AgentBook } from "../../../packages/core/src/space-agent-actions.ts";
import type { AgentRefs } from "../../../packages/core/src/space-agent-tools.ts";
import { type AiRun, type LlmConfig, logAiRuns, reasoningFor } from "../_shared/ai.ts";

const MAX_TARGETS = 12;
/** « Oui », « merci », « et demain ? » n'apprennent rien. */
const TOO_SHORT = 15;

/** Fiches dont il parle : citées par leur nom, sous ses yeux, ou touchées par un geste. */
function targetsOf(
  book: AgentBook,
  refs: Pick<AgentRefs, "ref">,
  said: string,
  near: ReadonlySet<string>,
): AgentLearnTarget[] {
  const words = new Set(
    agentFlat(said)
      .split(/[^\p{L}\d]+/u)
      .filter((w) => w.length > 3)
      .slice(0, 80),
  );
  const cited = (name: string | null) =>
    name !== null && [...words].some((w) => agentMatches([name], w, (x) => [x]).length > 0);
  const sites = [...book.chantiers.values()].filter((c) => near.has(c.id) || cited(c.client));
  const clients = [...book.clients.values()].filter(
    (c) => cited(c.name) || sites.some((x) => x.clientId === c.id),
  );
  return [
    ...clients.map((c) => ({
      ref: refs.ref("client", c.id),
      kind: "client" as const,
      name: c.name,
    })),
    ...sites.map((c) => ({
      ref: refs.ref("chantier", c.id),
      kind: "chantier" as const,
      name: [c.title, c.client].filter(Boolean).join(", "),
    })),
  ].slice(0, MAX_TARGETS);
}

/** Demande au petit modèle ce qui est à retenir ; sans réponse sûre : rien. */
export async function whatToLearn(input: {
  llm: LlmConfig;
  book: AgentBook;
  refs: AgentRefs;
  said: readonly string[];
  lessons: readonly AgentLesson[];
  near: ReadonlySet<string>;
}): Promise<{ learned: AgentLearned[]; run: AiRun }> {
  const { llm, book, refs, said, lessons } = input;
  const targets = targetsOf(
    book,
    refs,
    said.join("\n"),
    new Set([...input.near, ...lessons.flatMap((l) => l.chantier_id ?? [])]),
  );
  const model = llm.primary;
  const started = Date.now();
  const run: AiRun = {
    function_name: "agent-memory",
    model,
    outcome: "erreur",
    latency_ms: 0,
  };
  try {
    const reasoning = reasoningFor(model);
    const response = await llm.client.messages.create({
      model,
      max_tokens: 1_500,
      thinking: reasoning.thinking,
      system: AGENT_LEARN_RULES,
      messages: [
        {
          role: "user",
          content: agentLearnText({ said, lessons, known: book.memoire.values(), targets, refs }),
        },
      ],
      output_config: {
        ...(reasoning.effort ? { effort: reasoning.effort } : {}),
        format: { type: "json_schema", schema: agentLearnSchema() },
      },
    });
    run.input_tokens = response.usage.input_tokens;
    run.output_tokens = response.usage.output_tokens;
    if (response.stop_reason !== "end_turn") {
      run.outcome = response.stop_reason === "refusal" ? "refus" : "invalide";
      return { learned: [], run };
    }
    const text = response.content.find((b) => b.type === "text")?.text ?? "";
    run.outcome = "ok";
    return { learned: parseAgentLearned(JSON.parse(text), refs, targets), run };
  } catch (error) {
    console.error("agent-memory :", error instanceof Error ? error.name : "?");
    return { learned: [], run };
  } finally {
    run.latency_ms = Date.now() - started;
  }
}

/** Après la réponse, sans la retarder. */
export async function learnFrom(input: {
  admin: SupabaseClient;
  asUser: SupabaseClient;
  llm: LlmConfig;
  userId: string;
  artisanId: string;
  book: AgentBook;
  refs: AgentRefs;
  /** Sa demande, précédée de la précédente quand elle l'éclaire. */
  said: readonly string[];
  /** Chantiers regardés ou touchés pendant l'échange. */
  near: ReadonlySet<string>;
  /** L'assistante a déjà retenu ce qu'il venait de dire. */
  kept: boolean;
}): Promise<void> {
  const { admin, asUser } = input;
  const { data } = await asUser.rpc("assistant_lessons");
  const lessons = Array.isArray(data) ? (data as AgentLesson[]) : [];
  const telling = !input.kept && (input.said.at(-1)?.length ?? 0) >= TOO_SHORT;
  if (!telling && lessons.length === 0) return;
  const { learned, run } = await whatToLearn({
    ...input,
    said: telling ? input.said : [],
    lessons,
  });
  if (run.outcome === "ok" && (learned.length > 0 || lessons.length > 0)) {
    const { error } = await admin.rpc("assistant_learn", {
      p_user: input.userId,
      p_artisan: input.artisanId,
      p_notes: learned,
      p_lessons: lessons.map((l) => l.id),
    });
    if (error) console.error("agent-memory : pas gardé", error.code);
  }
  await logAiRuns(admin, [run]);
}
