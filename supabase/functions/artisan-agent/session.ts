// Fil et gestes de l'assistante (F-422, ADR 0590) : ce qui a été dit, enregistrement et exécution
// des gestes. L'exécution passe par la session de la personne : la base revérifie tous ses droits.
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type AgentAction,
  type AgentActionView,
  agentInstant,
  agentRefusal,
  sameAgentTarget,
} from "../../../packages/core/src/space-agent-actions.ts";
import type { AgentRefs } from "../../../packages/core/src/space-agent-tools.ts";
import type { AgentDone, AgentSettled } from "./agent.ts";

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

/** Passé ce délai, un « oui » ne vaut plus pour la réponse d'avant : la carte reste à toucher. */
const FRESH_MS = 2 * 3_600_000;

/** Gestes auxquels un « oui » écrit maintenant peut répondre : ceux de la toute dernière réponse. */
export function confirmable(messages: readonly StoredMessage[], now: Date): Set<string> {
  const last = messages.findLast((m) => m.role === "assistante");
  if (!last || now.getTime() - Date.parse(last.created_at) > FRESH_MS) return new Set();
  return new Set(last.actions.filter((a) => a.status === "a_confirmer").map((a) => a.id));
}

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
  /** Gestes des dernières réponses. */
  known: readonly StoredAction[];
  /** Ceux que l'artisan vient de confirmer d'un « oui » ; vide s'il a dit autre chose. */
  confirmed: ReadonlySet<string>;
  onAction?(action: StoredAction & { message_id: string }): void;
}) {
  const { admin, asUser, userId, refs } = input;
  let position = 0;
  /** Cartes de cette réponse, à confirmer. */
  const prepared: StoredAction[] = [];

  async function run(id: string): Promise<AgentDone> {
    const { data, error } = await asUser.rpc("assistant_run_action", { p_action_id: id });
    if (error) return { ok: false, error: reason(error) };
    const { status, reversible } = data as { status: StoredAction["status"]; reversible: boolean };
    // Déjà annulé ou écarté ailleurs : rien n'a été fait.
    if (status !== "faite") return { ok: false, error: "ce geste n'attend plus de confirmation" };
    return { ok: true, status, reversible };
  }

  /** Un texte repris dans la même réponse (message reformulé) corrige sa carte, sans doublon. */
  async function rewrite(action: AgentAction): Promise<boolean> {
    if (!action.view.texte) return false;
    const card = prepared.find((a) => sameAgentTarget(a, action));
    if (!card) return false;
    const { data } = await admin
      .from("assistant_actions")
      .update({ args: action.args, view: action.view })
      .eq("id", card.id)
      .eq("status", "a_confirmer")
      .select("id")
      .maybeSingle();
    if (!data) return false;
    Object.assign(card, { args: action.args, view: action.view });
    input.onAction?.({ ...card, message_id: "" });
    return true;
  }

  async function act(action: AgentAction): Promise<AgentDone> {
    if (!action.direct && (await rewrite(action))) {
      return { ok: true, status: "a_confirmer", reversible: false };
    }
    position++;
    // Un nouveau message ou une nouvelle date remplace ce qui attendait d'être confirmé.
    const replaced = action.direct
      ? []
      : input.known.filter((a) => a.status === "a_confirmer" && sameAgentTarget(a, action));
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
    let done: AgentDone = action.direct
      ? await run(id)
      : { ok: true, status: "a_confirmer", reversible: false };
    if (!done.ok) {
      // Un geste refusé ne laisse pas de carte. Réponse perdue en route alors qu'il est fait : elle reste.
      const { data: kept } = await admin
        .from("assistant_actions")
        .select("status, undo")
        .eq("id", id)
        .maybeSingle();
      if (kept?.status !== "faite") {
        await admin.from("assistant_actions").delete().eq("id", id).eq("status", "a_confirmer");
        return done;
      }
      done = { ok: true, status: "faite", reversible: kept.undo !== null };
    }
    const card: StoredAction = {
      id,
      kind: action.kind,
      args: action.args,
      view: action.view,
      status: done.status,
      reversible: done.reversible,
      done_at: done.status === "faite" ? new Date().toISOString() : null,
    };
    if (card.status === "a_confirmer") prepared.push(card);
    input.onAction?.({ ...card, message_id: input.messageId });
    return done;
  }

  async function settle(
    what: "confirmer" | "annuler",
    list: readonly string[],
  ): Promise<AgentSettled> {
    const said: string[] = [];
    let error = false;
    const refuse = (line: string) => {
      error = true;
      said.push(line);
    };
    for (const ref of list.slice(0, 12)) {
      const id = refs.id("geste", ref);
      const known = input.known.find((a) => a.id === id);
      if (!id || !known) {
        refuse(`${ref} : aucun geste récent à ce repère`);
        continue;
      }
      if (what === "annuler") {
        // Pas encore confirmé : il s'écarte ; déjà fait : il se défait, si c'est possible.
        const waiting = known.status === "a_confirmer";
        const { error: refused } = await asUser.rpc(
          waiting ? "assistant_drop_action" : "assistant_undo_action",
          { p_action_id: id },
        );
        if (refused) {
          refuse(`${known.view.titre} : PAS annulé, ${reason(refused)}`);
          continue;
        }
        said.push(`${known.view.titre} : ${waiting ? "écarté" : "annulé"}`);
        input.onAction?.({
          ...known,
          message_id: "",
          status: waiting ? "ecartee" : "annulee",
          reversible: false,
        });
        continue;
      }
      if (known.status !== "a_confirmer") {
        refuse(`${known.view.titre} : refusé, ce geste n'attend plus de confirmation`);
      } else if (!input.confirmed.has(id)) {
        refuse(`${known.view.titre} : PAS fait, l'artisan doit toucher la carte pour confirmer`);
      } else if (known.kind === "sms") {
        refuse(`${known.view.titre} : ce SMS part de son téléphone, il doit toucher la carte`);
      } else {
        const done = await run(id);
        if (!done.ok) {
          refuse(`${known.view.titre} : refusé, ${done.error}`);
          continue;
        }
        said.push(`${known.view.fait} : fait`);
        input.onAction?.({
          ...known,
          message_id: "",
          status: "faite",
          reversible: done.reversible,
          done_at: new Date().toISOString(),
        });
      }
    }
    return { said, error };
  }

  return { act, settle };
}
