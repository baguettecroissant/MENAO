import type { Euler, Object3D, Quaternion, Vector3 } from "three";
import type { Poster } from "./posters";
import { PHONE } from "./shapes";

/**
 * Mise en scène de la grande ville au défilement (F-348). Unité : le mètre, la mer est vers +z. La
 * caméra regarde toujours les terres ; elle glisse, avance et décentre l'image : les plans calculés
 * d'avance gardent ainsi leur perspective exacte.
 */
export type Beat = {
  /** Caméra : de côté, en hauteur, vers l'avant (mètres) ; grossissement ; horizon plus bas (part de la hauteur). */
  x: number;
  lift: number;
  dolly: number;
  zoom: number;
  drop: number;
  hour: number;
  screen: number;
  pins: number;
  /** Téléphone planté sur la promenade (0) ou en vol devant le ciel (1). */
  fly: number;
  /** En vol : centre dans l'image (0 à 1), part de la hauteur, rotations en degrés. */
  px: number;
  py: number;
  ph: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** Texte à gauche (−1), à droite (1) ou au centre (0) : le décor y est plus profond. */
  side: number;
  /** Bas du texte, en pixels d'écran : le téléphone planté reste dessous. 0 : aucun. */
  floor?: number;
  /** Bas du texte affiché, en pixels d'écran : le Père Noël vole dessous. */
  text?: number;
  /** Écran large : bas du texte posé à côté du téléphone ; aucun repère derrière lui. */
  words?: number;
};

/** Point de vue des images calculées : tout le reste s'en déduit. */
export const VIEW = { x: 0, y: 30, z: 190 };
/** Hauteur du téléphone planté, en mètres, et sa place sur la promenade. */
export const TALLNESS = { wide: 28, tall: 36 };
const GROUND = 4.3;
const SPOT_Z = -22;

/** Écran étroit (téléphone, tablette debout) : la composition resserrée. */
export const isTall = (w: number, h: number) => w / h < 0.86;

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const u = clamp(t);
  return u * u * u * (u * (u * 6 - 15) + 10);
};

/**
 * Temps du récit à la position p (0 : bandeau, puis les étapes, puis la nuit), avec un palier autour
 * de chaque étape.
 */
export function beatAt(beats: Beat[], p: number): Beat {
  const q = Math.min(beats.length - 1.0001, Math.max(0, p));
  const i = Math.floor(q);
  const f = q - i;
  const a = beats[i]!;
  const b = beats[i + 1]!;
  const before = i === 0 ? 0.03 : 0.1;
  const after = i === beats.length - 2 ? 0.06 : 0.16;
  const u = clamp((f - before) / (1 - before - after));
  const t = smooth(u);
  const beat = { ...a };
  for (const key of Object.keys(a) as (keyof Beat)[]) beat[key] = lerp(a[key]!, b[key] ?? 0, t);
  // Quand il fait un tour sur lui-même, l'écran change dans son dos.
  const turns = Math.abs(b.yaw - a.yaw) > 180;
  beat.screen = turns
    ? (t < 0.5 ? a : b).screen
    : lerp(a.screen, b.screen, smooth(clamp((u - 0.35) / 0.4)));
  return beat;
}

export type Lens = { f: number; cx: number; cy: number; w: number; h: number };
/**
 * Focale et décentrement, en pixels : la mer touche toujours le bas de l'écran. Sur un écran étroit
 * et court, l'horizon descend pour laisser le ciel au texte.
 */
export function lensFor(b: Beat, w: number, h: number, tall: boolean, halfWidth: number): Lens {
  const base = Math.max(Math.min(2.583 * h, 3.5 * w), w / 2 / (halfWidth - 0.03));
  const f = base * b.zoom;
  const horizon = h - (tall ? 0.205 : 0.182) * base;
  // Le texte et le bouton gardent leur hauteur, même sur un tout petit téléphone.
  const lowest = tall ? Math.max(412, (0.65 - 0.13 * clamp((w / h - 0.58) / 0.2)) * h) : 0;
  const cy = Math.max(horizon, lowest) + b.drop * h;
  if (!b.floor) return { f, cx: w / 2, cy, w, h };
  // Haut du téléphone planté, compté depuis l'horizon : il descend juste sous le texte.
  const near = f / (VIEW.z - b.dolly - SPOT_Z);
  const top = (tall ? TALLNESS.tall : TALLNESS.wide) + GROUND - VIEW.y - b.lift;
  return { f, cx: w / 2, cy: Math.max(cy, b.floor + 0.022 * h + top * near), w, h };
}

/** Cadrage d'une image d'attente étendue sur tout l'écran (`object-fit: cover`). */
export function lensOf(image: Poster, w: number, h: number): Lens {
  const scale = Math.max(w / image.w, h / image.h);
  return { f: image.f * scale, cx: w / 2, cy: h / 2 + (image.cy - image.h / 2) * scale, w, h };
}
/** Cadrage entre deux autres : `t` de 0 à 1. */
export const lensBetween = (a: Lens, b: Lens, t: number): Lens => ({
  ...b,
  f: lerp(a.f, b.f, t),
  cx: lerp(a.cx, b.cx, t),
  cy: lerp(a.cy, b.cy, t),
});

const RAD = Math.PI / 180;
type Tools = { v: Vector3; q0: Quaternion; q1: Quaternion; e: Euler };
/** Pose le téléphone : sur la promenade, ou en vol à une place donnée de l'image. */
export function pose(
  o: Object3D,
  eye: Vector3,
  lens: Lens,
  b: Beat,
  t: number,
  height: number,
  { v, q0, q1, e }: Tools,
) {
  const D = (height * lens.f) / (b.ph * lens.h);
  const x = (D * (b.px * lens.w - lens.cx)) / lens.f;
  const y = (D * (lens.cy - b.py * lens.h)) / lens.f + Math.sin(t * 0.9) * 0.22;
  const k = smooth(b.fly);
  v.set(eye.x + x, eye.y + y, eye.z - D);
  o.position.set(0, GROUND + height / 2, SPOT_Z).lerp(v, k);
  o.position.y += Math.sin(Math.PI * k) * height * 0.16;
  o.scale.setScalar(height / PHONE.H);
  q1.setFromEuler(
    e.set(
      (b.pitch + Math.sin(t * 0.7) * 0.8) * RAD - Math.atan2(y, D) * 0.85,
      (b.yaw + Math.sin(t * 0.55) * 1.6) * RAD - Math.atan2(x, D) * 0.85,
      b.roll * RAD,
      "YXZ",
    ),
  );
  q0.setFromEuler(e.set(0, b.yaw * RAD, 0));
  o.quaternion.copy(q0).slerp(q1, k);
}
