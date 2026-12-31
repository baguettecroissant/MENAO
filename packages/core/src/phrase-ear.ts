/**
 * L'écoute d'une phrase (F-497, ADR 0657), la même sur le site et dans l'application : à chaque pause,
 * tout ce qu'il a dit est transcrit d'un bloc. Ce qu'il a dit décide s'il a fini ; s'il reprend, la
 * transcription est refaite avec la suite. Règles pures : la plateforme fournit le son et `write`.
 */
import { hearTalk, NEW_EAR, TALK_IDLE_MS, type TalkHeard } from "./agent-voice";
import { DICTATION_SAMPLE_RATE, levelFromRms, pcm16Seconds, pcm16ToChannels, rms } from "./audio";
import type { TalkEarHandle } from "./agent-talk";
import { MAX_DICTATION_SECONDS } from "./project";

/** Ce qui a été dit ; « rien » : un bruit, pas une phrase. */
export type Written = { text: string } | "rien" | "limite" | "echec";

/** Gardé avant le premier son net : un « s » ou un « f » s'entend à peine, et compte. */
const BEFORE_MS = 800;
/** « Non » tient en deux dixièmes de seconde ; un bruit aussi court se transcrit en « rien ». */
const WORD_MS = 120;
/** Pause qui lance la transcription : elle est prête quand on sait qu'il a fini. */
const WRITE_MS = 450;
/** Elle n'arrive pas : on n'attend pas plus longtemps pour rendre la main. */
const LATE_MS = 8000;
/** Au-delà, ce qui est écrit reste écrit : seule la suite est transcrite. */
const LONG_MS = 20_000;

