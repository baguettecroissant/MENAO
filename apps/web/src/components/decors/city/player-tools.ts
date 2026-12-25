import { RATIOS } from "../../pro-landing/pace";
import type { Pixels } from "../pixels";
import type { CardSpec } from "./cards";
import type { Kit } from "./kit";
import type { Poster } from "./posters";

/** Ce que la scène attend de son lecteur (F-348). */
export type PlayerOptions = {
  host: HTMLElement;
  /** Temps du récit que montre l'image fixe du moment : la première image du décor est la même. */
  at: () => number;
  /** Avancée dans le récit (0 : bandeau … 5 : nuit) ; null quand le décor est caché. */
  progress: () => number | null;
  /** Écrans de l'application, dans l'ordre du récit. */
  screens: string[];
  /** Images de la ville et premier écran, déjà en route. */
  kit: Kit;
  screen: Promise<Pixels>;
  /** Deuxième essai, après un arrêt par l'appareil : une image plus légère, sans invité. */
  light?: boolean;
  cards: readonly CardSpec[];
  /** Image affichée en attendant : la scène part du même cadrage. */
  poster: () => Poster;
  /** Bas des textes que le décor ne doit pas toucher, par temps du récit ; 0 : aucun. */
  floors?: () => readonly number[];
  onReady: () => void;
  /**
   * Pas de carte graphique, ou trop lente : la page passe aux images fixes. La dernière image du
   * décor reste à l'écran jusqu'à la fin de la promesse ; `lost` : l'appareil a repris la carte
   * graphique, il n'y a plus d'image.
   */
  onFail: (lost: boolean) => void | Promise<void>;
};
export type Player = { pause: () => void; resume: () => void; stop: () => void };

/** Instant de départ de l'animation, le même que celui des images fixes. */
export const START = 12;

export const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/** Points dessinés par pixel de la page : jamais plus que l'appareil n'en suit. */
export function fineness(w: number, h: number): number {
  const budget = matchMedia("(pointer: coarse)").matches ? 2.6e6 : 5.2e6;
  return Math.min(devicePixelRatio || 1, Math.sqrt(budget / (w * h)));
}

/** Hauteur utile d'un écran de l'application : le téléphone en vol, un peu plus fin que dessiné. */
export const screenHeight = (w: number, h: number) =>
  Math.min(1748, Math.ceil(h * Math.min(fineness(w, h), RATIOS[0]!) * 0.85));

/** Données compressées (deflate) fabriquées par les scripts du décor. */
export async function inflate(url: URL): Promise<Uint8Array<ArrayBuffer> | null> {
  if (typeof DecompressionStream === "undefined") return null;
  const response = await fetch(url);
  if (!response.ok || !response.body) return null;
  const stream = response.body.pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export class Spring {
  value = 0;
  private speed = 0;
  to(target: number, dt: number) {
    for (let i = 0; i < 2; i++) {
      this.speed += ((target - this.value) * 190 - this.speed * 19) * (dt / 2);
      this.value += this.speed * (dt / 2);
    }
    return this.value;
  }
}
