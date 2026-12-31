/**
 * L'écoute en direct (F-495, ADR 0656) : la phrase s'écrit pendant qu'il parle, et sa fin se
 * reconnaît à ce qu'il dit autant qu'au silence. Règles pures : chaque plateforme fournit la liaison
 * (`LiveSocket`), le son et l'heure.
 */
import { TALK_IDLE_MS, type TalkEar, type TalkHeard } from "./agent-voice";
import { toBase64 } from "./audio";
import { spellMenao } from "./menao-name";

/** Son envoyé : 16 bits, un canal. */
export const LIVE_RATE = 16_000;
/** Retard accepté par la transcription : au-dessous, elle se trompe davantage. */
const DELAY_MS = 240;
/** Sans mot nouveau depuis : ceux de la fin sont arrivés. */
const STEADY_MS = 200;
/** Le service signale une fin possible un peu après le dernier mot (mesuré). */
const EAGER_LAG_MS = 350;
/** Silence envoyé après chaque phrase : la suivante commence sur une oreille reposée. */
const REST_MS = 400;

/** Il cherche ses mots, ou sa phrase appelle une suite ; le point de « M. » n'en finit aucune. */
const HANGING =
  /(?:[,:;]|\.{2,}|…|(?<![\p{L}-])(?:à|au|aux|avec|car|ce|cet|cette|chez|comme|dans|de|des|donc|du|elle|en|est|et|euh|heu|hum|il|je|l|la|le|les|leur|m|ma|madame|mademoiselle|mais|mes|mlle|mm|mme|mmes|mon|monsieur|mr|ne|notre|nous|on|ou|où|par|parce|pas de|plus de|pour|puis|qu|quand|que|qui|sa|sans|ses|si|son|sur|un|une|vers|votre|vous)[ '’]?)[.!?\s]*$/iu;
/** Une entrée en matière : la demande vient derrière. */
const OPENING =
  /^(?:(?:ah|alors|allô|attends?|attendez|bah|ben|bon|bonjour|bonsoir|coucou|dis|dites|dis[- ]moi|dites[- ]moi|écoute|écoutez|eh|euh|hé|hey|hello|ok|okay|oh|re|salut|tiens|voilà|baptiste|julien|manon|marie)[\s,.!?…-]*)+$/iu;

const HANGING_MS = 1800;
const OPENING_MS = 1000;
const ENDED_MS = 450;
/** Sans point final : le dernier mot arrive parfois une seconde après sa voix. */
const OPEN_MS = 1500;
const CLOSED = /[.!?]\s*$/;

/** Silence qu'il faut après ces mots pour penser qu'il a fini. */
export function silenceNeeded(text: string): number {
  const said = text.trim();
  if (HANGING.test(said) && !/\?\s*$/.test(said)) return HANGING_MS;
  if (OPENING.test(said)) return OPENING_MS;
  return CLOSED.test(said) ? ENDED_MS : OPEN_MS;
}

export type LiveSocket = {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data?: unknown }) => void) | null;
  onerror: (() => void) | null;
  onclose: (() => void) | null;
};
/** Ce que rend `assistant-speech` pour écouter ; `null` : pas d'écoute en direct ici. */
export type LivePass = { adresse: string; jeton: string; mots: readonly string[] };

export const parseLivePass = (value: unknown): LivePass | null => {
  const { adresse, jeton, mots } = (value ?? {}) as Partial<Record<keyof LivePass, unknown>>;
  return typeof adresse === "string" && adresse.startsWith("ws") && typeof jeton === "string"
    ? { adresse, jeton, mots: Array.isArray(mots) ? mots.filter((m) => typeof m === "string") : [] }
    : null;
};

export type LiveTurn = {
  /** Son capté, 16 bits à `LIVE_RATE` ; `quietMs` : silence mesuré par le micro. */
  push(pcm: Uint8Array, quietMs: number): void;
  /** La liaison tient : ses mots font foi. */
  alive(): boolean;
  /** Ce qui est écrit jusqu'ici. */
  text(): string;
  /** Il a fini de parler. */
  over(): boolean;
  /** Derniers mots, demandés tout de suite ; « » : rien n'a été dit. */
  end(): Promise<string>;
};
export type LiveEar = {
  /** Une phrase à écouter ; la liaison reste ouverte pour la suivante. */
  turn(): LiveTurn;
  close(): void;
};

/** Il s'est tu depuis tout ce temps sans qu'un mot arrive : la liaison ne répond plus. */
const DEAF_MS = 2500;

