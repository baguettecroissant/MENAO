import { VIEW, type Beat, type Lens } from "./stage";

/** Le vol est plus près de nous que la promenade : devant le téléphone planté. */
export const AIR = 12;
/** Longueurs de l'attelage, en mètres, avant agrandissement : du traîneau au premier rang, puis entre les rangs. */
const FIRST = 3.2;
const NEXT = 2.7;
const NOSE = 1.4;
/** Hauteur des bois au-dessus des patins. */
const CROWN = 2.85;

/** Un passage : une grande courbe, du ciel de gauche au ras des toits, puis dans le ciel de droite. */
export type Route = {
  /** Demi-largeur visible, hauteur au milieu, et ce qu'on y ajoute sur les bords (mètres). */
  half: number;
  low: number;
  rise: number;
  size: number;
  pairs: number;
  speed: number;
  tall: boolean;
};
export type Spot = { x: number; y: number; angle: number };

const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/** Trace le vol pour l'écran du moment : sous le texte au milieu, dans le ciel libre sur les côtés. */
export function plan(b: Beat, lens: Lens, tall: boolean): Route {
  const size = tall ? 2 : 1.7;
  const metre = lens.f / (VIEW.z - b.dolly - AIR);
  const level = (px: number) => VIEW.y + b.lift + (lens.cy - px) / metre;
  const low = level((b.text || lens.cy) + 0.006 * lens.h) - CROWN * size;
  return {
    half: lens.w / 2 / metre,
    low,
    rise: tall ? 1.4 : Math.max(2, level(0.285 * lens.h) - low),
    size,
    pairs: tall ? 2 : 3,
    speed: tall ? 8.5 : 12,
    tall,
  };
}

const heightAt = (r: Route, x: number) => r.low + r.rise * smooth(Math.abs(x) / r.half);
const length = (r: Route) => (FIRST + NEXT * r.pairs + NOSE) * r.size;
/** Durée d'un passage, en secondes. */
export const lasting = (r: Route) => (2 * r.half + length(r) + 5 * r.size) / r.speed;
/** Place du traîneau, `t` secondes après le départ. */
export const sleighAt = (r: Route, t: number): Spot => spot(r, -r.half - length(r) + r.speed * t);
/** Instant où le traîneau passe au-dessus de `x`. */
export const passing = (r: Route, x: number) => (x + r.half + length(r)) / r.speed;

function spot(r: Route, x: number): Spot {
  const slope = (heightAt(r, x + 0.5) - heightAt(r, x - 0.5)) * 0.92;
  return { x, y: heightAt(r, x), angle: Math.atan(slope) };
}
/** Avance de `d` mètres le long de la courbe. */
function ahead(r: Route, from: Spot, d: number): Spot {
  let place = from;
  for (let i = 0; i < 4; i++) place = spot(r, place.x + (Math.cos(place.angle) * d) / 4);
  return place;
}
/** Places des rangs de rennes, puis de Rodolphe, tout devant. */
export function team(r: Route, sleigh: Spot): Spot[] {
  const places: Spot[] = [];
  let last = sleigh;
  for (let i = 0; i <= r.pairs; i++) {
    last = ahead(r, last, (i ? NEXT : FIRST) * r.size);
    places.push(last);
  }
  return places;
}

/**
 * Cadeaux d'un passage : où le traîneau les lâche, où ils se posent (mètres le long de la baie, puis
 * vers les terres), hauteur du sol, et le paquet. Toit du palace, promenade, galets ; jamais près de
 * l'échafaudage.
 */
export type Drop = {
  from: number;
  s: number;
  q: number;
  ground: number;
  gift: number;
};
const ROOF = { q: 1, ground: 29.7 };
const EDGE = { q: -28.4, ground: 4.66 };
const PEBBLES = { q: -35, ground: 1.6 };
const WIDE: Drop[] = [
  { from: -58, s: -61, ...EDGE, gift: 3 },
  { from: -46, s: -43, ...ROOF, gift: 1 },
  { from: -39, s: -40.5, ...EDGE, gift: 4 },
  { from: -31, s: -29, ...PEBBLES, gift: 2 },
  // Celui-là console le cycliste maladroit.
  { from: -24, s: -17.6, q: -21.8, ground: 4.66, gift: 0 },
  { from: -13, s: -10.5, ...PEBBLES, gift: 3 },
  { from: 10, s: 12.5, ...EDGE, gift: 5 },
  { from: 18, s: 17, ...PEBBLES, gift: 1 },
  { from: 27, s: 28.5, ...EDGE, gift: 2 },
  { from: 36, s: 39, ...EDGE, gift: 0 },
  { from: 47, s: 52, ...EDGE, gift: 4 },
];
const TALL: Drop[] = [
  { from: -25, s: -29, ...ROOF, ground: 29.2, gift: 1 },
  { from: -19, s: -14.6, q: -21.8, ground: 4.66, gift: 0 },
  { from: -10, s: -12, ...PEBBLES, gift: 4 },
  { from: 9, s: 12, ...EDGE, gift: 3 },
  { from: 16, s: 18.5, ...EDGE, gift: 2 },
];
export const drops = (tall: boolean) => (tall ? TALL : WIDE);

/** Chute libre, puis le parachute s'ouvre et le cadeau descend sans se presser. */
const FREE = 0.45;
const FALL = 5.4;
/** Temps passé au sol avant de s'effacer. */
export const REST = 14;
export type Fall = {
  x: number;
  y: number;
  z: number;
  /** Balancement au bout du parachute, en radians. */
  swing: number;
  /** Ouverture du parachute (0 à 1), puis secondes écoulées depuis l'arrivée au sol. */
  open: number;
  landed: number;
};
const R = 380;
const ZC = 335;
export function falling(r: Route, drop: Drop, t: number): Fall {
  const from = heightAt(r, drop.from) + 1.3 * r.size;
  const height = Math.max(3, from - drop.ground);
  const touch = FREE + (height - 1) / FALL;
  const u = Math.min(t, touch);
  const near = 1 - smooth((u - touch + 1.4) / 1.4);
  const wave = 1.9 * u + drop.from;
  const to = (R + drop.q) * Math.sin(drop.s / R);
  const glide = (1 - Math.exp(-1.1 * u)) / (1 - Math.exp(-1.1 * touch));
  const land = ZC - (R + drop.q) * Math.cos(drop.s / R);
  return {
    x: drop.from + (to - drop.from) * glide + Math.sin(wave) * 0.5 * near * smooth(u),
    y: u < FREE ? from - 4.9 * u * u : Math.max(drop.ground, from - 1 - FALL * (u - FREE)),
    z: AIR + (land - AIR) * smooth(u / touch),
    swing: Math.cos(wave) * 0.17 * near * smooth(u * 1.4),
    open: smooth((u - FREE * 0.7) / 0.5),
    landed: t - touch,
  };
}
