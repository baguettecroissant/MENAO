"use client";

import { AGENT_QUESTION_MAX_LENGTH, agentRefusal } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { fr } from "@/i18n/fr";
import {
  agentKey,
  askAgentInBrowser,
  fetchAgentThread,
  type AgentCard,
  type AgentFailure,
  type AgentMessage,
  type AgentThread,
} from "@/lib/artisan/agent-client";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { createClient } from "@/lib/supabase/client";

/** Au-delà, une réponse encore « en cours » n'arrivera plus (la fonction s'arrête à 150 s). */
const LOST_MS = 3 * 60_000;

/** Chantier sous les yeux de l'artisan : « préviens-le » parle de lui. */
const SITE = /^\/pro\/(?:chantiers|messages)\/([0-9a-f]{8}-[0-9a-f-]{27})/;

const isRunning = (m: AgentMessage | undefined) =>
  m?.status === "en_cours" && Date.now() - Date.parse(m.created_at) < LOST_MS;

const message = (id: string, role: AgentMessage["role"], content: string): AgentMessage => ({
  id,
  role,
  status: role === "artisan" ? "terminee" : "en_cours",
  content,
  result: null,
  created_at: new Date().toISOString(),
  actions: [],
});

export type AgentStep = { outil: string; sujet: string | null };
export type Agent = ReturnType<typeof useAgent>;

/**
 * Conversation avec l'assistante (F-422, ADR 0590). Elle vit dans la coque de l'espace : changer
 * de page ou fermer le panneau n'arrête rien. Page rechargée en plein travail : la réponse continue
 * côté serveur, le fil est relu jusqu'à son arrivée.
 */
