/**
 * L'écoute d'une phrase (F-497, ADR 0657), la même sur le site et dans l'application : à chaque pause,
 * tout ce qu'il a dit est transcrit d'un bloc. Ce qu'il a dit décide s'il a fini ; s'il reprend, la
 * transcription est refaite avec la suite. Règles pures : la plateforme fournit le son et `write`.
 */
import { TALK_IDLE_MS, type TalkHeard } from "./agent-voice";
import { DICTATION_SAMPLE_RATE, levelFromRms, pcm16Seconds, pcm16ToChannels, rms } from "./audio";
import type { TalkEarHandle } from "./agent-talk";
import { MAX_DICTATION_SECONDS } from "./project";
import { createVoiceEar, type VoiceEar } from "./voice-ear";

/** Ce qui a été dit ; « rien » : un bruit, pas une phrase. */
export type Written = { text: string } | "rien" | "limite" | "echec";

/** Gardé avant le premier son net : un « s » ou un « f » s'entend à peine, et compte. */
const BEFORE_MS = 800;
/** « Non » tient en deux dixièmes de seconde ; un bruit aussi court se transcrit en « rien ». */
const WORD_MS = 120;
/** Pause qui lance la transcription : elle est prête quand on sait qu'il a fini. */
const WRITE_MS = 450;
/** Dans le bruit, une seconde lecture : la fin de sa phrase, dite plus bas, a pu échapper au micro. */
const AGAIN_MS = 650;
/** Aucune pause entendue : on relit quand même, il a peut-être fini dans le vacarme. */
const PROBE_MS = 3500;
const PROBE_AGAIN_MS = 1700;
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

/** Un klaxon s'écrit « Boom. » : rien que des bruits, personne n'a parlé. */
const NOISES = /^(?:(?:boo?u?m|bi+p|bam|clac|clic|tut|pouet|hu?m+)(?: |$))+$/;

/**
 * Sur un bruit, la transcription invente parfois une phrase entière (« Le 1er décembre, la TVA… »).
 * Personne ne dit autant de mots en si peu de temps. Dans un bruit fort, l'oreille n'entend qu'une part
 * de sa voix : seule la durée du son compte.
 */
function invented(text: string, soundMs: number, { spokenMs, noisy }: VoiceEar): boolean {
  const words = wordsOf(text);
  if (NOISES.test(words)) return true;
  const count = words.split(" ").length;
  return count > 3 + (soundMs / 1000) * 4.5 || (!noisy && count > 11 + (spokenMs / 1000) * 6);
}

/** Une lecture de la phrase : `written` arrive quand elle est prête. */
type Reading = {
  /** Durée de son au moment de la lire. */
  atMs: number;
  /** Lue sans attendre de pause. */
  probe: boolean;
  going: Promise<Written>;
  written: Written | null;
};

export function createPhraseEar(write: (pcm: Uint8Array) => Promise<Written>): PhraseEar {
  const voice = createVoiceEar(DICTATION_SAMPLE_RATE);
  const sound: Uint8Array[] = [];
  let soundMs = 0;
  let totalMs = 0;
  let last: Reading | null = null;
  /** Les mêmes mots depuis cette lecture. */
  let same = { text: "", sinceMs: 0 };
  let failed = false;
  /** Début d'un long récit, déjà écrit. */
  let kept = "";
  let over = false;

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
  function read(probe = false): Reading {
    const [lengthMs, heard] = [soundMs, voice.state()];
    const going = write(joined(sound))
      .then((written) =>
        typeof written === "object" && invented(written.text, lengthMs, heard) ? "rien" : written,
      )
      .catch((): Written => "echec");
    const reading: Reading = { atMs: totalMs, probe, going, written: null };
    void going.then((written) => {
      reading.written = written;
      if (typeof written === "string") return;
      const text = wordsOf(written.text);
      // Deux lectures peuvent se croiser : la plus ancienne arrive parfois en second.
      if (text === same.text) same.sinceMs = Math.min(same.sinceMs, reading.atMs);
      else if (reading.atMs > same.sinceMs) same = { text, sinceMs: reading.atMs };
    });
    return (last = reading);
  }
  /** Faut-il lire (ou relire) la phrase maintenant ? */
  function due(quietMs: number, noisy: boolean, stoppedMs: number): boolean {
    if (quietMs >= WRITE_MS) {
      if (!last || last.atMs < stoppedMs) return true;
      const waited = totalMs - last.atMs >= AGAIN_MS;
      const alone = last.atMs - AGAIN_MS < stoppedMs;
      const changed = last.written !== null && last.atMs - same.sinceMs < AGAIN_MS;
      return noisy && waited && (alone || changed);
    }
    if (last && !last.written) return false;
    const since = totalMs - (last?.atMs ?? totalMs - soundMs);
    return since >= (last?.probe ? PROBE_AGAIN_MS : PROBE_MS);
  }

  function judge(): TalkHeard {
    const { spokenMs, quietMs, waitedMs, noisy } = voice.state();
    if (totalMs >= MAX_DICTATION_SECONDS * 1000) return "fini";
    if (spokenMs < WORD_MS) {
      if (kept) return quietMs >= ENDED_MS ? "fini" : "parle";
      return waitedMs >= TALK_IDLE_MS ? "personne" : "attend";
    }
    const stoppedMs = totalMs - quietMs;
    if (due(quietMs, noisy, stoppedMs)) read(quietMs < WRITE_MS);
    const written = last?.written ?? null;
    if (!last || written === null) return quietMs >= LATE_MS ? "fini" : "parle";
    if (written === "rien") {
      // Un outil, une porte : elle continue d'écouter.
      voice.forget();
      last = null;
      trim(BEFORE_MS);
      return kept ? "parle" : "attend";
    }
    if (written === "echec" && !failed) {
      failed = true;
      last = null;
      return "parle";
    }
    if (typeof written === "string") return "fini";
    const needed = silenceNeeded(written.text);
    // Le micro entend encore quelque chose, mais plus aucun mot ne s'ajoute.
    if (last.atMs - same.sinceMs >= needed) return "fini";
    const sure = !noisy || last.atMs - same.sinceMs >= AGAIN_MS;
    return quietMs >= needed && last.atMs >= stoppedMs && sure ? "fini" : "parle";
  }

  return {
    push(pcm) {
      const ms = msOf(pcm);
      const samples = pcm16ToChannels(pcm, 1)[0] ?? new Float32Array(0);
      const before = voice.state();
      const now = voice.push(samples);
      if (before.quietMs >= WRITE_MS && now.quietMs === 0 && soundMs >= LONG_MS) {
        // Il reprend un long récit : ce qui est écrit le reste, coupé dans son silence.
        const written = last && last.atMs >= totalMs - before.quietMs ? last.written : null;
        if (written && typeof written === "object") {
          kept = kept ? `${kept} ${written.text}` : written.text;
          last = null;
          trim(WRITE_MS);
        }
      }
      sound.push(pcm);
      soundMs += ms;
      totalMs += ms;
      if (now.spokenMs === 0) trim(BEFORE_MS);
      const heard = judge();
      over = heard === "fini";
      return { heard, level: levelFromRms(rms(samples)) };
    },
    async end() {
      if (soundMs === 0) return all("rien");
      const complete = last && (over || last.atMs >= totalMs - voice.state().quietMs);
      return all(await (complete && last ? last : read()).going);
    },
  };
}

/** Les mots seuls : une virgule de plus n'est pas un mot de plus. */
const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .match(/[\p{L}\d]+/gu)
    ?.join(" ") ?? "";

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
