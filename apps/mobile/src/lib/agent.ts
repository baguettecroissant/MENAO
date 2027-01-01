import {
  agentFailure,
  agentRefusal,
  askRenewed,
  createAgentChat,
  exampleAgentBackend,
  nearBase,
  readAgentAnswer,
  type AgentBackend,
  type AgentCard,
  type AgentChat,
  type AgentThread,
  type AgentView,
} from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { fr } from "@/i18n/fr";
import { allowAi } from "./ai-consent";
import { useExamplesActive } from "./examples";
import { refreshWorkPrices } from "./library-prices";
import { emitLiveChange } from "./live-signal";
import { useSession } from "./session";
import { supabase } from "./supabase";

/**
 * L'assistante personnelle dans l'application (F-427, ADR 0595) : la même discussion que sur le site
 * (`createAgentChat`, @menao/core), le même fil d'un appareil à l'autre. La base vérifie les droits
 * à chaque geste.
 */
const backend: AgentBackend = {
  async load() {
    const { data, error } = await supabase.rpc("my_assistant_thread", {});
    if (error?.code === "PGRST202" || error?.code === "42501") return null;
    if (error) throw new Error(`Lecture impossible (${error.code})`);
    return data as unknown as AgentThread;
  },
  async ask(body, on) {
    return askRenewed(
      async () => {
        const { data, error } = await supabase.functions.invoke<{ status?: string } | Response>(
          nearBase("artisan-agent"),
          { method: "POST", body },
        );
        if (error instanceof FunctionsHttpError) {
          return agentFailure(
            (await error.context.json().catch(() => null)) as { status?: string } | null,
          );
        }
        if (error || !data) return "error";
        // Réponse au fil de l'eau : rendue telle quelle, à lire à mesure qu'elle arrive.
        return "body" in data ? readAgentAnswer(data, on) : agentFailure(data);
      },
      async () => !(await supabase.auth.refreshSession()).error,
    );
  },
  async settle(act, { id, kind }, text) {
    const { data, error } = await supabase.rpc(
      act === "run"
        ? "assistant_run_action"
        : act === "undo"
          ? "assistant_undo_action"
          : "assistant_drop_action",
      { p_action_id: id, ...(text === undefined ? {} : { p_text: text }) },
    );
    if (error) return { refused: agentRefusal(error) };
    // Prix de l'heure changé ou remis : les ouvrages calculés avec lui suivent.
    if (kind === "reglages_devis" && act !== "drop") {
      // Le réglage est fait : un recalcul raté ne le refuse pas.
      await refreshWorkPrices().catch(() => undefined);
    }
    return (data ?? {}) as Pick<AgentCard, "status" | "reversible">;
  },
  async hold(id) {
    const { data, error } = await supabase.rpc("assistant_action_hold", { p_action_id: id });
    if (error) return { refused: agentRefusal(error) };
    return (data ?? {}) as Pick<AgentCard, "status" | "reversible">;
  },
  async edit(id, text) {
    const { error } = await supabase.rpc("assistant_edit_action", {
      p_action_id: id,
      p_text: text,
    });
    return error && (agentRefusal(error) ?? "");
  },
  async forget(what, id) {
    await (what === "reminder"
      ? supabase.rpc("assistant_drop_reminder", { p_id: id })
      : supabase.rpc("assistant_forget", { p_id: id }));
  },
  async saveNote(id, text, topic) {
    const { error } = await supabase.rpc("assistant_save_note", {
      // Nouvelle : pas d'identifiant, que le type généré ne prévoit pas.
      p_id: id as string,
      p_texte: text,
      p_sujet: topic,
    });
    return error && (agentRefusal(error) ?? "");
  },
  async forgetAll() {
    const { error } = await supabase.rpc("assistant_forget_all");
    return error && (agentRefusal(error) ?? "");
  },
  async setPreferences({ apprendre, matin, soir, heure, clients, points }) {
    const saved = await Promise.all([
      supabase.rpc("set_assistant_settings", {
        p_apprendre: apprendre,
        p_matin: matin,
        p_soir: soir,
        p_heure: heure,
      }),
      // Répondre aux clients (F-488) : seulement si la base connaît ce réglage.
      ...(clients === undefined
        ? []
        : [supabase.rpc("set_assistant_clients", { p_ouvert: clients })]),
    ]);
    // Soir et matin, écrits ou à voix haute (F-510) : après, pour que les deux ne se croisent pas.
    if (points && !saved.some((r) => r.error)) {
      saved.push(
        await supabase.rpc("set_assistant_points", {
          p_matin: matin,
          p_matin_appel: points.matin_appel,
          p_heure: heure,
          p_soir: soir,
          p_soir_appel: points.soir_appel,
          p_soir_a: points.soir_a,
        }),
      );
    }
    const error = saved.find((r) => r.error)?.error;
    return error ? (agentRefusal(error) ?? "") : null;
  },
  async clear() {
    return !(await supabase.rpc("assistant_clear")).error;
  },
};

/** Ni espace artisan ni exemples : rien à lire, son portrait ne s'affiche pas. */
const silent: AgentBackend = { ...backend, load: () => Promise.resolve(null) };

/** Un geste passé change l'agenda, les messages… : les écrans affichés se relisent. */
function openChat(from: AgentBackend, usesAi = true): AgentChat {
  const chat = createAgentChat(from, { failed: fr.proAgent.card.failed });
  let { changes } = chat.view();
  return {
    ...chat,
    // Rien ne part sans l'accord de la personne (F-467) ; les exemples n'appellent aucune IA.
    ask: async (...asked) => {
      if (!usesAi || (await allowAi())) await chat.ask(...asked);
    },
    subscribe: (listener) =>
      chat.subscribe(() => {
        const now = chat.view().changes;
        if (now !== changes) emitLiveChange();
        changes = now;
        listener();
      }),
  };
}

const nobody = openChat(silent);
/** La discussion en cours, oubliée dès que le compte ou le mode change. */
let current: { key: string; chat: AgentChat } | null = null;

function chatOf(userId: string | null, artisan: boolean, examples: boolean): AgentChat {
  if (!userId || !(artisan || examples)) return nobody;
  const key = `${userId}:${examples}`;
  if (current?.key !== key) {
    current = { key, chat: examples ? openChat(exampleAgentBackend(), false) : openChat(backend) };
  }
  return current.chat;
}

/** La discussion (`createAgentChat`) et ce qu'elle montre à cet instant. */
export type Agent = Omit<AgentChat, "initial" | "view" | "subscribe"> &
  AgentView & {
    /** La même discussion, suivie hors de l'affichage (conversation parlée, F-485). */
    source: Pick<AgentChat, "view" | "subscribe">;
  };

function useChat(): AgentChat {
  const { session, role } = useSession();
  const examples = useExamplesActive();
  // Entreprise encore en vérification : seulement dans les exemples.
  return chatOf(session?.user.id ?? null, role === "artisan", examples);
}

export function useAgent(): Agent {
  const chat = useChat();
  const view = useSyncExternalStore(chat.subscribe, chat.view, chat.view);
  return { ...chat, ...view, source: chat };
}

/** Cette personne peut être appelée, et sa formule comprend la voix (F-510). */
export function useCallable(): boolean {
  const chat = useChat();
  const callable = () => !!chat.view().thread?.reglages?.points?.appels;
  return useSyncExternalStore(chat.subscribe, callable, callable);
}

/** En service sur cette base et pour ce compte. */
export function useAgentAvailable(): boolean {
  const chat = useChat();
  const shown = () => !!chat.view().thread;
  return useSyncExternalStore(chat.subscribe, shown, shown);
}
