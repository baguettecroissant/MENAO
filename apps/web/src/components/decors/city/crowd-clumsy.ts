import { START } from "./player-tools";

/**
 * Le cycliste maladroit (F-351) : il zigzague, tombe en douceur, se relève, s'époussette, ramasse
 * son chapeau et repart. Un film de 116 images, puis 12 images où il pédale.
 */
export const CLUMSY = { at: [0, 784], size: [120, 90], middle: 0.62, lane: -20.4 } as const;
const FRAMES = 116;
/** Un tour de pédales, en mètres. */
const TURN = 3.9;
/** Instant (secondes) et image : plus serré pendant la chute. */
const REEL = [
  [0, 0],
  [2.5, 45],
  [4.1, 58],
  [5.35, 72],
  [6.4, 86],
  [8, 99],
  [9.8, 115],
] as const;

/** Distance parcourue depuis le premier zigzag : 4,2 m/s, l'arrêt brusque, puis le nouveau départ. */
function travelled(t: number) {
  if (t < 0) return 4.2 * t;
  const a = Math.min(t, 1.35);
  const b = Math.min(Math.max(t - 1.35, 0), 0.6);
  const r = Math.max(t - 9.6, 0);
  return (
    4.2 * a -
    (1.9 * a * a) / 2.7 +
    2.3 * (b - (b * b) / 1.2) +
    (r < 1.6 ? (4.2 * r * r) / 3.2 : 4.2 * (r - 0.8))
  );
}

/** À gauche du téléphone, loin de l'échafaudage ; une première fois sept secondes après l'arrivée du décor. */
const SPOT = -22.5;
const FIRST = START + 7;
/** Un tour complet, et le temps qu'il lui faut pour arriver jusque-là, en secondes. */
const LAP = 84;
const BEFORE = 24;

/** À l'instant `time` : sa place sur la promenade, deux images et le mélange entre elles. */
export function clumsyAt(time: number, grow: number): [number, number, number, number] {
  const t = ((((time - FIRST + BEFORE) % LAP) + LAP) % LAP) - BEFORE;
  const gone = travelled(t);
  const place = SPOT + gone * grow;
  const i = REEL.findIndex(([end]) => end > t);
  if (i > 0) {
    const [[t0, f0], [t1, f1]] = [REEL[i - 1]!, REEL[i]!];
    const f = f0 + ((f1 - f0) * (t - t0)) / (t1 - t0);
    return [place, Math.floor(f), Math.min(Math.floor(f) + 1, FRAMES - 1), f % 1];
  }
  const f = (((gone / TURN) % 1) + 1) * 12;
  const k = Math.floor(f);
  return [place, FRAMES + (k % 12), FRAMES + ((k + 1) % 12), f % 1];
}
