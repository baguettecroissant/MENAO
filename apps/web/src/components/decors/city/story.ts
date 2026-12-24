import type { Beat } from "./stage";

export type Flow = "requests" | "quote" | "payments";
/** Écran de l'application redessiné en direct ; `stamp` change à chaque nouveau dessin. */
export type LiveScreen = { canvas: HTMLCanvasElement; stamp: () => number; stop: () => void };
/** Récit joué devant la grande ville. */
export type CityStory = {
  beats: (tall: boolean) => Beat[];
  /** Temps du récit où chaque carte se montre. */
  cardsAt: readonly number[];
  /** Messages échangés avec les toits, selon l'écran affiché. */
  flow: (screen: number) => Flow;
  /** Premier écran, redessiné au fil de la saisie. */
  live: () => Promise<LiveScreen>;
  /** La ville répond à la recherche : trois toits s'allument quand ce numéro change ; -1, aucun. */
  answer: () => number;
};
