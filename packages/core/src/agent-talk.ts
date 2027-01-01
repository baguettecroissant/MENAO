/**
 * Le déroulé d'une conversation parlée avec l'assistante (F-485, ADR 0646), le même sur le site et
 * dans l'application : elle écoute, comprend, demande, répond à voix haute, puis réécoute. Chaque
 * plateforme fournit son micro, sa transcription et sa voix (`TalkDevice`).
 */
import { spokenLines, type TalkHeard } from "./agent-voice";
import { saysGoodbye } from "./assistant-call";
import type { AgentChat, AgentMessage, AgentStep } from "./space-agent-chat";
import type { Written } from "./phrase-ear";
import { unsaid } from "./spoken-stream";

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
  /** Ouvre le micro pour une phrase, et répond quand le son arrive vraiment ; rend « micro » (refusé), « absent » (pas de micro) ou
   *  « formule » (la conversation n'est pas comprise). */
  listen(): Promise<TalkEarHandle<Audio> | "micro" | "absent" | "formule">;
  /** Texte entendu ; « rien » : un bruit, pas une phrase. */
  understand(audio: Audio): Promise<Written>;
  /** Dit les phrases à mesure qu'elles arrivent, s'arrête quand `signal` le demande ; rend pourquoi
   *  elle n'a pas pu. */
  speak(lines: AsyncIterable<TalkLine>, signal: AbortSignal): Promise<TalkMute | null>;
};
/** Petits mots enregistrés d'avance : elle a entendu (« Alors… »), puis elle cherche (« Voyons ça… »). */
export const TALK_HUMS = [Symbol("entendu"), Symbol("cherche")] as const;
/** Une phrase, ou un petit mot. */
export type TalkLine = string | (typeof TALK_HUMS)[number];
/** Enregistrements d'une voix : les quatre premiers disent « entendu », les autres « je cherche ». */
export const TALK_HUM_TAKES = 8;

/** Choisit un petit mot sans redire le dernier : rang de l'enregistrement, à partir de 0. */
export function talkHums(random: () => number = Math.random): (line: TalkLine) => number {
  const half = TALK_HUM_TAKES / 2;
  const last = [-1, -1];
  return (line) => {
    const kind = line === TALK_HUMS[0] ? 0 : 1;
    const before = last[kind] ?? -1;
    const next =
      before < 0
        ? Math.floor(random() * half)
        : (before + 1 + Math.floor(random() * (half - 1))) % half;
    last[kind] = next;
    return kind * half + next;
  };
}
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

/**
 * Fonction appelée au plus près de la base : sans cela, un artisan en voyage ou outre-mer passe par
 * un serveur de l'autre bout du monde, et chaque lecture traverse la planète (F-495).
 */
export const nearBase = (name: string): string => `${name}?forceFunctionRegion=eu-west-1`;

/** Sans réponse depuis, un petit mot : dans une conversation, un blanc se remarque vite. */
export const TALK_HUM_MS = [120, 1900] as const;
/**
 * Puis elle dit ce qu'elle fait plutôt que de laisser un silence : plus tôt pendant un appel, où
 * personne ne regarde l'écran (F-510), et de nouveau quand elle passe à autre chose.
 */
export const TALK_FILL_MS = 5000;
export const TALK_FILL_CALL_MS = 3200;
const TALK_FILL_NEXT_MS = 2600;

/** Phrases ajoutées une à une, lues à mesure par la voix. */
export function talkLines() {
  const lines: TalkLine[] = [];
  let ended = false;
  let wake = () => {};
  return {
    push(...more: TalkLine[]) {
      lines.push(...more);
      wake();
    },
    end() {
      ended = true;
      wake();
    },
    async *[Symbol.asyncIterator](): AsyncGenerator<TalkLine> {
      for (let at = 0; ;) {
        const line = lines[at];
        if (line !== undefined) {
          at++;
          yield line;
        } else if (ended) return;
        else await new Promise<void>((resolve) => (wake = resolve));
      }
    },
  };
}

/** Longueur dite d'un trait : au-delà, le début attendrait la fin. */
const BREATH = 280;

/**
 * Fabrique le son d'avance et le joue dans l'ordre (F-495) : la première phrase part seule, pour
 * répondre vite ; celles arrivées pendant ce temps se disent d'un trait. Commun au site et à
 * l'application, qui fournissent `make` (le son d'un texte) et `play`.
 */