/** Il cherche ses mots, ou sa phrase appelle une suite ; le point de « M. » n'en finit aucune. */
const HANGING =
  /(?:[,:;]|\.{2,}|…|(?<![\p{L}-])(?:à|au|aux|avec|car|ce|cet|cette|chez|comme|dans|de|des|donc|du|elle|en|est|et|euh|heu|hum|il|je|l|la|le|les|leur|m|ma|madame|mademoiselle|mais|mes|mlle|mm|mme|mmes|mon|monsieur|mr|ne|notre|nous|on|ou|où|par|parce|pas de|plus de|pour|puis|qu|quand|que|qui|sa|sans|ses|si|son|sur|un|une|vers|votre|vous)[ '’]?)[.!?\s]*$/iu;
/** Une entrée en matière : la demande vient derrière. */
const OPENING =
  /^(?:(?:ah|alors|allô|attends?|attendez|bah|ben|bon|bonjour|bonsoir|coucou|demain|dis|dites|dis[- ]moi|dites[- ]moi|écoute|écoutez|eh|euh|hé|hey|hello|ok|okay|oh|re|salut|tiens|voilà|baptiste|julien|manon|marie)[\s,.!?…-]*)+$/iu;

const HANGING_MS = 3000;
const OPENING_MS = 2200;
/** On respire et on réfléchit jusqu'à une seconde et plus entre deux phrases. */
const ENDED_MS = 1700;
/** Sans point final : la transcription elle-même entend une suite. */
const OPEN_MS = 2200;
const CLOSED = /[.!?]\s*$/;

/** Silence qu'il faut après ces mots pour penser qu'il a fini. */
export function silenceNeeded(text: string): number {
  const said = text.trim();
  if (HANGING.test(said) && !/\?\s*$/.test(said)) return HANGING_MS;
  if (OPENING.test(said)) return OPENING_MS;
  return CLOSED.test(said) ? ENDED_MS : OPEN_MS;
}

export type PhraseEar = {
  /** Son capté, 16 bits, un canal, `DICTATION_SAMPLE_RATE` ; `level` : force de la voix, de 0 à 1. */
  push(pcm: Uint8Array): { heard: TalkHeard; level: number };
  /** Il a fini, ou touche son portrait : la phrase entière. */
  end(): Promise<Written>;
};

/** Une transcription en route : `written` arrive quand elle est prête. */
type Draft = { going: Promise<Written>; written: Written | null };

export function createPhraseEar(write: (pcm: Uint8Array) => Promise<Written>): PhraseEar {
  let ear = NEW_EAR;
  const sound: Uint8Array[] = [];
  let soundMs = 0;
  let totalMs = 0;
  let draft: Draft | null = null;
  let failed = false;
  /** Début d'un long récit, déjà écrit. */
  let kept = "";

  const msOf = (pcm: Uint8Array) => pcm16Seconds(pcm.byteLength, DICTATION_SAMPLE_RATE, 1) * 1000;
  const trim = (ms: number) => {
    for (let first = sound[0]; first && soundMs - msOf(first) >= ms; first = sound[0]) {
      soundMs -= msOf(first);
      sound.shift();
    }
  };
  const all = (written: Written): Written => {
    if (!kept) return written;
    // La suite n'a pas pu s'écrire : la perdre sans rien dire serait pire que de le signaler.
    if (typeof written === "string") return written === "rien" ? { text: kept } : written;
    return { text: `${kept} ${written.text}` };
  };
  function begin(): Draft {
    const started: Draft = { going: write(joined(sound)).catch(() => "echec"), written: null };
    void started.going.then((written) => (started.written = written));
    return started;
  }

  function judge(): TalkHeard {
    if (totalMs >= MAX_DICTATION_SECONDS * 1000) return "fini";
    if (ear.spokenMs < WORD_MS) {
      if (kept) return ear.quietMs >= ENDED_MS ? "fini" : "parle";
      return ear.waitedMs >= TALK_IDLE_MS ? "personne" : "attend";
    }
    if (ear.quietMs < WRITE_MS) return "parle";
    draft ??= begin();
    const { written } = draft;
    if (written === null) return ear.quietMs >= LATE_MS ? "fini" : "parle";
    if (written === "rien") {
      // Un outil, une porte : elle continue d'écouter.
      ear = { ...NEW_EAR, noise: ear.noise, quietMs: ear.quietMs, waitedMs: ear.waitedMs };
      draft = null;
      trim(BEFORE_MS);
      return kept ? "parle" : "attend";
    }
    if (written === "echec" && !failed) {
      failed = true;
      draft = null;
      return "parle";
    }
    if (typeof written === "string") return "fini";
    return ear.quietMs >= silenceNeeded(written.text) ? "fini" : "parle";
  }

  return {
    push(pcm) {
      const ms = msOf(pcm);
      const value = rms(pcm16ToChannels(pcm, 1)[0] ?? new Float32Array(0));
      const resting = ear.quietMs > 0;
      ({ ear } = hearTalk(ear, value, ms, WORD_MS));
      if (resting && ear.quietMs === 0 && draft) {
        // Il reprend. Un long récit garde ce qui est écrit, coupé dans son silence.
        const { written } = draft;
        if (written && typeof written === "object" && soundMs >= LONG_MS) {
          kept = kept ? `${kept} ${written.text}` : written.text;
          trim(WRITE_MS);
        }
        draft = null;
      }
      sound.push(pcm);
      soundMs += ms;
      totalMs += ms;
      if (ear.spokenMs === 0) trim(BEFORE_MS);
      return { heard: judge(), level: levelFromRms(value) };
    },
    async end() {
      if (soundMs === 0) return all("rien");
      draft ??= begin();
      return all(await draft.going);
    },
  };
}

/**
 * Une phrase au micro, pour `createTalk` : la plateforme pousse le son, et rend le micro quand
 * `release` le demande (`done` : la phrase est complète, et non abandonnée).
 */
export function openPhrase({
  write,
  onLevel,
  release,
}: {
  write: (pcm: Uint8Array) => Promise<Written>;
  onLevel: (level: number) => void;
  release: (done: boolean) => void | Promise<void>;
}) {
  type Handle = TalkEarHandle<Promise<Written>>;
  type Got = Awaited<Handle["recording"]>;
  const ear = createPhraseEar(write);
  let open = true;
  let settle: (got: Got) => void = () => undefined;
  const recording = new Promise<Got>((resolve) => (settle = resolve));
  const stop = (got: Got) => {
    if (!open) return;
    open = false;
    onLevel(0);
    const done = got !== null && typeof got === "object" && got.heard !== "personne";
    void Promise.resolve(release(done)).then(() => settle(got));
  };
  return {
    push(pcm: Uint8Array) {
      if (!open || pcm.byteLength === 0) return;
      const { heard, level } = ear.push(pcm);
      onLevel(level);
      if (heard === "fini") stop({ audio: ear.end(), heard });
      if (heard === "personne") stop({ audio: Promise.resolve("rien"), heard });
    },
    /** La conversation n'est pas comprise dans sa formule. */
    refuse: () => stop("formule"),
    handle: {
      recording,
      finish: () => stop({ audio: ear.end(), heard: "fini" }),
      drop: () => stop(null),
    } satisfies Handle,
  };
}

function joined(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((size, part) => size + part.byteLength, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}
