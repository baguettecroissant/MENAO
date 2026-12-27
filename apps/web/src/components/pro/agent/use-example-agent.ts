"use client";

import {
  EXAMPLE_AGENT_NOTES,
  exampleAgentNext,
  exampleAgentReplies,
  type AgentAction,
} from "@menao/core";
import { useRef, useState, useSyncExternalStore } from "react";
import { frenchSpacing } from "@/lib/site/typography";
import type { AgentCard, AgentMessage, AgentThread } from "@/lib/artisan/agent-client";
import type { Agent, AgentStep } from "./use-agent";

/** Le temps de lire ce qu'elle fait : la vraie met à peu près autant. */
const STEP_MS = 950;
const CARD_MS = 450;

const pause = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
const noSubscription = () => () => undefined;
const notes = () => EXAMPLE_AGENT_NOTES.map((texte, i) => ({ id: `note-${i}`, texte }));

const cardOf = (action: AgentAction, id: string): AgentCard => ({
  id,
  kind: action.kind,
  args: action.args,
  // Texte modifiable : le navigateur ne pose pas lui-même les espaces insécables.
  view: { ...action.view, ...(action.view.texte && { texte: frenchSpacing(action.view.texte) }) },
  status: action.direct ? "faite" : "a_confirmer",
  reversible: action.direct,
  done_at: action.direct ? new Date().toISOString() : null,
});

/**
 * Assistante de l'espace d'exemples (F-426, ADR 0594) : même discussion, mêmes cartes, mais des
 * demandes prêtes et des réponses calculées dans le navigateur. Rien n'est lu, écrit ni envoyé ;
 * tout repart de zéro quand la page est rechargée.
 */
export function useExampleAgent(): Agent {
  const hydrated = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const [thread, setThread] = useState<AgentThread>(() => ({
    messages: [],
    rappels: [],
    memoire: notes(),
  }));
  const [asking, setAsking] = useState(false);
  const [step, setStep] = useState<AgentStep | null>(null);
  const [draft, setDraft] = useState("");
  const [texts, setTexts] = useState<Record<string, string>>({});
  const busy = useRef(false);
  const count = useRef(0);

  const textOf = (card: AgentCard) => texts[card.id] ?? card.view.texte ?? "";
  const patchAnswer = (id: string, change: (m: AgentMessage) => AgentMessage) =>
    setThread((now) => ({
      ...now,
      messages: now.messages.map((m) => (m.id === id ? change(m) : m)),
    }));

  /** Un rappel ou une note se retrouve aussitôt dans « Rappels et mémoire ». */
  function keep(card: AgentCard) {
    setThread((now) => {
      const texte = String(card.args.texte);
      if (card.kind === "rappel") {
        const le = String(card.args.le);
        return {
          ...now,
          rappels: [...now.rappels, { id: card.id, texte, le, chantier_id: null, chantier: null }],
        };
      }
      return card.kind === "retenir"
        ? { ...now, memoire: [...now.memoire, { id: card.id, texte }] }
        : now;
    });
  }
  const without = (now: AgentThread, id: string): AgentThread => ({
    ...now,
    rappels: now.rappels.filter((r) => r.id !== id),
    memoire: now.memoire.filter((n) => n.id !== id),
  });

  async function ask(question: string): Promise<void> {
    const reply = exampleAgentReplies()[question];
    if (!reply || busy.current) return;
    busy.current = true;
    setAsking(true);
    setStep(null);
    const id = `exemple-${++count.current}`;
    const base = { result: null, created_at: new Date().toISOString(), actions: [] };
    const asked = new Set([...thread.messages.map((m) => m.content), question]);
    setThread((now) => ({
      ...now,
      messages: [
        ...now.messages,
        { ...base, id: `${id}-q`, role: "artisan", status: "terminee", content: question },
        { ...base, id, role: "assistante", status: "en_cours", content: "" },
      ],
    }));
    if (reply.steps.length === 0) await pause(STEP_MS);
    for (const next of reply.steps) {
      setStep(next);
      await pause(STEP_MS);
    }
    for (const [i, action] of reply.actions.entries()) {
      const card = cardOf(action, `${id}-${i}`);
      patchAnswer(id, (m) => ({ ...m, actions: [...m.actions, card] }));
      if (action.direct) keep(card);
      await pause(CARD_MS);
    }
    patchAnswer(id, (m) => ({
      ...m,
      status: "terminee",
      content: reply.answer,
      result: { ouvrir: reply.ouvrir, suggestions: exampleAgentNext(reply, asked) },
    }));
    busy.current = false;
    setAsking(false);
    setStep(null);
  }

  async function settle(card: AgentCard, change: Partial<AgentCard>): Promise<void> {
    await pause(CARD_MS);
    setThread((now) => ({
      ...now,
      messages: now.messages.map((m) => ({
        ...m,
        actions: m.actions.map((a) => (a.id === card.id ? { ...a, ...change } : a)),
      })),
    }));
  }

  return {
    // Après la reprise de la page : la sonnette mesure la place qu'on lui laisse.
    thread: hydrated ? thread : undefined,
    working: asking,
    resuming: false,
    waiting: null,
    step,
    failure: null,
    ask,
    draft,
    setDraft,
    textOf,
    setText: (card, text) => setTexts((now) => ({ ...now, [card.id]: text })),
    keepText: () => Promise.resolve(),
    refusalOf: () => null,
    run: (card) =>
      settle(card, {
        status: "faite",
        reversible: false,
        view:
          card.view.texte === undefined ? card.view : { ...card.view, texte: textOf(card).trim() },
      }),
    undo: async (card) => {
      await settle(card, { status: "annulee", reversible: false });
      setThread((now) => without(now, card.id));
    },
    drop: (card) => settle(card, { status: "ecartee" }),
    forget: (_what, id) => {
      setThread((now) => without(now, id));
      return Promise.resolve();
    },
    clear: () => {
      setThread((now) => ({ ...now, messages: [] }));
      return Promise.resolve();
    },
  };
}
