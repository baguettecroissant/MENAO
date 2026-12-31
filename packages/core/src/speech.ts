/**
 * La voix de MENAO (F-494, ADR 0655) : du son de Mistral au son attendu par le téléphone ou par
 * l'écran. Fichier autonome (aucun import) : lu aussi par les Edge Functions (Deno).
 */

/** Son rendu par Mistral : un canal, 24 000 échantillons par seconde, nombres à virgule. */
export const SPEECH_RATE = 24_000;
/** Cadences que Vapi peut demander. */
export const SPEECH_RATES = [8000, 16_000, 22_050, 24_000, 44_100] as const;
/** Au-delà, ce n'est plus une réponse parlée. */
export const SPEECH_MAX_LENGTH = 900;

/** Débit mesuré des quatre voix (31/12/2026) : le temps se compte au texte, avant d'avoir le son. */
const SPEECH_CHARS_PER_SECOND = 18;
export const speechSeconds = (text: string): number =>
  Math.max(1, Math.ceil(text.trim().length / SPEECH_CHARS_PER_SECOND));

/** Octets reçus par morceaux quelconques, rendus en échantillons entiers. */
export function floatReader(): (bytes: Uint8Array) => Float32Array {
  let rest = new Uint8Array(0);
  return (bytes) => {
    const all = new Uint8Array(rest.length + bytes.length);
    all.set(rest);
    all.set(bytes, rest.length);
    const count = Math.floor(all.length / 4);
    rest = all.slice(count * 4);
    const view = new DataView(all.buffer);
    return Float32Array.from({ length: count }, (_, i) => view.getFloat32(i * 4, true));
  };
}

/** Mistral parle 4 dB plus bas que les voix d'avant (mesuré) : trop bas au téléphone, sur un chantier. */
const GAIN = 1.6;
/** Au-delà, les pointes s'arrondissent au lieu de grésiller. */
const KNEE = 0.8;

export function louder(samples: Float32Array): Float32Array {
  return samples.map((value) => {
    const loud = Math.abs(value) * GAIN;
    if (loud <= KNEE) return value * GAIN;
    return Math.sign(value) * (KNEE + (1 - KNEE) * Math.tanh((loud - KNEE) / (1 - KNEE)));
  });
}

/** Échantillons sur 16 bits, petit bout en premier : ce que lisent Vapi et le navigateur. */
export function pcm16Bytes(samples: Float32Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  samples.forEach((value, i) => {
    const s = Math.max(-1, Math.min(1, value));
    view.setInt16(i * 2, Math.round(s * 0x7fff), true);
  });
  return bytes;
}

/** Lobes du filtre de chaque côté : net à l'oreille, léger à calculer. */
const LOBES = 12;

/**
 * Change la cadence d'un son qui arrive par morceaux (sinus cardinal fenêtré). Le téléphone n'a que
 * 8 000 échantillons par seconde : sans filtre, les aigus de la voix y reviendraient en grésillement.
 */
export function resampler(from: number, to: number) {
  if (from === to) {
    return { push: (chunk: Float32Array) => chunk, end: () => new Float32Array(0) };
  }
  const cutoff = Math.min(1, to / from) * 0.94;
  const half = Math.ceil(LOBES / cutoff);
  // Peu de positions différentes entre deux échantillons : chaque filtre ne se calcule qu'une fois.
  const filters = new Map<number, Float32Array>();
  const filterAt = (phase: number): Float32Array => {
    const known = filters.get(phase);
    if (known) return known;
    const taps = new Float32Array(half * 2);
    let sum = 0;
    for (let i = 0; i < taps.length; i++) {
      const x = i - half + 1 - phase / to;
      const angle = Math.PI * x * cutoff;
      const sinc = Math.abs(angle) < 1e-9 ? 1 : Math.sin(angle) / angle;
      const tap = sinc * (0.5 + 0.5 * Math.cos((Math.PI * x) / (half + 1)));
      taps[i] = tap;
      sum += tap;
    }
    for (let i = 0; i < taps.length; i++) taps[i] = (taps[i] ?? 0) / sum;
    filters.set(phase, taps);
    return taps;
  };
  // Un silence avant le premier échantillon, pour que le filtre ait de quoi lire.
  let held = new Float32Array(half - 1);
  let first = -(half - 1);
  let out = 0;
  let received = 0;
  const render = (upTo: number): Float32Array => {
    const made: number[] = [];
    for (;;) {
      const at = Math.floor((out * from) / to);
      if (at >= upTo) break;
      const taps = filterAt((out * from) % to);
      const start = at - half + 1 - first;
      let value = 0;
      for (let i = 0; i < taps.length; i++) value += (taps[i] ?? 0) * (held[start + i] ?? 0);
      made.push(value);
      out++;
    }
    const keep = Math.max(0, Math.floor((out * from) / to) - half + 1 - first);
    held = held.slice(keep);
    first += keep;
    return Float32Array.from(made);
  };
  const add = (chunk: Float32Array) => {
    const next = new Float32Array(held.length + chunk.length);
    next.set(held);
    next.set(chunk, held.length);
    held = next;
  };
  return {
    push(chunk: Float32Array): Float32Array {
      add(chunk);
      received += chunk.length;
      return render(received - half);
    },
    /** La fin du son, retenue par le filtre. */
    end(): Float32Array {
      add(new Float32Array(half));
      return render(received);
    },
  };
}
