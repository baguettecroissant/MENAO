import {
  forgetSavedReads,
  isSavedRead,
  openSavedReads,
  saveReads,
  type SavedRead,
} from "@menao/core";
import { hashKey, type QueryClient, type QueryKey } from "@tanstack/react-query";

/**
 * Mémoire des écrans dans ce navigateur (F-506, ADR 0665) : les dernières lectures des écrans du menu
 * (règles dans `@menao/core`, `saved-reads`) remises dans le cache à l'ouverture de l'espace, puis
 * relues derrière.
 */

/** Version du site : une nouvelle version repart de zéro (forme des données). Vide : pas de mémoire. */
const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? "";
/** Écriture regroupée : après l'arrivée des lectures, quand l'écran est posé. */
const WRITE_DELAY_MS = 1500;

function deviceStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Efface la mémoire de cet appareil : déconnexion, page de connexion. */
export function forgetSaved() {
  const storage = deviceStorage();
  if (storage) forgetSavedReads(storage);
}

/** Date des données remises dans le cache, par lecture (comparée à celle de la lecture en cache). */
const restoredAt = new WeakMap<QueryClient, Map<string, number>>();

/** Date des données en cache si elles viennent de la mémoire de l'appareil, sinon null. */
export function restoredDate(queryClient: QueryClient, queryKey: QueryKey): number | null {
  const at = restoredAt.get(queryClient)?.get(hashKey(queryKey));
  return at !== undefined && queryClient.getQueryState(queryKey)?.dataUpdatedAt === at ? at : null;
}

/**
 * Remet les lectures gardées dans le cache, avec leur vraie date et marquées à relire : l'écran
 * s'affiche aussitôt et la lecture part derrière, même si elles n'ont que quelques secondes (une
 * page rechargée après un paiement, par exemple). Puis garde les nouvelles lectures au fil de l'eau.
 */
export function keepReads(queryClient: QueryClient, owner: string): () => void {
  const storage = deviceStorage();
  if (!storage || !BUILD) return () => undefined;
  const who = { owner, build: BUILD };
  const restored = new Map<string, number>();
  restoredAt.set(queryClient, restored);
  const cache = queryClient.getQueryCache();
  for (const { key, data, at } of openSavedReads(storage, who, Date.now())) {
    if (queryClient.getQueryData(key) !== undefined) continue;
    queryClient.setQueryData(key, data, { updatedAt: at });
    cache.find({ queryKey: key, exact: true })?.invalidate();
    restored.set(hashKey(key), at);
  }

  const waiting = new Map<string, SavedRead>();
  let timer: number | undefined;
  const write = () => {
    window.clearTimeout(timer);
    timer = undefined;
    if (waiting.size === 0) return;
    const reads = [...waiting.values()];
    waiting.clear();
    saveReads(storage, who, reads);
  };
  const stop = cache.subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "success") return;
    const { queryKey, queryHash, state } = event.query;
    if (!isSavedRead(queryKey)) return;
    waiting.set(queryHash, { key: queryKey, data: state.data, at: state.dataUpdatedAt });
    timer ??= window.setTimeout(write, WRITE_DELAY_MS);
  });
  // Onglet fermé ou mis de côté avant l'écriture.
  window.addEventListener("pagehide", write);
  return () => {
    stop();
    window.removeEventListener("pagehide", write);
    write();
  };
}
