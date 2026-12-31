/**
 * Parle-t-il ? (F-497, ADR 0657) Le volume seul se trompe : une fin de phrase dite plus bas se noie
 * dans le bruit d'un chantier. On n'écoute que les fréquences de la voix, et on compare au bruit
 * ambiant des dernières secondes.
 */

/** Fréquences gardées : la voix, sans le grondement d'un moteur ni le souffle. */
const LOW_HZ = 250;
const HIGH_HZ = 3400;
/** Mémoire du bruit ambiant : une machine qui démarre devient du bruit en quelques secondes. */
const NOISE_MS = 4000;
/** Part des instants les plus calmes : même une longue phrase a de très courts blancs. */
const NOISE_SHARE = 0.1;
const OVER_NOISE = 1.9;
/** Il parle peut-être dès la première seconde : sans silence pour comparer, le bruit est supposé bas. */
const LEARN_MS = 1500;
const UNKNOWN_NOISE = 0.005;
/** Une fois sa voix connue, ce qui est dix fois plus bas n'est plus elle. */
const UNDER_VOICE = 0.1;
/** Plus bas que cela, rien ne s'entend : l'iPhone rend une voix très faible. */
const FAINT = 0.0012;
/** Sa voix peut baisser au fil de la phrase : le repère s'efface en une dizaine de secondes. */
const VOICE_FADE_PER_MS = 0.0001;
/** Dans un silence, un claquement ou un souffle plus bref n'est pas un mot. */
const BLIP_MS = 140;
/** Dans le bruit, une voix ne dépasse que par instants : moins exigeant. */
const NOISY_BLIP_MS = 80;
/** Bruit rapporté à sa voix : à partir de quand il la gêne, puis en cache des mots (mesuré). */
const NOISY = 0.7;
const BURIED = 1.3;
const FRAME_MS = 20;

export type VoiceEar = {
  /** Durée de voix entendue. */
  spokenMs: number;
  /** Silence depuis le dernier mot. */
  quietMs: number;
  waitedMs: number;
  /** Le bruit couvre peut-être ce qu'il dit plus bas. */
  noisy: boolean;
};

/** Filtre du second ordre (passe-haut ou passe-bas), qui garde sa mémoire d'un bloc à l'autre. */
function filter(kind: "haut" | "bas", hz: number, rate: number) {
  const w = (2 * Math.PI * hz) / rate;
  const alpha = Math.sin(w) / Math.SQRT2;
  const a0 = 1 + alpha;
  const side = (kind === "haut" ? 1 + Math.cos(w) : 1 - Math.cos(w)) / 2 / a0;
  const middle = kind === "haut" ? -2 * side : 2 * side;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return (x: number): number => {
    const y = side * x + middle * x1 + side * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

export function createVoiceEar(rate: number) {
  const high = filter("haut", LOW_HZ, rate);
  const low = filter("bas", HIGH_HZ, rate);
  const levels: { value: number; ms: number }[] = [];
  let heldMs = 0;
  let voice = 0;
  let runMs = 0;
  let lastPower: number | null = null;
  let state: VoiceEar = { spokenMs: 0, quietMs: 0, waitedMs: 0, noisy: false };

  const noise = () => {
    const sorted = levels.map((l) => l.value).sort((a, b) => a - b);
    const calm = sorted[Math.floor(sorted.length * NOISE_SHARE)] ?? 0;
    return state.waitedMs < LEARN_MS ? Math.min(calm, UNKNOWN_NOISE) : calm;
  };
  function hear(frame: Float32Array, floor: number): void {
    const ms = (frame.length / rate) * 1000;
    let sum = 0;
    for (const sample of frame) {
      const kept = low(high(sample));
      sum += kept * kept;
    }
    // Lissé sur deux tranches : une voix faible dans le bruit ne clignote pas.
    const power = sum / frame.length;
    const value = Math.sqrt((power + (lastPower ?? power)) / 2);
    lastPower = power;
    levels.push({ value, ms });
    heldMs += ms;
    while (heldMs > NOISE_MS) heldMs -= levels.shift()?.ms ?? heldMs;
    const covered = floor * OVER_NOISE;
    const own = Math.max(FAINT, voice * UNDER_VOICE);
    const noisy = covered > own * NOISY;
    const loud = value >= Math.max(covered, own);
    runMs = loud ? runMs + ms : 0;
    const going = state.quietMs === 0 && state.spokenMs > 0;
    // Dans un silence, il faut plus qu'un bruit bref ; en pleine phrase, tout compte.
    const speaks = loud && (going || runMs >= (noisy ? NOISY_BLIP_MS : BLIP_MS));
    if (speaks) voice = Math.max(value, voice * (1 - VOICE_FADE_PER_MS * ms));
    state = {
      spokenMs: state.spokenMs + (speaks ? (going ? ms : runMs) : 0),
      quietMs: speaks ? 0 : state.quietMs + ms,
      waitedMs: state.waitedMs + ms,
      noisy: covered > own * BURIED,
    };
  }
  return {
    state: (): VoiceEar => state,
    /** Le son arrive par paquets de taille quelconque : il se juge par tranches égales. */
    push(samples: Float32Array): VoiceEar {
      const size = Math.round((rate * FRAME_MS) / 1000);
      const floor = noise();
      for (let at = 0; at < samples.length; at += size)
        hear(samples.subarray(at, at + size), floor);
      return state;
    },
    /** Ce n'était qu'un bruit : le bruit ambiant et l'attente restent connus. */
    forget() {
      voice = 0;
      state = { ...state, spokenMs: 0 };
    },
  };
}
