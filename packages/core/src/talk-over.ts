/**
 * Le son capté entre deux phrases de l'artisan (F-497, ADR 0657). Il reprend souvent la parole avant
 * qu'elle ait fini : sans cela, ses premiers mots se perdent. Mais le micro reprend aussi sa voix à
 * elle, plus bas : on mesure à quel point, et seul un son nettement plus fort est le sien.
 */
import { DICTATION_SAMPLE_RATE, pcm16Seconds, pcm16ToChannels, rms } from "./audio";

/** Gardé quand elle n'a rien dit entre-temps. */
const BETWEEN_MS = 1500;
/** Mémoire pendant qu'elle parle, dont la fin où il peut avoir commencé. */
const HELD_MS = 14_000;
const TAIL_MS = 6000;
/** Ce que le micro reprend d'elle : mesuré sur au moins autant de sa voix. */
const LEARN_MS = 700;
const LOUD_SHARE = 0.9;
/** Trois fois plus fort que son écho, et jamais un simple souffle. */
const OVER_ECHO = 3;
const LOW = 0.012;
/** Il parle : une pause plus longue, et ce qui précède n'est pas la même phrase. */
const PAUSE_MS = 900;
const SPOKEN_MS = 200;
/** Un premier mot commence doucement. */
const BEFORE_MS = 400;

type Block = { pcm: Uint8Array; ms: number; level: number; hers: boolean };

export function createTalkOver() {
  let blocks: Block[] = [];
  let heldMs = 0;
  let hers = false;
  /** Force de sa voix reprise par le micro ; `null` : pas encore mesurée. */
  let echo: number | null = null;
  let spoke = false;

  /** Rang du premier morceau des `ms` dernières millisecondes. */
  const since = (ms: number): number => {
    let at = blocks.length;
    for (let sum = 0; at > 0; at--) {
      sum += blocks[at - 1]?.ms ?? 0;
      if (sum > ms) break;
    }
    return at;
  };
  function learn(until: number) {
    const levels = blocks.slice(0, until).filter((b) => b.hers);
    if (levels.reduce((sum, b) => sum + b.ms, 0) < LEARN_MS) return;
    const sorted = levels.map((b) => b.level).sort((a, b) => a - b);
    echo = sorted[Math.floor(sorted.length * LOUD_SHARE)] ?? echo;
  }
  /** Où il a commencé à parler ; à la fin s'il n'a rien dit. */
  function start(): number {
    const tail = since(TAIL_MS);
    learn(tail);
    if (echo === null) return blocks.length;
    const loud = Math.max(LOW, echo * OVER_ECHO);
    let [first, spokenMs, quietMs] = [blocks.length, 0, 0];
    for (let at = blocks.length - 1; at >= tail; at--) {
      const block = blocks[at];
      if (!block) break;
      if (block.level >= loud) {
        spokenMs += block.ms;
        quietMs = 0;
        first = at;
      } else if ((quietMs += block.ms) > PAUSE_MS) break;
    }
    if (spokenMs < SPOKEN_MS) return blocks.length;
    for (let ms = 0; first > 0 && ms < BEFORE_MS; first--) ms += blocks[first - 1]?.ms ?? 0;
    return first;
  }

  return {
    push(pcm: Uint8Array) {
      const ms = pcm16Seconds(pcm.byteLength, DICTATION_SAMPLE_RATE, 1) * 1000;
      const level = rms(pcm16ToChannels(pcm, 1)[0] ?? new Float32Array(0));
      blocks.push({ pcm, ms, level, hers });
      heldMs += ms;
      while (heldMs > HELD_MS) heldMs -= blocks.shift()?.ms ?? heldMs;
    },
    /** Sa voix à elle sort du haut-parleur, ou s'arrête. */
    voice(on: boolean) {
      hers = on;
      spoke ||= on;
    },
    /** Le son par lequel sa phrase commence. */
    take(): Uint8Array[] {
      const kept = blocks.slice(spoke ? start() : since(BETWEEN_MS)).map((b) => b.pcm);
      blocks = [];
      heldMs = 0;
      spoke = hers;
      return kept;
    },
    clear() {
      blocks = [];
      heldMs = 0;
      spoke = hers = false;
    },
  };
}