export function useAgent(artisanId: string) {
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const key = agentKey(artisanId);
  const busy = useRef(false);
  // Demande faite pendant qu'elle travaille (« oui, vas-y » dès la carte affichée) : elle suit.
  const next = useRef<string | null>(null);
  const [waiting, setWaiting] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [step, setStep] = useState<AgentStep | null>(null);
  const [failure, setFailure] = useState<{
    kind: AgentFailure;
    question: string;
    /** Réponse interrompue ; `null` : la demande n'est pas partie. */
    messageId: string | null;
  } | null>(null);

  const { data: thread } = useQuery({
    queryKey: key,
    queryFn: () => fetchAgentThread(supabase),
    enabled: !asking,
    staleTime: 60_000,
    refetchInterval: (query) => (isRunning(query.state.data?.messages.at(-1)) ? 2500 : false),
  });

  const patch = (change: (messages: AgentMessage[]) => AgentMessage[]) =>
    queryClient.setQueryData<AgentThread | null>(
      key,
      (now) => now && { ...now, messages: change(now.messages) },
    );
  const patchCard = (id: string, change: Partial<AgentCard>) =>
    patch((all) =>
      all.map((m) =>
        m.actions.some((a) => a.id === id)
          ? { ...m, actions: m.actions.map((a) => (a.id === id ? { ...a, ...change } : a)) }
          : m,
      ),
    );
  const reloadThread = () => queryClient.invalidateQueries({ queryKey: key });
  /** Un geste est passé : les écrans de l'espace se relisent, ceux du serveur aussi. */
  const refreshSpace = () => {
    void queryClient.invalidateQueries({ queryKey: PRO_KEY });
    router.refresh();
  };

  async function ask(text: string) {
    const question = text.trim().slice(0, AGENT_QUESTION_MAX_LENGTH);
    if (!question) return;
    if (busy.current) {
      next.current = next.current ? `${next.current}\n${question}` : question;
      setWaiting(next.current);
      return;
    }
    busy.current = true;
    setAsking(true);
    setStep(null);
    setFailure(null);
    await queryClient.cancelQueries({ queryKey: key });
    let ids = { question: `q-${Date.now()}`, answer: `a-${Date.now()}` };
    const draft = ids;
    patch((all) => [
      ...all,
      message(ids.question, "artisan", question),
      message(ids.answer, "assistante", ""),
    ]);
    const failed = await askAgentInBrowser(
      supabase,
      { question, chantierId: SITE.exec(pathname)?.[1] },
      {
        onStart: (real) => {
          patch((all) =>
            all.map((m) =>
              m.id === ids.question
                ? { ...m, id: real.question }
                : m.id === ids.answer
                  ? { ...m, id: real.answer }
                  : m,
            ),
          );
          ids = real;
        },
        onStep: setStep,
        onAction: ({ message_id, ...card }) => {
          // Sans message : un geste d'une réponse précédente, confirmé ou annulé d'un mot.
          if (message_id) {
            patch((all) =>
              all.map((m) => (m.id === message_id ? { ...m, actions: [...m.actions, card] } : m)),
            );
          } else patchCard(card.id, card);
          if (card.status === "faite" || card.status === "annulee") refreshSpace();
        },
        onEnd: ({ content, result, failure: kind }) => {
          patch((all) =>
            all.map((m) =>
              m.id === ids.answer
                ? { ...m, status: kind ? "echec" : "terminee", content, result }
                : m,
            ),
          );
          if (kind) setFailure({ kind, question, messageId: ids.answer });
        },
      },
    );
    if (failed && ids === draft) {
      // Jamais partie : la demande reste écrite, avec le motif.
      patch((all) => all.filter((m) => m.id !== draft.question && m.id !== draft.answer));
      setFailure({ kind: failed, question, messageId: null });
    }
    busy.current = false;
    const following = next.current;
    next.current = null;
    setWaiting(null);
    if (following && !failed) return ask(following);
    if (following) {
      // Rien ne passe : « Réessayer » reprend tout.
      setFailure((now) => now && { ...now, question: `${now.question}\n${following}` });
    }
    setAsking(false);
    setStep(null);
    void reloadThread();
  }

  /** Rend le motif du refus, ou `null` quand c'est fait. */
  const settle = async (
    card: AgentCard,
    rpc: "assistant_run_action" | "assistant_undo_action" | "assistant_drop_action",
    change: Partial<AgentCard>,
    text?: string,
  ): Promise<string | null> => {
    const { data, error } = await supabase.rpc(rpc, {
      p_action_id: card.id,
      ...(rpc === "assistant_run_action" && text !== undefined ? { p_text: text } : {}),
    });
    if (error) return agentRefusal(error) ?? fr.pro.agent.card.failed;
    const reversible = (data as { reversible?: boolean } | null)?.reversible ?? false;
    patchCard(card.id, { ...change, reversible });
    if (rpc !== "assistant_drop_action") refreshSpace();
    void reloadThread();
    return null;
  };

  const last = thread?.messages.at(-1);
  return {
    /** `undefined` : pas encore lu ; `null` : pas en service ici. */
    thread,
    working: asking || isRunning(last),
    /** Réponse reprise après un rechargement : une nouvelle demande attend qu'elle arrive. */
    resuming: !asking && isRunning(last),
    /** Demande qui partira dès la réponse finie. */
    waiting,
    step,
    failure,
    ask,
    run: (card: AgentCard, text?: string) =>
      settle(
        card,
        "assistant_run_action",
        { status: "faite", ...(text === undefined ? {} : { view: { ...card.view, texte: text } }) },
        text,
      ),
    undo: (card: AgentCard) => settle(card, "assistant_undo_action", { status: "annulee" }),
    drop: (card: AgentCard) => settle(card, "assistant_drop_action", { status: "ecartee" }),
    forget: async (what: "reminder" | "note", id: string) => {
      await (what === "reminder"
        ? supabase.rpc("assistant_drop_reminder", { p_id: id })
        : supabase.rpc("assistant_forget", { p_id: id }));
      await reloadThread();
    },
    clear: async () => {
      const { error } = await supabase.rpc("assistant_clear");
      if (!error) {
        setFailure(null);
        patch(() => []);
      }
    },
  };
}
