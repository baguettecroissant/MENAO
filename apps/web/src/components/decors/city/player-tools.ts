import { SRGBColorSpace, Texture } from "three";
import type { CardSpec } from "./cards";
import type { Poster } from "./posters";

/** Ce que la scène attend de son lecteur (F-348). */
export type PlayerOptions = {
  host: HTMLElement;
  /** Avancée dans le récit (0 : bandeau … 5 : nuit) ; null quand le décor est caché. */
  progress: () => number | null;
  /** Écrans de l'application, dans l'ordre du récit. */
  screens: string[];
  cards: readonly CardSpec[];
  /** Image affichée en attendant : la scène part du même cadrage. */
  poster: () => Poster;
  /** Bas des textes que le décor ne doit pas toucher, par temps du récit ; 0 : aucun. */
  floors?: () => readonly number[];
  onReady: () => void;
  /**
   * Pas de carte graphique, ou trop lente : la page passe aux images fixes. La dernière image du
   * décor reste à l'écran jusqu'à la fin de la promesse.
   */
  onFail: () => void | Promise<void>;
};
export type Player = { pause: () => void; resume: () => void; stop: () => void };

/** Instant de départ de l'animation, le même que celui des images fixes. */
export const START = 12;

export const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

export async function loadScreen(url: string): Promise<Texture> {
  const blob = await (await fetch(url)).blob();
  // Décodage hors du fil principal.
  const texture = new Texture(await createImageBitmap(blob, { imageOrientation: "flipY" }));
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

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