export async function speakLines<Sound>(
  lines: AsyncIterable<TalkLine>,
  signal: AbortSignal,
  device: {
    make(line: TalkLine): Promise<Sound | TalkMute>;
    play(sound: Sound, text: string): Promise<void>;
  },
): Promise<TalkMute | null> {
  const sounds = talkQueue<{ text: string; sound: Promise<Sound | TalkMute> }>();
  const waiting = talkQueue<TalkLine>();
  const make = (line: TalkLine) => {
    const sound = device.make(line).catch((): TalkMute => "muette");
    sounds.push({ text: typeof line === "string" ? line : "", sound });
    return sound;
  };
  const gather = (async () => {
    for await (const line of lines) {
      if (signal.aborted) break;
      waiting.push(line);
    }
    waiting.end();
  })();
  const prepare = (async () => {
    for (;;) {
      const first = await waiting.next();
      if (first === undefined || signal.aborted) break;
      let text = first;
      for (;;) {
        const more = waiting.peek();
        if (typeof text !== "string" || typeof more !== "string") break;
        if (text.length + more.length > BREATH) break;
        text = `${text} ${more}`;
        await waiting.next();
      }
      const made = await make(text);
      if (isMute(made)) break;
    }
    sounds.end();
  })();
  let mute: TalkMute | null = null;
  for (;;) {
    const next = await Promise.race([sounds.next(), aborted(signal)]);
    if (!next || signal.aborted) break;
    const sound = await Promise.race([next.sound, aborted(signal)]);
    if (sound === undefined || signal.aborted) break;
    if (isMute(sound)) {
      mute = sound;
      break;
    }
    await device.play(sound, next.text);
  }
  void gather;
  void prepare;
  return signal.aborted ? null : mute;
}
const isMute = (value: unknown): value is TalkMute =>
  value === "formule" || value === "minutes" || value === "muette";
const aborted = (signal: AbortSignal) =>
  new Promise<undefined>((resolve) => {
    if (signal.aborted) resolve(undefined);
    else signal.addEventListener("abort", () => resolve(undefined), { once: true });
  });

/** File d'attente : `next` attend, et rend `undefined` une fois tout lu. */
function talkQueue<T>() {
  const items: T[] = [];
  let ended = false;
  let wake = () => {};
  return {
    push(item: T) {
      items.push(item);
      wake();
    },
    end() {
      ended = true;
      wake();
    },
    peek: () => items[0],
    async next(): Promise<T | undefined> {
      while (items.length === 0 && !ended) {
        await new Promise<void>((resolve) => (wake = resolve));
      }
      return items.shift();
    },
  };
}

const ended = (m: AgentMessage | undefined) =>
  m?.role === "assistante" && m.status !== "en_cours" ? m : null;

/** Attend qu'elle n'ait plus rien en cours. */
async function settled(chat: Pick<AgentChat, "view" | "subscribe">): Promise<void> {
  if (!chat.view().working) return;
  await new Promise<void>((resolve) => {
    const stop = chat.subscribe(() => {
      if (chat.view().working) return;
      stop();
      resolve();
    });
  });
}

/** La réponse à la demande qui vient de partir ; `null` : elle n'est pas partie, ou a échoué. */
async function answerOf(
  chat: Pick<AgentChat, "view" | "subscribe">,
  ask: () => Promise<void>,
): Promise<string | null> {
  // Coupée pendant sa réponse : elle la finit avant de prendre la suivante.
  await settled(chat);
  const before = ended(chat.view().thread?.messages.at(-1))?.id;
  await ask();
  // Fil coupé en route : la réponse continue côté serveur, l'écran la relit.
  await settled(chat);
  const last = ended(chat.view().thread?.messages.at(-1));
  return last && last.id !== before && last.status === "terminee" ? last.content : null;
}

