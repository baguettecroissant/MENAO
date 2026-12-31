/**
 * Le déroulé d'une conversation parlée avec l'assistante (F-485, ADR 0646), le même sur le site et
 * dans l'application : elle écoute, comprend, demande, répond à voix haute, puis réécoute. Chaque
 * plateforme fournit son micro, sa transcription et sa voix (`TalkDevice`).
 */
import { spokenAnswer, type TalkHeard } from "./agent-voice";
import type { AgentChat, AgentMessage, AgentStep } from "./space-agent-chat";

/** Sans voix (F-494) : pas dans la formule, minutes du mois épuisées, ou son qui n'arrive pas. */
export type TalkMute = "formule" | "minutes" | "muette";
export type TalkState = "ecoute" | "ecrit" | "reflechit" | "parle" | "pause";
/** Pourquoi elle s'est arrêtée ; `null` : personne ne parlait, ou il a rangé son téléphone. */
export type TalkTrouble = "micro" | "absent" | "limite" | "echec" | TalkMute;
export type TalkView = { state: TalkState; trouble: TalkTrouble | null };

export type TalkEarHandle<Audio> = {
  /** Fin de l'enregistrement ; `null` s'il a été abandonné. */
  /** « formule » : on vient d'apprendre que la conversation n'est pas comprise. */
  recording: Promise<{ audio: Audio; heard: TalkHeard } | "formule" | null>;
  finish(): void;
  drop(): void;
};
export type TalkDevice<Audio> = {
  /** Ouvre le micro pour une phrase ; rend « micro » (refusé), « absent » (pas de micro) ou
   *  « formule » (la conversation n'est pas comprise). */
  listen(): Promise<TalkEarHandle<Audio> | "micro" | "absent" | "formule">;
  /** Texte entendu ; « rien » : un bruit, pas une phrase. */
  understand(audio: Audio): Promise<{ text: string } | "rien" | "limite" | "echec">;
  /** Dit les phrases, s'arrête quand `signal` le demande ; rend pourquoi elle n'a pas pu. */
  speak(sentences: readonly string[], signal: AbortSignal): Promise<TalkMute | null>;
};
export type Talk = {
  view(): TalkView;
  subscribe(listener: () => void): () => void;
  /** Il touche son portrait : envoyer, couper la parole ou reprendre, selon le moment. */
  touch(): void;
  /** Micro et voix coupés, sans effacer ce qui se prépare. */
  rest(): void;
  /** Fin de la conversation. */
  close(): void;
};

/** Sans réponse depuis, elle dit ce qu'elle fait plutôt que de laisser un silence. */
export const TALK_FILL_MS = 3500;

const ended = (m: AgentMessage | undefined) =>
  m?.role === "assistante" && m.status !== "en_cours" ? m : null;

/** La réponse à la demande qui vient de partir ; `null` : elle n'est pas partie, ou a échoué. */
async function answerOf(
  chat: Pick<AgentChat, "view" | "subscribe">,
  ask: () => Promise<void>,
): Promise<string | null> {
  const before = ended(chat.view().thread?.messages.at(-1))?.id;
  await ask();
  // Fil coupé en route : la réponse continue côté serveur, l'écran la relit.
  if (chat.view().working) {
    await new Promise<void>((resolve) => {
      const stop = chat.subscribe(() => {
        if (chat.view().working) return;
        stop();
        resolve();
      });
    });
  }
  const last = ended(chat.view().thread?.messages.at(-1));
  return last && last.id !== before && last.status === "terminee" ? last.content : null;
}

export function createTalk<Audio>({
  device,
  chat,
  ask,
  stepWords,
  rest: more,
}: {
  device: TalkDevice<Audio>;
  chat: Pick<AgentChat, "view" | "subscribe">;
  ask: (text: string) => Promise<void>;
  /** « Je regarde l'agenda », dit quand la réponse tarde. */
  stepWords: (step: AgentStep | null) => string;
  /** « Le reste est à l'écran. » */
  rest: string;
}): Talk {
  let view: TalkView = { state: "pause", trouble: null };
  const listeners = new Set<() => void>();
  const set = (state: TalkState, trouble: TalkTrouble | null = null) => {
    if (closed) return;
    view = { state, trouble };
    for (const listener of listeners) listener();
  };
  let closed = false;
  let ear: TalkEarHandle<Audio> | null = null;
  let mouth: AbortController | null = null;
  // Chaque tour a son numéro : un tour coupé ne reprend jamais la main.
  let turn = 0;
  const halt = () => {
    turn++;
    ear?.drop();
    ear = null;
    mouth?.abort();
    mouth = null;
  };
  const stop = (trouble: TalkTrouble | null = null) => {
    halt();
    set("pause", trouble);
  };
  const say = (sentences: readonly string[]) => {
    mouth?.abort();
    mouth = new AbortController();
    return device.speak(sentences, mouth.signal);
  };

  async function hear(): Promise<void> {
    halt();
    const mine = turn;
    const over = () => closed || mine !== turn;
    set("ecoute");
    const opened = await device.listen();
    if (typeof opened === "string") return over() ? undefined : stop(opened);
    if (over()) return opened.drop();
    ear = opened;
    const got = await opened.recording;
    if (over()) return;
    ear = null;
    if (got === "formule") return stop(got);
    if (!got || got.heard === "personne") return stop();
    set("ecrit");
    const words = await device.understand(got.audio);
    if (over()) return;
    if (words === "rien") return hear();
    if (typeof words === "string") return stop(words);
    set("reflechit");
    const filler = setTimeout(() => {
      if (!over()) void say([stepWords(chat.view().step)]);
    }, TALK_FILL_MS);
    const answer = await answerOf(chat, () => ask(words.text));
    clearTimeout(filler);
    if (over()) return;
    // Elle n'a pas pu : le motif est écrit dans la discussion.
    if (answer === null) return stop();
    set("parle");
    const mute = await say(spokenAnswer(answer, more));
    if (over()) return;
    // Sans voix, la réponse est à l'écran : on lui laisse le temps de lire.
    return mute ? stop(mute) : hear();
  }
  const start = () => {
    hear().catch(() => {
      if (!closed) stop("echec");
    });
  };

  return {
    view: () => view,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    touch() {
      if (view.state === "ecoute") ear?.finish();
      else if (view.state === "parle" || view.state === "pause") start();
    },
    rest() {
      if (view.state !== "reflechit" && view.state !== "pause") stop();
    },
    close() {
      halt();
      closed = true;
    },
  };
}
