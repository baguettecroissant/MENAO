import {
  type Catalogue,
  type CatalogueWork,
  indexWorks,
  mergeWorkIndexes,
  parseCatalogue,
  type WorkIndex,
} from "@menao/core";

/** Ouvrages MENAO d'un métier, prêts à être cherchés. */
export type LoadedCatalogue = { catalogue: Catalogue; index: WorkIndex<CatalogueWork> };

/** Ce que l'on sait de chaque métier demandé ; absent : en cours de lecture. */
export type CatalogueStates = ReadonlyMap<string, LoadedCatalogue | "failed">;

export type CatalogueStore = {
  read(trade: string): Promise<string | null>;
  write(trade: string, text: string): Promise<void>;
};

export type CatalogueReader = {
  /** Même objet tant que rien n'a changé (`useSyncExternalStore`). */
  states: () => CatalogueStates;
  subscribe: (listener: () => void) => () => void;
  /** Lit les métiers qui manquent, ou qui datent de plus d'un jour. */
  want: (trades: readonly string[]) => void;
  /** Reprend les lectures manquées. */
  retry: () => void;
};

const DAY_MS = 24 * 60 * 60_000;
/** À augmenter si la forme du catalogue rendu par la base change : l'ancienne copie est oubliée. */
const VERSION = 1;
/** Ouvrages préparés d'affilée, avant de rendre la main à l'écran. */
const CHUNK = 100;

type Kept = { at: number; body: string };

/** Copie gardée sur le téléphone ; rien si elle est illisible ou d'une autre version. */
function parseKept(text: string | null): Kept | null {
  if (!text) return null;
  try {
    const kept = JSON.parse(text) as { v?: unknown; at?: unknown; body?: unknown };
    if (kept.v !== VERSION || typeof kept.at !== "number" || typeof kept.body !== "string") {
      return null;
    }
    return { at: kept.at, body: kept.body };
  } catch {
    return null;
  }
}

/**
 * Bibliothèque MENAO sur le téléphone (F-378, ADR 0548) : un métier à la fois, gardé une journée.
 * L'ancienne copie s'affiche tout de suite et sert encore sans réseau, au sous-sol d'un chantier ;
 * la nouvelle la remplace dès qu'elle arrive. Chaque métier n'est préparé pour la recherche qu'une
 * fois, par petits paquets, l'un après l'autre : l'écran ne se fige pas.
 */
export function createCatalogueReader({
  fetchTrade,
  store,
  now = Date.now,
  breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
}: {
  /** Réponse de la base pour un métier ; null si elle n'a pas pu être lue. */
  fetchTrade: (trade: string) => Promise<unknown>;
  store: CatalogueStore;
  now?: () => number;
  /** Rend la main à l'écran entre deux paquets d'ouvrages. */
  breathe?: () => Promise<void>;
}): CatalogueReader {
  let states: CatalogueStates = new Map();
  /** Heure de lecture et texte de chaque métier affiché. */
  const shown = new Map<string, Kept>();
  const reading = new Set<string>();
  const listeners = new Set<() => void>();
  let turn: Promise<void> = Promise.resolve();

  function set(trade: string, state: LoadedCatalogue | "failed") {
    states = new Map(states).set(trade, state);
    for (const listener of listeners) listener();
  }

  /** Prépare un métier pour la recherche, à son tour. */
  function show(trade: string, kept: Kept, value: unknown): Promise<void> {
    turn = turn.then(async () => {
      await breathe();
      const catalogue = parseCatalogue(value, trade);
      const works = catalogue.works.map((work): CatalogueWork => ({ ...work, trade }));
      const parts: WorkIndex<CatalogueWork>[] = [];
      for (let from = 0; from < works.length; from += CHUNK) {
        await breathe();
        parts.push(indexWorks(works.slice(from, from + CHUNK)));
      }
      shown.set(trade, kept);
      set(trade, { catalogue, index: mergeWorkIndexes(parts) });
    });
    return turn;
  }

  async function read(trade: string) {
    if (!shown.has(trade)) {
      const kept = parseKept(await store.read(trade));
      if (kept) await show(trade, kept, JSON.parse(kept.body));
    }
    const before = shown.get(trade);
    if (before && now() - before.at < DAY_MS) return;
    const value = await fetchTrade(trade).catch(() => null);
    if (value === null || value === undefined) {
      if (!before) set(trade, "failed");
      return;
    }
    const next = { at: now(), body: JSON.stringify(value) };
    // Même contenu que la veille : la recherche déjà prête resservira telle quelle.
    if (before?.body === next.body) shown.set(trade, next);
    else await show(trade, next, value);
    await store.write(trade, JSON.stringify({ v: VERSION, ...next }));
  }

  function want(trades: readonly string[]) {
    for (const trade of new Set(trades)) {
      const at = shown.get(trade)?.at;
      if (reading.has(trade) || (at !== undefined && now() - at < DAY_MS)) continue;
      reading.add(trade);
      void read(trade)
        .catch(() => {
          if (!shown.has(trade)) set(trade, "failed");
        })
        .finally(() => reading.delete(trade));
    }
  }

  return {
    states: () => states,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    want,
    retry() {
      const failed = [...states].flatMap(([trade, state]) => (state === "failed" ? [trade] : []));
      if (failed.length === 0) return;
      states = new Map([...states].filter(([, state]) => state !== "failed"));
      for (const listener of listeners) listener();
      want(failed);
    },
  };
}