export function createTalk<Audio>({
  device,
  chat,
  ask,
  stepWords,
  rest: more,
  opening,
  silence,
  onBye,
}: {
  device: TalkDevice<Audio>;
  chat: Pick<AgentChat, "view" | "subscribe">;
  ask: (text: string) => Promise<void>;
  /** « Je regarde l'agenda », dit quand la réponse tarde. */
  stepWords: (step: AgentStep | null) => string;
  /** « Le reste est à l'écran. » */
  rest: string;
  /** Elle parle la première (F-510) : sa phrase, dite avant d'écouter. */
  opening?: string;
  /** Pendant un appel, il ne répond plus : ce qu'elle demande, puis ce qu'elle dit en raccrochant. */
  silence?: readonly [string, string];
  /** Elle a pris congé : la conversation est finie ; `quiet` : il ne répondait plus. */
  onBye?: (quiet: boolean) => void;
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
  const say = (lines: AsyncIterable<TalkLine>) => {
    mouth?.abort();
    mouth = new AbortController();
    return device.speak(lines, mouth.signal);
  };

  async function hear(): Promise<void> {
    halt();
    const mine = turn;
    const over = () => closed || mine !== turn;
    // « Je vous écoute » seulement quand le micro capte : dit trop tôt, ses premiers mots se perdent.
    if (view.state === "pause") set("ecrit");
    const opened = await device.listen();
    if (typeof opened === "string") return over() ? undefined : stop(opened);
    if (over()) return opened.drop();
    ear = opened;
    set("ecoute");
    const got = await opened.recording;
    if (over()) return;
    ear = null;
    if (got === "formule") return stop(got);
    if (got && got.heard === "personne" && silence) {
      // Au volant, personne ne touche l'écran pour reprendre : elle demande une fois, puis raccroche.
      const last = alone;
      alone = true;
      return greet(silence[last ? 1 : 0], last);
    }
    if (!got || got.heard === "personne") return stop();
    alone = false;
    set("ecrit");
    const words = await device.understand(got.audio);
    if (over()) return;
    if (words === "rien") return hear();
    if (typeof words === "string") return stop(words);
    set("reflechit");
    const lines = talkLines();
    const spoken = spokenLines(more);
    let said = "";
    let asked = false;
    const add = (text: string) => {
      const sentences = spoken(text);
      if (sentences.length === 0) return;
      hums.forEach(clearTimeout);
      clearTimeout(filler);
      lines.push(...sentences);
      if (view.state !== "parle") set("parle");
    };
    // « Bonjour », « oui » : pas de quoi réfléchir tout haut.
    const hums =
      words.text.split(/\s+/).length > 3
        ? TALK_HUMS.map((hum, at) => setTimeout(() => lines.push(hum), TALK_HUM_MS[at]))
        : [];
    let doing = "";
    const fill = () => {
      const now = stepWords(chat.view().step);
      if (now !== doing) lines.push((doing = now));
      filler = setTimeout(fill, TALK_FILL_NEXT_MS);
    };
    let filler = setTimeout(fill, onBye ? TALK_FILL_CALL_MS : TALK_FILL_MS);
    // Ses phrases partent à la voix pendant que la suite s'écrit.
    const follow = chat.subscribe(() => {
      if (over() || !asked) return;
      const now = chat.view().saying;
      if (now.length <= said.length) return;
      const fresh = now.slice(said.length);
      said = now;
      add(fresh);
    });
    const speech = say(lines);
    const answer = await answerOf(chat, () => {
      asked = true;
      return ask(words.text);
    }).finally(() => {
      hums.forEach(clearTimeout);
      clearTimeout(filler);
      follow();
    });
    if (over()) return lines.end();
    // Elle n'a pas pu : le motif est écrit dans la discussion.
    if (answer === null) return stop();
    add(unsaid(answer, said));
    if (view.state !== "parle") set("parle");
    lines.end();
    const mute = await speech;
    if (over()) return;
    if (onBye && saysGoodbye(answer)) {
      stop(mute);
      return onBye(false);
    }
    // Sans voix, la réponse est à l'écran : on lui laisse le temps de lire.
    return mute ? stop(mute) : hear();
  }
  let alone = false;
  let hello = opening;
  /** Elle ouvre la conversation, puis elle écoute ; `bye` : elle raccroche. */
  async function greet(text: string, bye = false): Promise<void> {
    halt();
    const mine = turn;
    set("parle");
    const lines = talkLines();
    lines.push(text);
    lines.end();
    const mute = await say(lines);
    if (closed || mine !== turn) return;
    if (bye) {
      stop(mute);
      return onBye?.(true);
    }
    return mute ? stop(mute) : hear();
  }
  const start = () => {
    const first = hello;
    hello = undefined;
    (first ? greet(first) : hear()).catch(() => {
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
