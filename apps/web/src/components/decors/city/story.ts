import type { Beat } from "./stage";

export type Flow = "requests" | "quote" | "payments";
/** Morceau d'écran redessiné, et sa place depuis le coin en haut à gauche, en pixels. */
export type Piece = { canvas: HTMLCanvasElement; x: number; y: number };
/** Écran de l'application redessiné en direct ; `fresh` : les morceaux changés depuis la dernière fois. */
export type LiveScreen = { fresh: () => Piece[]; stop: () => void };
/** Récit joué devant la grande ville. */
export type CityStory = {
  beats: (tall: boolean) => Beat[];
  /** Temps du récit où chaque carte se montre. */
  cardsAt: readonly number[];
  /** Messages échangés avec les toits, selon l'écran affiché. */
  flow: (screen: number) => Flow;
  /** Premier écran, haut de tant de pixels, redessiné au fil de la saisie. */
  live: (height: number) => Promise<LiveScreen>;
  /** La ville répond à la recherche : trois toits s'allument quand ce numéro change ; -1, aucun. */
  answer: () => number;
};
