import { fr } from "@/i18n/fr";
import type { Beat } from "../decors/city/stage";
import type { CityStory } from "../decors/city/story";
import { readNeed } from "./need";

type Shot = Pick<Beat, "x" | "lift" | "dolly" | "zoom" | "drop" | "hour" | "pins" | "fly"> &
  Pick<Beat, "px" | "yaw" | "roll" | "side">;

/** Téléphone planté sur la promenade, face au visiteur : ouverture et fin. */
const PLANTED = { x: 0, lift: 0, dolly: 0, zoom: 1, fly: 0, px: 0.5, roll: 0, side: 0 };
const FLYING = { lift: 2, zoom: 1.05, drop: 0.14, fly: 1 };

/** Besoin, artisans, devis, suivi : le jour passe, le téléphone vole d'un côté puis de l'autre. */
const SHOTS: Shot[] = [
  { ...PLANTED, drop: 0.02, hour: 0, pins: 1, yaw: -4 },
  { ...FLYING, x: -9, dolly: 13, hour: 0.1, pins: 1, px: 0.7, yaw: -15, roll: 2.5, side: -1 },
  { ...FLYING, x: 9, dolly: 16, hour: 0.3, pins: 1, px: 0.3, yaw: 375, roll: -2.5, side: 1 },
  { ...FLYING, x: -7, dolly: 19, hour: 0.56, pins: 0.6, px: 0.7, yaw: 345, roll: 2, side: -1 },
  { ...FLYING, x: 7, dolly: 21, hour: 0.71, pins: 0.6, px: 0.3, yaw: 374, roll: -2, side: 1 },
  { ...PLANTED, dolly: 4, drop: 0.05, hour: 1, pins: 0, yaw: 360 },
];
const YAW_TALL = [-4, -9, 9, -8, 8, 0];

const WIDE: Beat[] = SHOTS.map((shot, screen) => ({
  ...shot,
  // Le téléphone garde sous la main ce qui vient d'être tapé pendant la première étape.
  screen: Math.max(0, screen - 1),
  py: shot.fly ? 0.54 : 0.6,
  ph: shot.fly ? 0.79 : 0.4,
  pitch: shot.fly ? 3 : 0,
}));
/** Écran étroit : texte en haut, téléphone en grand dessous, toujours de face. */
const TALL: Beat[] = WIDE.map((beat, i) => ({
  ...beat,
  x: beat.x * 0.45,
  dolly: beat.dolly * 0.6,
  drop: beat.fly ? 0.1 : beat.drop * 0.4,
  px: 0.5,
  py: 0.79,
  ph: 0.68,
  yaw: YAW_TALL[i]!,
  roll: beat.roll * 0.7,
  side: 0,
}));

const TRADES = Object.keys(fr.tradeDomains);
/** Numéro de la recherche reconnue : le métier, et le nombre de fois qu'il a changé. */
let last: string | null = null;
let count = 0;
function answer(): number {
  const { trade } = readNeed();
  if (trade !== last) {
    last = trade;
    count++;
  }
  return trade ? Math.max(0, TRADES.indexOf(trade)) + (count % 3) * TRADES.length : -1;
}

/** Du besoin au chantier suivi, au-dessus de la ville. */
export const TOWN_STORY: CityStory = {
  beats: (tall) => (tall ? TALL : WIDE),
  cardsAt: [2, 3, 4],
  flow: (screen) => (screen < 1.6 ? "requests" : screen < 2.6 ? "quote" : "payments"),
  live: (height) => import("./live-screen").then(({ startNeedScreen }) => startNeedScreen(height)),
  answer,
};