/**
 * Où en est la phrase : en direct, ses mots font foi, un bruit ne la fait ni commencer ni durer ;
 * sinon, l'oreille du micro décide (`heard`).
 */
export function hearLive(turn: LiveTurn, ear: TalkEar, heard: TalkHeard): TalkHeard {
  if (!turn.alive()) return heard;
  if (turn.over()) return "fini";
  if (turn.text()) return "parle";
  if (heard === "fini" && ear.quietMs >= DEAF_MS) return "fini";
  return ear.waitedMs >= TALK_IDLE_MS ? "personne" : "attend";
}

/** Il touche son portrait sans laisser de silence : ses derniers mots arrivent un peu après. */
const LAST_WORDS_MS = 700;

export function createLiveEar({
  pass,
  connect,
  now = () => Date.now(),
}: {
  pass: () => Promise<LivePass | null>;
  connect: (address: string, protocols: string[]) => LiveSocket;
  now?: () => number;
}): LiveEar {
  let socket: LiveSocket | null = null;
  let state: "ouvre" | "prete" | "perdue" = "ouvre";
  let closed = false;
  /** Son capté avant que la liaison soit prête : ses premiers mots comptent. */
  let held: Uint8Array[] = [];
  let words = "";
  /** Heure de la dernière fin possible ; `null` : il parle. */
  let pausedAt: number | null = null;
  let wordAt = 0;
  let listening = false;

  const lose = () => {
    state = "perdue";
    held = [];
    const lost = socket;
    socket = null;
    lost?.close();
  };
  const send = (message: object) => {
    try {
      socket?.send(JSON.stringify(message));
    } catch {
      lose();
    }
  };
  const sound = (pcm: Uint8Array) => send({ type: "input_audio.append", audio: toBase64(pcm) });

  function receive(raw: unknown) {
    let event: { type?: string; text?: unknown };
    try {
      event = JSON.parse(String(raw)) as typeof event;
    } catch {
      return;
    }
    switch (event.type) {
      case "session.created":
        return send({
          type: "session.update",
          session: {
            audio_format: { encoding: "pcm_s16le", sample_rate: LIVE_RATE },
            target_streaming_delay_ms: DELAY_MS,
            language: "fr",
            context_bias: current?.mots ?? [],
            turn_detection: { eager_end_threshold: 0.4, min_silence_ms: 300 },
          },
        });
      case "session.updated":
        state = "prete";
        for (const pcm of held.splice(0)) sound(pcm);
        return;
      case "transcription.text.delta":
        if (!listening || typeof event.text !== "string") return;
        words += event.text;
        wordAt = now();
        return;
      case "turn.start":
      case "turn.resume":
        pausedAt = null;
        return;
      case "turn.eager_end":
      case "turn.end":
        pausedAt ??= now() - EAGER_LAG_MS;
        return;
      case "error":
        return lose();
    }
  }

  let current: LivePass | null = null;
  async function open() {
    try {
      current = await pass();
      if (closed || !current) return lose();
      const mine = connect(current.adresse, ["realtime", current.jeton]);
      socket = mine;
      mine.onmessage = ({ data }) => receive(data);
      mine.onerror = lose;
      mine.onclose = lose;
    } catch {
      lose();
    }
  }
  void open();

  return {
    turn() {
      if (state === "perdue" && !closed) {
        state = "ouvre";
        void open();
      }
      words = "";
      pausedAt = null;
      listening = true;
      let quiet = 0;
      let finished = false;
      const text = () => spellMenao(words.trim());
      return {
        push(pcm, quietMs) {
          if (state === "perdue") return;
          if (state === "ouvre") held.push(pcm);
          else sound(pcm);
          quiet = quietMs;
        },
        alive: () => state === "prete",
        text,
        over() {
          if (state !== "prete") return false;
          const silence = Math.max(quiet, pausedAt === null ? 0 : now() - pausedAt);
          // Un point écrit pendant qu'il parlait encore ne finit rien : la suite est en route.
          const closed = CLOSED.test(words) && wordAt >= now() - silence;
          finished =
            words.trim() !== "" &&
            (closed || now() - wordAt >= STEADY_MS) &&
            silence >= Math.max(silenceNeeded(words), closed ? 0 : OPEN_MS);
          return finished;
        },
        async end() {
          if (state === "prete") {
            sound(new Uint8Array((LIVE_RATE / 1000) * REST_MS * 2));
            if (!finished) await new Promise((done) => setTimeout(done, LAST_WORDS_MS));
          }
          listening = false;
          return text();
        },
      };
    },
    close() {
      closed = true;
      lose();
    },
  };
}
