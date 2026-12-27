// Fil et gestes de l'assistante (F-422, ADR 0590) : ce qui a été dit, enregistrement et exécution
// des gestes. L'exécution passe par la session de la personne : la base revérifie tous ses droits.
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type AgentAction,
  type AgentActionView,
  agentInstant,
  agentRefusal,
} from "../../../packages/core/src/space-agent-actions.ts";
import type { AgentRefs } from "../../../packages/core/src/space-agent-tools.ts";
import type { AgentDone } from "./agent.ts";

export type StoredAction = {
  id: string;
  kind: string;
  args: Record<string, unknown>;
  view: AgentActionView;
  status: "a_confirmer" | "faite" | "annulee" | "ecartee";
  reversible: boolean;
  done_at: string | null;
};
export type StoredMessage = {
  id: string;
  role: "artisan" | "assistante";
  status: "en_cours" | "terminee" | "echec";
  content: string;
  created_at: string;
  actions: StoredAction[];
};
export type AgentThread = {
  messages: StoredMessage[];
  rappels: Record<string, unknown>[];
  memoire: Record<string, unknown>[];
};

/** Messages repris pour le contexte. */
const HISTORY = 12;
export const threadLimit = HISTORY + 2;

const STATUS: Record<StoredAction["status"], (a: StoredAction) => string> = {
  a_confirmer: () => "préparé, pas encore confirmé",
  faite: (a) => (a.reversible ? "fait, annulable" : "fait"),
  annulee: () => "annulé par l'artisan",
  ecartee: () => "écarté",
};

function actionText(a: StoredAction, refs: Pick<AgentRefs, "ref">): string {
  const said = [...(a.view.details ?? []), a.view.texte ? `« ${a.view.texte} »` : null].filter(
    Boolean,
  );
  return `- [${refs.ref("geste", a.id)}] ${a.view.titre} : ${STATUS[a.status](a)}${said.length ? ` (${said.join(" ; ")})` : ""}`;
}

/** Derniers échanges, datés (« demain » d'hier n'est plus demain), avec l'état de chaque geste. */
export function historyOf(
  messages: readonly StoredMessage[],
  refs: Pick<AgentRefs, "ref">,
): Anthropic.MessageParam[] {
  const rows = messages.filter((m) => m.status !== "en_cours").slice(-HISTORY);
  while (rows[0] && rows[0].role !== "artisan") rows.shift();
  return rows.map((m) =>
    m.role === "artisan"
      ? { role: "user", content: `(${agentInstant(m.created_at)}) ${m.content}` }
      : {
          role: "assistant",
          content: [
            m.content || "(réponse interrompue)",
            ...(m.actions.length
              ? [`Gestes :\n${m.actions.map((a) => actionText(a, refs)).join("\n")}`]
              : []),
          ].join("\n"),
        },
  );
}

const reason = (error: { code?: string; message?: string }) =>
  agentRefusal(error) ?? "impossible pour le moment";

export function actionDesk(input: {
  admin: SupabaseClient;
  asUser: SupabaseClient;
  userId: string;
  artisanId: string;
  messageId: string;
  refs: AgentRefs;
  /** Gestes de la dernière réponse, que l'artisan peut confirmer d'un « oui ». */
  pending: readonly StoredAction[];
  /** L'artisan vient de dire oui. */
  confirmed: boolean;
  onAction?(action: StoredAction & { message_id: string }): void;
}) {
  const { admin, asUser, userId, refs } = input;
  let position = 0;

  async function run(id: string): Promise<AgentDone> {
    const { data, error } = await asUser.rpc("assistant_run_action", { p_action_id: id });
    if (error) return { ok: false, error: reason(error) };
    const { reversible } = data as { reversible: boolean };
    return { ok: true, status: "faite", reversible };
  }

  async function act(action: AgentAction): Promise<AgentDone> {
    position++;
    // Un nouveau message ou une nouvelle date remplace ce qui attendait d'être confirmé.
    const replaced = action.direct
      ? []
      : input.pending.filter(
          (a) =>
            a.status === "a_confirmer" &&
            a.kind === action.kind &&
            a.view.titre === action.view.titre,
        );
    if (replaced.length > 0) {
      await admin
        .from("assistant_actions")
        .update({ status: "ecartee" })
        .eq("user_id", userId)
        .eq("status", "a_confirmer")
        .in(
          "id",
          replaced.map((a) => a.id),
        );
      for (const a of replaced) input.onAction?.({ ...a, message_id: "", status: "ecartee" });
    }
    const { data, error } = await admin
      .from("assistant_actions")
      .insert({
        message_id: input.messageId,
        user_id: userId,
        artisan_id: input.artisanId,
        position,
        kind: action.kind,
        args: action.args,
        view: action.view,
      })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "impossible pour le moment" };
    const id = String(data.id);
    const done: AgentDone = action.direct
      ? await run(id)
      : { ok: true, status: "a_confirmer", reversible: false };
    if (!done.ok) {
      // Un geste refusé ne laisse pas de carte.
      await admin.from("assistant_actions").delete().eq("id", id);
      return done;
    }
    input.onAction?.({
      id,
      message_id: input.messageId,
      kind: action.kind,
      args: action.args,
      view: action.view,
      status: done.status,
      reversible: done.reversible,
      done_at: done.status === "faite" ? new Date().toISOString() : null,
    });
    return done;
  }

  async function settle(what: "confirmer" | "annuler", list: readonly string[]): Promise<string[]> {
    const said: string[] = [];
    for (const ref of list.slice(0, 12)) {
      const id = refs.id("geste", ref);
      if (!id) continue;
      const known = input.pending.find((a) => a.id === id);
      if (what === "annuler") {
        const { error } = await asUser.rpc("assistant_undo_action", { p_action_id: id });
        if (error) {
          // Pas encore confirmé : il suffit de l'écarter.
          const { error: dropped } = await asUser.rpc("assistant_drop_action", { p_action_id: id });
          if (dropped) {
            said.push(`${ref} : refusé, ${reason(error)}`);
            continue;
          }
        }
        said.push(`${ref} : annulé`);
        if (known) {
          input.onAction?.({
            ...known,
            message_id: "",
            status: error ? "ecartee" : "annulee",
            reversible: false,
          });
        }
        continue;
      }
      if (!input.confirmed) {
        said.push(`${ref} : refusé, l'artisan n'a pas dit oui. Il confirme sur la carte.`);
      } else if (!known || known.status !== "a_confirmer") {
        said.push(`${ref} : refusé, ce geste n'attend plus de confirmation.`);
      } else if (known.kind === "sms") {
        said.push(`${ref} : ce SMS part du téléphone de l'artisan, il doit toucher la carte.`);
      } else {
        const done = await run(id);
        said.push(done.ok ? `${known.view.fait} : fait` : `${ref} : refusé, ${done.error}`);
        if (done.ok) {
          input.onAction?.({
            ...known,
            message_id: "",
            status: "faite",
            reversible: done.reversible,
            done_at: new Date().toISOString(),
          });
        }
      }
    }
    return said;
  }

  return { act, settle };
}
